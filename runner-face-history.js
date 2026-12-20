// Keep only settings from the Face panel. Undoing a face edit must leave
// the runner's profile, haircut, clothing and training settings alone.
function snapshot({ face,complexion,iris,beard,beardColour }) {
  return { face,complexion,iris,beard,beardColour };
}

// The editor passes immutable cards normalised by editCard. Their fields
// are in a stable order even when a preset supplies missing values.
const same = (a,b)=>JSON.stringify(a)===JSON.stringify(b);

export function faceHistory(card) {
  const original = snapshot(card);
  const entries = [original];
  let index = 0, gesture = null;
  return {
    original,
    get canUndo() { return index>0; },
    get canRedo() { return index<entries.length-1; },
    get changed() { return !same(original,entries[index]); },
    record(card,drag = null) {
      const next = snapshot(card);
      if (same(entries[index],next)) return;
      // Replace intermediate values from the same slider drag. Keep
      // redo available on a click that didn't change the value.
      if (drag && gesture===drag) index--;
      entries.length = index+1;
      gesture = null;
      if (same(entries[index],next)) return;
      entries.push(next);
      if (entries.length>51) entries.shift();
      index = entries.length-1;
      gesture = drag;
    },
    move(step) {
      if (step!==1 && step!==-1) return null;
      if (index+step<0 || index+step>=entries.length) return null;
      gesture = null;
      index += step;
      return entries[index];
    }
  };
}
