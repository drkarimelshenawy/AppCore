import {test} from 'node:test';
import assert from 'node:assert/strict';
import {operationRequest,dispatchOperation,ownerDispatch,scheduledOperations,ownerOperationsIdle,ownerOperationStatus,findVerificationReceipt,recentOwnerRequests,ownerOperationHistory,safeFailureStage} from './operation-dispatch.js';
const job='00000000-0000-4000-8000-000000000001',sha='a'.repeat(40),origin='https://appcore-2026.web.app';
test('strict operations and explicit confirmation',()=>{for(const value of [{operation:'notify',confirm:true},{operation:'health',confirm:false},{operation:'anything',confirm:true},{operation:'cycle',notificationId:job,confirm:true}])assert.throws(()=>operationRequest(value));assert.equal(operationRequest({operation:'notify',notificationId:job,confirm:true}).notificationId,job)});
test('fixed branch/path, compare-and-swap, commit receipt only',async()=>{const calls=[];const result=await dispatchOperation({operation:'health',confirm:true},{token:'fixture',invocation:'one',fetchImpl:async(url,options)=>{calls.push({url,options});return Response.json(calls.length===1?{path:'.appcore/operation-request.json',sha}:{commit:{sha}})}});assert.equal(result.status,'requested');assert.equal(calls.length,2);const body=JSON.parse(calls[1].options.body);assert.equal(body.branch,'feat/appcore-command-center');assert.equal(body.sha,sha);assert.equal(JSON.parse(atob(body.content)).operation,'health');assert.match(calls[0].url,/operation-request.json\?ref=/);assert.ok(calls.every(c=>c.options.redirect==='manual'))});
test('owner gate, explicit enable, and no anonymous dispatch',async()=>{let calls=0;const run=async()=>{calls++;return {status:'requested',commit:sha}};const req=()=>new Request('https://example.test/api/admin/operations',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({operation:'health',confirm:true})});const env={APPCORE_OPERATION_BRIDGE:'true',APPCORE_OPERATION_TOKEN:'fixture'};assert.equal((await ownerDispatch(req(),env,async()=>new Response(null,{status:403}),run)).status,403);assert.equal((await ownerDispatch(req(),{},async()=>new Response(null),run)).status,503);assert.equal(calls,0);assert.equal((await ownerDispatch(req(),env,async()=>new Response(null),run,async()=>true)).status,202);assert.equal(calls,1)});
test('automatic operations only when separately enabled; never notifications',async()=>{let called=0;const run=async(input,options)=>{called++;assert.equal(input.operation,'cycle');assert.match(options.invocation,/^cycle-/);return {status:'requested'}};const event={scheduledTime:Date.UTC(2026,10,28,3)};assert.equal(await scheduledOperations(event,{},run),null);const env={APPCORE_OPERATION_BRIDGE:'true',APPCORE_AUTO_CYCLE:'true',APPCORE_OPERATION_TOKEN:'fixture'};assert.equal(await scheduledOperations({scheduledTime:event.scheduledTime+300000},env,run),null);assert.equal(await scheduledOperations({scheduledTime:event.scheduledTime+3600000},env,run),null);assert.equal(await scheduledOperations(event,env,run,async()=>false),null);await scheduledOperations(event,env,run,async()=>true);assert.equal(called,1)});
test('failed GitHub write reports safe stage/status and retains retry key',async()=>{const key='00000000-0000-4000-8000-000000000002',req=new Request('https://example.test/api/admin/operations',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({operation:'health',confirm:true})});let captured;const response=await ownerDispatch(req,{APPCORE_OPERATION_BRIDGE:'true',APPCORE_OPERATION_TOKEN:'fixture'},async()=>new Response(null),async(value)=>{captured=value;return dispatchOperation(value,{token:'fixture',invocation:value.invocation,fetchImpl:async(url,options)=>options.method==='PUT'?new Response('sensitive upstream body',{status:403}):Response.json({path:'.appcore/operation-request.json',sha})})},async()=>true);assert.equal(response.status,502);assert.equal(captured.invocation,key);assert.equal(response.headers.get('Access-Control-Allow-Headers').includes('Idempotency-Key'),true);const body=await response.json();assert.deepEqual({stage:body.stage,upstreamStatus:body.upstreamStatus},{stage:'write_request',upstreamStatus:403});assert.doesNotMatch(JSON.stringify(body),/sensitive/)});

