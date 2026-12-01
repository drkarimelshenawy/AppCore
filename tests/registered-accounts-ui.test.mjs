import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('About navigation uses existing AppCore logo and end-of-scroll footer',()=>{const app=read('dashboard/app.js'),html=read('dashboard/index.html'),css=read('dashboard/style.css');new vm.Script(app);assert.match(app,/\['about','عن المنظومة','About','info'\]/);assert.match(app,/if\(key==='about'\)\{appcoreAbout\(\);return\}/);assert.match(app,/logo\.src='\.\/brand\.svg'/);assert.match(html,/<\/main><footer[\s\S]*?<div class="developer-footer" dir="ltr">Developed by K\.A<\/div>/);assert.match(css,/body\.light \.about-ka-dark\{display:none\}/);for(const p of ['dashboard/ka-dark.png','dashboard/ka-light.png'])assert.equal(readFileSync(new URL('../'+p,import.meta.url)).subarray(0,8).toString('hex'),'89504e470d0a1a0a');});
test('approval is distinct from requested account setting',()=>{const rules=read('firestore.rules'),auth=read('dashboard/auth.js');assert.match(rules,/match \/registeredAccountApprovals\/\{appId\}/);assert.match(rules,/data\.mode == 'isolated-pilot'/);assert.match(auth,/getDocFromServer\(doc\(db,'registeredAccountApprovals',project\)\)/);assert.match(auth,/getDocsFromServer\(query\(ref,\.\.\.constraints\)\)/);});
