import Anthropic from "@anthropic-ai/sdk";
import { buildAssistantContext } from "@/lib/assistant/context";
import { getDictionary, isLocale, type Locale } from "@/lib/i18n";

// Live shop data in every answer: never cache this route.
export const dynamic = "force-dynamic";

const MODEL = "claude-opus-5-5";
const MAX_TURNS = 16; // messages kept from one conversation
const MAX_CHARS = 1200; // per visitor message

// Light protection against abuse: per address, per server instance.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 30;
const hits = new Map<string, number[]>();
function allowed(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return true;
}

type Turn = { role: "user" | "assistant"; content: string };

function parseBody(body: unknown): { locale: Locale; path: string; turns: Turn[] } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const locale = typeof b.locale === "string" && isLocale(b.locale) ? b.locale : "en";
  const path = typeof b.path === "string" ? b.path.slice(0, 200) : `/${locale}`;
  if (!Array.isArray(b.messages)) return null;
  const turns: Turn[] = [];
  for (const m of b.messages.slice(-MAX_TURNS)) {
    if (!m || typeof m !== "object") return null;
    const { role, content } = m as Record<string, unknown>;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    const text = content.trim().slice(0, MAX_CHARS);
    if (text) turns.push({ role, content: text });
  }
  // The conversation sent to Claude must start and end with the visitor.
  while (turns.length && turns[0].role !== "user") turns.shift();
  if (!turns.length || turns[turns.length - 1].role !== "user") return null;
  return { locale, path, turns };
}

/**
 * The website assistant: answers visitors' questions about buying, selling,
 * the shops and how to use the site, from the live shop data. Replies stream
 * back as plain text.
 */
export async function POST(request: Request) {
  const parsed = parseBody(await request.json().catch(() => null));
  if (!parsed) return new Response("Bad request", { status: 400 });
  const { locale, path, turns } = parsed;
  const t = getDictionary(locale).assistant;

  // ANTHROPIC_API_KEY is read by the SDK; without it the assistant is simply off.
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return new Response(t.unavailable, { status: 503 });
  }
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  if (!allowed(ip)) return new Response(t.tooMany, { status: 429 });

  let context: Awaited<ReturnType<typeof buildAssistantContext>>;
  try {
    context = await buildAssistantContext(locale);
  } catch (error) {
    console.error("assistant context", error);
    return new Response(t.error, { status: 503 });
  }

  const client = new Anthropic();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      try {
        const reply = client.beta.messages.stream({
          model: MODEL,
          // Short chat answers; also a cost ceiling for a public widget.
          max_tokens: 4096,
          output_config: { effort: "low" },
          // If Claude declines a message, the API retries it on a fallback model.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: [
            { type: "text", text: context.rules },
            { type: "text", text: context.facts, cache_control: { type: "ephemeral" } },
          ],
          messages: [
            ...turns,
            { role: "system", content: `The visitor is on the page ${path} (website language: ${locale}).` },
          ],
        });
        let wrote = false;
        for await (const event of reply) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            send(event.delta.text);
            wrote = true;
          }
        }
        const final = await reply.finalMessage();
        if (final.stop_reason === "refusal" || !wrote) send((wrote ? "\n\n" : "") + t.cannotHelp);
      } catch (error) {
        if (error instanceof Anthropic.RateLimitError) {
          send(t.tooMany);
        } else if (error instanceof Anthropic.AuthenticationError) {
          console.error("assistant: invalid ANTHROPIC_API_KEY");
          send(t.unavailable);
        } else if (error instanceof Anthropic.APIError) {
          console.error(`assistant: API error ${error.status}`, error.message);
          send(t.error);
        } else {
          console.error("assistant", error);
          send(t.error);
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}
