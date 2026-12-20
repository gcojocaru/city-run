// Optional DOM controls. The host chooses how to display and store the value.
import { readCharacter,updateCharacter,BUILDS,HEIGHT,SHAPE_LIMITS,SKIN,HAIR,BEARDS,
  HAIR_STYLES,BODY_HAIR,TOPS,IRIS,FACE_PRESETS,FACE_GROUPS,COMPLEXIONS } from './character.js';

const styles = `
:host{display:block;min-width:0;color:var(--character-text,#242535);font:14px/1.4 system-ui,sans-serif;--accent:var(--character-accent,#5945c6);--line:#e3e4eb}
*{box-sizing:border-box}button,select,input{font:inherit;color:inherit;cursor:pointer;accent-color:var(--accent)}
button,select{border:1px solid var(--line);background:white;border-radius:9px;padding:9px 12px;font-weight:550}
button:hover,select:hover{border-color:var(--accent)}:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
button[aria-pressed=true]{color:var(--accent);background:#f1efff;border-color:var(--accent)}
nav{display:flex;gap:5px;border-bottom:1px solid var(--line);margin-bottom:23px}
nav button{flex:1;border:0;border-radius:0;padding:14px 0;color:#6b6c7e;border-bottom:3px solid transparent}
nav button[aria-pressed=true]{background:none}
h2{font-size:22px;letter-spacing:-.6px;margin:0 0 19px}
h3{font-size:14px;margin:20px 0 10px}
.choices{display:flex;gap:7px;flex-wrap:wrap}.choices button{flex:1;padding:9px 8px}
label{display:flex;align-items:center;justify-content:space-between;font-weight:550;gap:12px;margin:15px 0}
select{width:52%;min-width:100px}
.range{display:grid;grid-template-columns:1fr auto;gap:7px;margin:16px 0}
output{font-size:13px;color:var(--accent);font-variant-numeric:tabular-nums}
input[type=range]{grid-column:1/-1;margin:0;width:100%}
input[type=checkbox]{width:19px;height:19px}
input[type=color]{border:0;background:none;padding:0;width:42px;height:34px}
.swatches{display:flex;align-items:center;gap:11px;flex-wrap:wrap}
.swatches button{padding:0;border:1px solid #0002;width:32px;height:32px;border-radius:50%}
.swatches button[aria-pressed=true]{outline:2px solid var(--accent);outline-offset:3px}
section{padding-bottom:14px}
`;
const title = str=>str[0].toUpperCase()+str.slice(1);
const sections = { body:'Body',face:'Face',skin:'Skin',hair:'Hair',outfit:'Outfit' };

