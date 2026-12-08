const { test, expect } = require('@playwright/test');

async function dismissConsent(page) {
  const consent = page.locator('[data-consent-action="decline"]');
  if (await consent.isVisible()) await consent.click();
}

test('loads the application shell with security controls', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await expect(page).toHaveTitle(/Fabric'alliance/);
  await expect(page.locator('#page-login')).toBeVisible();
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
  await expect(page.locator('#view-dashboard')).toHaveCount(1);
});

test('exposes the registration route from the auth screen', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  const registerLink = page.locator('[data-auth-action="show-register"]');
  await expect(registerLink).toBeVisible();
  await registerLink.click();
  await expect(page.locator('#page-register')).toHaveClass(/active/);
});

test('persists the privacy consent choice', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('industrialflex.privacy-consent.v1'));
  await page.reload();
  const consent = page.locator('#privacy-consent');
  await expect(consent).toBeVisible();
  await consent.locator('[data-consent-action="decline"]').click();
  await expect(consent).toBeHidden();
  await page.reload();
  await expect(consent).toBeHidden();
});

test('exposes the account deletion control in settings', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();
  await page.locator('[data-route="settings"]').first().click();
  await expect(page.locator('[data-settings-action="delete-account"]')).toBeVisible();
});

test('exposes the commercial creation cockpit', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();
  await page.locator('[data-route="commercial"]').click();

  await expect(page.locator('#view-commercial h1')).toHaveText('Créer un document');
  await expect(page.locator('#view-commercial')).toContainText('Créer une demande de prix');
  await expect(page.locator('[data-commercial-action="tab:quote"]')).toHaveCount(0);
  await page.locator('[data-commercial-action="tab:order"]').click();
  await expect(page.locator('#view-commercial h2')).toHaveText('Créer une commande');

  await page.locator('[data-role-switch="supplier"]').click();
  await page.locator('[data-route="commercial"]').click();
  await expect(page.locator('[data-commercial-action="tab:request"]')).toHaveCount(0);
  await page.locator('[data-commercial-action="tab:invoice"]').click();
  await expect(page.locator('#view-commercial h2')).toHaveText('Émettre une facture');
});

test('keeps buyer and supplier dashboards distinct', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();

  await expect(page.locator('#view-dashboard h1')).toHaveText('Mon espace acheteur');
  await expect(page.locator('#view-dashboard')).toContainText("Volume d'achats");
  await expect(page.locator('#view-dashboard')).toContainText('Réponses à comparer');

  await page.locator('[data-role-switch="supplier"]').click();
  await expect(page.locator('#view-dashboard h1')).toHaveText('Mon espace fournisseur');
  await expect(page.locator('#view-dashboard')).toContainText('GMV commandes démo');
  await expect(page.locator('#view-dashboard')).toContainText('Propositions en attente');
});

test('walks the demo workflow through quality and dispute handling', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  page.on('dialog', dialog => dialog.type() === 'prompt'
    ? dialog.accept('Écart constaté à la réception')
    : dialog.accept());
  await page.locator('[data-auth-action="demo"]').click();
  await page.locator('[data-route="workflow"]').first().click();

  await page.locator('[data-workflow-action="acceptWorkflowQuote"]').click();
  await page.locator('[data-role-switch="supplier"]').click();
  await page.locator('[data-route="workflow"]').first().click();
  await page.locator('[data-workflow-action="startWorkflowProduction"]').click();
  await page.locator('[data-workflow-action="submitWorkflowQuality"]').click();

  await page.locator('[data-role-switch="buyer"]').click();
  await page.locator('[data-route="workflow"]').first().click();
  await page.locator('[data-workflow-action="approveWorkflowQuality"]').click();
  await page.locator('[data-role-switch="supplier"]').click();
  await page.locator('[data-route="workflow"]').first().click();
  await page.locator('[data-workflow-action="shipWorkflowOrder"]').click();

  await page.locator('[data-role-switch="buyer"]').click();
  await page.locator('[data-route="workflow"]').first().click();
  await page.locator('[data-workflow-action="openWorkflowDispute"]').click();
  await expect(page.locator('#view-workflow')).toContainText('Traitement par le support');
});

test('keeps order filter state synchronized with ARIA selection', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();
  await page.locator('[data-route="orders"]').first().click();

  const allTab = page.locator('[data-order-filter="all"]');
  const closedTab = page.locator('[data-order-filter="closed"]');
  await expect(allTab).toHaveAttribute('aria-selected', 'true');
  await closedTab.click();
  await expect(allTab).toHaveAttribute('aria-selected', 'false');
  await expect(closedTab).toHaveAttribute('aria-selected', 'true');
});

