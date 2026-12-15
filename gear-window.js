// The gear window on the runner screen: every shoe drawn to scale from its lab-measured stack and drop, with its
// numbers as bars, and the watches and the chest strap drawn showing what they read. Touches the DOM only when called.
// openGear(gear) → a promise of the gear chosen, or null when cancelled. shoeSvg and watchSvg draw the pictures the
// runner screen's summary uses too.
import { SHOES, KINDS, WATCHES, readGear, wearShoes, newPair, shoeKm, condition, shoeStats, hudText } from './gear.js';

const $ = id => document.getElementById(id);
const hex = c => [1,3,5].map(i => parseInt(c.slice(i,i+2),16));
const mix = (a, b, k) => '#'+hex(a).map((x,i) => Math.round(x+(hex(b)[i]-x)*k).toString(16).padStart(2,'0')).join('');

// A shoe from the side, toe to the right, its midsole as tall as the lab measured it (1 mm = 1.1 px) with the drop
// from heel to forefoot; the plate shows in super trainers and super shoes. `wear` 0–1 dusts the upper and yellows
// the foam as the 3D runner's shoes do.
export function shoeSvg(id, wear = 0) {
  const s = SHOES[id], g = 128, H = s.heel*1.1, F = (s.heel-s.drop)*1.1, ht = g-H, ft = g-F;
  const upper = mix(s.colour,'#8a8172',0.45*wear), foam = mix('#f4f2e9','#c9bd9c',0.7*wear), dark = mix(s.colour,'#000000',0.35);
  const plate = s.kind === 'daily' ? '' : '<path d="M44,'+(g-H*0.42)+' L236,'+(g-F*0.5)+' Q262,'+(g-F*0.5)+' 280,'+(g-F*0.5-9)+
    '" fill="none" stroke="'+(s.kind === 'super' ? '#20262a' : '#6b7479')+'" stroke-width="2.4" stroke-linecap="round"/>';
  return '<svg viewBox="0 0 300 140" role="img" aria-label="'+s.name+'">'+
    '<ellipse cx="152" cy="'+(g+3)+'" rx="132" ry="5" fill="#00000040"/>'+
    '<path d="M28,'+ht+' Q12,'+(ht-30)+' 34,'+(ht-58)+' Q60,'+(ht-49)+' 86,'+(ht-47)+' Q108,'+(ht-60)+' 126,'+(ht-74)+' L140,'+(ht-70)+
      ' Q198,'+(ft-46)+' 256,'+(ft-23)+' Q288,'+(ft-12)+' 290,'+(ft-5)+' Q276,'+ft+' 236,'+ft+' Z" fill="'+upper+'" stroke="'+dark+'" stroke-width="2"/>'+
    '<path d="M126,'+(ht-70)+' L140,'+(ht-66)+' M136,'+(ht-58)+' L152,'+(ht-56)+' M148,'+(ht-47)+' L166,'+(ht-46)+' M162,'+(ht-37)+' L180,'+(ft-38)+
      '" stroke="'+dark+'" stroke-width="3" stroke-linecap="round"/>'+
    '<path d="M60,'+(ht-8)+' Q130,'+(ht-34)+' 214,'+(ft-12)+'" fill="none" stroke="'+dark+'" stroke-width="5" stroke-linecap="round" opacity=".55"/>'+
    '<path d="M18,'+(g-6)+' Q18,'+ht+' 30,'+ht+' L236,'+ft+' Q276,'+ft+' 292,'+(ft-8)+' Q295,'+(g-17)+' 272,'+(g-11)+' L40,'+g+' Q18,'+g+' 18,'+(g-6)+
      ' Z" fill="'+foam+'" stroke="#00000030"/>'+plate+
    '<path d="M36,'+(g-1)+' L270,'+(g-11)+' Q284,'+(g-13)+' 290,'+(g-19)+'" fill="none" stroke="'+mix('#293641','#6d6a63',0.6*wear)+'" stroke-width="5" stroke-linecap="round"/>'+
    '</svg>';
}

