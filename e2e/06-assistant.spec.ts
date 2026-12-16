import { expect, test } from "@playwright/test";

/**
 * The AI assistant. Needs the local Claude API stand-in (e2e/mocks/anthropic-mock.mjs)
 * and the website started with ANTHROPIC_BASE_URL pointing at it; set
 * E2E_ANTHROPIC_MOCK_URL to the same address to run these tests.
 */
const MOCK = process.env.E2E_ANTHROPIC_MOCK_URL;

test.describe("AI assistant", () => {
  test.skip(!MOCK, "E2E_ANTHROPIC_MOCK_URL not set");

  test("answers in a chat window with live shop data, in the visitor's language", async ({ page, request }) => {
    await page.goto("/fr/buy");
    await page.getByTestId("assistant-button").click();
    const panel = page.getByTestId("assistant-panel");
    await expect(panel.getByRole("heading").or(panel.getByText("Assistant iZone")).first()).toBeVisible();

    await panel.getByRole("button", { name: "Comment vendre mon iPhone ?" }).click();
    await expect(panel.getByTestId("assistant-user-message")).toHaveText("Comment vendre mon iPhone ?");
    const answer = panel.getByTestId("assistant-answer").last();
    await expect(answer).toContainText("Mock answer");

    // What the website sent to Claude
    const sent = await (await request.get(`${MOCK}/last`)).json();
    expect(sent.body.model).toBe("claude-opus-5-5");
    expect(sent.body.stream).toBe(true);
    expect(sent.body.output_config.effort).toBe("low");
    expect(sent.body.fallbacks).toBe("default");
    const system = sent.body.system.map((b: { text: string }) => b.text).join("\n");
    expect(system).toContain("Reply in the language the visitor writes in");
    expect(system).toContain("PHONES FOR SALE NOW");
    expect(system).toContain("/fr/sell");
    const messages = sent.body.messages;
    expect(messages[0]).toEqual({ role: "user", content: "Comment vendre mon iPhone ?" });
    expect(messages.at(-1).role).toBe("system");
    expect(messages.at(-1).content).toContain("/fr/buy");

    // Site paths in the answer are links
    await answer.getByRole("link", { name: "/fr/sell" }).click();
    await expect(page).toHaveURL(/\/fr\/sell$/);

    // The conversation stays while moving between pages, and can be cleared
    await page.getByTestId("assistant-button").click();
    await expect(page.getByTestId("assistant-user-message")).toHaveCount(1);
    await page.getByRole("button", { name: "Nouvelle conversation" }).click();
    await expect(page.getByTestId("assistant-user-message")).toHaveCount(0);
  });

  test("rejects malformed requests", async ({ request }) => {
    const res = await request.post("/api/assistant", { data: { locale: "en", messages: [{ role: "assistant", content: "hi" }] } });
    expect(res.status()).toBe(400);
  });
});
