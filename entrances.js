// A door is centred at u metres along a frontage. Heights here are relative to the building
// datum. Sample both jambs and the front of the landing on the actual raised pavement.
export function entranceParts(wall, doors, u, pavement, roadAt, tone) {
  const { a, dx: ux, dz: uz, nx, nz, ground } = wall, boxes = [];
  const at = (along, out) => [a[0] + ux * (u + along) + nx * out, a[1] + uz * (u + along) + nz * out];
  const box = (kind, along, y, w, h, d, out = 0) => {
    const [x, z] = at(along, out + d / 2);
    boxes.push({ kind, x, z, y, w, h, d, ux, uz, nx, nz, tone });
  };
  let width = Math.min(1.64, 2 * Math.min(u, wall.length - u) - 0.04);
  for (const v of doors) if (v !== u) width = Math.min(width, Math.abs(v - u) - 0.02);
  const level = (s, d) => pavement(...at(s, d)) - ground;
  const jamb = Math.max(level(-0.55, 0.08), level(0.55, 0.08));
  const room = jamb < -0.04 || tone % 2 ? [0, -width / 2, width / 2].map(s => {
    const { ae, de, drv } = roadAt(...at(s, 0));
    return Math.min(ae, de - (drv?.r.walk ? 1.2 : 0.15));
  }) : [0];
  const reach = Math.min(...room);
  // Keep level doors flush. On steep sites move the threshold toward the street if a full
  // flight would occupy the footpath. The landing and each lower tread run into the slope.
  const maxSteps = Math.max(0, Math.min(5, 1 + Math.floor((reach - 0.52) / 0.29)));
  const count = Math.max(0, Math.min(maxSteps, Math.ceil((0.03 - jamb) / 0.18)));
  let bottom = jamb + 0.012;
  if (jamb < -0.04 && count > 0) {
    const end = 0.49 + (count - 1) * 0.29;
    const toe = Math.max(level(-width / 2, end), level(width / 2, end));
    const rise = Math.min(0.18, (0.03 - toe) / count);
    if (rise > 0.05 && toe + rise * count >= jamb) {
      bottom = toe + count * rise;
      for (let i = 0; i < count; i++) {
        const out = i ? 0.49 + (i - 1) * 0.29 : 0;
        const d = i ? 0.29 : 0.49, y = bottom - i * rise;
        const foot = Math.min(...[-width / 2, 0, width / 2].flatMap(s => [level(s, out), level(s, out + d)])) - 0.08;
        if (foot + 0.04 < y) {
          box('step', 0, foot, width - 0.04, y - foot - 0.04, d, out);
          box('nosing', 0, y - 0.04, width, 0.04, d + 0.024, out);
        }
      }
    }
  }
  const top = Math.min(wall.height - 0.04, bottom + 2.27);
  if (top - bottom < 1.8) return { top, bottom: top - 1.8, boxes: [] };
  if (width >= 1.34) {
    for (const side of [-1, 1]) box('jamb', side * 0.60, bottom, 0.1, top - bottom, 0.12);
    if (top + 0.22 < wall.height) {
      box('lintel', 0, top, Math.min(width, 1.4), 0.14, 0.17);
      box('hood', 0, top + 0.14, width, 0.075, tone % 2 && reach > 0.7 ? 0.68 : 0.23);
    }
  }
  return { bottom, top, boxes };
}

// Return the complete ground-floor window bays displaced by a door, including the casing.
// The atlas can then fill those bays with a window-free sample of the same wall.
export function doorBays(length, bay, window, doors, halfWidth = 0.7) {
  const n = Math.round(length / bay), spans = [];
  if (!n || !window) return spans;
  const step = length / n;
  for (let i = 0; i < n; i++) {
    const start = i * step, left = start + step * window[0] / bay, right = left + step * window[2] / bay;
    if (doors.some(u => u + halfWidth > left && u - halfWidth < right)) spans.push([start, start + step]);
  }
  return spans;
}

// Thick projecting reveals make the glazing sit back behind the frame.
// Use the facade tiles' existing near-detail instances and metal colours.
export function displayFrames(wall, bays, doors, height, tone) {
  const { a, dx:ux, dz:uz, nx, nz } = wall, boxes = [];
  const trim = (kind, u, y, w, h, d) => {
    const x = a[0]+ux*u+nx*d/2, z = a[1]+uz*u+nz*d/2;
    boxes.push({ kind, x,z,y,w,h,d,ux,uz,nx,nz,tone });
  };
  const top = height - 0.26;
  for (const [lo,hi] of bays) {
    const mid = (lo+hi)/2, w = hi-lo;
    trim('sill',mid,0.09,w,0.18,0.23);
    for (const u of [lo+0.042,hi-0.042]) trim('mullion',u,0.27,0.084,top-0.27,0.17);
    trim('mullion',mid,top-(top-0.25)*0.23,w,0.055,0.12);
  }
  for (const u of doors) {
    for (const side of [-1,1]) trim('mullion',u+side*0.525,0.02,0.09,top-0.02,0.27);
    trim('mullion',u,Math.min(2.3,top)-0.08,1.1,0.08,0.27);
  }
  return { boxes, rails: [] };
}
