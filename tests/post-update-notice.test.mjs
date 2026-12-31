import test from 'node:test';
import assert from 'node:assert/strict';
import {postUpdateSupported,normalizePostUpdateNotice,postUpdateRecord,POST_UPDATE_COLLECTION,postUpdateCollection} from '../dashboard/post-update-notice.mjs';
import {centralReleaseStore} from '../dashboard/central-release.mjs';
import {cashtrackerSigner} from '../dashboard/apk-trust.mjs';

const project='cashtracker',sha='a'.repeat(64),url='https://github.com/drkarimelshenawy/CashTracker/releases/download/v1.0.9/CashTracker-1.0.9.apk';
const verified={projectId:project,applicationId:'com.cashtracker.app',signerSha256:cashtrackerSigner,versionCode:10,versionName:'1.0.9',sha256:sha,size:100,url,verification:'verified'};
const req={app:project,platform:'android',channel:'production',confirm:true,expectedRevision:0,versionCode:10,url,sha256:sha,policy:{mode:'optional',minimumVersion:0,availableAt:0,mandatoryAt:0,stopped:false}};
test('post-update notice is scoped and opt-in; intro always accompanies enabled notice',()=>{
 assert.equal(postUpdateSupported(project,'android','production'),true);
 assert.equal(normalizePostUpdateNotice(undefined,project,'android','production'),null);
 assert.deepEqual(normalizePostUpdateNotice({enabled:false,body:'old',developerIntro:true},project,'android','production'),{enabled:false,body:'',developerIntro:false});
 assert.deepEqual(normalizePostUpdateNotice({enabled:true,body:'x',developerIntro:false},project,'android','production'),{enabled:true,body:'x',developerIntro:true});
 assert.throws(()=>normalizePostUpdateNotice({enabled:true,body:' '},project,'android','production'));
 assert.throws(()=>normalizePostUpdateNotice({enabled:true,body:'a'.repeat(2001)},project,'android','production'));
 assert.throws(()=>normalizePostUpdateNotice({enabled:true,body:'x'},'hatchtracker','android','production'));
 assert.equal(postUpdateRecord({...verified,platform:'android',channel:'production',state:'published',revision:1},{enabled:true,body:'x',developerIntro:true},0).versionCode,10);
});
test('publication atomically stores exact-build note; preview/prepare and disabled scope do not send',async()=>{
 const writes=[];
 const api=centralReleaseStore({db:{},doc:(_, ...p)=>p.join('/'),getDoc:async()=>({exists:()=>true,data:()=>verified}),runTransaction:async(_,fn)=>fn({get:async()=>({exists:()=>false}),set:(...x)=>writes.push(x)}),serverTimestamp:()=>0,assertOwner:()=>()=>{},publicOrigin:()=>true});
 const postUpdateNotice={enabled:true,body:'ميزة جديدة',developerIntro:true};
 await api('prepare',{...req,postUpdateNotice});assert.equal(writes.length,1);assert.match(writes[0][0],/simpleReleaseDrafts/);
 writes.length=0;
 await api('publish',{...req,postUpdateNotice});assert.equal(writes.length,2);
 assert.equal(writes[0][0],'simpleReleases/cashtracker_android_production');
 assert.equal(writes[1][0],POST_UPDATE_COLLECTION+'/10');
 assert.equal(writes[1][1].body,postUpdateNotice.body);
 assert.equal(writes[1][1].releaseRevision,writes[0][1].revision);
 assert.equal(writes[1][1].developerIntro,true);
 assert.ok(writes.every(x=>!x[0].includes('Jobs')));
});

test('ExMore version notes use a distinct exact-build collection and retain CashTracker scope',()=> {
 assert.equal(postUpdateCollection('cashtracker'),POST_UPDATE_COLLECTION);
 assert.equal(postUpdateCollection('exmore'),'exmorePostUpdateNotices');
 assert.equal(postUpdateSupported('exmore','android','production'),true);
 assert.equal(postUpdateSupported('exmore','android','pilot'),false);
 const notice=normalizePostUpdateNotice({enabled:true,body:'ExMore'},'exmore','android','production');
 const record=postUpdateRecord({...verified,projectId:'exmore',versionCode:103,versionName:'4.4.7',platform:'android',channel:'production',state:'published',revision:1},notice,0);
 assert.equal(record.projectId,'exmore');assert.equal(record.versionCode,103);
});

test('ExMore 4.4.7 vc103 atomically writes only its own exact-build notice and release', async()=>{
 const writes=[], build={...verified,projectId:'exmore',applicationId:'com.exmore.app',signerSha256:'aecf41e372d7204dacf6ebb93f02414b265c8d97fd5508023287aa2fc6da6ea9',versionCode:103,versionName:'4.4.7',url:'https://github.com/drkarimelshenawy/todo-shift-android/releases/download/synthetic-test/ExMore.apk'};
 const api=centralReleaseStore({db:{},doc:(_, ...p)=>p.join('/'),getDoc:async()=>({exists:()=>true,data:()=>build}),runTransaction:async(_,fn)=>fn({get:async()=>({exists:()=>false}),set:(...x)=>writes.push(x)}),serverTimestamp:()=>0,assertOwner:()=>()=>{},publicOrigin:()=>true});
 const input={...req,app:'exmore',versionCode:103,url:build.url,postUpdateNotice:{enabled:true,body:'synthetic vc103',developerIntro:true}};
 await api('prepare',input);
 assert.deepEqual(writes.map(w=>w[0]),['simpleReleaseDrafts/exmore_android_production']);
 writes.length=0;
 await api('publish',input);
 assert.deepEqual(writes.map(w=>w[0]),['simpleReleases/exmore_android_production','exmorePostUpdateNotices/103']);
 assert.equal(writes[1][1].versionName,'4.4.7');
 assert.equal(writes[1][1].projectId,'exmore');
});

test('ExMore live vc102 rejects same-name vc86, permits exact vc103 only in simulated transaction',async()=>{
 const previous={projectId:'exmore',revision:18,versionCode:102,versionName:'4.4.6',sha256:'c'.repeat(64)};
 const writes=[];
 let candidate;
 const api=centralReleaseStore({db:{},doc:(_, ...p)=>p.join('/'),getDoc:async()=>({exists:()=>true,data:()=>candidate}),runTransaction:async(_,fn)=>fn({get:async()=>({exists:()=>true,data:()=>previous}),set:(...x)=>writes.push(x)}),serverTimestamp:()=>0,assertOwner:()=>()=>{},publicOrigin:()=>true});
 const input=vc=>{candidate={...verified,projectId:'exmore',applicationId:'com.exmore.app',versionCode:vc,versionName:'4.4.7',sha256:'d'.repeat(64),url:'https://github.com/drkarimelshenawy/todo-shift-android/releases/download/test-vc'+vc+'/ExMore.apk'};
 return {...req,app:'exmore',url:candidate.url,sha256:candidate.sha256,versionCode:vc,expectedRevision:18}};
 await assert.rejects(api('publish',input(86)),/Version rollback rejected/);assert.equal(writes.length,0);
 await api('publish',input(103));assert.equal(writes.length,1);assert.equal(writes[0][0],'simpleReleases/exmore_android_production');assert.equal(writes[0][1].versionCode,103);
});