test('keeps marketplace category state synchronized with ARIA pressed', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();
  await page.locator('[data-route="marketplace"]').first().click();

  const allCategory = page.locator('[data-market-action="category:all"]');
  const metalCategory = page.locator('[data-market-action="category:metal"]');
  await expect(allCategory).toHaveAttribute('aria-pressed', 'true');
  await metalCategory.click();
  await expect(allCategory).toHaveAttribute('aria-pressed', 'false');
  await expect(metalCategory).toHaveAttribute('aria-pressed', 'true');
});

test('persists detail routes and recovers from unknown routes', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();
  await page.locator('[data-route="marketplace"]').first().click();
  await page.locator('[data-market-action^="detail:"]').first().click();

  await expect(page).toHaveURL(/#marketplace\?detail=/);
  await expect(page.locator('.view.active')).toHaveCount(1);
  await expect(page.locator('#view-detail')).toHaveClass(/active/);

  await page.goBack();
  await expect(page.locator('#view-marketplace')).toHaveClass(/active/);

  await page.evaluate(() => Router.navigate('unknown-route'));
  await expect(page.locator('#view-dashboard')).toHaveClass(/active/);
  await expect(page.locator('#toast')).toContainText('Cette page n’est pas disponible');
});

test('enforces role-specific routes outside the sidebar', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();

  await page.evaluate(() => Router.navigate('post-listing'));
  await expect(page.locator('#view-dashboard')).toHaveClass(/active/);
  await expect(page.locator('#toast')).toContainText('pas disponible pour votre rôle');

  await page.locator('[data-role-switch="supplier"]').click();
  await page.evaluate(() => Router.navigate('post-need'));
  await expect(page.locator('#view-dashboard')).toHaveClass(/active/);
  await expect(page.locator('#toast')).toContainText('pas disponible pour votre rôle');
});

test('exposes a dedicated expert workspace', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="demo"]').click();
  await page.locator('[data-role-switch="expert"]').click();

  await expect(page.locator('#view-dashboard h1')).toHaveText('Mon espace expert');
  await expect(page.locator('.nav-avatar')).toHaveText('E');
  await expect(page.locator('#view-dashboard')).toContainText('Actif');
  await expect(page.locator('#sidebar')).not.toContainText('Consultations · Production');
  await expect(page.locator('#sidebar')).toContainText('Pilotage · Expertise');
  await expect(page.locator('#sidebar')).toContainText('Dossiers d’expertise');
  await expect(page.locator('#sidebar [data-route="post-expert"]')).toBeVisible();
  await expect(page.locator('#sidebar [data-route="capacity"]')).toHaveCount(0);
  await expect(page.locator('#view-dashboard')).toContainText('missions et vos livrables');

  await page.locator('[data-route="commercial"]').click();
  await expect(page.locator('[data-commercial-action="tab:quote"]')).toBeVisible();
  await expect(page.locator('[data-commercial-action="tab:invoice"]')).toBeVisible();

  await page.locator('[data-role-switch="supplier"]').first().click();
  await expect(page.locator('#view-dashboard h1')).toHaveText('Mon espace fournisseur');

  await page.locator('[data-role-switch="expert"]').click();
  await page.locator('#sidebar [data-route="workflow"]').click();
  await expect(page.locator('#view-workflow')).toContainText('réservées au fournisseur industriel');
});

test('keeps demo mode available when the Supabase CDN is unavailable', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
  await page.goto('/');
  await dismissConsent(page);

  await expect(page.locator('#page-login')).toBeVisible();
  await expect(page.locator('[data-auth-action="demo"]')).toBeVisible();
  await page.locator('[data-auth-action="demo"]').click();
  await expect(page.locator('#view-dashboard h1')).toHaveText('Mon espace acheteur');
});

test('reports unavailable remote authentication without breaking the login screen', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
  await page.goto('/');
  await dismissConsent(page);
  await page.locator('[data-auth-action="login"]').click();

  await expect(page.locator('#page-login')).toBeVisible();
  await expect(page.locator('#toast')).toContainText('SDK Supabase est indisponible');
  await expect(page.locator('[data-auth-action="demo"]')).toBeVisible();
});

test('keeps local asset loading independent from external fonts and HTTPS upgrades', async ({ page }) => {
  const response = await page.request.get('/');
  const html = await response.text();
  await page.goto('/');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');

  expect(response.ok()).toBeTruthy();
  expect(html).not.toContain('fonts.googleapis.com');
  expect(html).not.toContain('fonts.gstatic.com');
  expect(csp).not.toContain('upgrade-insecure-requests');
});

test('enforces strict stylesheet CSP without inline styles', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');

  expect(csp).toContain("style-src 'self'");
  expect(csp).not.toContain("'unsafe-inline'");

  await page.locator('[data-auth-action="demo"]').click();
  await expect(page.locator('[style]')).toHaveCount(0);
});