export function mountEditor(container,{ value = {},onChange,onSectionChange } = {}) {
  let current = readCharacter(value);
  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode:'open' });
  const sync = [];
  function add(parent,tag,text) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  }
  function button(parent,text,action) {
    const el = add(parent,'button',text);
    el.type = 'button';
    el.onclick = action;
    return el;
  }
  function refresh() {
    for (const update of sync) update();
  }
  function edit(patch) {
    current = updateCharacter(current,patch);
    refresh();
    onChange?.(readCharacter(current));
  }
  add(shadow,'style',styles);
  const nav = add(shadow,'nav');
  nav.setAttribute('aria-label','Character sections');
  const panels = {};
  function select(key) {
    for (const [id,{ tab,panel }] of Object.entries(panels)) {
      panel.hidden = id!==key;
      tab.setAttribute('aria-pressed',id===key);
    }
  }
  for (const [key,name] of Object.entries(sections)) {
    const tab = button(nav,name,()=>{ select(key); onSectionChange?.(key); });
    const panel = add(shadow,'section');
    add(panel,'h2',key==='body' ? 'Body proportions' : key==='hair' ? 'Hair & grooming' : name);
    panels[key] = { tab,panel };
  }
  function choices(panel,label,values,active,apply,swatch = false) {
    add(panel,'h3',label);
    const group = add(panel,'div');
    group.className = swatch ? 'swatches' : 'choices';
    group.setAttribute('role','group');
    group.setAttribute('aria-label',label);
    for (const v of values) {
      const el = button(group,swatch ? '' : title(v),()=>edit(apply(v)));
      if (swatch) {
        el.style.backgroundColor = v;
        el.setAttribute('aria-label',label+' '+v);
      }
      sync.push(()=>el.setAttribute('aria-pressed',active(current,v)));
    }
    return group;
  }
  function field(panel,label,key,values) {
    const row = add(panel,'label',label);
    const el = add(row,values ? 'select' : 'input');
    el.setAttribute('aria-label',label);
    if (values) for (const v of values) add(el,'option',title(v)).value = v;
    else el.type = 'checkbox';
    el.onchange = ()=>edit({ [key]:values ? el.value : el.checked });
    sync.push(()=>{ el[values ? 'value' : 'checked'] = current[key]; });
  }
  function palette(panel,label,key,colours) {
    const group = choices(panel,label,colours,(c,v)=>c[key]===v,v=>({ [key]:v }),true);
    const input = add(group,'input');
    input.type = 'color';
    input.setAttribute('aria-label','Custom '+label.toLowerCase());
    input.onchange = ()=>edit({ [key]:input.value });
    sync.push(()=>{ input.value = current[key]==='match' ? current.hair : current[key]; });
  }
  function slider(panel,label,key,min,max,parent) {
    const row = add(panel,'label',label);
    row.className = 'range';
    const output = add(row,'output');
    const el = add(row,'input');
    el.type = 'range';
    el.setAttribute('aria-label',label);
    el.min = min;
    el.max = max;
    el.oninput = ()=>edit(parent ? { [parent]:{ [key]:+el.value } } : { [key]:+el.value });
    sync.push(()=>{
      const v = parent ? current[parent][key] : current[key];
      el.value = v;
      output.value = key==='height' ? v+' cm' : String(v);
    });
  }
  const { body,face,skin,hair,outfit } = Object.fromEntries(Object.entries(panels).map(([k,v])=>[k,v.panel]));
  choices(body,'Build',BUILDS,(c,v)=>c.build===v,build=>({ build }));
  slider(body,'Height','height',...HEIGHT);
  for (const [key,max] of Object.entries(SHAPE_LIMITS)) slider(body,title(key),key,-max,max,'shape');
  choices(face,'Preset',Object.keys(FACE_PRESETS),(c,v)=>c.face.preset===v,preset=>({ face:{ preset } }));
  field(face,'Eye colour','iris',Object.keys(IRIS));
  for (const [group,fields] of Object.entries(FACE_GROUPS)) {
    add(face,'h3',group==='features' ? 'Nose & lips' : title(group));
    for (const [key,label] of Object.entries(fields)) slider(face,label,key,-100,100,'face');
  }
  palette(skin,'Skin tone','skin',SKIN);
  choices(skin,'Complexion',Object.keys(COMPLEXIONS),
    (c,v)=>Object.entries(COMPLEXIONS[v]).every(([key,n])=>c.complexion[key]===n),
    v=>({ complexion:COMPLEXIONS[v] }));
  for (const key of Object.keys(COMPLEXIONS.natural)) slider(skin,title(key),key,0,100,'complexion');
  field(hair,'Hairstyle','hairStyle',HAIR_STYLES);
  palette(hair,'Hair colour','hair',HAIR);
  field(hair,'Facial hair','beard',BEARDS);
  palette(hair,'Beard colour','beardColour',HAIR);
  const match = button(hair,'Match hair colour',()=>edit({ beardColour:'match' }));
  sync.push(()=>match.setAttribute('aria-pressed',current.beardColour==='match'));
  field(hair,'Body hair','bodyHair',BODY_HAIR);
  field(outfit,'Top','top',TOPS);
  const fabric = ['#faf6ee','#242739','#485f86','#653fa4','#af3936','#dfa239','#297456'];
  for (const key of ['shirt','shorts','shoes']) palette(outfit,title(key),key,fabric);
  field(outfit,'Cap','cap');
  field(outfit,'Sunglasses','shades');
  select('body');
  refresh();
  container.append(host);
  return {
    get value() { return readCharacter(current); },
    setValue(next) { current = readCharacter(next); refresh(); },
    dispose() { host.remove(); }
  };
}