// A watch face showing what that watch reads; with `strap` the heart rate is the strap's.
const SCREEN = {
  none:[],
  stopwatch:[['25:22',22,78]],
  gps:[['5.02',22,62,'km'],['4:51',14,80,'/km'],['25:22',13,96]],
  gpsHr:[['5.02',22,62,'km'],['4:51',14,80,'/km'],['♥ 152',13,96]]
};
export function watchSvg(id, strap = false) {
  if (id === 'none') return '<svg viewBox="0 0 140 140" role="img" aria-label="No watch"><rect x="50" y="6" width="40" height="128" rx="14" fill="#c99a78" opacity=".55"/>'+
    '<circle cx="70" cy="70" r="34" fill="none" stroke="#ffffff55" stroke-width="2" stroke-dasharray="5 6"/></svg>';
  const lines = SCREEN[id].map(([t,size,y,unit]) => '<text x="70" y="'+y+'" font-size="'+size+'" text-anchor="middle" font-weight="700" fill="'+
    (t[0] === '♥' ? (strap ? '#ff5d6c' : '#ff9aa4') : '#eaf6f0')+'">'+t+(unit ? '<tspan font-size="10" fill="#9fb3b0"> '+unit+'</tspan>' : '')+'</text>').join('');
  const button = id === 'stopwatch' ? '<rect x="62" y="8" width="16" height="10" rx="3" fill="#9aa6ab"/><circle cx="70" cy="70" r="46" fill="#d7dde0"/>' :
    '<rect x="48" y="2" width="44" height="136" rx="15" fill="#2a3a40"/>';
  return '<svg viewBox="0 0 140 140" role="img" aria-label="'+WATCHES[id].name+'">'+button+
    '<circle cx="70" cy="70" r="'+(id === 'stopwatch' ? 40 : 44)+'" fill="#0b1316" stroke="'+(id === 'gpsHr' ? '#d1fb56' : '#5d6d72')+'" stroke-width="4"/>'+lines+'</svg>';
}
const strapSvg = on => '<svg viewBox="0 0 220 90" role="img" aria-label="'+(on ? 'Chest strap' : 'No strap')+'">'+
  (on ? '<path d="M6,52 Q110,22 214,52" fill="none" stroke="#2a3a40" stroke-width="14" stroke-linecap="round"/><rect x="80" y="26" width="60" height="30" rx="12" fill="#0b1316" stroke="#d1fb56" stroke-width="3"/>'+
    '<text x="110" y="48" font-size="16" text-anchor="middle" fill="#ff5d6c">♥</text>' :
    '<path d="M6,52 Q110,22 214,52" fill="none" stroke="#ffffff55" stroke-width="2" stroke-dasharray="5 6"/>')+'</svg>';

const card = (html, pressed, onclick) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'gear-card'; b.innerHTML = html; b.setAttribute('aria-pressed',String(pressed)); b.onclick = onclick;
  return b;
};
const text = t => { const d = document.createElement('div'); d.textContent = t; return d.innerHTML; };
const wearLine = (gear, id) => {
  if (!(id in gear.pairs)) return '<span class="muted">A new pair</span>';
  const k = gear.pairs[id], left = condition(id,k);
  return '<span class="muted">Your pair: '+Math.round(k)+' of '+SHOES[id].life+' km · '+Math.round(100*left)+'% left</span>'+
    '<div class="wearbar"><span style="width:'+100*left+'%'+(left < 0.15 ? ';background:#ff9b50' : '')+'"></span></div>';
};

export function openGear(start) {
  const dialog = $('gearWindow');
  let gear = readGear(start);
  function draw() {
    const shoes = $('gearShoes'); shoes.replaceChildren();
    for (const kind of Object.keys(KINDS)) {
      const h = document.createElement('h3'); h.textContent = KINDS[kind]+'s'; shoes.append(h);
      const grid = document.createElement('div'); grid.className = 'gear-grid'; shoes.append(grid);
      for (const [id, s] of Object.entries(SHOES)) if (s.kind === kind) {
        const on = id === gear.shoes, wear = id in gear.pairs ? 1-condition(id,gear.pairs[id]) : 0;
        const bars = shoeStats(id,gear.pairs[id] ?? 0).map(t => '<div class="stat"><span>'+t.label+'</span><i><b style="width:'+100*t.share+'%"></b></i><span>'+t.text+'</span></div>').join('');
        grid.append(card('<div class="pic">'+shoeSvg(id,wear)+'</div><strong>'+text(s.name)+'</strong>'+(on ? '<em>On your feet</em>' : '')+
          '<div class="stats">'+bars+'</div>'+wearLine(gear,id),on,() => { gear = wearShoes(gear,id); draw(); }));
      }
    }
    const k = shoeKm(gear);
    $('gearPair').textContent = SHOES[gear.shoes].name+': '+Math.round(k)+' km on this pair.';
    $('gearNewPair').disabled = k === 0;
    const watches = $('gearWatches'); watches.replaceChildren();
    for (const [id, w] of Object.entries(WATCHES)) watches.append(card('<div class="pic">'+watchSvg(id,gear.strap)+'</div><strong>'+w.name+'</strong>',
      id === gear.watch,() => { gear = { ...gear, watch:id }; draw(); }));
    const straps = $('gearStraps'); straps.replaceChildren();
    for (const on of [true,false]) straps.append(card('<div class="pic">'+strapSvg(on)+'</div><strong>'+(on ? 'Chest strap' : 'No strap')+'</strong>'+
      '<span class="muted">'+(on ? 'Reads your heart as it is. Needs a GPS watch.' : 'Heart rate only from a wrist watch.')+'</span>',
      on === gear.strap,() => { gear = { ...gear, strap:on }; draw(); }));
    $('gearHud').textContent = hudText(gear);
  }
  $('gearNewPair').onclick = () => { gear = newPair(gear); draw(); };
  draw(); dialog.showModal(); dialog.scrollTop = 0;
  return new Promise(done => {
    const close = result => { dialog.close(); dialog.oncancel = null; done(result); };
    $('gearDone').onclick = () => close(gear);
    $('gearCancel').onclick = () => close(null);
    dialog.oncancel = e => { e.preventDefault(); close(null); };
  });
}
