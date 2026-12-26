import test from 'node:test';
import assert from 'node:assert/strict';
import {b64,digest} from './crypto.mjs';
import {sealCode,openCode} from './code-vault.mjs';
import {createWorker} from './worker.mjs';
import {issueLicense} from './model.mjs';
const day=86400000, now=1800000000000, app='cashtracker';
const key=b64(new Uint8Array(32).fill(7));
const cfg={method:'code',policy:'fixed',tier:'trial',durationMs:30*day,offlineMs:day,activationMs:day,maxDevices:1};
function memory(){
 const data=new Map();
 return {data,async list(kind,app){return {rows:[...data.entries()].filter(([p,v])=>p.startsWith('licensing'+kind+'/')&&v.app===app).map(([,v])=>structuredClone(v)),next:null};},async transaction(fn){
 const next=structuredClone(data),result=await fn({get:async p=>next.get(p)??null,put:async(p,v)=>next.set(p,structuredClone(v))});data.clear();for(const [p,v] of next)data.set(p,v);return result;
 }};
}
function fixture(){
 const store=memory(),env={LICENSING_ENABLED:'true',LICENSING_OWNER_UID:'owner',LICENSING_CODE_VAULT_KEY:key};
 let limited=false;const worker=createWorker({store,now:()=>now,verifyUser:async token=>({uid:token.split('.')[0],email:'owner@example.invalid'}),limiter:{limit:async()=>({success:!limited})}});
 async function call(op,d,uid='owner',admin=true){
 const response=await worker.fetch(new Request('https://local.invalid/v1/'+(admin?'admin/':'')+'apps/cashtracker/'+op,{method:'POST',headers:{Authorization:'Bearer '+uid+'.x.x','Content-Type':'application/json'},body:JSON.stringify(d)}),env);
 assert.equal(response.headers.get('Cache-Control'),'no-store');return [response.status,await response.json()];
 }
 return {store,env,call,setLimited:v=>limited=v};
}
test('authenticated encryption is bound to app and license and requires separate key',async()=>{
 const id='L'.repeat(32),code='A'.repeat(32),env={LICENSING_CODE_VAULT_KEY:key};
 const s1=await sealCode(env,app,id,code),s2=await sealCode(env,app,id,code);
 assert.notEqual(s1.iv,s2.iv);assert.notEqual(s1.ciphertext,s2.ciphertext);
 assert.equal(await openCode(env,app,id,s1),code);
 assert.ok(!JSON.stringify(s1).includes(code));
 await assert.rejects(()=>openCode(env,app,'M'.repeat(32),s1),/code_vault_unavailable/);
 await assert.rejects(()=>openCode({LICENSING_CODE_VAULT_KEY:b64(new Uint8Array(32).fill(8))},app,id,s1),/code_vault_unavailable/);
 await assert.rejects(()=>openCode(env,app,id,{...s1,ciphertext:'A'.repeat(64)}),/code_vault_unavailable/);
 await assert.rejects(()=>sealCode({},app,id,code),/code_vault_unconfigured/);
});
test('owner-only issuance, deliberate reveal, audit and no plaintext anywhere in storage or list',async()=>{
 const {store,env,call,setLimited}=fixture();
 const [status,issued]=await call('issue',cfg);assert.equal(status,200);assert.equal(issued.license.codeSaved,true);
 const id=issued.license.id,code=issued.code;
 assert.ok(!JSON.stringify([...store.data]).includes(code));
 assert.equal((await call('code-reveal',{licenseId:id},'other'))[0],403);
 assert.equal((await call('code-reveal',{licenseId:id},'owner',false))[0],404);
 const [,listed]=await call('licenses',{});assert.equal(listed.rows[0].codeSaved,true);assert.ok(!JSON.stringify(listed).includes(code));assert.ok(!JSON.stringify(listed).includes('ciphertext'));
 const [,read]=await call('read',{licenseId:id});assert.ok(!JSON.stringify(read).includes('ciphertext'));assert.ok(!JSON.stringify(read).includes(code));
 const [ok,reveal]=await call('code-reveal',{licenseId:id});assert.equal(ok,200);assert.equal(reveal.code,code);
 assert.ok([...store.data.values()].some(x=>x.action==='code-reveal'&&x.licenseId===id));
 assert.ok(!JSON.stringify([...store.data]).includes(code));
 assert.equal((await call('read',{licenseId:id}))[1].license.revision,issued.license.revision);
 setLimited(true);assert.equal((await call('code-reveal',{licenseId:id}))[0],429);setLimited(false);
 delete env.LICENSING_CODE_VAULT_KEY;
 assert.equal((await call('code-reveal',{licenseId:id}))[0],503);
 const prior=store.data.size;assert.equal((await call('issue',cfg))[0],503);assert.equal(store.data.size,prior);
 assert.equal((await call('issue',{...cfg,method:'gmail',email:'gmail@example.invalid'}))[0],200);
});
test('legacy code only imports after exact stored hash match, cannot replace escrow or change entitlement',async()=>{
 const {store,call}=fixture(),id='L'.repeat(32),other='M'.repeat(32),code='C'.repeat(32),otherCode='D'.repeat(32);
 const l=issueLicense(id,app,cfg,now);store.data.set('licensingLicenses/'+id,l);
 store.data.set('licensingLicenses/'+other,issueLicense(other,app,cfg,now));
 store.data.set('licensingCodes/'+app+'_'+await digest(code),{licenseId:id});
 store.data.set('licensingCodes/'+app+'_'+await digest(otherCode),{licenseId:other});
 assert.equal((await call('code-reveal',{licenseId:id}))[0],404);
 assert.equal((await call('code-import',{licenseId:id,code:otherCode}))[0],403);
 assert.equal((await call('code-import',{licenseId:id,code},'other'))[0],403);
 assert.equal((await call('code-import',{licenseId:id,code}))[0],200);
 assert.deepEqual(store.data.get('licensingLicenses/'+id),{...l,codeSaved:true});
 assert.ok(!JSON.stringify([...store.data]).includes(code));
 assert.equal((await call('code-reveal',{licenseId:id}))[1].code,code);
 assert.equal((await call('code-import',{licenseId:id,code}))[0],409);
 assert.ok([...store.data.values()].some(x=>x.action==='code-import'&&x.licenseId===id));
 assert.equal((await call('revoke',{licenseId:id}))[0],200);
 assert.equal((await call('read',{licenseId:id}))[1].license.effectiveStatus,'revoked');
});
