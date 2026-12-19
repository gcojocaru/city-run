import * as THREE from 'three';

// Millimetres from eye level. Each station gives distance along the wrap,
// the brow line and the cut below it, from the nose to the hinge.
const profile = [
  [0,16,2],[4,16.2,0.8],[8,16.9,-5],[13,18.5,-16],[18,20,-21],
  [28,22,-23],[44,23,-22],[61,22,-19],[74,20,-16],[84,18,-12],
  [92,16,-5],[99,15,5],[104,14,11]
];
function shield(arc,y) {
  const a = arc/84;
  // The shallow vertical bow gives a second axis of curvature.
  const radius = 84-0.006*y*y+0.04*y;
  return new THREE.Vector3(radius*Math.sin(a),y,-35-radius*Math.cos(a));
}

function geometry(points,indices,normals) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.scale(0.001,0.001,0.001);
  g.setIndex(indices);
  if (normals) g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  else g.computeVertexNormals();
  return g;
}

// A reflected sky and ground approximation in world space. The horizon
// moves across the shield as the head turns. Keep the scene's lights,
// material highlights, fog and tone mapping on top of the coating.
function mirror() {
  const material = new THREE.MeshStandardMaterial({ side:THREE.DoubleSide,roughness:0.19,metalness:0.26 });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>',`
      vec3 lensView = isOrthographic ? vec3(0.0,0.0,1.0) : normalize(vViewPosition);
      vec3 ray = inverseTransformDirection(reflect(-lensView,normal),viewMatrix);
      float angle = 1.0 - abs(dot(lensView,normal));
      float horizon = ray.y + 0.008 * sin(7.0*ray.x + 4.0*ray.z);
      vec3 sky = mix(vec3(0.013,0.24,0.52),vec3(0.03,0.043,0.22),smoothstep(0.0,0.46,horizon));
      vec3 ground = mix(vec3(0.011,0.018,0.058),vec3(0.034,0.095,0.19),smoothstep(0.07,0.39,-horizon));
      vec3 glass = mix(ground,sky,smoothstep(-0.055,0.08,horizon));
      glass += vec3(0.028,0.23,0.19) * exp(-70.0*abs(horizon-0.078));
      glass = mix(glass,glass.bgr,0.52*smoothstep(0.18,0.94,angle));
      diffuseColor.rgb *= gl_FrontFacing ? glass : vec3(0.012,0.017,0.024);
      #include <lights_physical_fragment>
    `);
  };
  return material;
}

export function sunglasses(head,mesh,detailed) {
  const lens = [], normals = [], faces = [], frame = [], triangles = [], colours = [];
  const black = new THREE.Color('#20232b'), edge = new THREE.Color('#313846');
  const rubber = new THREE.Color('#12151d'), accent = new THREE.Color('#9afdce');
  // Sweep a rounded rectangle along each rail. Flatten the section at
  // the ends and close it, so the ear hooks also read from behind.
  function rail(path,width,height,colour,bridge = false) {
    const count = detailed ? 12 : 8, axis = new THREE.Vector3(0,bridge ? 0 : 1,bridge ? 1 : 0);
    const round = t=>Math.sign(t)*Math.abs(t)**0.62;
    for (let i=0;i<path.length;i++) {
      const tangent = path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(i-1,0)]).normalize();
      const across = axis.clone().cross(tangent).normalize(), up = tangent.cross(across);
      const start = frame.length/3;
      for (let j=0;j<count;j++) {
        const a = 2*Math.PI*j/count;
        const p = path[i].clone().addScaledVector(across,width[i]*round(Math.cos(a)))
          .addScaledVector(up,height[i]*round(Math.sin(a)));
        frame.push(p.x,p.y,p.z);
        colours.push(colour.r,colour.g,colour.b);
        const k = start+j, next = start+(j+1)%count;
        if (i) triangles.push(k-count,next-count,k,k,next-count,next);
        if (j>0 && j<count-1) {
          if (!i) triangles.push(start,next,k);
          if (i===path.length-1) triangles.push(start,k,next);
        }
      }
    }
  }
  const curve = new THREE.CatmullRomCurve3(profile.map(p=>new THREE.Vector3(...p)));
  const steps = (profile.length-1)*(detailed ? 4 : 2), rows = detailed ? 14 : 6;
  const brow = [], rim = [], bridge = [];
  for (let i=-steps;i<=steps;i++) {
    const {x,y:top,z:bottom} = curve.getPoint(Math.abs(i)/steps);
    const arc = Math.sign(i)*x;
    brow.push(shield(arc,top));
    rim.push(shield(arc,bottom));
    if (x<=15) bridge.push(shield(arc,bottom));
    for (let j=0;j<=rows;j++) {
      const p = shield(arc,THREE.MathUtils.lerp(bottom,top,j/rows));
      const k = lens.length/3;
      lens.push(p.x,p.y,p.z);
      // The cutout changes the spacing of the rows, but the reflection
      // follows the uncut surface. Differentiate the bow analytically.
      const normal = new THREE.Vector3(Math.sin(arc/84),0.012*p.y-0.04,-Math.cos(arc/84)).normalize();
      normals.push(normal.x,normal.y,normal.z);
      if (i>-steps && j) faces.push(k-rows-2,k-rows-1,k,k-rows-2,k,k-1);
    }
  }
  rail(brow,brow.map(()=>2.3),brow.map((_,i)=>2.35+1.6*(i/steps-1)**6),black);
  rail(rim,rim.map(()=>0.52),rim.map(()=>0.55),edge,true);
  rail(bridge,bridge.map(()=>2.15),bridge.map(()=>2.4),black,true);
  for (const side of [-1,1]) {
    const path = points=>points.map(([x,y,z])=>new THREE.Vector3(side*x,y,z));
    const hinge = brow.at(-1);
    rail(path([[75,15,-68],[hinge.x,14,hinge.z],[81,13,-51],[82,12,-41],[82,12,-25],
      [81,13,-12],[79,14,1],[78,12,12],[76,6,22],[74,3,25]]),
      [1,2.7,2.7,2.4,2,1.8,1.8,2,1.8,0.8],[1.7,4,5.3,4.4,3.4,2.8,2.9,3.1,3,1.2],black);
    if (detailed) {
      rail(path([[80.7,14,-59],[83.5,13,-50],[84.2,12,-42],[84,12,-30]]),
        [0.15,0.48,0.46,0.1],[0.3,1.25,1.08,0.12],accent);
    }
    rail(path([[5,0,-118],[8,-5,-115],[11,-12,-110],[13,-15,-106]]),
      [1.5,2.6,3,2],[2,3.4,3.2,2],rubber,true);
  }
  const g = geometry(frame,triangles);
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  mesh(head,g,new THREE.MeshStandardMaterial({ vertexColors:true,roughness:0.45 })).name = 'frame';
  mesh(head,geometry(lens,faces,normals),mirror()).name = 'shield';
}
