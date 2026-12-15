import test from 'node:test';
import assert from 'node:assert/strict';
import { breathing, FOOT } from '../run-sound.js';
import { footing } from '../run-course.js';

test('breathing takes fewer steps a breath and grows louder as the effort rises', () => {
  const easy = breathing(0.4), steady = breathing(0.7), hard = breathing(0.95);
  assert.deepEqual([easy.steps, steady.steps, hard.steps], [6, 4, 3]);
  assert.ok(easy.level < steady.level && steady.level < hard.level && hard.level <= 1);
  assert.equal(breathing(NaN).steps, 6);
  assert.equal(breathing(2).level, 1);
});

test('the foot lands on what the world draws: sidewalks paved, unpaved paths dirt, grass soft', () => {
  assert.equal(footing(null), 'paved');
  assert.equal(footing({ drive: true, type: 'residential', t: { surface: 'gravel' } }), 'paved');
  assert.equal(footing({ drive: false, type: 'footway', t: {} }), 'paved');
  assert.equal(footing({ drive: false, type: 'path', t: {} }), 'dirt');
  assert.equal(footing({ drive: false, type: 'footway', t: { surface: 'fine_gravel' } }), 'dirt');
  assert.equal(footing({ drive: false, type: 'path', t: { surface: 'asphalt' } }), 'paved');
  assert.equal(footing({ drive: false, type: 'footway', t: { surface: 'grass' } }), 'grass');
  for (const kind of ['paved', 'dirt', 'grass', 'wet']) assert.ok(FOOT[kind]);
});
