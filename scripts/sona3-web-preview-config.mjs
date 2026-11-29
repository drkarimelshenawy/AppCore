import fs from 'node:fs/promises';
import path from 'node:path';
const dir=process.argv[2],site=path.join(dir,'site');
const source=await fs.readFile(path.join(site,'_headers'),'utf8');
const headers=[];
for(const line of source.split(/\r?\n/)){
 if(!line.trim())continue;
 if(!/^\s/.test(line)){headers.push({source:line.trim()==='/*'?'**':line.trim().replace(/\/\*$/,'/**'),headers:[]});continue;}
 const i=line.indexOf(':');if(i<0||!headers.length)throw Error('Invalid headers');
 headers.at(-1).headers.push({key:line.slice(0,i).trim(),value:line.slice(i+1).trim()});
}
if(!headers[0].headers.some(h=>h.key==='Content-Security-Policy'))throw Error('Missing CSP');
const routes=(await fs.readFile(path.join(site,'_redirects'),'utf8')).trim().split(/\r?\n/).map(line=>{
 const [from,to,status]=line.trim().split(/\s+/);if(status!=='200'||to!=='/index.html')throw Error('Unexpected route');return {source:from.replace(/\/\*$/,'/**'),destination:to};
});
await fs.writeFile(path.join(dir,'firebase.json'),JSON.stringify({hosting:{site:'appcore-2026',public:'site',ignore:['**/.*','**/node_modules/**','_headers','_redirects'],headers,rewrites:routes}},null,2));
console.log('Prepared isolated Sona3 preview configuration, existing CSP retained.');
