import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {centralAsset} from '../dashboard/apk-trust.mjs';
import {confirmPublicBytes} from '../scripts/releases/verify-request.mjs';

const bytes=Buffer.from('exact verified APK byte fixture');
const sha256=createHash('sha256').update(bytes).digest('hex');
const row={projectId:'altabloh',sha256,size:bytes.length,url:centralAsset('altabloh',sha256).url};
test('accepts exact bytes through an anonymous approved asset redirect',async()=>{
 const calls=[];
 await confirmPublicBytes(row,async (url,options)=>{
  assert.equal(options.redirect,'manual');
  assert.equal(new Headers(options.headers).has('authorization'),false);
  calls.push(url.hostname);
  return calls.length===1?Response.redirect('https://release-assets.githubusercontent.com/test',302):new Response(bytes);
 });
 assert.deepEqual(calls,['github.com','release-assets.githubusercontent.com']);
});
test('rejects a private or redirected-to-unapproved destination',async()=>{
 await assert.rejects(confirmPublicBytes(row,async()=>new Response(null,{status:404})),/HTTP 404/);
 await assert.rejects(confirmPublicBytes(row,async()=>Response.redirect('https://example.com/file',302)),/Unexpected public asset host/);
 await assert.rejects(confirmPublicBytes({...row,url:'https://example.com/file'},async()=>new Response(bytes)),/Invalid public artifact/);
});
test('rejects incorrect hashes, oversize, incomplete and partial bodies',async()=>{
 await assert.rejects(confirmPublicBytes(row,async()=>new Response(Buffer.alloc(bytes.length))),/bytes do not match/);
 await assert.rejects(confirmPublicBytes(row,async()=>new Response(Buffer.alloc(bytes.length+1))),/Oversized/);
 await assert.rejects(confirmPublicBytes(row,async()=>new Response(bytes.subarray(1))),/bytes do not match/);
 await assert.rejects(confirmPublicBytes(row,async()=>new Response(bytes,{status:206})),/HTTP 206/);
});
