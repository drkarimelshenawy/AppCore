import {test} from 'node:test';
import assert from 'node:assert/strict';
import {operationRequest,dispatchOperation,ownerDispatch,scheduledOperations,ownerOperationsIdle,ownerOperationStatus} from './operation-dispatch.js';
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
 const r=await ownerOperationStatus(req(),env,async()=>new Response(null),async(url,opts)=>{const u=new URL(url);assert.equal(u.searchParams.get('head_sha'),sha);assert.equal(opts.redirect,'manual');return Response.json({workflow_runs:[{id:41,head_sha:'b'.repeat(40),head_branch:'feat/appcore-command-center',status:'completed',conclusion:'success'},{id:42,head_sha:sha,head_branch:'feat/appcore-command-center',status:'completed',conclusion:'success',html_url:'https://evil.invalid',actor:{email:'private'}}]})});
 const body=await r.json();assert.equal(body.status,'completed');assert.equal(body.conclusion,'success');assert.equal(body.url,'https://github.com/drkarimelshenawy/AppCore/actions/runs/42');assert.doesNotMatch(JSON.stringify(body),/private|evil/);
 const missing=await ownerOperationStatus(req(),env,async()=>new Response(null),async()=>Response.json({workflow_runs:[]}));assert.equal((await missing.json()).status,'not-observed');
});

test('exact previous commit prevents overwriting a request before its workflow appears',async()=>{
 const previous='c'.repeat(40),blob='b'.repeat(40),invocation='00000000-0000-4000-8000-000000000003';
 const old={path:'.appcore/operation-request.json',sha:blob,encoding:'base64',content:btoa(JSON.stringify({operation:'health',notificationId:'',invocation}))};
 let writes=0,completed=false;
 const mock=async(url,options)=>{
  if(options.method==='PUT'){writes++;return Response.json({commit:{sha}});}
  if(url.includes('/commits?'))return Response.json([{sha:previous}]);
  if(url.includes('/actions/'))return Response.json({workflow_runs:completed?[{head_sha:previous,head_branch:'feat/appcore-command-center',status:'completed'}]:[]});
  return Response.json(old);
 };
 await assert.rejects(dispatchOperation({operation:'analytics',confirm:true},{token:'write',readToken:'read',invocation:job,fetchImpl:mock}),e=>e.stage==='operation_busy_or_unavailable');
 assert.equal(writes,0);
 assert.equal((await dispatchOperation({operation:'health',confirm:true},{token:'write',readToken:'read',invocation,fetchImpl:mock})).commit,previous);
 completed=true;
 assert.equal((await dispatchOperation({operation:'analytics',confirm:true},{token:'write',readToken:'read',invocation:job,fetchImpl:mock})).commit,sha);
 assert.equal(writes,1);
});
