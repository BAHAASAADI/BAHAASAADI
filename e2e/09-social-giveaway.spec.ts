import { expect, test } from "@playwright/test";
import { acceptDialogs, login, logout, MANAGER, OWNER, STAFF } from "./helpers";

/**
 * TikTok / Instagram links, the "Follow iZone" strip and the giveaway. Runs after
 * 01 on the same database.
 */
const VIDEO = "https://www.tiktok.com/@izone.test/video/7301234567890123456";
const NUMBER = "+213 555 12 34 56";

test.describe.serial("Social links and giveaway", () => {
  let giveawayUrl = "";

  test("owner adds TikTok, Instagram and a video; they appear on the website", async ({ page }) => {
    await login(page, OWNER);
    await page.goto("/admin/settings");
    await page.getByLabel("Instagram").fill("https://instagram.com/izone.test?igsh=abc123");
    // A link copied from the TikTok app: the tracking part is removed on save.
    await page.getByLabel("TikTok").fill("https://www.tiktok.com/@izone.test?_r=1&_t=ZS-test");
    await page.locator("#social_videos").fill("https://example.com/not-a-video");
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText("is not a TikTok or Instagram video link")).toBeVisible();
    await page.locator("#social_videos").fill(VIDEO);
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText("Settings saved.")).toBeVisible();
    await logout(page);

    await page.goto("/en");
    await expect(page.getByRole("link", { name: "TikTok", exact: true }).first()).toHaveAttribute("href", "https://www.tiktok.com/@izone.test");
    await expect(page.getByRole("link", { name: "Instagram", exact: true }).first()).toHaveAttribute("href", "https://instagram.com/izone.test");
    const strip = page.getByTestId("follow-strip");
    await expect(strip).toContainText("Follow iZone");
    await expect(strip.getByRole("link", { name: /Follow on TikTok/ })).toContainText("@izone.test");
    await expect(strip.locator("iframe")).toHaveAttribute("src", "https://www.tiktok.com/embed/v2/7301234567890123456");
    // No giveaway yet: no "Join the giveaway" button.
    await expect(strip.getByRole("link", { name: "Join the giveaway" })).toHaveCount(0);
    await page.goto("/en/giveaway");
    await expect(page.getByText("No giveaway right now")).toBeVisible();
  });

  test("staff cannot create a giveaway; a manager can", async ({ page }) => {
    await login(page, STAFF);
    await page.goto("/admin/giveaways");
    await expect(page.getByText("No giveaways yet.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Create giveaway" })).toHaveCount(0);
    await logout(page);

    await login(page, MANAGER);
    await page.goto("/admin/giveaways");
    await page.locator("#title").fill("Win AirPods Pro");
    await page.locator("#prize").fill("AirPods Pro (2nd generation)");
    await page.locator("#ends_on").fill(new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10));
    await page.locator("#details").fill("Winner announced on TikTok.");
    await page.getByRole("button", { name: "Create giveaway" }).click();
    await expect(page).toHaveURL(/\/admin\/giveaways\/[0-9a-f-]+$/);
    giveawayUrl = new URL(page.url()).pathname;
    await expect(page.getByText("No entries yet.")).toBeVisible();
  });

  test("visitors enter once per WhatsApp number, in any language", async ({ page }) => {
    await page.goto("/en");
    await page.getByTestId("follow-strip").getByRole("link", { name: "Join the giveaway" }).click();
    await expect(page).toHaveURL(/\/en\/giveaway$/);
    await expect(page.getByTestId("giveaway-prize")).toContainText("AirPods Pro (2nd generation)");
    await expect(page.getByRole("link", { name: /Follow on TikTok/ }).first()).toBeVisible();

    await page.locator("#gw-name").fill("Amina Test");
    await page.locator("#gw-whatsapp").fill(NUMBER);
    await page.locator("#gw-handle").fill("@amina.test");
    await page.getByRole("button", { name: "Enter the giveaway" }).click();
    await expect(page.getByText("Please enter your name and a valid WhatsApp number, and tick the box.")).toBeVisible();
    await page.locator("#gw-consent").check();
    await page.getByRole("button", { name: "Enter the giveaway" }).click();
    await expect(page.getByTestId("giveaway-done")).toContainText("You're in!");

    // Same number again, from the French page.
    await page.goto("/fr/giveaway");
    await page.locator("#gw-name").fill("Amina");
    await page.locator("#gw-whatsapp").fill("+213555123456");
    await page.locator("#gw-consent").check();
    await page.locator("form button[type=submit]").click();
    await expect(page.getByTestId("giveaway-done")).toBeVisible();
    await expect(page.getByTestId("giveaway-done")).not.toContainText("You're in!");

    await page.goto("/ar/giveaway");
    await expect(page.getByTestId("giveaway-prize")).toContainText("AirPods Pro");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });

  test("the dashboard lists the entry; staff see it, only managers draw the winner", async ({ page }) => {
    await login(page, STAFF);
    await page.goto(giveawayUrl);
    const row = page.locator("tr", { hasText: "Amina Test" });
    await expect(row).toContainText("@amina.test");
    await expect(row.getByRole("link", { name: "+213555123456" })).toHaveAttribute("href", /^https:\/\/wa\.me\/213555123456/);
    await expect(page.getByRole("button", { name: "Draw a winner" })).toHaveCount(0);
    // The entrant is also a customer.
    await page.goto("/admin/customers");
    await expect(page.getByText("Amina Test").filter({ visible: true }).first()).toBeVisible();
    await logout(page);

    await login(page, MANAGER);
    acceptDialogs(page);
    await page.goto(giveawayUrl);
    await page.getByRole("button", { name: "Draw a winner" }).click();
    await expect(page.getByTestId("giveaway-winner")).toContainText("Amina Test");
    await expect(page.getByRole("link", { name: "Message the winner on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/213555123456/);

    const csv = await page.request.get(`/admin/export?type=giveaway&id=${giveawayUrl.split("/").pop()}`);
    expect(csv.status()).toBe(200);
    expect(await csv.text()).toContain("Amina Test");
  });

  test("visitors cannot read entries or enter an ended giveaway", async ({ page }) => {
    const anon = await page.request.get(`/admin/export?type=giveaway&id=${giveawayUrl.split("/").pop()}`);
    // Signed-out visitors are sent to the dashboard login, never the file.
    expect(anon.headers()["content-type"] ?? "").not.toContain("text/csv");
    expect(await anon.text()).not.toContain("Amina Test");

    await login(page, MANAGER);
    await page.goto(giveawayUrl);
    await page.locator("#ends_on").fill(new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10));
    await page.getByRole("button", { name: "Save giveaway" }).click();
    await expect(page.getByText("Giveaway saved.")).toBeVisible();
    await logout(page);

    await page.goto("/en/giveaway");
    await expect(page.getByText("No giveaway right now")).toBeVisible();
    await page.goto("/en");
    await expect(page.getByTestId("follow-strip").getByRole("link", { name: "Join the giveaway" })).toHaveCount(0);
  });
});
