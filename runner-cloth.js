// Fitted cloth in metres. Use the periodic response of a damped spring
// to the hip's 32 mm vertical motion. This gives the hem inertia while
// keeping a pose reproducible on replay, pause and changes of frame rate.
export function clothPose(phase,{ rate,stance,blend,pelvis },turn) {
  const angle = 4*Math.PI*(phase-stance/2);
  const ratio = 2*rate/6.2; // two footfalls per stride, 6.2 Hz hem response
  const stiffness = 1-ratio**2, drag = 2*0.48*ratio;
  const response = (stiffness*Math.cos(angle)+drag*Math.sin(angle))/(stiffness**2+drag**2);
  // Express displacement in units of the 12 mm fold shape and limit
  // travel to the slack available above the waistband.
  const recoil = Math.max(-1,Math.min(1,-blend*(32/12)*ratio**2*response));
  const twist = Math.max(-1,Math.min(1,(turn-pelvis)/0.30));
  return { twist,recoil };
}

function smooth(x,a,b) {
  const t = Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

// Each diagonal runs from the side of the rib cage down towards
// the opposite hip. Keep the printed bib panels and collar rigid.
export function shirtFolds(x,y,z) {
  const angle = Math.atan2(x,z), u = Math.sin(angle), v = Math.cos(angle);
  const side = smooth(Math.abs(x),0.12,0.164);
  const waist = 1-smooth(y,0.116,0.196);
  const flank = side*smooth(y,0.09,0.19)*(1-smooth(y,0.32,0.405));
  const loose = waist*smooth(y,0.056,0.096);
  const edge = 1-smooth(y,0.068,0.151);
  function diagonal(direction) {
    const pull = direction*u*v;
    const line = 105*(y-0.104)+direction*5*u+2.1*v;
    const pinch = Math.sin(line)-0.21*Math.cos(2*line);
    const rib = Math.sin(13*angle+direction*43*y+1.2*v);
    const depth = 0.0056*loose*(0.78+pull)*pinch+0.0048*flank*rib;
    const lift = 0.009*pull*waist+0.003*flank*direction*v;
    return [u*depth,lift,v*depth];
  }
  // Let the loose edge rise and fall as a band. The gather just above
  // it rolls in and out of the surface as the fabric shortens.
  const ripple = 0.0037*loose*Math.sin(113*y-3*u+1.3*v);
  const bounce = [u*ripple,0.012*edge*(0.86+0.14*v),v*ripple];
  return [diagonal(-1),diagonal(1),bounce];
}

// The trailing side of the sleeve folds into the armpit. Fade out at
// the shoulder cap and leave the reinforced cuff at its original width.
export function sleeveFolds(side,angle,height) {
  const u = Math.sin(angle), v = Math.cos(angle);
  const free = smooth(height,-0.133,-0.101)*(1-smooth(height,-0.06,0));
  const edge = 1-smooth(height,-0.115,-0.032);
  function bend(direction) {
    const compression = smooth(direction*v,-0.52,0.8);
    const line = 109*height+3*side*u+direction*1.4*v;
    const fold = free*(0.0008+0.0032*compression)*(Math.sin(line)+0.28*Math.sin(2*line));
    return [u*fold,0.008*edge*compression,v*fold];
  }
  return [bend(-1),bend(1)];
}

// The lower ribs widen sideways as the abdomen moves forward. Leave
// the fabric under both race bibs, the armholes and the belt pinned.
export function inhaleShape(x,y,z) {
  const side = smooth(Math.abs(x),0.116,0.152);
  const ribs = side*smooth(y,0.106,0.22)*(1-smooth(y,0.276,0.376));
  const front = smooth(-z,0.01,0.094);
  const belly = front*smooth(y,0.072,0.134)*(1-smooth(y,0.142,0.196));
  return [Math.sign(x)*0.006*ribs,0.002*ribs,-0.007*belly];
}