test('Workers manual redirects fail closed, no token forwarded or write after redirect',async()=>{
 let calls=0;await assert.rejects(dispatchOperation({operation:'health',confirm:true},{token:'fixture',fetchImpl:async(url,opts)=>{calls++;assert.equal(opts.redirect,'manual');return new Response(null,{status:302,headers:{Location:'https://invalid.example/'}})}}),e=>e.stage==='read_request'&&e.upstreamStatus===302);assert.equal(calls,1)
});
test('transport and decode failures have safe distinct stages',async()=>{
 const input={operation:'health',confirm:true};await assert.rejects(dispatchOperation(input,{token:'fixture',fetchImpl:async()=>{throw Error('secret must not appear')}}),e=>e.stage==='read_request_transport'&&e.upstreamStatus===null&&!String(e).includes('secret'));
 await assert.rejects(dispatchOperation(input,{token:'fixture',fetchImpl:async()=>new Response('not-json')}),e=>e.stage==='read_request_decode'&&e.upstreamStatus===200)
});

test('scheduled cycle fails closed while owner jobs are active or GitHub unavailable',async()=>{const branch='feat/appcore-command-center';for(const status of ['queued','in_progress','pending','waiting'])assert.equal(await ownerOperationsIdle('fixture',async()=>Response.json({workflow_runs:[{head_branch:branch,status}]})),false);assert.equal(await ownerOperationsIdle('fixture',async()=>Response.json({workflow_runs:[{head_branch:branch,status:'completed'}]})),true);assert.equal(await ownerOperationsIdle('fixture',async()=>new Response(null,{status:403})),false);assert.equal(await ownerOperationsIdle('fixture',async()=>Response.json({workflow_runs:[]})),false)});

test('manual owner dispatch fails closed while operations busy or unknown',async()=>{
 const req=new Request('https://example.test/api/admin/operations',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({operation:'health',confirm:true})});
 const env={APPCORE_OPERATION_BRIDGE:'true',APPCORE_OPERATION_TOKEN:'fixture',APPCORE_GITHUB_READ_TOKEN:'read'};
 const r=await ownerDispatch(req,env,async()=>new Response(null),()=>{throw Error('must not dispatch')},async()=>false);assert.equal(r.status,409);assert.equal((await r.json()).stage,'operation_busy_or_unavailable');
});
test('exact owner receipt denies anonymous access and returns only matching safe workflow data',async()=>{
 const req=()=>new Request('https://example.test/api/admin/operation-status?commit='+sha,{headers:{Origin:origin}});const env={APPCORE_GITHUB_READ_TOKEN:'fixture'};
 const denied=await ownerOperationStatus(req(),env,async()=>new Response(null,{status:403}),()=>{throw Error('unexpected fetch')});assert.equal(denied.status,403);
 const r=await ownerOperationStatus(req(),env,async()=>new Response(null),async(url,opts)=>{const u=new URL(url);assert.equal(u.searchParams.get('head_sha'),sha);assert.equal(opts.redirect,'manual');return Response.json({workflow_runs:[{id:41,head_sha:'b'.repeat(40),head_branch:'feat/appcore-command-center',event:'push',status:'completed',conclusion:'success'},{id:42,head_sha:sha,head_branch:'feat/appcore-command-center',event:'push',status:'completed',conclusion:'success',html_url:'https://evil.invalid',actor:{email:'private'}}]})});
 const body=await r.json();assert.equal(body.status,'completed');assert.equal(body.conclusion,'success');assert.equal(body.url,'https://github.com/drkarimelshenawy/AppCore/actions/runs/42');assert.doesNotMatch(JSON.stringify(body),/private|evil/);
 const missing=await ownerOperationStatus(req(),env,async()=>new Response(null),async()=>Response.json({workflow_runs:[]}));assert.equal((await missing.json()).status,'not-observed');
});

