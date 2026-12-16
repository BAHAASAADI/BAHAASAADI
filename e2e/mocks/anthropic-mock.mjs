// Local stand-in for the Claude Messages API, used only by the end-to-end tests.
// Start it, then point the website at it with ANTHROPIC_BASE_URL=http://127.0.0.1:4011
// (and any ANTHROPIC_API_KEY). It streams a short canned answer and remembers
// the last request so tests can check what the website sent.
import http from "node:http";

const port = Number(process.env.PORT ?? 4011);
let last = null;

const event = (res, type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);

http
  .createServer((req, res) => {
    if (req.method === "GET" && req.url === "/last") {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify(last));
    }
    if (req.method !== "POST" || !req.url.startsWith("/v1/messages")) {
      res.writeHead(404);
      return res.end();
    }
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      last = { url: req.url, headers: req.headers, body: JSON.parse(body || "{}") };
      const page = /website language: (\w+)/.exec(JSON.stringify(last.body.messages))?.[1] ?? "en";
      const answer = `Mock answer: use the calculator on /${page}/sell. Or open https://wa.me/213559117257.`;
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
      event(res, "message_start", {
        message: { id: "msg_mock", type: "message", role: "assistant", model: last.body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } },
      });
      event(res, "content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      for (const piece of answer.match(/.{1,12}/g)) event(res, "content_block_delta", { index: 0, delta: { type: "text_delta", text: piece } });
      event(res, "content_block_stop", { index: 0 });
      event(res, "message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 20 } });
      event(res, "message_stop", {});
      res.end();
    });
  })
  .listen(port, "127.0.0.1", () => console.log(`Anthropic mock on http://127.0.0.1:${port}`));
