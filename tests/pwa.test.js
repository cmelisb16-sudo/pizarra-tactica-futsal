import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

test('manifest.webmanifest es válido y usa rutas relativas compatibles con GitHub Pages', () => {
  const manifestPath = path.join(ROOT, 'manifest.webmanifest');
  assert.ok(fs.existsSync(manifestPath), 'Debe existir manifest.webmanifest');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.orientation, 'any');
  assert.ok(manifest.start_url.startsWith('./'), 'start_url debe ser relativa (./) para subrutas de GitHub Pages');
  assert.ok(manifest.scope.startsWith('./'), 'scope debe ser relativo (./) para subrutas de GitHub Pages');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  for (const icon of manifest.icons) {
    assert.ok(icon.src.startsWith('./'), `Icono ${icon.src} debe usar ruta relativa`);
    const resolved = path.join(ROOT, icon.src);
    assert.ok(fs.existsSync(resolved), `Falta el archivo de icono referenciado: ${icon.src}`);
  }
});

test('sw.js precachea solo recursos existentes con rutas relativas', () => {
  const swPath = path.join(ROOT, 'sw.js');
  assert.ok(fs.existsSync(swPath), 'Debe existir sw.js');
  const content = fs.readFileSync(swPath, 'utf8');

  const match = content.match(/const PRECACHE_ASSETS = \[([\s\S]*?)\];/);
  assert.ok(match, 'Debe definir PRECACHE_ASSETS');

  const entries = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(entries.length >= 10, 'Debe precachear los recursos clave del App Shell');
  assert.ok(entries.includes('./icons/club-crest.png'), 'Debe precachear el escudo del club (./icons/club-crest.png)');
  assert.ok(entries.includes('./src/utils/shareLink.js'), 'Debe precachear el módulo de enlaces compartibles');

  for (const asset of entries) {
    assert.ok(asset.startsWith('./'), `Recurso precacheado debe ser relativo: ${asset}`);
    if (asset === './') continue;
    const resolved = path.join(ROOT, asset);
    assert.ok(fs.existsSync(resolved), `Falta el archivo precacheado en sw.js: ${asset}`);
  }
});

test('Configuración de GitHub Pages (.nojekyll y workflow) presente', () => {
  assert.ok(fs.existsSync(path.join(ROOT, '.nojekyll')));
  assert.ok(fs.existsSync(path.join(ROOT, '.github/workflows/deploy-pages.yml')));
});

test('Metadatos Open Graph y vista previa corporativa de WhatsApp configurados', () => {
  const ogImgPath = path.join(ROOT, 'icons/og-preview.jpg');
  assert.ok(fs.existsSync(ogImgPath), 'Debe existir icons/og-preview.jpg para vista previa en WhatsApp');
  const size = fs.statSync(ogImgPath).size;
  assert.ok(size > 5000 && size < 300 * 1024, `og-preview.jpg debe pesar menos de 300 KB (${size} bytes)`);

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('<title>Pizarra Futsal Altius</title>'), 'index.html debe titularse Pizarra Futsal Altius');
  assert.ok(html.includes('property="og:image"') && html.includes('icons/og-preview.jpg'));
});
