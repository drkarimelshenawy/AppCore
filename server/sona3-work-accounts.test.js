import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {sona3WorkAccountRequest,verifySona3WorkEnvelope} from './sona3-work-accounts.js';
import worker from './worker-poc.js';

const now=2000, secret='ab'.repeat(32), endpoint='https://example.test/api/v1/apps/sona3/work-account';
const fields={iss:'sona3-supabase-broker',aud:'appcore:sona3:work-account',
 sub:'a'.repeat(43),iat:now,exp:now+60,jti:'b'.repeat(43),displayName:'سارة أحمد',platform:'web',versionCode:102};
const segment=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
const envelope=(patch={},key=secret,header={alg:'HS256',typ:'JWT'})=>{
 const input=segment(header)+'.'+segment({...fields,...patch});
 return input+'.'+createHmac('sha256',Buffer.from(key,'hex')).update(input).digest('base64url');
};
const env={SONA3_WORK_ACCOUNT_RECEIVER_ENABLED:'true',SONA3_WORK_ACCOUNT_SIGNING_KEY_HEX:secret,
 SONA3_WORK_ACCOUNT_FIREBASE_API_KEY:'qa-api-key',SONA3_WORK_ACCOUNT_FIREBASE_REFRESH_TOKEN:'qa-refresh-token'};
const request=(token=envelope(),other={})=>new Request(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,...other}});

test('HMAC claims are strict: reject forged, expired, cross-app and personal-payload envelopes',async()=>{
 assert.deepEqual(await verifySona3WorkEnvelope(envelope(),secret,now),fields);
 for(const signed of [
  envelope({},'ac'.repeat(32)), envelope({iat:now-60,exp:now}), envelope({iat:now+6,exp:now+66}),
  envelope({iat:now-1,exp:now+60}), envelope({iss:'someone-else'}), envelope({aud:'appcore:exmore:work-account'}),
  envelope({email:'private@example.test'}), envelope({role:'staff'}), envelope({sub:'raw-user-identifier'}),
  envelope({displayName:'  name'}), envelope({displayName:'a\u200bb'}), envelope({displayName:'\uD800'}),
  envelope({versionCode:2147483648}), envelope({platform:'native'}), envelope({},secret,{alg:'none',typ:'JWT'}),
 ]) assert.equal(await verifySona3WorkEnvelope(signed,secret,now),null);
 assert.equal(await verifySona3WorkEnvelope(envelope(),'a',now),null);
});

test('the route is disabled and refuses browser origins or unsigned requests without network',async()=>{
 const fail=()=>assert.fail('called network');
 assert.equal((await worker.fetch(request(),{})).status,404);
 assert.equal((await sona3WorkAccountRequest(request(),{}, {fetchImpl:fail,now:()=>now})).status,404);
 assert.equal((await sona3WorkAccountRequest(request(envelope(),{Origin:'https://untrusted.example'}),env,{fetchImpl:fail,now:()=>now})).status,403);
 assert.equal((await sona3WorkAccountRequest(request('invalid'),env,{fetchImpl:fail,now:()=>now})).status,401);
});

test('trusted dedicated identity and approval gate atomic storage and transaction replay protection',async()=>{
 const gatewayUid='work-writer', missing=()=>new Response(null,{status:404}), json=Response.json;
 const token=(claims,additional={})=>segment({alg:'RS256',typ:'JWT'})+'.'+segment({
  iss:'https://securetoken.google.com/appcore-2026',aud:'appcore-2026',exp:now+1800,sub:gatewayUid,
  firebase:{sign_in_provider:'custom'},sona3WorkAccountsGateway:claims,...additional,
 })+'.AA';
 let approved=false, currentToken=token(true), received=[], rollbacks=0, receiptExists=false, exists=false, advanceTime=false;
 const time='1970-01-01T00:33:19.000Z', lastWhenExisting=new Date((now-1)*1000).toISOString();
 const state=(stringValue)=>({stringValue});
 const fetchImpl=async(url,init)=>{
  const uri=new URL(url);assert.equal(init.redirect,'error');
  if(uri.hostname==='securetoken.googleapis.com'){
   assert.equal(init.body.get('refresh_token'),env.SONA3_WORK_ACCOUNT_FIREBASE_REFRESH_TOKEN);
   return json({id_token:currentToken});
  }
  assert.equal(uri.hostname,'firestore.googleapis.com');assert.equal(init.headers.Authorization,'Bearer '+currentToken);
  if(uri.pathname.endsWith(':beginTransaction'))return json({transaction:'t'});
  if(uri.pathname.endsWith(':rollback')){rollbacks++;return json({})}
  if(uri.pathname.endsWith(':commit')){
   const {transaction,writes}=JSON.parse(init.body);assert.equal(transaction,'t');received.push(writes);receiptExists=true;exists=true;return json({});
  }
  assert.equal(uri.searchParams.get('transaction'),'t');
  if(uri.pathname.endsWith('/sona3WorkAccountApprovals/sona3'))return approved?json({fields:{
   enabled:{booleanValue:true},mode:state('verified-supabase-broker'),issuer:state(fields.iss),gatewayUid:state(gatewayUid),
  }}):missing();
  if(uri.pathname.endsWith('/sona3WorkAccountReceipts/'+fields.jti)&&receiptExists)return json({});
  if(uri.pathname.endsWith('/sona3WorkAccounts/'+fields.sub)&&exists)
   return json({updateTime:time,fields:{lastSeen:{timestampValue:lastWhenExisting}}});
  return missing();
 };
 const invoke=(token)=>{let calls=0;return sona3WorkAccountRequest(request(token),env,{fetchImpl,now:()=>calls++&&advanceTime?now+60:now});};
 assert.equal((await invoke()).status,403);assert.equal(received.length,0);
 approved=true;currentToken=token(true,{registeredAccountsGateway:true});
 assert.equal((await invoke()).status,503);assert.equal(received.length,0);
 currentToken=token(false);
 assert.equal((await invoke()).status,503);assert.equal(received.length,0);
 currentToken=token(true);advanceTime=true;
 assert.equal((await invoke()).status,401);assert.equal(received.length,0);
 advanceTime=false;
 assert.deepEqual(await (await invoke()).json(),{status:'registered'});
 assert.equal(received.length,1);const [receipt,account]=received[0];
 assert.equal(receipt.currentDocument.exists,false);
 assert.deepEqual(Object.keys(receipt.update.fields),['expiresAt']);
 assert.equal(account.update.name.endsWith('/sona3WorkAccounts/'+fields.sub),true);
 assert.deepEqual(Object.keys(account.update.fields),['displayName','platform','versionCode']);
 assert.equal(account.update.fields.displayName.stringValue,fields.displayName);
 assert.deepEqual(account.updateTransforms.map(x=>x.fieldPath),['firstSeen','lastSeen']);
 assert.deepEqual(await (await invoke()).json(),{status:'already_registered'});assert.equal(received.length,1);
 assert.equal((await invoke(envelope({jti:'c'.repeat(43),platform:'android'}))).status,200);
 assert.deepEqual(received[1][1].updateTransforms.map(x=>x.fieldPath),['lastSeen']);
 assert.equal(received[1][1].currentDocument.updateTime,time);
 assert.ok(rollbacks>=3);
});
