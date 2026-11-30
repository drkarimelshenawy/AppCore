import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {releaseManager} from '../dashboard/release-manager.mjs';
class Node{
 constructor(tag,text){this.tag=tag;this.textContent=text??'';this.children=[];this.hidden=false;this.disabled=false;this._value=undefined;this.files=[];this.classList={add(){}};this.events={}}
 append(...items){for(const item of items){if(item.parent)item.parent.children=item.parent.children.filter(x=>x!==item);item.parent=this;this.children.push(item)}}
 replaceChildren(...items){this.children=[];this._value=undefined;this.append(...items)}
 setAttribute(){}
 addEventListener(k,f){this.events[k]=f}
 get options(){return this.children.filter(x=>x.tag==='option')}
 get value(){return this._value??(this.tag==='select'?(this.options[0]?.value??''):'')}
 set value(v){this._value=String(v)}
 get selectedOptions(){return this.options.filter(x=>x.value===this.value)}
}
const el=(tag,text)=>new Node(tag,text),card=(title,desc)=>{const n=el('section');n.append(el('h2',title),el('p',desc));return n},action=(label,fn)=>{const n=el('button',label);n.onclick=fn;return n},select=(entries,label)=>{const n=el('select');n.label=label;for(const [k,v] of entries){const o=el('option',v);o.value=k;n.append(o)}return n};
const walk=n=>[n,...n.children.flatMap(walk)],find=(root,fn)=>walk(root).find(fn),button=(root,label)=>find(root,n=>n.tag==='button'&&n.textContent===label);
const flush=()=>new Promise(r=>setImmediate(r));
test('APK selection never dispatches; request and read-only follow are separate, then verified label replaces pending',async()=>{
 const oldFetch=globalThis.fetch,oldConfirm=globalThis.confirm;globalThis.confirm=()=>true;
 const sha='a'.repeat(64),name='Sona3-test.apk',url='https://github.com/drkarimelshenawy/Sona3/releases/download/vtest/'+name;
 globalThis.fetch=async()=>Response.json([{draft:false,prerelease:false,tag_name:'vtest',assets:[{state:'uploaded',name, browser_download_url:url,digest:'sha256:'+sha,size:42}]}]);
 const calls=[];let state='not-requested';
 const verified={projectId:'sona3',url,sha256:sha,size:42,versionCode:62099,versionName:'6.2.99',applicationId:'com.sona3.app',signerSha256:'b'.repeat(64)};
 try{
  const root=releaseManager({el,card,action,select,apps:[{id:'sona3',name:'Sona3',platforms:['android','web']}],scopeApp:'sona3',api:async()=>null,production:true,onNotify(){},verification:async(op)=>{calls.push(op);if(op==='request'){state='requested';return {status:state}}return state==='verified'?{record:verified,status:state}:{status:state}}});
  await flush();await button(root,'جلب إصدارات GitHub').onclick();
  const list=find(root,n=>n.label==='ملفات GitHub'||n.label==='الإصدار من GitHub');list.value='0';await list.onchange();
  assert.deepEqual(calls,['read']);assert.equal(button(root,'طلب الفحص').hidden,false);assert.equal(button(root,'متابعة الفحص').hidden,true);
  await button(root,'طلب الفحص').onclick();assert.deepEqual(calls,['read','request']);assert.equal(button(root,'متابعة الفحص').hidden,false);assert.ok(walk(root).some(n=>n.textContent.includes('جارٍ الفحص')));
  state='queued';await button(root,'متابعة الفحص').onclick();assert.deepEqual(calls,['read','request','read']);
  state='verified';await button(root,'متابعة الفحص').onclick();assert.deepEqual(calls,['read','request','read','read']);
  assert.ok(list.options[1].textContent.includes('تم الفحص ✓'));assert.equal(button(root,'متابعة الفحص').hidden,true);assert.equal(button(root,'معاينة رسالة التحديث').disabled,false);
 }finally{globalThis.fetch=oldFetch;globalThis.confirm=oldConfirm}
});
test('broadcast auto-checks readiness, permits preview before acceptance, blocks queue',async()=>{
 const src=fs.readFileSync('dashboard/app.js','utf8'),start=src.indexOf('function broadcastV2Panel('),end=src.indexOf('function integrationSection(',start),calls=[];
 const context={el,card,action,fold:(label,n)=>{const d=el('details',label);d.append(n);return d},empty:text=>el('p',text),confirm:()=>true,window:{appcoreBroadcastV2:async(op)=>{calls.push(op);if(op==='capabilities')return {android:{all:false,version:false},web:{all:true,version:false}};if(op==='list')return [];throw Error('Unexpected queue')}}};
 const root=vm.runInNewContext(src.slice(start,end)+"\nbroadcastV2Panel({id:'sona3',name:'Sona3'})",context);
 await flush();assert.deepEqual(calls,['capabilities','list']);assert.ok(walk(root).some(n=>n.textContent.includes('Android — لم يُعتمد')));assert.ok(walk(root).some(n=>n.textContent.includes('Web — معتمد')));
 const title=find(root,n=>n.placeholder==='عنوان الإشعار'),body=find(root,n=>n.placeholder==='الرسالة');title.value='Test';body.value='Fixture';button(root,'معاينة الإشعار').onclick();
 assert.equal(button(root,'إنشاء الطلب المعتمد').hidden,false);assert.equal(button(root,'إنشاء الطلب المعتمد').disabled,true);await button(root,'إنشاء الطلب المعتمد').onclick();assert.deepEqual(calls,['capabilities','list']);
});
