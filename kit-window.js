// The kit window on the runner screen, like the gear window: every shirt, pair of shorts and cap drawn as a card to
// pick from. Touches the DOM only when called. openKit(card) → a promise of { shirt, shorts, cap }, or null when
// cancelled. kitSvg draws the outfit the runner screen's summary shows. The shoes are gear (gear-window.js).
import { KIT, kitName, COLLECTIONS, kitPrint } from './runner-card.js';

const $ = id => document.getElementById(id);
const hex = c => [1,3,5].map(i => parseInt(c.slice(i,i+2),16));
const shade = (c, k) => '#'+hex(c).map(x => Math.round(x*k).toString(16).padStart(2,'0')).join('');
const line = c => 'stroke="'+shade(c,0.62)+'" stroke-width="2.5" stroke-linejoin="round"';

function lettering(brand,c,shorts = false) {
  const print = kitPrint(brand,c);
  if (!print) return '';
  const where = shorts ? 'x="45" y="50" font-size="9"' : 'x="70" y="43" font-size="13"';
  return '<text '+where+' fill="'+print.ink+'" font-weight="900" text-anchor="middle">'+print.word+'</text>';
}

// A tee or singlet, front on, with a contrast collar and the bib.
export const shirtSvg = (c, bib = true, singlet = false, brand) => '<g><path d="M44,14 '+
  (singlet ? 'L32,17 Q44,43 34,52 L34,112 L106,112 L106,52 Q96,43 108,17 ' :
    'L28,20 L8,42 L22,56 L34,46 L34,112 L106,112 L106,46 L118,56 L132,42 L112,20 ')+
  'L96,14 Q70,30 44,14 Z" fill="'+c+'" '+line(c)+'/>'+
  '<path d="M48,15 Q70,28 92,15" fill="none" stroke="'+shade(c,0.75)+'" stroke-width="4" stroke-linecap="round"/>'+
  lettering(brand,c)+(bib ? '<rect x="52" y="54" width="36" height="26" rx="2" fill="#f6f5ea" stroke="#00000030"/><rect x="52" y="54" width="36" height="7" fill="#192933"/>' : '')+'</g>';
// Split running shorts with a waistband.
export const shortsSvg = (c,brand) => '<g><path d="M30,10 L110,10 L118,66 L84,72 L70,38 L56,72 L22,66 Z" fill="'+c+'" '+line(c)+'/>'+
  '<path d="M31,18 L109,18" stroke="'+shade(c,0.7)+'" stroke-width="5"/><path d="M23,58 L48,62 M117,58 L92,62" stroke="'+shade(c,0.75)+'" stroke-width="2"/>'+lettering(brand,c,true)+'</g>';
// A running cap from the side, or a bare head band for none.
export const capSvg = (c, on) => on
  ? '<g><path d="M22,64 Q22,22 66,20 Q104,22 106,60 Z" fill="'+c+'" '+line(c)+'/><path d="M100,58 Q126,58 136,66 L98,68 Z" fill="'+shade(c,0.8)+'" '+line(c)+'/>'+
    '<path d="M64,21 L64,60" stroke="'+shade(c,0.7)+'" stroke-width="2"/><circle cx="64" cy="20" r="4" fill="'+shade(c,0.7)+'"/></g>'
  : '<g><path d="M22,64 Q22,22 66,20 Q104,22 106,60 Z" fill="none" stroke="#ffffff40" stroke-width="2.5" stroke-dasharray="6 6"/></g>';

const svg = (w, h, body, label) => '<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+label+'">'+body+'</svg>';
function label(card) {
  const style = COLLECTIONS[card.brand];
  return style && style.shirt ? style.name+' '+style.line+' · ' : '';
}
// The whole outfit: cap over shirt over shorts, for the summary.
export const kitSvg = card => svg(140,250,'<g transform="translate(6,0) scale(0.92)">'+capSvg(card.shorts,card.cap)+'</g>'+
  '<g transform="translate(0,72)">'+shirtSvg(card.shirt,true,card.top==='singlet',card.brand)+'</g><g transform="translate(0,176)">'+shortsSvg(card.shorts,card.brand)+'</g>',
  label(card)+kitName(card.shirt)+(card.top==='singlet'?' singlet, ':' shirt, ')+kitName(card.shorts)+' shorts'+(card.cap ? ', cap' : ''));

export const kitText = card => label(card)+kitName(card.shirt)+(card.top==='singlet'?' singlet · ':' shirt · ')+kitName(card.shorts)+' shorts · '+(card.cap ? kitName(card.shorts)+' cap' : 'No cap');

export function openKit(start) {
  const dialog = $('kitWindow');
  let kit = { shirt:start.shirt, shorts:start.shorts, cap:start.cap };
  function card(pic, label, on, pick) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'gear-card'; b.setAttribute('aria-pressed',String(on));
    b.innerHTML = '<div class="pic">'+pic+'</div><strong></strong>'+(on ? '<em>Wearing</em>' : '');
    b.querySelector('strong').textContent = label; b.onclick = pick;
    return b;
  }
  function draw() {
    const fill = (id, list) => $(id).replaceChildren(...list);
    fill('kitShirts',KIT.map(c => card(svg(140,120,shirtSvg(c,false,start.top==='singlet',start.brand),kitName(c)+' shirt'),kitName(c),c === kit.shirt,() => { kit = { ...kit, shirt:c }; draw(); })));
    fill('kitShorts',KIT.map(c => card(svg(140,80,shortsSvg(c,start.brand),kitName(c)+' shorts'),kitName(c),c === kit.shorts,() => { kit = { ...kit, shorts:c }; draw(); })));
    fill('kitCaps',[true,false].map(on => card(svg(140,80,capSvg(kit.shorts,on),on ? 'Cap' : 'No cap'),on ? 'Cap, to match the shorts' : 'No cap',on === kit.cap,() => { kit = { ...kit, cap:on }; draw(); })));
    $('kitNow').textContent = kitText({ ...kit, top:start.top, brand:start.brand });
  }
  draw(); dialog.showModal(); dialog.scrollTop = 0;
  return new Promise(done => {
    const close = result => { dialog.close(); dialog.oncancel = null; done(result); };
    $('kitDone').onclick = () => close(kit);
    $('kitCancel').onclick = () => close(null);
    dialog.oncancel = e => { e.preventDefault(); close(null); };
  });
}
