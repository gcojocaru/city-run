import test from 'node:test';
import assert from 'node:assert/strict';
import { markSvg } from '../kit-art.js';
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

test('each branded kit keeps its own logo and contrasting ink after a colour change', () => {
  const marks = new Set();
  for (const brand of ['nike','adidas','asics','nb']) {
    const card = { ...newCard(), brand, shirt:KIT[3], shorts:KIT[4], cap:true };
    const svg = kitSvg(card);
    const chest = markSvg(brand,'#102038',55,43,16);
    assert.ok(chest && svg.includes(chest));
    marks.add(chest);
    assert.ok(svg.includes(markSvg(brand,'#fff',44,51,15)));
    assert.ok(svg.includes(markSvg(brand,'#fff',87,47,20)));
    assert.ok(!capSvg(card.shorts,false,brand).includes('evenodd'));
    assert.ok(shirtSvg(card.shirt,false,true,brand).includes(chest));
  }
  assert.equal(marks.size,4);
  assert.match(kitText({ ...newCard(),brand:'nb',shirt:KIT[3] }),/^New Balance Impact Run · Chalk shirt · Navy shorts/);
  assert.doesNotMatch(kitSvg(newCard()),/evenodd|<text/);
});
