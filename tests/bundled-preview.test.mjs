import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../preview-dist/worker.mjs';
const call=(path,method='GET')=>worker.fetch(new Request('https://preview.example'+path,{method}));
test('root and assets are served without upstream network',async()=>{
 const original=globalThis.fetch;globalThis.fetch=()=>{throw Error('Unexpected network')};
 try{
  const root=await call('/');assert.equal(root.status,200);assert.match(await root.text(),/ISOLATED DEMO/);
  assert.match(root.headers.get('Content-Security-Policy'),/connect-src 'self'/);
  for(const path of ['/app.js?v=16','/auth.js?v=14','/style.css?v=10','/release-manager.mjs','/app-logos/exmore.png'])assert.equal((await call(path)).status,200,path);
  assert.match(await (await call('/auth.js')).text(),/appcore-demo/);
  assert.equal((await call('/api/admin/operations','POST')).status,405);
  assert.equal((await call('/.env')).status,404);
  assert.equal((await call('/demo-status.json')).status,200);
  assert.equal((await (await call('/demo-status.json')).json()).productionConnected,false);
 }finally{globalThis.fetch=original}
});
