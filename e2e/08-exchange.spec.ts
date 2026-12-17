import { expect, test, type Locator } from "@playwright/test";
import { login, STAFF } from "./helpers";

/** Exchange: the phone you have against a phone in stock. Runs after 01-02 (shop, stock, buying prices). */
const amount = async (l: Locator) => Number((await l.innerText()).replace(/[^\d.]/g, ""));

test.describe.serial("Exchange", () => {
  test("the homepage's main button opens the exchange; the difference = phone price − value of your phone", async ({ page }) => {
    await page.goto("/en");
    await page.getByTestId("hero-exchange").click();
    await expect(page).toHaveURL(/\/en\/exchange$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Exchange your iPhone");

    await page.locator("#ex-model").selectOption({ label: "iPhone 15 Pro Max" });
    await page.getByRole("button", { name: "256GB", exact: true }).click();
    await page.getByRole("button", { name: /^Good/ }).click();
    await page.locator("#ex-battery").fill("88");
    await page.getByRole("group", { name: "Does everything work?" }).getByRole("button", { name: "Yes" }).click();
    await page.getByRole("group", { name: "Are all parts original?" }).getByRole("button", { name: "Yes" }).click();

    const option = page.getByTestId("exchange-option").first();
    await option.click();
    await expect(option).toHaveAttribute("aria-pressed", "true");

    const summary = page.getByTestId("exchange-summary");
    await expect(summary.getByTestId("exchange-value")).toContainText("€");
    const value = await amount(summary.getByTestId("exchange-value"));
    const price = await amount(option.locator("span.font-semibold"));
    expect(value).toBeGreaterThan(0);
    await expect(summary.getByTestId("exchange-difference")).not.toHaveText("…");
    expect(await amount(summary.getByTestId("exchange-difference"))).toBe(Math.abs(price - value));

    await page.locator("#ex-name").fill("Karim Exchange");
    await page.locator("#ex-phone").fill("+213 555 12 34 56");
    const wa = await page.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href");
    expect(decodeURIComponent(wa!.split("text=")[1])).toContain("My phone: iPhone 15 Pro Max 256GB");
    await page.getByRole("button", { name: "Send exchange request" }).click();
    await expect(page.getByTestId("exchange-done")).toContainText(/Your reference is TI-\d+/);
  });

  test("the team sees it as an exchange with the difference to pay", async ({ page }) => {
    await login(page, STAFF);
    await page.goto("/admin/enquiries");
    const row = page.getByRole("row").filter({ hasText: "Karim Exchange" });
    await expect(row.getByText("Exchange", { exact: true })).toBeVisible();
    await row.getByRole("link").first().click();
    await expect(page.getByRole("heading", { name: "Exchange" })).toBeVisible();
    await expect(page.getByTestId("exchange-admin-difference")).toContainText("€");
  });

  test("a phone's page offers to exchange for it, and the exchange works in French", async ({ page }) => {
    await page.goto("/en/buy");
    const href = await page.locator('main a[href^="/en/buy/IZ-"]').first().getAttribute("href");
    await page.goto(href!);
    await page.getByRole("link", { name: "Exchange my phone for this one" }).click();
    await expect(page).toHaveURL(/\/en\/exchange\?want=IZ-\d+$/);
    await expect(page.getByTestId("exchange-option").first()).toHaveAttribute("aria-pressed", "true");

    await page.goto("/fr/exchange");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Échangez votre iPhone");
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Échange" })).toBeVisible();
  });
});
