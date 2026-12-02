import {test} from 'node:test';import assert from 'node:assert/strict';
import {resolveApkOperationState,receiptForApk,storeApkReceipt} from '../dashboard/apk-operation-state.mjs';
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
