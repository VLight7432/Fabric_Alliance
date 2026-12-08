const { test, expect } = require('@playwright/test');

async function dismissConsent(page) {
  const consent = page.locator('[data-consent-action="decline"]');
  if (await consent.isVisible()) await consent.click();
}

test('handles concurrent shell and dashboard sessions within pilot limits', async ({ browser }) => {
  const started = Date.now();
  const contexts = await Promise.all(
    Array.from({ length: 10 }, () => browser.newContext()),
  );
  const pages = await Promise.all(contexts.map((context) => context.newPage()));

  try {
    await Promise.all(pages.map(async (page) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await dismissConsent(page);
      await page.locator('[data-auth-action="demo"]').click();
      await expect(page.locator('#view-dashboard')).toBeVisible();
    }));

    expect(Date.now() - started, 'concurrent pilot flow exceeded 5s').toBeLessThan(5000);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
