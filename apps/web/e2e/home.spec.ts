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

test("renders the sign-in page with the locale from the cookie", async ({ page }) => {
  await page.context().addCookies([
    {
      name: "locale",
      value: "ur",
      url: "http://127.0.0.1:3000",
    },
  ]);
  await page.goto("/sign-in");

  await expect(page.locator("html")).toHaveAttribute("lang", "ur");
  await expect(page.getByRole("heading", { name: "اپنے اکاؤنٹ میں سائن اِن کریں" })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("button", { name: "English" })).toBeVisible();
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

test("allows the configured API origin in the connect-src policy", async ({ page }) => {
  const response = await page.goto("/");
  const contentSecurityPolicy = response?.headers()["content-security-policy"] ?? "";
  const apiOrigin = process.env.NEXT_PUBLIC_API_URL
    ? new URL(process.env.NEXT_PUBLIC_API_URL).origin
    : "http://localhost:3001";

  expect(contentSecurityPolicy).toContain(`connect-src 'self' ${apiOrigin}`);
});

test("shows a pointer cursor on enabled sign-in buttons", async ({ page }) => {
  await page.goto("/sign-in");

  const googleButton = page.getByRole("button", { name: "Continue with Google" });
  await expect(googleButton).toHaveCSS("cursor", "pointer");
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
