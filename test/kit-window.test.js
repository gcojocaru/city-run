import test from 'node:test';
import assert from 'node:assert/strict';
import { KIT, KIT_NAMES, kitName, newCard } from '../runner-card.js';
import { kitSvg, kitText, shirtSvg, shortsSvg, capSvg } from '../kit-window.js';

test('every kit colour has its own name', () => {
  assert.equal(KIT_NAMES.length, KIT.length);
  assert.equal(new Set(KIT_NAMES).size, KIT_NAMES.length);
  assert.equal(kitName(KIT[4]), 'Navy'); assert.equal(kitName('#000000'), '');
});

test('the kit is drawn in its own colours, and named in the summary', () => {
  const card = { ...newCard(), shirt:KIT[2], shorts:KIT[4], cap:true };
  const pic = kitSvg(card);
  assert.ok(pic.startsWith('<svg') && pic.includes(KIT[2]) && pic.includes(KIT[4]));
  assert.match(pic, /aria-label="Royal shirt, Navy shorts, cap"/);
  assert.equal(kitText(card), 'Royal shirt · Navy shorts · Navy cap');
  assert.equal(kitText({ ...card, cap:false }), 'Royal shirt · Navy shorts · No cap');
  assert.ok(shirtSvg(KIT[0]).includes(KIT[0]) && shortsSvg(KIT[1]).includes(KIT[1]));
  assert.ok(!capSvg(KIT[1], false).includes(KIT[1]), 'no cap is drawn as an empty outline');
});

test('a singlet has its own silhouette in the kit summary and chooser', () => {
  const card = { ...newCard(), top:'singlet' };
  assert.match(kitText(card),/Flame singlet/);
  assert.ok(kitSvg(card).includes(shirtSvg(card.shirt,true,true)));
  assert.notEqual(shirtSvg(card.shirt,false,true),shirtSvg(card.shirt,false));
});
