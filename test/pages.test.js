import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const PAGES = ['Run.html', 'Places.html'];
const read = f => readFileSync(new URL('../' + f, import.meta.url));
const importMap = page => JSON.parse(String(read(page)).match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
const sri = file => 'sha384-' + createHash('sha384').update(read(file)).digest('base64');

test('the output shader still exposes the ambient occlusion and reflection hooks before tone mapping', () => {
  const path = Object.keys(importMap(PAGES[0]).integrity).find(path => path.endsWith('/shaders/OutputShader.js'));
  assert.ok(path);
  const shader = String(read(path));
  const sample = shader.indexOf('gl_FragColor = texture2D( tDiffuse, vUv );');
  assert.ok(shader.includes('uniform sampler2D tDiffuse;'));
  assert.ok(sample > 0 && sample < shader.indexOf('// tone mapping'));
});

test('every import map entry is vendored and its integrity hash matches the file', () => {
  const { imports, integrity } = importMap(PAGES[0]);
  for (const url of Object.values(imports)) assert.ok(integrity[url], url + ' has no integrity hash');
  for (const [url, hash] of Object.entries(integrity)) {
    assert.ok(url.startsWith('./vendor/') && existsSync(new URL('../' + url, import.meta.url)), url + ' is not a vendored file');
    assert.equal(sri(url), hash, url);
  }
});

test('integrity attributes on classic scripts and stylesheets match their files', () => {
  for (const page of PAGES) for (const [, url, hash] of String(read(page)).matchAll(/(?:src|href)="(\.\/vendor\/[^"]+)" integrity="([^"]+)"/g)) assert.equal(sri(url), hash, page + ': ' + url);
});


test('the runner page loads three from the same vendored files, with matching hashes', () => {
  const { imports, integrity } = importMap('Runner.html');
  for (const url of Object.values(imports)) assert.ok(integrity[url], url + ' has no integrity hash');
  for (const [url, hash] of Object.entries(integrity)) assert.equal(sri(url), hash, 'Runner.html: ' + url);
  assert.match(String(read('Runner.html')), /<script type="module" src="\.\/runner-page\.js"><\/script>/);
});

test('the season page is the home page, with no import map and its one module; Season.html sends old links there', () => {
  assert.match(String(read('Season.html')), /http-equiv="refresh" content="0;url=index\.html"/);
  const page = String(read('index.html'));
  assert.doesNotMatch(page, /importmap/);
  assert.match(page, /<script type="module" src="\.\/season-page\.js"><\/script>/);
});

test('the character demo pins Three and the GLB exporter with integrity hashes',()=>{
  const { imports,integrity } = importMap('Character.html');
  assert.equal(imports.three,importMap('Runner.html').imports.three);
  assert.ok(imports['three/addons/exporters/GLTFExporter.js']);
  for (const path of Object.values(imports)) assert.ok(integrity[path]);
  for (const [path,hash] of Object.entries(integrity)) assert.equal(sri(path),hash);
});
