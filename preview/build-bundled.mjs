import {readFile,readdir,mkdir,writeFile,copyFile} from 'node:fs/promises';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const revision=process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(!/^[a-f0-9]{40}$/.test(revision))throw Error('Invalid revision');
const files={};
async function visit(dir,rel=''){
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,entry.name),name=rel+entry.name;
  if(entry.isDirectory())await visit(path,name+'/');
  else if(name!=='auth.js'&&/\.(html|js|mjs|css|svg|png)$/.test(name))files[name]=(await readFile(path)).toString('base64');
 }
}
await visit('dashboard');
files['auth.js']=(await readFile('preview/demo-auth.js')).toString('base64');
await mkdir('preview-dist',{recursive:true});
await writeFile('preview-dist/assets.mjs','export const REVISION='+JSON.stringify(revision)+';\nexport const ASSETS='+JSON.stringify(files)+';\n');
await copyFile('preview/bundled-worker.mjs','preview-dist/worker.mjs');
console.log('Built isolated preview with '+Object.keys(files).length+' bundled assets; no real auth.js.');
