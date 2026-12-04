// Copies the libraries into the app and checks config.js before building.
const fs = require('fs');
fs.mkdirSync('web/vendor', { recursive: true });
for (const [from, to] of [
  ['node_modules/@supabase/supabase-js/dist/umd/supabase.js', 'supabase.js'],
  ['node_modules/qrcode-generator/qrcode.js', 'qrcode.js'],
  ['node_modules/jsqr/dist/jsQR.js', 'jsQR.js']
]) fs.copyFileSync(from, 'web/vendor/' + to);

const window = {};
eval(fs.readFileSync('web/config.js', 'utf8'));
const { url, key } = window.STEWARD_CONFIG;
let role = '';
try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64').toString()).role; } catch {}
if (key.startsWith('sb_secret_') || role === 'service_role') {
  console.error('STOP: config.js holds a SECRET key. Use the publishable key, and replace the exposed key in Supabase.');
  process.exit(1);
}
if (!url || !key) console.log('::warning::config.js is empty, so this build will only run as a demo.');
