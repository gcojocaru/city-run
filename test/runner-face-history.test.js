import test from 'node:test';
import assert from 'node:assert/strict';
import { faceHistory } from '../runner-face-history.js';
import { editCard, newCard } from '../runner-card.js';

test('a slider drag is one edit, including when the user passes through the starting point', () => {
  const card = newCard(), edits = faceHistory(card), drag = Symbol();
  const adjust = jaw=>edits.record(editCard(null,{ ...card,face:{ jaw } }),drag);
  assert.equal(edits.canUndo,false);
  assert.equal(edits.changed,false);
  adjust(-40); adjust(-10); adjust(0);
  assert.equal(edits.canUndo,false);
  adjust(15); adjust(32);
  assert.equal(edits.changed,true);
  assert.deepEqual(edits.move(-1),edits.original);
  assert.equal(edits.move(-1),null);
  assert.equal(edits.changed,false);
  assert.equal(edits.move(1).face.jaw,32);
  assert.equal(edits.move(1),null);
});

test('face undo preserves unrelated edits and a new change replaces the redo branch', () => {
  const card = newCard(), edits = faceHistory(card);
  const shape = editCard(null,{ ...card, face:{ preset:'oval' } });
  const skin = editCard(null,{ ...shape, complexion:{ freckles:97 } });
  edits.record(shape);
  edits.record(skin);
  edits.record({ ...skin,iris:'green',beard:'trimmed',beardColour:'#281f20' });
  const result = { ...skin, name:'Max',height:192,hairStyle:'buzz', ...edits.move(-1) };
  assert.deepEqual(result,{ ...skin,name:'Max',height:192,hairStyle:'buzz' });
  edits.record(result);
  assert.equal(edits.canRedo,true);
  assert.equal(edits.move(-1).face.preset,'oval');
  edits.record({ ...shape,beard:'full' });
  assert.equal(edits.canRedo,false);
  assert.deepEqual(edits.move(-1).complexion,card.complexion);
  assert.equal(edits.move(-1).face.preset,'classic');
});

test('the comparison keeps the original face after the undo limit is reached', () => {
  const card = newCard(), edits = faceHistory(card);
  for (let i=1;i<=75;i++) edits.record(editCard(null,{ ...card,face:{ lips:i } }));
  for (let i=74;i>=25;i--) assert.equal(edits.move(-1).face.lips,i);
  assert.equal(edits.canUndo,false);
  assert.equal(edits.original.face.lips,0);
  assert.equal(edits.changed,true);
});
