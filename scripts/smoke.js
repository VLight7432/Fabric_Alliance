(async () => {
  const baseUrl = process.env.SMOKE_URL || 'http://localhost:50906';
  const response = await fetch(baseUrl);
  if (!response.ok) {
    throw new Error(`Application returned HTTP ${response.status}`);
  }

  const html = await response.text();
  const requiredMarkers = [
    'Content-Security-Policy',
    'js/api/supabase.js',
    'js/api/api.js',
    'view-dashboard',
    'view-settings',
  ];

  const missing = requiredMarkers.filter(marker => !html.includes(marker));
  if (missing.length) {
    throw new Error(`Application shell is missing: ${missing.join(', ')}`);
  }

  console.log(`Smoke test passed for ${baseUrl}`);
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
