import assert from 'node:assert/strict';
import test from 'node:test';
import {
 alTablohManagementStore,defaultAlTablohManagement,fuelNoticeJobId,fuelNoticeTitle,
 fuelNoticeBody,fuelPricesToCents,managementFeatures,publicManagementFromStorage
} from '../dashboard/altabloh-management.mjs';
import {readAlTablohManagement} from '../server/altabloh-management.js';
import {createBroadcastRunner,fuelPricesMessage,readBroadcast} from '../scripts/broadcast-v2.mjs';
const prices={petrol80:17.75,petrol92:19.25,petrol95:21,diesel:17.5,cng:10};
const publishedAt=Date.parse('2026-12-06T10:00:00Z');
const fields={schemaVersion:{integerValue:'1'},revision:{integerValue:'2'},features:{mapValue:{fields:{assistant:{stringValue:'final'},drive:{stringValue:'off'},autohome:{stringValue:'hidden'}}}},fuel:{mapValue:{fields:{revision:{integerValue:'1'},publishedAt:{timestampValue:new Date(publishedAt).toISOString()},notificationId:{stringValue:fuelNoticeJobId(1)},prices:{mapValue:{fields:Object.fromEntries(Object.entries(prices).map(([k,v])=>[k,{integerValue:String(Math.round(v*100))}]))}}}}}};
const firestoreDoc='projects/appcore-2026/databases/(default)/documents/alTablohManagement/production';
test('public endpoint provides exact stable defaults, and production wire excludes internal fields',async()=>{
 const req=new Request('https://test.invalid/api/v1/apps/altabloh/management');
 assert.deepEqual(await (await readAlTablohManagement(req,async()=>new Response(null,{status:404}))).json(),defaultAlTablohManagement());
 const r=await readAlTablohManagement(req,async(url,options)=>{
  assert.match(url,/documents\/alTablohManagement\/production$/);assert.equal(options.redirect,'manual');
  return Response.json({name:firestoreDoc,fields});
 });
 assert.equal(r.headers.get('Cache-Control'),'no-store');
 assert.equal(r.headers.get('Access-Control-Allow-Origin'),'*');
 assert.deepEqual(await r.json(),{schemaVersion:1,revision:2,features:{assistant:'final',drive:'off',autohome:'hidden'},fuel:{revision:1,publishedAt,effectiveAt:publishedAt,prices}});
 assert.equal((await readAlTablohManagement(req,async()=>Response.json({name:firestoreDoc,fields:{...fields,revision:{integerValue:'0'}}}))).status,503);
 assert.equal((await readAlTablohManagement(req,async()=>new Response(null,{status:403}))).status,503);
 assert.equal((await readAlTablohManagement(new Request(req,{method:'POST'}),async()=>assert.fail('write reached db'))).status,405);
});
test('the public contract validates exact price and feature shape',()=>{
 assert.equal(fuelPricesToCents(prices).petrol80,1775);
 for(const p of [{...prices,diesel:-1},{...prices,cng:1.001},{...prices,cng:Infinity},{...prices,cng:'12'},{...prices,ev:3},{...prices,petrol80:0}])assert.throws(()=>fuelPricesToCents(p),/invalid-prices/);
 assert.throws(()=>managementFeatures({assistant:'on',drive:'on',autohome:'hidden'}),/invalid-features/);
 assert.throws(()=>publicManagementFromStorage({schemaVersion:1,revision:1,features:{},fuel:null},Date.parse),/invalid-features/);
 assert.notEqual(fuelNoticeJobId(1),fuelNoticeJobId(2));
});
function harness(){
 const docs=new Map([['apps/3al-tabloh',{modules:['notifications']}]]);
 const id='alTablohManagement/production',jobs=()=>[...docs].filter(([key])=>key.includes('simpleBroadcastJobs/')),sent=[];
 const stamp={toMillis:()=>publishedAt};
 let authentic=true,prod=true,failDispatch=false;
 const snap=k=>({data:()=>docs.get(k),exists:()=>docs.has(k)});
 const store=alTablohManagementStore({db:null,doc:(_,a,b)=>a+'/'+b,getDoc:async k=>snap(k),serverTimestamp:()=>stamp,dispatch:async (kind,id)=>{if(failDispatch)throw Error('busy');sent.push([kind,id])},assertOwner:()=>{if(!authentic)throw Error('unauthorized');return ()=>{if(!authentic)throw Error('unauthorized')}},publicOrigin:()=>prod,
 runTransaction:async(db,fn)=>{const pending=[];const value=await fn({get:async k=>snap(k),set:(...args)=>pending.push(args)});for(const pair of pending)docs.set(...pair);return value}
 });
 return {docs,store,sent,jobs,id,setAuth:v=>authentic=v,setProd:v=>prod=v,setDispatchFail:v=>failDispatch=v};
}
test('publishing evaluates actual owner, expected revision, no-op, atomically queues and does not touch history',async()=>{
 const h=harness(),{store,docs,sent,jobs,id}=h;const publish=(expectedRevision,p=prices)=>store('publishFuel',{confirm:true,expectedRevision,prices:p});
 h.setAuth(false);await assert.rejects(()=>publish(0),/unauthorized/);h.setAuth(true);
 h.setProd(false);await assert.rejects(()=>publish(0),/not-confirmed/);h.setProd(true);
 const operation=await publish(0);assert.equal(operation.notice,'requested');assert.equal(docs.get(id).revision,1);
 assert.equal(jobs().length,1);assert.equal(jobs()[0][1].fuelRevision,1);assert.equal(jobs()[0][1].platform,'android');
 assert.equal(sent[0][1],fuelNoticeJobId(1));
 await assert.rejects(()=>publish(0),/edit-conflict/);
 assert.equal((await publish(1)).status,'unchanged');assert.equal(sent.length,1);
 await store('features',{confirm:true,expectedRevision:1,features:{assistant:'final',drive:'off',autohome:'hidden'}});
 assert.equal((await store('read')).management.revision,2);
 assert.equal((await store('read')).management.fuel.revision,1);
 assert.equal(sent.length,1);
 h.setDispatchFail(true);
 const later=await publish(2,{...prices,cng:11});assert.equal(later.notice,'unconfirmed');assert.equal(jobs().length,2);
 assert.equal((await store('read')).management.fuel.prices.cng,11);
 assert.deepEqual([...docs.keys()].sort(),['alTablohManagement/production','apps/3al-tabloh',...jobs().map(([key])=>key)].sort());
 h.setDispatchFail(false);
 await store('dispatchPending',{confirm:true});assert.equal(sent[1][1],fuelNoticeJobId(2));
});
const makeJob=()=>({projectId:{stringValue:'altabloh'},platform:{stringValue:'android'},audience:{stringValue:'all'},versionCode:{integerValue:'0'},title:{stringValue:fuelNoticeTitle},body:{stringValue:fuelNoticeBody},status:{stringValue:'queued'},createdAt:{timestampValue:new Date(publishedAt).toISOString()},fuelRevision:{integerValue:'1'}});
test('Android fuel message is data-only, goes to fuel-capable clients, and names the correct route',()=>{
 const id=fuelNoticeJobId(1),message=fuelPricesMessage(id,1);
 assert.equal(message.topic,'appcore_v2_altabloh_android_fuel_prices_v1');assert.equal(message.notification,undefined);
 assert.equal(message.data.type,'appcore_fuel_prices_v1');assert.equal(message.data.route,'#/settings/fuel');
 assert.equal(message.data.fuelRevision,'1');assert.equal(message.data.appcoreNotificationId,id);
 assert.equal(readBroadcast(makeJob(),publishedAt).fuelRevision,1);
 assert.throws(()=>readBroadcast({...makeJob(),platform:{stringValue:'all'}},publishedAt),/Invalid fuel broadcast/);
});
test('broadcast runner claims one job once; superseded revision never reaches FCM',async()=>{
 const id=fuelNoticeJobId(1);
 let sent=0,status='queued',stale=false;
 const fetchImpl=async(url,options)=>{
  if(url.endsWith('/simpleBroadcastJobs/'+id))return Response.json({name:firestoreDoc.replace('alTablohManagement/production','simpleBroadcastJobs/'+id),updateTime:'test',fields:{...makeJob(),status:{stringValue:status}}});
  if(url.endsWith('/apps/3al-tabloh'))return Response.json({name:firestoreDoc.replace('alTablohManagement/production','apps/3al-tabloh'),fields:{modules:{arrayValue:{values:[{stringValue:'notifications'}]}}}});
  if(url.endsWith('/alTablohManagement/production'))return Response.json({name:firestoreDoc,fields:stale?{fuel:{mapValue:{fields:{revision:{integerValue:'2'}}}}}:fields});
  if(url.endsWith('/documents:commit')){status=JSON.parse(options.body).writes[0].update.fields.status.stringValue;return Response.json({});}
  if(url.endsWith('/messages:send')){sent++;assert.deepEqual(JSON.parse(options.body).message,fuelPricesMessage(id,1));return Response.json({name:'projects/appcore-2026/messages/test'});}
  assert.fail('Unknown request '+url);
 };
 const runner=createBroadcastRunner({token:'fixture',clock:()=>publishedAt,fetchImpl});
 assert.equal((await runner(id)).status,'accepted_by_fcm');
 await assert.rejects(()=>runner(id),/Invalid or expired/);
 stale=true;status='queued';assert.equal((await runner(id)).status,'stale_fuel_prices');assert.equal(sent,1);
});
