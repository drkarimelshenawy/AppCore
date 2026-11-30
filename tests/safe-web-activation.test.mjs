import test from 'node:test';import assert from 'node:assert/strict';import {createSafeWebActivation} from '../sdk/web/safe-activation-v2.mjs';
test('Web activation requires actual new assets, saved user work and next build confirmation',async()=>{
 let dirty=true,receipt=null,activated=0,prepared=0,version=2;
 const deps={projectId:'sona3',currentVersion:1,hasUnsavedWork:async()=>dirty,
 prepareAssets:async()=>{prepared++;return {verifiedVersion:version}},activateAssets:async()=>{activated++},writeReceipt:async r=>{receipt=r},readReceipt:async()=>receipt,clearReceipt:async()=>{receipt=null},
 fetchImpl:async()=>Response.json({schemaVersion:2,projectId:'sona3',platform:'web',versionCode:2,versionName:'2.0'}),clock:()=>100};
 const outcome={state:'optional',release:{versionCode:2,url:'https://sona3.pages.dev/version.json'}};
 const sdk=createSafeWebActivation(deps);
 assert.equal((await sdk.activate(outcome)).state,'confirmation-required');
 assert.equal((await sdk.activate(outcome,{userConfirmed:true})).state,'deferred-unsaved-work');
 assert.equal(prepared,0);dirty=false;version=3;
 assert.equal((await sdk.activate(outcome,{userConfirmed:true})).state,'activation-failed');assert.equal(activated,0);
 version=2;assert.equal((await sdk.activate(outcome,{userConfirmed:true})).state,'activation-requested');assert.equal(activated,1);
 assert.equal((await createSafeWebActivation({...deps,currentVersion:2}).confirmCurrentBuild()).state,'updated');
});
