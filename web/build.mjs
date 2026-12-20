// Builds the static website into dist-web/ (works on GitHub Pages or any static host).
import fs from 'node:fs';
const out = 'dist-web';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of ['styles.css', 'icons.js', 'app.js']) fs.copyFileSync('src/' + f, `${out}/${f}`);
for (const f of ['web-api.js', 'sw.js', 'manifest.webmanifest', 'vendor-mm.js', 'icon-192.png', 'icon-512.png']) fs.copyFileSync('web/' + f, `${out}/${f}`);
let html = fs.readFileSync('src/index.html', 'utf8');
html = html
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; worker-src 'self'; manifest-src 'self'">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#000000">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" href="icon-192.png">`)
  .replace('<script src="icons.js"></script>', '<script src="icons.js"></script>\n  <script src="vendor-mm.js"></script>\n  <script src="web-api.js"></script>');
fs.writeFileSync(`${out}/index.html`, html);
fs.writeFileSync(`${out}/.nojekyll`, '');
fs.copyFileSync('web/README.md', `${out}/README.md`);
console.log('Built', out);
