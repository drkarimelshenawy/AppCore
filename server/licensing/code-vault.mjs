// Encrypt code escrow independently of the lease-signing key. Never expose ciphertext
// through list/read endpoints, and never use escrow as an authorization mechanism.
import {b64,unb64} from './crypto.mjs';
import {fail} from './model.mjs';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const codePattern=/^[A-Za-z0-9_-]{32}$/;
const aad=(app,id)=>enc.encode('appcore-activation-code-v1:'+app+':'+id);
async function key(env){
 const raw=env.LICENSING_CODE_VAULT_KEY;
 if(typeof raw!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(raw))fail('code_vault_unconfigured',503);
 try{const bytes=unb64(raw);if(bytes.length!==32)fail('code_vault_unconfigured',503);
 return await crypto.subtle.importKey('raw',bytes,{name:'AES-GCM'},false,['encrypt','decrypt']);}
 catch{fail('code_vault_unconfigured',503);}
}
export async function codeVaultReady(env){try{await key(env);return true;}catch{return false;}}
export async function sealCode(env,app,id,code){
 if(!['cashtracker','exmore'].includes(app)||!codePattern.test(id)||!codePattern.test(code))fail('invalid_code',400);
 const k=await key(env),iv=crypto.getRandomValues(new Uint8Array(12));
 try{
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(app,id),tagLength:128},k,enc.encode(code));
  return {version:1,iv:b64(iv),ciphertext:b64(ciphertext)};
 }catch{fail('code_vault_unavailable',503);}
}
export async function openCode(env,app,id,sealed){
 if(!['cashtracker','exmore'].includes(app)||!codePattern.test(id)||sealed?.version!==1||!/^[A-Za-z0-9_-]{16}$/.test(sealed?.iv??'')||!/^[A-Za-z0-9_-]{64}$/.test(sealed?.ciphertext??''))fail('code_vault_unavailable',503);
 const k=await key(env);
 try{
  const plain=dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(sealed.iv),additionalData:aad(app,id),tagLength:128},k,unb64(sealed.ciphertext)));
  if(!codePattern.test(plain))fail('code_vault_unavailable',503);
  return plain;
 }catch{fail('code_vault_unavailable',503);}
}
