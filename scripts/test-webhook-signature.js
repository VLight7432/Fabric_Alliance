const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function loadEnv() {
  const envPath = path.resolve(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return {};
  return Object.fromEntries(fs.readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .map(line => line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$/))
    .filter(Boolean)
    .map(([, key, value]) => [key, value.replace(/^(['"])(.*)\1$/, '$2')]));
}

async function post(url, body, signature) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(signature ? { 'stripe-signature': signature } : {}),
    },
    body,
  });
  return { status: response.status, text: await response.text() };
}

async function main() {
  const env = { ...loadEnv(), ...process.env };
  const webhookUrl = env.WEBHOOK_URL || `${env.SUPABASE_URL}/functions/v1/stripe-webhook`;
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!webhookUrl || webhookUrl.includes('undefined')) throw new Error('WEBHOOK_URL ou SUPABASE_URL manquant.');
  if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET manquant.');

  const payload = JSON.stringify({
    id: `evt_webhook_validation_${Date.now()}`,
    type: 'account.updated',
    data: { object: { id: `acct_validation_${Date.now()}`, charges_enabled: false, payouts_enabled: false } },
  });
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const digest = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  const signature = `t=${timestamp},v1=${digest}`;

  const unsigned = await post(webhookUrl, payload);
  if (unsigned.status !== 401) throw new Error(`Requête non signée acceptée : HTTP ${unsigned.status}.`);

  const first = await post(webhookUrl, payload, signature);
  if (first.status !== 200) throw new Error(`Événement signé rejeté : HTTP ${first.status} ${first.text}`);

  const retry = await post(webhookUrl, payload, signature);
  if (retry.status !== 200) throw new Error(`Rejeu signé rejeté : HTTP ${retry.status} ${retry.text}`);

  console.log('Webhook signature, rejection and idempotent retry checks passed.');
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
