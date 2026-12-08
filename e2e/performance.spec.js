const { test, expect } = require('@playwright/test');

async function dismissConsent(page) {
  const consent = page.locator('[data-consent-action="decline"]');
  if (await consent.isVisible()) await consent.click();
}

test('keeps core staging routes within the pilot response budget', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
  await page.route('https://js.stripe.com/**', route => route.abort());

  const routes = [
    { name: 'auth', path: '/', marker: '#page-login' },
    { name: 'dashboard', path: '/', marker: '#view-dashboard', demo: true },
  ];
  const timings = [];

  for (const route of routes) {
    const started = Date.now();
    await page.goto(route.path, { waitUntil: 'domcontentloaded' });
    await dismissConsent(page);
    if (route.demo) await page.locator('[data-auth-action="demo"]').click();
    await expect(page.locator(route.marker)).toBeVisible();
    timings.push({ name: route.name, duration: Date.now() - started });
  }

  for (const timing of timings) {
    expect(timing.duration, `${timing.name} route exceeded 2s pilot budget`).toBeLessThan(2000);
  }
});
