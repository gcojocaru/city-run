// Copy a closed set of native modules. No transforms, dependency install or
// external downloads. The runnable demo also includes the pinned Three files.
import { fileURLToPath } from 'node:url';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const root = new URL('../',import.meta.url);
const output = new URL('sdk-dist/',root);
export const files = [
  'character.js','character-editor.js','character-three.js','character-glb.js','character-model.js',
  'canvas-texture.js','seeded.js','cadence.js',
  ...['anatomy','beard','cloth','eyes','face','grooming','hair','hand','head','kit','leg','mouth','palm',
    'rig','sculpt','shades','shoe','shorts','skin','stride'].map(part=>'runner-'+part+'.js'),
  'Character.html','character-demo.js'
];
const version = '0.184.0';
const vendor = 'vendor/three-'+version+'/';
const manifest = {
  name:'character-creation-sdk',version:'0.4.0',type:'module',private:true,
  exports:{ '.':'./character.js','./editor':'./character-editor.js',
    './three':'./character-three.js','./glb':'./character-glb.js' },
  peerDependencies:{ three:version },peerDependenciesMeta:{ three:{ optional:true } }
};
if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const html = await readFile(new URL('Character.html',root),'utf8');
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  await rm(output,{ recursive:true,force:true });
  await mkdir(output);
  for (const file of [...files,vendor+'LICENSE',...Object.keys(map.integrity)]) {
    const dest = new URL(file,output);
    await mkdir(new URL('.',dest),{ recursive:true });
    await copyFile(new URL(file,root),dest);
  }
  await copyFile(new URL('docs/character-sdk.md',root),new URL('README.md',output));
  await writeFile(new URL('package.json',output),JSON.stringify(manifest,null,2)+'\n');
  console.log('Standalone SDK and Character.html demo in sdk-dist/');
}
