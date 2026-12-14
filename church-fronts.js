// Extra columns of the shared wall atlas. Draw the same paths for colour and
// material masks so only stained glass reflects the street.
export function churchCell(ctx, size, color, tower, upper, lit) {
  const ink = (paint, glass = false) => color ? paint : `rgb(255,${glass ? 255 : 0},${lit})`;
  const stone = '#d4c6ad', edge = '#a59986', dark = '#35363a', gold = '#d2ae66';
  const rect = (x,y,w,h,c) => { ctx.fillStyle = ink(c); ctx.fillRect(x,y,w,h); };
  const oval = (x,y,w,h,c,glazed = false) => {
    ctx.fillStyle = ink(c, glazed); ctx.beginPath(); ctx.ellipse(x,y,w,h,0,0,Math.PI*2); ctx.fill();
  };
  const line = (x,y,u,v,w,c) => {
    ctx.strokeStyle = ink(c); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(u,v); ctx.stroke();
  };
  function arch(x, y, w, h, pane) {
    for (const [i, c] of [edge, stone, '#685e54', dark, pane].entries()) {
      const r = w / 2 - i * 3, top = y + w / 4;
      ctx.fillStyle = ink(c, i === 4 && !tower);
      ctx.beginPath(); ctx.ellipse(x, top, r, r / 2, 0, Math.PI, 2 * Math.PI);
      ctx.lineTo(x + r, y + h - i * 2); ctx.lineTo(x - r, y + h - i * 2); ctx.closePath(); ctx.fill();
    }
    rect(x-w/2-4,y+h,w+8,4,edge); rect(x-w/2-6,y+h-3,w+12,4,stone);
  }
  ctx.save(); ctx.scale(size/256, size/256);
  rect(0,0,256,4,stone); rect(0,4,256,3,edge);
  if (tower) {
    for (const x of [15,241]) rect(x-5,0,10,256,stone);
    for (const x of [80,176]) {
      arch(x,17,82,104,'#252529');
      for (let y=42; y<112; y+=7) rect(x-28,y,56,2,'#756553');
    }
    rect(0,128,256,5,stone); rect(0,133,256,3,edge);
    if (upper) {
      for (const [r,c] of [[86,edge],[81,stone],[73,dark],[67,gold],[64,'#ede5d1']]) oval(128,193,r,r*0.62,c);
      for (let i=0; i<12; i++) {
        const a=i*Math.PI/6, x=Math.cos(a), y=Math.sin(a)*0.62;
        line(128+50*x,193+50*y,128+61*x,193+61*y,4,dark);
      }
      oval(128,193,6,4,gold);
    }
  } else if (upper) {
    // Entry surround. The lower part sits behind the actual door panel.
    for (const [r,c] of [[108,edge],[102,stone],[95,dark],[91,'#334764']]) oval(128,91,r,r*0.68,c);
    for (let i=0; i<12; i++) {
      const a=i*Math.PI/6;
      oval(128+59*Math.cos(a),91+40*Math.sin(a),22,15,stone);
      oval(128+59*Math.cos(a),91+40*Math.sin(a),17,11,i%2?'#476c83':'#864843',true);
    }
    oval(128,91,34,23,gold); oval(128,91,27,18,'#566e84',true);
    arch(128,169,110,84,'#573d31');
  } else {
    arch(128,34,154,147,'#35465a');
    for (const x of [107,149]) rect(x-3,54,6,119,stone);
    for (const y of [79,110,141]) rect(63,y,130,2,'#25252a');
    oval(128,55,18,9,stone); oval(128,55,12,6,'#9d6051',true);
    for (const x of [3,245]) rect(x,0,8,256,edge);
    rect(0,239,256,4,edge); rect(0,236,256,3,stone);
  }
  ctx.restore();
}

// A single portal on the best street-facing entrance, centred over a real
// door or the one inferred by planFronts. Keep narrow and low walls plain.
export function churchPortal(faces, style) {
  let best;
  for (const {wall, doors, score, shop} of faces) {
    if (shop || wall.courtyard || !wall.exterior || wall.fac.style !== style || wall.height < 5) continue;
    for (const u of doors) {
      const w = Math.min(6, wall.height * 0.62, 2 * Math.min(u, wall.length-u)-0.1);
      if (w >= 3 && (!best || score < best.score || score === best.score && w > best.w)) best = { wall, u, w, score };
    }
  }
  return best;
}

// Endpoints in the clock face, in atlas pixels from the pin. Noon points up.
export function clockHands(hour, out = new Float32Array(4)) {
  const h = hour * Math.PI / 6, m = hour * 2 * Math.PI;
  out[0] = 39 * Math.sin(h); out[1] = 39 * Math.cos(h);
  out[2] = 55 * Math.sin(m); out[3] = 55 * Math.cos(m);
  return out;
}
