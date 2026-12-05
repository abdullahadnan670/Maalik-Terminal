import { test, expect } from "@playwright/test";

test("search from the home page", async ({ page }) => {
  await page.goto("/");
  const location = page.getByPlaceholder("Sector or society, e.g. F-11, DHA Phase 2");
  await location.fill("F-11");
  await page.getByRole("option", { name: "F-11" }).click();
  await page.getByLabel("Type").selectOption("house");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/\/search\?.*purpose=sale.*sector=F-11.*type=house/);
});
