import { lipLine } from './runner-face.js';
import { seeded } from './seeded.js';

export function paintLips(ctx,detailed) {
  // Layer the vermilion over the runner's own complexion, tapering
  // the pigment through the soft border on both lips.
  const lip = ctx.createLinearGradient(0,53,0,70);
  lip.addColorStop(0,'#973c3514'); lip.addColorStop(0.36,'#702c2926');
  lip.addColorStop(0.68,'#aa494416'); lip.addColorStop(1,'#a8494305');
  for (let j=0;j<6;j++) {
    const scale = 0.86+0.055*j;
    ctx.beginPath();
    for (const side of [-1,1]) for (let i=-25;i<=25;i++) {
      const x = side*i;
      const height = side<0 ? 5.4+1.9*Math.exp(-(((Math.abs(x)-6)/4.8)**2)) : 7.9;
      ctx.lineTo(x,-lipLine(x)+side*height*scale*(1-(x/25)**2)**1.32);
    }
    ctx.fillStyle = lip; ctx.fill();
  }
  // Paint a tapered contact shadow along the same curve as the lip edges.
  ctx.beginPath();
  for (const side of [-1,1]) for (let i=-25;i<=25;i++) {
    const x = side*i;
    ctx.lineTo(x,-lipLine(x)+side*0.69*(1-(x/25)**2));
  }
  ctx.fillStyle = '#290f10a8'; ctx.fill();
  if (detailed) {
    // Fine vertical creases follow the curved vermilion border.
    const random = seeded(817);
    for (let j=0;j<88;j++) {
      const x = 40*random()-20, fullness = 1-(x/22)**2;
      const y = -lipLine(x), dy = (j%2 ? 6 : -5)*fullness;
      ctx.beginPath(); ctx.moveTo(x,y+0.18*dy);
      ctx.quadraticCurveTo(x+0.3,y+0.46*dy,x*1.06,y+(0.5+0.48*random())*dy);
      ctx.lineWidth = 0.08+0.21*random();
      ctx.strokeStyle = j%3 ? '#4d1a1925' : '#ffd3b923'; ctx.stroke();
    }
  }
}

// Build the inside of the mouth from the two open edges of the face.
// Every row specifies the fraction from lower to upper lip, setback
// in mm, and linear RGB. The warmer lower surface recedes into shadow.
const lining = [
  [0,0,0.118,0.031,0.027],
  [0.09,2,0.077,0.013,0.016],
  [0.21,7,0.061,0.011,0.013],
  [0.4,12,0.026,0.004,0.005],
  [0.64,15,0.009,0.002,0.003],
  [0.9,11,0.018,0.003,0.004],
  [0.96,3,0.05,0.009,0.01],
  [1,0,0.096,0.018,0.015]
];

export function mouthInterior({lower,upper,columns},delta) {
  const colours = [], indices = [], teeth = [];
  const centre = (columns-1)/2;
  function quad(j,stride) {
    indices.push(j-stride,j,j+1-stride,j,j+1,j+1-stride);
  }
  function edge(source,i,t,d) {
    const bottom = source[3*(lower+i)+d], top = source[3*(upper+i)+d];
    return (1-t)*bottom+t*top;
  }
  for (const [row,[t,,r,g,b]] of lining.entries()) {
    for (let i=0;i<columns;i++) {
      const shade = 1-0.86*((i-centre)/centre)**2;
      colours.push(r*shade,g*shade,b*shade);
      if (row && i<columns-1) quad(row*columns+i,columns);
    }
  }

  // Rounded incisor edges and narrower teeth at the sides of the arch.
  // The upper teeth stay fixed as the moving lips reveal them.
  const bounds = [-20,-14.3,-8.3,0,8.3,14.3,20];
  for (let tooth=1;tooth<bounds.length;tooth++) {
    const left = bounds[tooth-1], right = bounds[tooth];
    for (let row=0;row<3;row++) for (let i=0;i<=6;i++) {
      const s = i/3-1, x = (left+right)/2+s*(right-left)/2;
      const side = Math.abs(x)/20;
      const y = -0.29+2.1*side**2+0.32*s**6+row*1.85;
      const z = 5.5+0.028*x*x+0.45*s**4;
      const light = (1-0.88*side**2)*(1-0.26*s**6)*[0.12,0.16,0.05][row];
      if (row && i<6) quad(colours.length/3,7);
      teeth.push(x,y,z);
      colours.push(light,0.79*light,0.63*light);
    }
  }

  // Refit only on face edits. The same relative offsets as the face
  // drive the lip boundaries on every frame, including with facial hair.
  function fit(source,out) {
    let j = 0;
    for (const [t,depth] of lining) for (let i=0;i<columns;i++) {
      const inset = depth*Math.sin(Math.min(1,Math.min(i,columns-1-i)/4)*Math.PI/2);
      out[j++] = edge(source,i,t,0);
      out[j++] = edge(source,i,t,1);
      out[j++] = edge(source,i,t,2)+inset/1000;
    }
    const width = (edge(source,columns-1,0.5,0)-edge(source,0,0.5,0))/48;
    for (let k=0;k<teeth.length;k+=3) {
      out[j++] = edge(source,centre,0.5,0)+teeth[k]*width;
      out[j++] = edge(source,centre,0.5,1)+teeth[k+1]/1000;
      out[j++] = edge(source,centre,0.5,2)+teeth[k+2]/1000;
    }
  }
  // Each action follows the very same lip edges. The upper teeth
  // stay anchored to the maxilla, so their displacements remain zero.
  function track(offsets) {
    const motion = new Array(colours.length).fill(0);
    let j = 0;
    for (const [t] of lining) for (let i=0;i<columns;i++) {
      for (let d=0;d<3;d++) motion[j++] = edge(offsets,i,t,d);
    }
    return motion;
  }
  return { colours,indices,motion:track(delta),track,fit };
}
