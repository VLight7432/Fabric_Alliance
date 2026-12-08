const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;

async function dismissConsent(page) {
  const consent = page.locator('[data-consent-action="decline"]');
  if (await consent.isVisible()) await consent.click();
}

test('authentication screen has no serious accessibility violations', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  const results = await new AxeBuilder({ page })
    .include('#page-login')
    .analyze();

  const serious = results.violations.filter(item => ['serious', 'critical'].includes(item.impact));
  expect(serious, serious.map(item => `${item.id}: ${item.help}`).join('\n')).toEqual([]);
});

test('registration screen has no serious accessibility violations', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="show-register"]').click();
  const results = await new AxeBuilder({ page })
    .include('#page-register')
    .analyze();

  const serious = results.violations.filter(item => ['serious', 'critical'].includes(item.impact));
  expect(serious, serious.map(item => `${item.id}: ${item.help}`).join('\n')).toEqual([]);
});

test('settings screen has no serious accessibility violations', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();
  await page.locator('[data-route="settings"]').first().click();
  const results = await new AxeBuilder({ page })
    .include('#view-settings')
    .analyze();

  const serious = results.violations.filter(item => ['serious', 'critical'].includes(item.impact));
  expect(serious, serious.map(item => `${item.id}: ${item.help}`).join('\n')).toEqual([]);
});

test('buyer and supplier dashboards have no serious accessibility violations', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();

  for (const role of ['buyer', 'supplier']) {
    if (role === 'supplier') {
      await page.locator('[data-role-switch="supplier"]').click();
    }
    const results = await new AxeBuilder({ page })
      .include('#view-dashboard')
      .analyze();
    const serious = results.violations.filter(item => ['serious', 'critical'].includes(item.impact));
    expect(serious, `${role}: ${serious.map(item => `${item.id}: ${item.help}`).join('\n')}`).toEqual([]);
  }
});

test('orders and marketplace screens have no serious accessibility violations', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();

  for (const view of ['orders', 'marketplace']) {
    await page.locator(`[data-route="${view}"]`).first().click();
    const results = await new AxeBuilder({ page })
      .include(`#view-${view}`)
      .analyze();
    const serious = results.violations.filter(item => ['serious', 'critical'].includes(item.impact));
    expect(serious, `${view}: ${serious.map(item => `${item.id}: ${item.help}`).join('\n')}`).toEqual([]);
  }
});

test('messages, invoices and workflow screens have no serious accessibility violations', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();

  for (const view of ['messages', 'invoices', 'workflow']) {
    await page.locator(`[data-route="${view}"]`).first().click();
    const results = await new AxeBuilder({ page })
      .include(`#view-${view}`)
      .analyze();
    const serious = results.violations.filter(item => ['serious', 'critical'].includes(item.impact));
    expect(serious, `${view}: ${serious.map(item => `${item.id}: ${item.help}`).join('\n')}`).toEqual([]);
  }
});

test('capacity, expertise and listings screens have no serious accessibility violations', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();

  for (const view of ['capacity', 'expertise']) {
    await page.locator(`[data-route="${view}"]`).first().click();
    const results = await new AxeBuilder({ page })
      .include(`#view-${view}`)
      .analyze();
    const serious = results.violations.filter(item => ['serious', 'critical'].includes(item.impact));
    expect(serious, `${view}: ${serious.map(item => `${item.id}: ${item.help}`).join('\n')}`).toEqual([]);
  }

  await page.locator('[data-role-switch="supplier"]').click();
  await page.locator('[data-route="listings"]').first().click();
  const listingsResults = await new AxeBuilder({ page })
    .include('#view-listings')
    .analyze();
  const listingsSerious = listingsResults.violations.filter(item => ['serious', 'critical'].includes(item.impact));
  expect(listingsSerious, `listings: ${listingsSerious.map(item => `${item.id}: ${item.help}`).join('\n')}`).toEqual([]);
});
