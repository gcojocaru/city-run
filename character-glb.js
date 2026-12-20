// A portable static snapshot. Bake the articulated limbs and blend shapes
// into metres in the character's own space, independent of the host scene.
import { BufferGeometry, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, Vector3 } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createCharacter } from './character-three.js';

function snapshot(mesh,materials) {
  const original = mesh.geometry;
  const g = new BufferGeometry();
  g.setIndex(original.index);
  for (const { start,count,materialIndex } of original.groups) g.addGroup(start,count,materialIndex);
  const pos = original.attributes.position.clone(), point = new Vector3();
  for (let i=0;i<pos.count;i++) {
    mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
    pos.setXYZ(i,point.x,point.y,point.z);
  }
  g.setAttribute('position',pos);
  g.computeVertexNormals();
  // Collapsed triangles at contour tips still need unit normals in glTF.
  const normals = g.attributes.normal;
  for (let i=0;i<normals.count;i++) {
    if (!point.fromBufferAttribute(normals,i).lengthSq()) normals.setXYZ(i,0,1,0);
  }
  const sources = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const { uv,color } = original.attributes;
  if (uv && sources.some(m=>m.map?.colorSpace===SRGBColorSpace)) g.setAttribute('uv',uv);
  if (color && sources.some(m=>m.vertexColors)) {
    const tint = color.clone();
    // The renderer allows highlights above 1. glTF vertex colours do not.
    for (let i=0;i<tint.array.length;i++) tint.array[i] = Math.max(0,Math.min(1,tint.array[i]));
    g.setAttribute('color',tint);
  }
  const mapped = sources.map(source=>{
    if (!materials.has(source)) {
      const material = source.isMeshLambertMaterial
        ? new MeshStandardMaterial({ color:source.color,vertexColors:source.vertexColors }) : source.clone();
      // Linear maps encode shader inputs such as hair coverage and sweat.
      if (material.map?.colorSpace!==SRGBColorSpace) material.map = null;
      material.alphaMap = material.bumpMap = material.roughnessMap = null;
      material.alphaTest = 0;
      material.bumpScale = 1;
      materials.set(source,material);
    }
    return materials.get(source);
  });
  const result = new Mesh(g,Array.isArray(mesh.material) ? mapped : mapped[0]);
  result.name = mesh.name;
  return result;
}

export async function exportCharacterGLB(value,pose = {}) {
  const character = createCharacter(value);
  const group = new Group(), materials = new Map();
  group.name = 'Character';
  try {
    character.pose(pose);
    character.root.updateMatrixWorld(true);
    character.root.traverseVisible(node=>{
      if (node.isMesh) group.add(snapshot(node,materials));
    });
    return await new GLTFExporter().parseAsync(group,{ binary:true });
  } finally {
    for (const child of group.children) child.geometry.dispose();
    for (const material of materials.values()) material.dispose();
    character.dispose();
  }
}
