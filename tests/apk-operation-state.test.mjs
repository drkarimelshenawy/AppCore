import {test} from 'node:test';import assert from 'node:assert/strict';
import {resolveApkOperationState,receiptForApk,storeApkReceipt,verificationStages,createVerificationFollower} from '../dashboard/apk-operation-state.mjs';
const row={status:'queued'},receipt={commit:'a'.repeat(40),requestedAt:1000},now=181000;
const state=(execution,extra={})=>resolveApkOperationState({row,receipt,execution,now,...extra});
test('saved, delayed, queued and running are distinct and none allow resubmission',()=>{
 for(const [input,expected] of [[null,'dispatch-delayed'],[{status:'not-observed'},'dispatch-delayed'],[{status:'queued'},'workflow-queued'],[{status:'in_progress'},'workflow-running']]){const v=state(input);assert.equal(v.status,expected);assert.equal(v.canRequest,false);assert.equal(v.elapsed,180)}
 assert.equal(state(null,{now:2000}).status,'dispatch-pending');
});
test('success without attestation is not verified; failed exact run can retry an eligible request',()=>{
 assert.equal(state({status:'completed',conclusion:'success'}).status,'attestation-pending');
 assert.equal(state({status:'completed',conclusion:'success'}).canRequest,false);
 assert.equal(state({status:'completed',conclusion:'failure'}).status,'workflow-failed');
 assert.equal(state({status:'completed',conclusion:'failure'}).canRequest,true);
 assert.equal(state({status:'completed',conclusion:'failure'},{row:{status:'rejected'}}).canRequest,false);
 assert.equal(state({status:'in_progress'},{row:{status:'retryable'}}).canRequest,false);
});
test('unknown and missing receipts never submit again; explicit bridge rejection can retry',()=>{
 assert.equal(state(null,{unavailable:true}).status,'status-unavailable');
 assert.equal(state(null,{receipt:null}).status,'receipt-missing');
 assert.equal(state(null,{receipt:{requestedAt:1000,uncertain:true}}).canRequest,false);
 assert.equal(state(null,{receipt:{requestedAt:1000,safeToRetry:true}}).canRequest,true);
 assert.equal(resolveApkOperationState().canRequest,true);
});
test('receipt survives browser reopen; unsafe links are omitted',()=>{
 const key='hatchtracker_'+'a'.repeat(64),values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 storeApkReceipt(key,receipt,new Map(),storage);assert.deepEqual(receiptForApk(key,new Map(),storage),receipt);const newer={commit:'b'.repeat(40),requestedAt:2000};storeApkReceipt(key,newer,new Map(),storage);assert.deepEqual(receiptForApk(key,new Map([[key,receipt]]),storage),newer);
 assert.equal(state({status:'in_progress',url:'https://evil.invalid'}).runUrl,null);
 assert.equal(state({status:'in_progress',url:'https://github.com/drkarimelshenawy/AppCore/actions/runs/123'}).runUrl,'https://github.com/drkarimelshenawy/AppCore/actions/runs/123');
});

test('timeline distinguishes confirmed execution, delay, failure and trusted attestation',()=>{
 assert.deepEqual(verificationStages('dispatch-delayed',true,false,false),['done','done','unknown','pending','pending']);
 assert.deepEqual(verificationStages('workflow-running',true,false,false),['done','done','done','active','pending']);
 assert.deepEqual(verificationStages('workflow-failed',true,false,false),['done','done','done','failed','pending']);
 assert.deepEqual(verificationStages('attestation-pending',true,false,false),['done','done','done','unknown','pending']);
 assert.deepEqual(verificationStages('verified',true,true,false),['done','prior','prior','done','pending']);
 assert.deepEqual(verificationStages('verified',true,true,false,{requestSaved:true,runnerStarted:true}),['done','done','done','done','pending']);
 assert.deepEqual(verificationStages('verified',true,true,true,{requestSaved:true}),['done','done','prior','done','done']);
 assert.deepEqual(verificationStages('not-requested',true,false,false),['done','pending','pending','pending','pending']);
});
test('bounded follower reads only while eligible and stops at limit',async()=>{
 let pending=null,count=0,eligible=true,paused=null;const follower=createVerificationFollower({read:async()=>++count,eligible:()=>eligible,onResult(){},onPause:r=>paused=r,schedule:fn=>{pending=fn;return 1},cancel:()=>{pending=null},maxReads:2});
 const tick=async()=>{const fn=pending;pending=null;fn();await Promise.resolve();await Promise.resolve()};
 follower.start();await tick();await tick();assert.equal(count,2);assert.equal(paused,'limit');assert.equal(pending,null);
 follower.start();eligible=false;await tick();assert.equal(count,2);assert.equal(follower.isActive(),false);
});
test('stopped follower ignores an outstanding read',async()=>{
 let task,resolveRead,updates=0;const follower=createVerificationFollower({read:()=>new Promise(r=>resolveRead=r),eligible:()=>true,onResult:()=>updates++,schedule:fn=>{task=fn;return 1},cancel:()=>{}});
 follower.start();task();follower.stop();resolveRead({status:'verified'});await Promise.resolve();await Promise.resolve();assert.equal(updates,0);assert.equal(follower.isActive(),false);
});
