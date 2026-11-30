import test from 'node:test';
import assert from 'node:assert/strict';
import {ownerApkUpload} from './apk-upload.js';
import {centralAsset} from '../dashboard/apk-trust.mjs';
import {checkStagedRelease} from '../scripts/releases/verify-request.mjs';
const sha='a'.repeat(64),spec=centralAsset('sona3',sha),url='https://worker.example/api/admin/apk-upload?project=sona3&sha='+sha+'&size=3',origin='https://appcore-2026.web.app';
const env={APPCORE_APK_UPLOAD_ENABLED:'true',APPCORE_OPERATION_TOKEN:'fixture'};
const owner=async()=>new Response(null,{status:200});
const asset={id:11,name:'signed.apk',state:'uploaded',size:3,digest:'sha256:'+sha};
const release={id:12,tag_name:spec.tag,draft:true,assets:[]};
test('owner and enable gate precede upstream access',async()=>{
 const req=()=>new Request(url,{headers:{Origin:origin}});
 const no=async()=>{throw Error('must not call upstream')};
 assert.equal((await ownerApkUpload(req(),env,async()=>new Response(null,{status:403}),{fetchImpl:no})).status,403);
 assert.equal((await ownerApkUpload(req(),{},owner,{fetchImpl:no})).status,503);
});
test('existing staged asset recovers without a second upload',async()=>{
 const r=await ownerApkUpload(new Request(url,{headers:{Origin:origin}}),env,owner,{fetchImpl:async()=>Response.json([{...release,assets:[asset]}])});
 assert.equal(r.status,200);assert.equal((await r.json()).assetId,11);
});
test('new file creates only a private draft and streams exact bytes',async()=>{
 const calls=[];
 const fetchImpl=async(u,o)=>{calls.push({u,o});if(calls.length===1)return Response.json([]);if(calls.length===2){assert.equal(JSON.parse(o.body).draft,true);return Response.json(release);}assert.deepEqual([...new Uint8Array(await new Response(o.body).arrayBuffer())],[1,2,3]);return Response.json(asset);};
 const req=new Request(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/octet-stream','X-AppCore-Confirm':'stage-and-verify'},body:new Uint8Array([1,2,3])});
 const r=await ownerApkUpload(req,env,owner,{fetchImpl,stream:()=>new TransformStream()});
 assert.equal(r.status,201);assert.equal(calls.length,3);
});
test('trusted runner refuses changed staged bytes or extra asset',()=>{
 const row={projectId:'sona3',sha256:sha,size:3,releaseId:12,assetId:11};
 assert.equal(checkStagedRelease(row,{...release,assets:[asset]}).id,11);
 assert.throws(()=>checkStagedRelease(row,{...release,assets:[{...asset,digest:'sha256:'+'b'.repeat(64)}]}));
 assert.throws(()=>checkStagedRelease(row,{...release,assets:[asset,asset]}));
});