const verifyId='hatchtracker_'+'b'.repeat(64),oldSha='c'.repeat(40),branchName='feat/appcore-command-center';
function historyFixture(status='completed',message='AppCore: approve verifyapk operation'){
 const calls=[],row={sha:oldSha,commit:{message,committer:{date:'2026-12-02T20:00:00Z'}}},content={path:'.appcore/operation-request.json',sha,encoding:'base64',content:btoa(JSON.stringify({operation:'verifyapk',notificationId:verifyId,confirm:true,invocation:'previous'}))};
 const fetchImpl=async(url,options)=>{calls.push({url,options});if(options.method==='PUT')return Response.json({commit:{sha}});if(url.includes('/commits?'))return Response.json([row]);if(url.includes('/contents/'))return Response.json(content);if(url.includes('/runs?'))return Response.json({workflow_runs:status==='not-observed'?[]:[{id:42,head_branch:branchName,head_sha:oldSha,event:'push',status,conclusion:status==='completed'?'success':null}]});throw Error('Unexpected request')};
 return {calls,fetchImpl};
}
test('central recovery only returns an exact APK identity, never a payload or a dispatch',async()=>{
 const {fetchImpl,calls}=historyFixture();const receipt=await findVerificationReceipt(verifyId,'fixture',fetchImpl);assert.equal(receipt.commit,oldSha);assert.equal(receipt.status,'completed');assert.equal(receipt.conclusion,'success');assert.equal(receipt.notificationId,undefined);assert.equal(await findVerificationReceipt('exmore_'+'b'.repeat(64),'fixture',fetchImpl),null);assert.ok(calls.every(x=>x.options.method!=='PUT'));
 const history=await recentOwnerRequests('fixture',fetchImpl);assert.equal(history.length,1);assert.equal(history[0].operation,'verifyapk');
});
test('pending or invisible prior request cannot be overwritten; exact idempotency returns original commit',async()=>{
 for(const state of ['not-observed','queued','in_progress']){const {fetchImpl,calls}=historyFixture(state);await assert.rejects(dispatchOperation({operation:'health',confirm:true},{token:'fixture',invocation:'new',fetchImpl}),e=>e.stage==='prior_request_pending');assert.ok(calls.every(x=>x.options.method!=='PUT'))}
 const {fetchImpl,calls}=historyFixture();const same=await dispatchOperation({operation:'verifyapk',notificationId:verifyId,confirm:true},{token:'fixture',invocation:'previous',fetchImpl});assert.equal(same.commit,oldSha);assert.ok(calls.every(x=>x.options.method!=='PUT'));
});
test('history endpoint requires owner authentication',async()=>{
 const req=new Request('https://example.test/api/admin/operation-history',{headers:{Origin:origin}});
 const denied=await ownerOperationHistory(req,{APPCORE_GITHUB_READ_TOKEN:'fixture'},async()=>new Response(null,{status:403}),()=>{throw Error('Unexpected fetch')});assert.equal(denied.status,403);
});

test('failure detail exposes only a known stage, not logs or injected text',()=>{assert.equal(safeFailureStage([{name:'verify-apk',conclusion:'failure',steps:[{name:'Verify owner-approved APK request',conclusion:'failure'}]}]),'apk_verification');assert.equal(safeFailureStage([{name:'verify-apk',conclusion:'failure',steps:[{name:'private token here',conclusion:'failure'}]}]),'apk_job');assert.equal(safeFailureStage([{name:'unknown',conclusion:'failure',steps:[{name:'private',conclusion:'failure'}]}]),null)});

test('completed verification retry with a descriptive title does not lock the broadcast queue',async()=>{
 const title='Retry the existing owner-approved AlTabloh APK verification only',input={operation:'broadcast',notificationId:job,confirm:true};
 const {fetchImpl,calls}=historyFixture('completed',title);
 const result=await dispatchOperation(input,{token:'fixture',invocation:'new',fetchImpl});
 assert.equal(result.status,'requested');
 const lookup=new URL(calls.find(c=>c.url.includes('/commits?')).url);
 assert.equal(lookup.searchParams.get('path'),'.appcore/operation-request.json');
 assert.equal(lookup.searchParams.get('per_page'),'1');
 assert.equal(new URL(calls.find(c=>c.url.includes('/runs?')).url).searchParams.get('head_sha'),oldSha);
 assert.equal(calls.filter(c=>c.options.method==='PUT').length,1);
 const pending=historyFixture('in_progress',title);
 await assert.rejects(dispatchOperation(input,{token:'fixture',invocation:'new',fetchImpl:pending.fetchImpl}),e=>e.stage==='prior_request_pending');
 assert.ok(pending.calls.every(c=>c.options.method!=='PUT'));
 const changed=historyFixture('completed',title);
 await assert.rejects(dispatchOperation(input,{token:'fixture',invocation:'new',fetchImpl:async(url,opts)=>url.endsWith('?ref='+oldSha)?Response.json({path:'.appcore/operation-request.json',sha:'d'.repeat(40)}):changed.fetchImpl(url,opts)}),e=>e.stage==='prior_request_changed');
 assert.ok(changed.calls.every(c=>c.options.method!=='PUT'));
});
