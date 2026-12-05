import { test, expect } from "@playwright/test";

test("search from the home page", async ({ page }) => {
  await page.goto("/");
  const location = page.getByPlaceholder("Sector or society, e.g. F-11, DHA Phase 2");
  await location.fill("F-11");
  await page.getByRole("option", { name: "F-11" }).click();
  await page.getByRole("combobox", { name: "Type" }).selectOption("house");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/\/search\?.*purpose=sale.*sector=F-11.*type=house/);
  await expect(page.getByRole("heading", { name: "Search" })).toBeVisible();
});

test("switches the page to Urdu and RTL", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "اردو" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ur");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("exposes the PWA manifest", async ({ page, request }) => {
  await page.goto("/");
  const manifestResponse = await request.get("/manifest.webmanifest");
  expect(manifestResponse.ok()).toBe(true);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
});

test("fits the 390px phone viewport without horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const viewportMetrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));

  expect(viewportMetrics.scrollWidth).toBeLessThanOrEqual(viewportMetrics.clientWidth);
});
