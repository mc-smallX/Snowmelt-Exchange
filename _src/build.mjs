import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => readFile(path.join(here, name), 'utf8');

const [template, styles, engine, art, i18n, ai, secrets, app] = await Promise.all([
  read('template.html'),
  read('styles.css'),
  read('engine.js'),
  read('art.js'),
  read('i18n.js'),
  read('ai.js'),
  read('secrets.js'),
  read('app.js')
]);

const output = template
  .replace('/*__STYLES__*/', () => styles)
  .replace('/*__ENGINE__*/', () => engine)
  .replace('/*__ART__*/', () => art)
  .replace('/*__I18N__*/', () => i18n)
  .replace('/*__AI__*/', () => ai)
  .replace('/*__SECRETS__*/', () => secrets)
  .replace('/*__APP__*/', () => app);

const outPath = path.join(here, '..', 'index.html');
await writeFile(outPath, output, 'utf8');
console.log(`Built ${outPath} (${(Buffer.byteLength(output, 'utf8') / 1024).toFixed(1)} KB)`);
