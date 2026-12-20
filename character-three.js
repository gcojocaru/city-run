// The host owns the scene, rendering and clock. The stable outer group
// preserves the host transform and any siblings of our private model.
import { Group } from 'three';
import { readCharacter, updateCharacter } from './character.js';
import { buildModel } from './character-model.js';
import { motionFrame, advanceMotion } from './cadence.js';

export function createCharacter(initial = {},{ detail = true, shadows = false } = {}) {
  const root = new Group();
  root.name = 'character';
  let value = readCharacter(initial), frame = motionFrame();
  const anchors = {};
  function applyFrame(target) {
    target.pose(frame.phase,frame.speed,frame.fatigue,frame.seconds,frame.moisture,frame.smile,frame.focus);
  }
  function build(next) {
    const model = buildModel(false,{ ...next,scale:next.height/176,wear:0 },{
      weave:detail,skinDetail:detail,groundShadow:shadows,footShadows:shadows
    });
    applyFrame(model);
    // Reparent host props before releasing the old skeleton. The stable
    // groups carry local offsets through changes to build and proportions.
    for (const [key,joint] of Object.entries(model.joints)) {
      anchors[key] ??= new Group();
      joint.add(anchors[key]);
    }
    root.add(model.root);
    return model;
  }
  let model = build(value);
  Object.freeze(anchors);
  function checkOpen() {
    if (!model) throw new Error('Character has been disposed');
  }
  function pose(input) {
    checkOpen();
    frame = motionFrame(input);
    applyFrame(model);
  }
  function advance(delta,options) {
    checkOpen();
    frame = advanceMotion(frame,delta,options);
    applyFrame(model);
  }
  function setAppearance(input) {
    checkOpen();
    const next = readCharacter(input);
    const changed = Object.keys(next).filter(key=>typeof next[key]==='object'
      ? Object.keys(next[key]).some(k=>next[key][k]!==value[key][k])
      : next[key]!==value[key]);
    if (!changed.length) return;
    if (changed.every(key=>['face','complexion','height'].includes(key))) {
      if (changed.includes('face')) model.setFace(next.face);
      if (changed.includes('complexion')) model.setComplexion(next.complexion);
      model.root.scale.setScalar(next.height/176);
      applyFrame(model);
    } else {
      const previous = model;
      model = build(next);
      previous.root.removeFromParent();
      previous.dispose();
    }
    value = next;
  }
  function dispose() {
    if (!model) return;
    for (const anchor of Object.values(anchors)) anchor.removeFromParent();
    root.removeFromParent();
    model.root.removeFromParent();
    model.dispose();
    model = null;
  }
  return { root,anchors,pose,advance,setAppearance,update:patch=>setAppearance(updateCharacter(value,patch)),
    get motion() { return { ...frame }; },
    get value() { return readCharacter(value); },dispose };
}
