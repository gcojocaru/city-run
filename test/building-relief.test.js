import test from 'node:test';
import assert from 'node:assert/strict';
import { RELIEF, packNormals } from '../building-relief.js';
import { SURFACES } from '../building-fronts.js';
import { readFileSync } from 'node:fs';

test('only wall and pitched roof photos with matching normals use array space', () => {
  assert.deepEqual([...RELIEF].sort(), ['brick', 'brick2', 'plaster', 'plaster2', 'slate', 'stone', 'tiles']);
  const credits = readFileSync(new URL('../textures/README.md', import.meta.url), 'utf8');
  for (const key of RELIEF) assert.ok(credits.includes(SURFACES[key][0] + '_nor.jpg'), key);
});

test('packing keeps signed slope bytes intact in the right layer and unloaded layers flat', () => {
  const rg = new Uint8Array(12).fill(128);
  packNormals([0, 255, 201, 255, 140, 96, 252, 255], rg, 4);
  assert.deepEqual([...rg], [128,128,128,128,0,255,140,96,128,128,128,128]);
});
