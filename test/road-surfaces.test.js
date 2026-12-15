import test from 'node:test';
import assert from 'node:assert/strict';
import { ASPHALT, mappedSurface } from '../road-surfaces.js';

test('surface tags resolve to supported profiles, with paved handling as the default', () => {
  for (const tag of [undefined, '', 'unpaved', 'paving_stones', 'asphalt']) assert.equal(mappedSurface(tag), ASPHALT);
  for (const tag of ['fine_gravel', 'pebblestone']) assert.equal(mappedSurface(tag), mappedSurface('gravel'));
  for (const tag of ['cobblestone', 'unhewn_cobblestone', 'cobblestone:flattened']) assert.equal(mappedSurface(tag), mappedSurface('sett'));
});
