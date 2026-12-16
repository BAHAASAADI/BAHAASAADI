"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MessageCircle, RotateCcw, Send, Sparkles, X } from "lucide-react";
import type { Dictionary, Locale } from "@/lib/i18n";

type Turn = { role: "user" | "assistant"; content: string };
type Labels = Dictionary["assistant"];

const STORAGE_KEY = "izone-assistant";

function readSaved(): Turn[] {
  if (typeof window === "undefined") return [];
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null") as Turn[] | null;
    return Array.isArray(saved)
      ? saved.filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string" && t.content).slice(-20)
      : [];
  } catch {
    return []; // storage unavailable: start fresh
  }
}

/** Turns site paths (/fr/sell) and web addresses in an answer into links. */
function linkify(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\/(?:en|fr|ar)(?:\/[A-Za-z0-9\-_/]*)?|https?:\/\/[^\s<>"')]+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let match = m[0];
    // keep sentence punctuation out of the link
    const trail = match.match(/[.,;:!?]+$/)?.[0] ?? "";
    if (trail) match = match.slice(0, -trail.length);
    // a path must stand on its own (not part of a longer word or address)
    const before = text[m.index - 1];
    if (match.startsWith("/") && before && /[\w/.:]/.test(before)) continue;
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      match.startsWith("/") ? (
        <Link key={m.index} href={match} className="underline decoration-white/40 underline-offset-2 hover:decoration-white">
          {match}
        </Link>
      ) : (
        <a key={m.index} href={match} target="_blank" rel="noopener noreferrer" className="underline decoration-white/40 underline-offset-2 hover:decoration-white">
          {match}
        </a>
      ),
    );
    last = m.index + match.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/**
 * Floating AI assistant for visitors who need help: answers questions about
 * buying, selling, the shops and the website, in the visitor's language.
 */
export function Assistant({ locale, labels }: { locale: Locale; labels: Labels }) {
  const pathname = usePathname();
  // The panel belongs to the page it was opened on: following a link in an
  // answer closes it (the conversation itself is kept).
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (value: boolean | ((v: boolean) => boolean)) =>
    setOpenOn((current) => {
      const next = typeof value === "function" ? value(current === pathname) : value;
      return next ? pathname : null;
    });
  const [turns, setTurns] = useState<Turn[]>(readSaved);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Keep the conversation while the visitor moves between pages (this tab only).
  useEffect(() => {
    if (busy) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(turns.slice(-20)));
    } catch {
      /* ignore */
    }
  }, [turns, busy]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [turns, open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenOn(null);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    const history: Turn[] = [...turns, { role: "user", content: text }];
    setTurns([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    const write = (content: string) =>
      setTurns((all) => {
        const next = all.slice();
        next[next.length - 1] = { role: "assistant", content };
        return next;
      });
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ locale, path: pathname, messages: history }),
      });
      if (!res.ok || !res.body) {
        write((await res.text().catch(() => "")) || labels.error);
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let answer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        write(answer);
      }
      answer += decoder.decode();
      write(answer.trim() || labels.error);
    } catch {
      write(labels.error);
    } finally {
      setBusy(false);
    }
  }

  const empty = turns.length === 0;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="izone-assistant"
        aria-label={labels.open}
        title={labels.open}
        className="assistant-fab fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] end-4 z-50 flex h-14 items-center gap-2 rounded-full px-4 text-sm font-medium text-white sm:end-6"
        data-testid="assistant-button"
      >
        {open ? <X className="h-5 w-5" aria-hidden="true" /> : <MessageCircle className="h-5 w-5" aria-hidden="true" />}
        <span className="hidden sm:inline">{labels.title}</span>
      </button>

      {open ? (
        <section
          id="izone-assistant"
          role="dialog"
          aria-label={labels.title}
          className="assistant-panel fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] z-50 flex h-[min(72dvh,600px)] flex-col overflow-hidden rounded-[1.5rem] sm:inset-x-auto sm:end-6 sm:w-[400px]"
          data-testid="assistant-panel"
        >
          <header className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/[0.06] shadow-[0_0_18px_-4px_rgba(255,255,255,0.5)]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-semibold leading-tight">{labels.title}</p>
              <p className="truncate text-xs text-grey">{labels.subtitle}</p>
            </div>
            {!empty ? (
              <button
                type="button"
                onClick={() => {
                  if (!busy) setTurns([]);
                }}
                className="icon-btn flex h-9 w-9 items-center justify-center rounded-full text-grey hover:text-white"
                aria-label={labels.reset}
                title={labels.reset}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                buttonRef.current?.focus();
              }}
              className="icon-btn flex h-9 w-9 items-center justify-center rounded-full text-grey hover:text-white"
              aria-label={labels.close}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
            <p className="max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-ss-md border border-white/10 bg-white/[0.05] px-4 py-3 text-sm leading-relaxed text-white">
              {labels.greeting}
            </p>
            {empty ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {labels.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void ask(s)}
                    className="rounded-full border border-white/20 bg-white/[0.04] px-3 py-2 text-start text-xs text-white shadow-[0_0_14px_-6px_rgba(255,255,255,0.4)] transition-[border-color,box-shadow] hover:border-white/60 hover:shadow-[0_0_20px_-4px_rgba(255,255,255,0.55)]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : null}
            {turns.map((turn, i) =>
              turn.role === "user" ? (
                <p
                  key={i}
                  className="ms-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-se-md border border-white/30 bg-white/[0.14] px-4 py-3 text-sm leading-relaxed text-white"
                  data-testid="assistant-user-message"
                >
                  {turn.content}
                </p>
              ) : (
                <div
                  key={i}
                  className="max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-ss-md border border-white/10 bg-white/[0.05] px-4 py-3 text-sm leading-relaxed text-white"
                  data-testid="assistant-answer"
                >
                  {turn.content ? (
                    linkify(turn.content)
                  ) : (
                    <span className="flex items-center gap-1.5 text-grey" aria-label={labels.thinking}>
                      <span className="assistant-dot" />
                      <span className="assistant-dot [animation-delay:150ms]" />
                      <span className="assistant-dot [animation-delay:300ms]" />
                    </span>
                  )}
                </div>
              ),
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
            }}
            className="border-t border-white/10 px-3 pb-3 pt-3"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void ask(input);
                  }
                }}
                rows={1}
                maxLength={1200}
                placeholder={labels.placeholder}
                aria-label={labels.placeholder}
                className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3 text-sm text-white placeholder:text-muted focus:border-white/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label={labels.send}
                className="btn-glow flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white bg-white/[0.12] text-white transition-opacity disabled:opacity-40"
              >
                <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-2 px-1 text-[0.68rem] leading-snug text-muted">{labels.disclaimer}</p>
          </form>
        </section>
      ) : null}
    </>
  );
}
