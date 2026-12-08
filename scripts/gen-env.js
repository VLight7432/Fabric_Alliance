const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const sourcePath = path.join(root, '.env');
const targetPath = path.join(root, 'js', 'env.js');
const publicKeys = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'STRIPE_PUBLISHABLE_KEY',
  'STRIPE_PRICE_PRO',
  'STRIPE_PRICE_ENTERPRISE',
];

if (!fs.existsSync(sourcePath)) {
  throw new Error('Fichier .env introuvable. Copiez .env.example puis renseignez les variables publiques.');
}

const values = {};
for (const line of fs.readFileSync(sourcePath, 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
  if (!match) continue;
  const [, key, rawValue] = match;
  values[key] = rawValue.replace(/^(['"])(.*)\1$/, '$2');
}

if (!values.SUPABASE_ANON_KEY && fs.existsSync(targetPath)) {
  const existing = fs.readFileSync(targetPath, 'utf8')
    .match(/SUPABASE_ANON_KEY\s*:\s*["']([^"']+)["']/);
  if (existing) values.SUPABASE_ANON_KEY = existing[1];
}

const missing = publicKeys.filter(key => !values[key]);
if (missing.length) {
  throw new Error(`Variables publiques manquantes dans .env : ${missing.join(', ')}`);
}

const output = `// Généré par npm run env. Ne pas ajouter de secret serveur.\nwindow.ENV = ${JSON.stringify(
  Object.fromEntries(publicKeys.map(key => [key, values[key]])),
  null,
  2,
)};\n`;

fs.writeFileSync(targetPath, output, 'utf8');
console.log(`Configuration publique générée dans ${path.relative(root, targetPath)}.`);
