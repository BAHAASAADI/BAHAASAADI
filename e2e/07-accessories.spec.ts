import { expect, test } from "@playwright/test";
import { login, logout, MANAGER, PHOTO, STAFF } from "./helpers";

/**
 * Accessories: sold from a stock count. Runs after 01 (which creates the shop and
 * the EUR prices) on the same database.
 */
test.describe.serial("Accessories", () => {
  let adminUrl = "";

  test("staff add an accessory with a photo; prices are locked for staff afterwards", async ({ page }) => {
    await login(page, STAFF);
    await page.goto("/admin/accessories");
    await page.getByRole("link", { name: "Add accessory" }).click();
    await page.locator("#name").fill("MagSafe Silicone Case");
    await page.locator("#category").selectOption("case");
    await page.locator("#compatible_with").fill("iPhone 15 Pro Max");
    await page.locator("#color").fill("Black");
    await page.locator("#price").fill("45");
    await page.locator("#currency").selectOption("EUR");
    await page.locator("#stock").fill("3");
    await page.getByRole("button", { name: "Add accessory" }).click();
    await expect(page).toHaveURL(/\/admin\/accessories\/[0-9a-f-]+\?created=1$/);
    adminUrl = new URL(page.url()).pathname;
    await expect(page.getByTestId("accessory-stock")).toHaveText("3");

    await page.getByTestId("photo-input").setInputFiles(PHOTO);
    await expect(page.locator('img[alt="Photo 1"]')).toBeVisible();
    await expect(page.locator("#price")).toHaveAttribute("readonly", "");
  });

  test("the website shows it with its stock, in every language, with a WhatsApp order button", async ({ page }) => {
    await page.goto("/en");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Accessories" }).click();
    await expect(page).toHaveURL(/\/en\/accessories$/);
    const card = page.getByTestId("accessory-card").filter({ hasText: "MagSafe Silicone Case" });
    await expect(card).toContainText("Only 3 left");
    await expect(card).toContainText("Fits: iPhone 15 Pro Max");
    await expect(card.getByRole("img", { name: "MagSafe Silicone Case" })).toBeVisible();
    const wa = await card.getByRole("link", { name: "Order on WhatsApp" }).getAttribute("href");
    expect(decodeURIComponent(wa!.split("text=")[1])).toContain("MagSafe Silicone Case (iPhone 15 Pro Max)");

    await page.goto("/fr/accessories");
    await expect(page.getByTestId("accessory-card").filter({ hasText: "MagSafe Silicone Case" })).toContainText("Plus que 3");
    await page.goto("/ar/accessories");
    await expect(page.getByTestId("accessory-card").filter({ hasText: "MagSafe Silicone Case" })).toContainText("بقي 3 فقط");
  });

  test("sales lower the stock; at zero it leaves the website; a manager can reverse a sale", async ({ page }) => {
    await login(page, STAFF);
    await page.goto(adminUrl);
    await page.locator("#quantity").fill("2");
    await page.getByRole("button", { name: "Record sale" }).click();
    await expect(page.getByText("Sale of 2 pieces recorded.")).toBeVisible();
    await expect(page.getByTestId("accessory-stock")).toHaveText("1");

    await page.goto("/en/accessories");
    await expect(page.getByTestId("accessory-card").filter({ hasText: "MagSafe Silicone Case" })).toContainText("Last one");

    await page.goto(adminUrl);
    await page.getByRole("button", { name: "Record sale" }).click();
    // Selling the last piece replaces the sale form with the out-of-stock note.
    await expect(page.getByTestId("accessory-stock")).toHaveText("0");
    await expect(page.getByText("Out of stock. Add pieces")).toBeVisible();

    await page.goto("/en/accessories");
    await expect(page.getByTestId("accessory-card").filter({ hasText: "MagSafe Silicone Case" })).toHaveCount(0);
    await expect(page.getByText("No accessories in stock right now")).toBeVisible();

    // Staff cannot reverse sales; a manager can, and the stock comes back.
    await page.goto(adminUrl);
    await expect(page.getByRole("button", { name: "Reverse" })).toHaveCount(0);
    await logout(page);
    await login(page, MANAGER);
    await page.goto(adminUrl);
    page.on("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Reverse" }).first().click();
    await expect(page.getByTestId("accessory-stock")).toHaveText("1");

    // A delivery adds pieces back to stock.
    await page.locator("#change").fill("4");
    await page.getByRole("button", { name: "Update" }).click();
    await expect(page.getByTestId("accessory-stock")).toHaveText("5");
    await page.goto("/en/accessories");
    await expect(page.getByTestId("accessory-card").filter({ hasText: "MagSafe Silicone Case" })).toContainText("In stock");
  });
});
