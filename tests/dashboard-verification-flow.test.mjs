import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {releaseManager} from '../dashboard/release-manager.mjs';
class Node{
 constructor(tag,text){this.tag=tag;this.textContent=text??'';this.children=[];this.hidden=false;this.disabled=false;this._value=undefined;this.files=[];this.classList={add(){}};this.events={};this.dataset={};this.attrs={}}
 append(...items){for(const item of items){if(item.parent)item.parent.children=item.parent.children.filter(x=>x!==item);item.parent=this;this.children.push(item)}}
 replaceChildren(...items){this.children=[];this._value=undefined;this.append(...items)}
 setAttribute(k,v){this.attrs[k]=v}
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
  await button(root,'طلب الفحص').onclick();assert.deepEqual(calls,['read','request']);assert.equal(button(root,'متابعة الفحص').hidden,false);assert.ok(walk(root).some(n=>n.textContent.includes('لم يتأكد بدء التشغيل')));
  state='dispatch-delayed';await button(root,'متابعة الفحص').onclick();assert.deepEqual(calls,['read','request','read']);assert.equal(button(root,'إعادة طلب الفحص').hidden,true);assert.ok(walk(root).some(n=>n.textContent.includes('تأخر تأكيد التشغيل')));assert.deepEqual(find(root,n=>n.children?.length===6&&n.children.every(c=>c.dataset.state)).children.map(n=>n.dataset.state),['done','done','unknown','pending','pending','pending']);
  state='workflow-running';await button(root,'متابعة الفحص').onclick();assert.deepEqual(calls,['read','request','read','read']);assert.equal(button(root,'إعادة طلب الفحص').hidden,true);
  state='verified';await button(root,'متابعة الفحص').onclick();assert.deepEqual(calls,['read','request','read','read','read']);
  assert.ok(list.options[1].textContent.includes('تم الفحص ✓'));assert.equal(button(root,'متابعة الفحص').hidden,true);assert.equal(button(root,'معاينة التحديث').disabled,false);
 }finally{globalThis.fetch=oldFetch;globalThis.confirm=oldConfirm}
});
const fold=(label,...nodes)=>{const d=el('details',label);d.append(...nodes);return d};
const step=(n,label,...nodes)=>{const d=el('section',label);d.append(...nodes);return d};
const badge=(label)=>el('span',label),empty=text=>el('p',text);
function extract(start,end,ctx,call){const src=fs.readFileSync('dashboard/app.js','utf8');return vm.runInNewContext(src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)))+'\n'+call,ctx)}
test('broadcast acceptance evidence is informational; owner can send after preview',async()=>{
 const calls=[],confirmations=[];let fail=false;
 const context={el,card,action,fold,step,badge,empty,confirm:()=>true,confirmScoped:(a,prompt,scope)=>{confirmations.push([a.id,prompt,scope]);return true},window:{appcoreBroadcastV2:async(op)=>{calls.push(op);if(op==='capabilities'){if(fail)throw Error('offline');return {android:{all:false,version:false},web:{all:true,version:false}}}if(op==='list')return [];if(op==='queue')return {id:'job'};if(op==='send')return {status:'requested'};throw Error('Unexpected queue')}}};
 const root=extract('function broadcastV2Panel(','function notificationWorkspace(',context,"broadcastV2Panel({id:'sona3',name:'Sona3'})");
 await flush();assert.deepEqual(calls,['capabilities','list']);assert.ok(walk(root).some(n=>n.textContent.includes('Android — الاستقبال غير مؤكد')));assert.ok(walk(root).some(n=>n.textContent==='تم التحقق من الاستقبال'));
 const title=find(root,n=>n.placeholder==='عنوان الإشعار'),body=find(root,n=>n.placeholder==='اكتب رسالة عامة بدون بيانات شخصية');title.value='Test';body.value='Fixture';button(root,'معاينة الإشعار').onclick();
 assert.equal(button(root,'إرسال الإشعار').hidden,false);assert.equal(button(root,'إرسال الإشعار').disabled,false);await button(root,'إرسال الإشعار').onclick();assert.deepEqual(calls,['capabilities','list','queue','send','list']);assert.equal(confirmations[0][0],'sona3');assert.match(confirmations[0][2],/كل المنصات/);
 await button(root,'تحديث سجل الإرسال').onclick();assert.deepEqual(calls,['capabilities','list','queue','send','list','list']);
 fail=true;await button(root,'إعادة فحص الجاهزية').onclick();assert.equal(button(root,'إرسال الإشعار').disabled,false);
});
test('notification workspace keeps one task visible and preserves drafts across task switching',()=>{
 let made=[];
 const build=k=>()=>{made.push(k);return el('section',k)};
 const ctx={el,card,action,fold,step,badge,empty,permitted:()=>true,supported:()=>false,broadcastV2Panel:build('broadcast'),sonaInstallationsPanel:build('individual'),pilotPairPanel:build('test'),bulletinPanel:build('bulletin'),navigate(){}};
 const root=extract('function notificationWorkspace(','function integrationSection(',ctx,"notificationWorkspace({id:'sona3'})");
 assert.deepEqual(made,['broadcast']);const choice=k=>find(root,n=>n.dataset.key===k);const body=k=>find(root,n=>n.tag==='section'&&n.textContent===k);
 body('broadcast').draft='keep';choice('individual').onclick();assert.equal(body('broadcast').hidden,true);assert.equal(body('individual').hidden,false);choice('broadcast').onclick();assert.equal(body('broadcast').hidden,false);assert.equal(body('broadcast').draft,'keep');assert.deepEqual(made,['broadcast','individual']);
});
test('Sona3 single-recipient preview never dispatches and only sends selected identity',async()=>{
 const calls=[];
 const ctx={el,card,action,fold,step,badge,empty,confirm:()=>true,window:{appcoreSonaInstallations:async()=>[{id:'a',platform:'android',versionCode:62010},{id:'b',platform:'web',versionCode:62000}],appcoreSonaInstallationPush:async(...args)=>{calls.push(args);return 'job'},appcoreDispatchOperation:async(...args)=>{calls.push(args);return 'commit'}}};
 const root=extract('function sonaSingleNotificationPanel(','function sonaInstallationsPanel(',ctx,'sonaSingleNotificationPanel()');
 await button(root,'عرض الأجهزة').onclick();const selects=walk(root).filter(n=>n.tag==='select');selects[0].value='web';selects[0].onchange();selects[1].value='0';selects[1].onchange();
 find(root,n=>n.placeholder==='عنوان الإشعار').value='Test';find(root,n=>n.placeholder==='رسالة عامة فقط').value='Body';button(root,'معاينة الإشعار').onclick();assert.equal(calls.length,0);
 await button(root,'إرسال للجهاز المحدد').onclick();assert.equal(calls[0][0],'b');assert.deepEqual(calls[1],['webnotify','job']);
});

test('group test only queues explicitly selected devices, never before preview',async()=>{
 const calls=[],ctx={el,card,action,step,empty,confirm:()=>true,window:{appcoreSonaInstallations:async()=>[{id:'a',platform:'android',versionCode:62015},{id:'b',platform:'android',versionCode:62015},{id:'c',platform:'android',versionCode:62015}],appcoreSonaGroupProbe:async(...x)=>{calls.push(x);return 'job'},appcoreDispatchOperation:async(...x)=>{calls.push(x);return 'commit'}}};
 const root=extract('function sonaGroupTestPanel(','function sonaSingleNotificationPanel(',ctx,'sonaGroupTestPanel()');
 await button(root,'تحميل أجهزة الاختبار').onclick();const boxes=walk(root).filter(n=>n.type==='checkbox');boxes[0].checked=true;boxes[0].onchange();assert.equal(button(root,'معاينة الاختبار').disabled,false);find(root,n=>n.placeholder==='عنوان الاختبار').value='Test';find(root,n=>n.placeholder==='رسالة اختبار عامة').value='Body';button(root,'معاينة الاختبار').onclick();assert.equal(calls.length,0);await button(root,'إرسال الاختبار الجماعي').onclick();assert.equal(JSON.stringify(calls[0][1].ids),'["a"]');assert.deepEqual(calls[1],['webnotify','job']);
});

test('reopening a verified candidate is read-only and preview is not publication',async()=>{
 const oldFetch=globalThis.fetch,oldConfirm=globalThis.confirm;globalThis.confirm=()=>true;
 const sha='c'.repeat(64),name='Sona3-prior.apk',url='https://github.com/drkarimelshenawy/Sona3/releases/download/vprior/'+name;
 globalThis.fetch=async()=>Response.json([{draft:false,prerelease:false,tag_name:'vprior',assets:[{state:'uploaded',name,browser_download_url:url,digest:'sha256:'+sha,size:42}]}]);
 const verified={projectId:'sona3',url,sha256:sha,size:42,versionCode:62101,versionName:'6.2.101',applicationId:'com.sona3.app',signerSha256:'d'.repeat(64)};
 const calls=[];const make=async()=>{const root=releaseManager({el,card,action,select,apps:[{id:'sona3',name:'Sona3',platforms:['android']}],scopeApp:'sona3',production:true,api:async(op,input)=>{calls.push(op);if(op==='publish')assert.equal(input.channel,'production');return op==='publish'?{...verified,state:'published',mode:'optional',revision:1,stopped:false}:null},verification:async(op)=>{calls.push(op==='read'?'attestation-read':op);return {record:verified,status:'verified'}},updateNotify:async()=>{calls.push('notice');return {status:'requested'}}});await flush();const channel=find(root,n=>n.label==='نوع الإصدار');channel.value='production';channel.onchange();await flush();return root};
 try{
  let root=await make();await button(root,'جلب إصدارات GitHub').onclick();
  let list=find(root,n=>n.label==='الإصدار من GitHub');list.value='0';await list.onchange();
  const states=()=>find(root,n=>n.children.length===7&&n.children.every(c=>c.dataset.state)).children.map(n=>n.dataset.state);
  assert.deepEqual(states(),['done','prior','prior','done','pending','pending','pending']);assert.equal(walk(root).filter(n=>n.textContent==='فحص سابق مكتمل').length,2);
  const requestButton=find(root,n=>n.dataset.action==='request-verification');assert.ok(requestButton,'verified candidate retains a hidden retry control');assert.equal(requestButton.hidden,true);assert.equal(find(root,n=>n.dataset.action==='follow-verification').hidden,true);assert.equal(button(root,'اعتماد ونشر الإصدار').disabled,true);
  root=await make();await button(root,'جلب إصدارات GitHub').onclick();
  list=find(root,n=>n.label==='الإصدار من GitHub');list.value='0';await list.onchange();
  assert.deepEqual(calls,['read','read','attestation-read','read','read','attestation-read']);
  assert.deepEqual(states(),['done','prior','prior','done','pending','pending','pending']);
  button(root,'معاينة التحديث').onclick();assert.equal(states()[4],'done');assert.equal(states()[5],'active');assert.ok(walk(root).some(n=>n.textContent==='بانتظار الاعتماد'));assert.equal(calls.length,6);
  const notes=find(root,n=>n.tag==='textarea'&&n.placeholder);notes.value='new notes';notes.events.input();assert.equal(states()[4],'pending');assert.equal(button(root,'اعتماد ونشر الإصدار').disabled,true);
  button(root,'معاينة التحديث').onclick();await button(root,'اعتماد ونشر الإصدار').onclick();
  assert.deepEqual(calls,['read','read','attestation-read','read','read','attestation-read','publish','notice']);assert.equal(states()[4],'done');assert.equal(states()[5],'published');assert.equal(states()[6],'active');
  assert.equal(button(root,'إيقاف التوزيع').hidden,false);assert.equal(button(root,'إعادة إرسال إشعار التحديث').hidden,false);
 }finally{globalThis.fetch=oldFetch;globalThis.confirm=oldConfirm}
});

test('published Android recovery reads notice, explicitly enables missing modules, never republishes or auto-sends',async()=>{
 const oldConfirm=globalThis.confirm;globalThis.confirm=()=>true;
 const verified={projectId:'sona3',url:'https://github.com/drkarimelshenawy/Sona3/releases/download/vprior/Sona3-prior.apk',sha256:'c'.repeat(64),size:42,versionCode:62101,versionName:'6.2.101',applicationId:'com.sona3.app',signerSha256:'d'.repeat(64)};
 const live={...verified,state:'published',mode:'optional',revision:1,stopped:false};
 let enabled=false;const calls=[];
 try{
  const root=releaseManager({el,card,action,select,apps:[{id:'sona3',name:'Sona3',platforms:['android']}],scopeApp:'sona3',production:true,api:async(op)=>{calls.push(op);assert.equal(op,'read');return live},verification:async(op)=>{assert.equal(op,'read');return {record:verified,status:'verified'}},readNotice:async()=>({id:'fixture',status:'not-requested',missing:enabled?[]:['notifications']}),enableNotice:async()=>{calls.push('enable');enabled=true},updateNotify:async()=>{calls.push('send');return {id:'fixture',status:'requested'}}});
  await flush();const channel=find(root,n=>n.label==='نوع الإصدار');channel.value='production';channel.onchange();await flush();
  const states=()=>find(root,n=>n.children.length===7&&n.children.every(c=>c.dataset.state)).children.map(n=>n.dataset.state);
  assert.deepEqual(states().slice(4),['done','published','failed']);
  const enable=button(root,'تفعيل إشعارات التحديث');assert.equal(enable.hidden,false);
  await enable.onclick();assert.equal(enable.hidden,true);assert.deepEqual(states().slice(4),['done','published','pending']);assert.deepEqual(calls,['read','read','enable']);
  await button(root,'إعادة إرسال إشعار التحديث').onclick();assert.deepEqual(calls,['read','read','enable','send']);assert.equal(states()[6],'active');
 }finally{globalThis.confirm=oldConfirm}
});

test('CashTracker preview and history expose scoped presentation, changing mode invalidates confirmation',async()=>{
 const calls=[],inputs=[],confirmations=[];
 const context={el,card,action,fold,step,badge,empty,confirm:()=>true,confirmScoped:(a,prompt,scope)=>{confirmations.push(scope);return true},window:{appcoreBroadcastV2:async(op,input)=>{
  calls.push(op);inputs.push(input);
  if(op==='capabilities')return {android:{all:false,version:false}};
  if(op==='list')return [{id:'fixture',projectId:'cashtracker',platform:'android',audience:'all',versionCode:0,presentation:'external',title:'Notice history',body:'Fixture',status:'queued'}];
  if(op==='queue')return {id:'job'};if(op==='send')return {status:'requested'};throw Error('Unexpected operation');
 }}};
 const root=extract('function broadcastV2Panel(','function notificationWorkspace(',context,"broadcastV2Panel({id:'cashtracker',name:'CashTracker'})");
 await flush();assert.deepEqual(calls,['capabilities','list']);
 const mode=find(root,n=>n.tag==='select'&&n.options.some(o=>o.value==='internal'));
 assert.deepEqual(mode.options.map(o=>o.textContent),['داخل وخارج البرنامج','داخل البرنامج','إشعار خارجي']);
 assert.equal(mode.value,'both');assert.ok(walk(root).some(n=>n.textContent.includes('النسخ المشتركة الداعمة لاختيار مكان الإشعار فقط')));
 find(root,n=>n.placeholder==='عنوان الإشعار').value='Test';find(root,n=>n.placeholder==='اكتب رسالة عامة بدون بيانات شخصية').value='Fixture';
 mode.value='internal';mode.events.input();button(root,'معاينة الإشعار').onclick();
 assert.deepEqual(calls,['capabilities','list']);assert.ok(walk(root).some(n=>n.textContent.includes('داخل البرنامج · النسخ المشتركة الداعمة')));
 mode.value='external';mode.events.input();assert.equal(button(root,'إرسال الإشعار').hidden,true);
 mode.value='internal';mode.events.input();button(root,'معاينة الإشعار').onclick();await button(root,'إرسال الإشعار').onclick();
 assert.equal(inputs[calls.indexOf('queue')].presentation,'internal');assert.match(confirmations[0],/داخل البرنامج/);
 assert.deepEqual(calls,['capabilities','list','queue','send','list']);
 const other=extract('function broadcastV2Panel(','function notificationWorkspace(',context,"broadcastV2Panel({id:'exmore',name:'ExMore'})");
 await flush();assert.equal(find(other,n=>n.tag==='select'&&n.options.some(o=>o.value==='internal')),undefined);
});

test('new release wizard keeps candidate verification and approval gates and older versions searchable',async()=>{
 const oldFetch=globalThis.fetch,oldConfirm=globalThis.confirm;globalThis.confirm=()=>true;
 const release=n=>({draft:false,prerelease:false,tag_name:'v1.0.'+n,assets:[{state:'uploaded',name:'CashTracker-1.0.'+n+'.apk',browser_download_url:'https://github.com/drkarimelshenawy/CashTracker/releases/download/v1.0.'+n+'/CashTracker-1.0.'+n+'.apk',digest:'sha256:'+'a'.repeat(64),size:42}]});
 globalThis.fetch=async()=>Response.json([1,8,3,12,10,5,2,11].map(release));
 const calls=[];
 try{
  const root=releaseManager({el,card,action,select,apps:[{id:'cashtracker',name:'CashTracker',platforms:['android']}],scopeApp:'cashtracker',api:async(op)=>{calls.push(op);return null},production:true,verification:async()=>({status:'not-requested'})});
  await flush();const next=button(root,'التالي');assert.equal(next.disabled,false);next.onclick();assert.equal(next.disabled,true);
  await button(root,'جلب إصدارات GitHub').onclick();const assets=find(root,n=>n.label==='الإصدار من GitHub');
  assert.equal(assets.options.length,6);assert.match(assets.options[1].textContent,/1\.0\.12/);assert.match(assets.options[2].textContent,/1\.0\.11/);
  button(root,'عرض أرشيف الإصدارات').onclick();assert.equal(assets.options.length,9);
  const search=find(root,n=>n.placeholder==='بحث في الإصدارات المتاحة');search.value='1.0.3.apk';search.events.input();assert.equal(assets.options.length,2);assert.match(assets.options[1].textContent,/1\.0\.3/);
  assert.ok(walk(root).some(n=>n.textContent.includes('CashTracker يعتمد ملفات GitHub الرسمية فقط')));
  button(root,'سجل الإصدارات').onclick();assert.equal(button(root,'التالي').parent.hidden,true);button(root,'تحديث جديد').onclick();assert.equal(next.disabled,true);
  assert.deepEqual(calls,['read']);assert.equal(button(root,'اعتماد ونشر الإصدار').disabled,true);
 }finally{globalThis.fetch=oldFetch;globalThis.confirm=oldConfirm}
});

test('notification log is separate, displays five records, and searches older entries without writing',async()=>{
 const rows=Array.from({length:8},(_,i)=>({id:'log'+i,platform:'android',audience:i%2?'update':'all',title:'Notice '+i,body:'Body '+i,status:'accepted_by_fcm'}));
 const calls=[];const ctx={el,card,action,fold,step,badge,empty,confirm:()=>true,confirmScoped:()=>true,window:{appcoreBroadcastV2:async op=>{calls.push(op);if(op==='capabilities')return {};if(op==='list')return rows;throw Error('no writes')}}};
 const root=extract('function broadcastV2Panel(','function notificationWorkspace(',ctx,"broadcastV2Panel({id:'cashtracker',name:'CashTracker'})");await flush();
 const records=()=>walk(root).filter(n=>n.tag==='details'&&n.children[0]?.tag==='summary'&&n.children[0]?.children?.[0]?.tag==='span'&&n.children[0]?.children[0]?.children?.[0]?.tag==='strong');
 assert.equal(records().length,8);assert.equal(records().filter(n=>!n.hidden).length,5);
 button(root,'سجل الإرسال').onclick();button(root,'عرض الأرشيف المتاح').onclick();assert.equal(records().filter(n=>!n.hidden).length,8);
 const search=find(root,n=>n.placeholder==='بحث في سجل الإرسال');search.value='Notice 7';search.events.input();assert.equal(records().filter(n=>!n.hidden).length,1);
 button(root,'إرسال جديد').onclick();assert.deepEqual(calls,['capabilities','list']);
 assert.equal(walk(root).some(n=>n.textContent.includes('حد Web')),false);
 button(root,'فحص الجاهزية').onclick();assert.equal(button(root,'إعادة فحص الجاهزية').parent.hidden,false);assert.deepEqual(calls,['capabilities','list']);
});

test('CashTracker post-update notice automatically includes developer intro only on verified publication',async()=>{
 const oldFetch=globalThis.fetch,oldConfirm=globalThis.confirm;globalThis.confirm=()=>true;
 const sha='d'.repeat(64),name='CashTracker-1.0.9.apk',url='https://github.com/drkarimelshenawy/CashTracker/releases/download/v1.0.9/'+name;
 globalThis.fetch=async()=>Response.json([{draft:false,prerelease:false,tag_name:'v1.0.9',assets:[{state:'uploaded',name,browser_download_url:url,digest:'sha256:'+sha,size:42}]}]);
 const verified={projectId:'cashtracker',url,sha256:sha,size:42,versionCode:10,versionName:'1.0.9',applicationId:'com.cashtracker.app',signerSha256:'a'.repeat(64)};
 let published=null;const calls=[];
 try{
  const root=releaseManager({el,card,action,select,apps:[{id:'cashtracker',name:'CashTracker',platforms:['android']}],scopeApp:'cashtracker',production:true,
   api:async(op,input)=>{calls.push(op);if(op==='publish'){published=input;return {...verified,state:'published',mode:'optional',revision:1,stopped:false}}return null},
   verification:async()=>({record:verified,status:'verified'})});
  await flush();await button(root,'جلب إصدارات GitHub').onclick();
  const list=find(root,n=>n.label==='الإصدار من GitHub');list.value='0';await list.onchange();
  const label=find(root,n=>n.tag==='label'&&n.textContent==='إرفاق إشعار ما بعد التحديث');
  const enabled=label.children[0]; assert.equal(enabled.disabled,false);assert.equal(!!enabled.checked,false);
  const body=find(root,n=>n.placeholder==='اكتب الجديد الذي سيظهر بعد تثبيت الإصدار');
  enabled.checked=true;enabled.events.input();assert.equal(body.hidden,false);
  button(root,'معاينة التحديث').onclick();assert.equal(button(root,'اعتماد ونشر الإصدار').disabled,true);
  body.value='تحديث تجريبي';body.events.input();assert.ok(!walk(root).some(n=>n.tag==='label'&&n.textContent==='عرض مقدمة شعار المطور'));
  button(root,'معاينة التحديث').onclick();assert.equal(published,null);assert.ok(walk(root).some(n=>n.textContent==='تحديث تجريبي'));
  await button(root,'اعتماد ونشر الإصدار').onclick();
  assert.deepEqual(published.postUpdateNotice,{enabled:true,body:'تحديث تجريبي',developerIntro:true});
  assert.deepEqual(calls,['read','publish']);
 }finally{globalThis.fetch=oldFetch;globalThis.confirm=oldConfirm}
});

test('ExMore vc103 post-update notice automatically includes developer intro only on verified publication',async()=>{
 const oldFetch=globalThis.fetch,oldConfirm=globalThis.confirm;globalThis.confirm=()=>true;
 const sha='d'.repeat(64),name='ExMore-4.4.7.apk',url='https://github.com/drkarimelshenawy/todo-shift-android/releases/download/synthetic-test/'+name;
 globalThis.fetch=async()=>Response.json([{draft:false,prerelease:false,tag_name:'synthetic-test',assets:[{state:'uploaded',name,browser_download_url:url,digest:'sha256:'+sha,size:42}]}]);
 const verified={projectId:'exmore',url,sha256:sha,size:42,versionCode:103,versionName:'4.4.7',applicationId:'com.exmore.app',signerSha256:'aecf41e372d7204dacf6ebb93f02414b265c8d97fd5508023287aa2fc6da6ea9'};
 let published=null;const calls=[];
 try{
  const root=releaseManager({el,card,action,select,apps:[{id:'exmore',name:'ExMore',platforms:['android']}],scopeApp:'exmore',production:true,
   api:async(op,input)=>{calls.push(op);if(op==='publish'){published=input;return {...verified,state:'published',mode:'optional',revision:1,stopped:false}}return null},
   verification:async()=>({record:verified,status:'verified'})});
  await flush();
  const channel=find(root,n=>n.label==='نوع الإصدار');
  const noticePanel=find(root,n=>n.tag==='label'&&n.textContent==='إرفاق إشعار ما بعد التحديث').parent;
  assert.equal(noticePanel.hidden,true);
  channel.value='production';await channel.onchange();await flush();
  await button(root,'جلب إصدارات GitHub').onclick();
  const list=find(root,n=>n.label==='الإصدار من GitHub');list.value='0';await list.onchange();
  const label=find(root,n=>n.tag==='label'&&n.textContent==='إرفاق إشعار ما بعد التحديث');
  const enabled=label.children[0]; assert.equal(enabled.disabled,false);assert.equal(!!enabled.checked,false);
  const body=find(root,n=>n.placeholder==='اكتب الجديد الذي سيظهر بعد تثبيت الإصدار');
  enabled.checked=true;enabled.events.input();assert.equal(body.hidden,false);
  button(root,'معاينة التحديث').onclick();assert.equal(button(root,'اعتماد ونشر الإصدار').disabled,true);
  body.value='تحديث تجريبي';body.events.input();assert.ok(!walk(root).some(n=>n.tag==='label'&&n.textContent==='عرض مقدمة شعار المطور'));
  button(root,'معاينة التحديث').onclick();assert.equal(published,null);assert.ok(walk(root).some(n=>n.textContent==='تحديث تجريبي'));
  await button(root,'اعتماد ونشر الإصدار').onclick();
  assert.deepEqual(published.postUpdateNotice,{enabled:true,body:'تحديث تجريبي',developerIntro:true});
  assert.deepEqual(calls,['read','read','readDraft','publish']);
 }finally{globalThis.fetch=oldFetch;globalThis.confirm=oldConfirm}
});

test('ExMore prepared prerelease vc103 is selected by exact attestation; older same-name vc86 is blocked',async()=>{
 const oldFetch=globalThis.fetch,oldConfirm=globalThis.confirm;globalThis.confirm=()=>true;
 const prefix='https://github.com/drkarimelshenawy/todo-shift-android/releases/download/';
 const apk=(vc,size,sha,tag='v4.4.7-vc'+vc)=>({projectId:'exmore',versionCode:vc,versionName:vc===102?'4.4.6':'4.4.7',applicationId:'com.exmore.app',url:prefix+tag+'/ExMore.apk',sha256:sha.repeat(64),size,signerSha256:'a'.repeat(64)});
 const verified=apk(103,23823408,'d','v4.4.7-vc103-candidate'),old=apk(86,22564137,'e'),live={...apk(102,23757872,'c'),state:'published',revision:18,mode:'optional'};
 const draft={...verified,platform:'android',channel:'production',state:'prepared',notes:'new draft',revision:1};
 globalThis.fetch=async()=>Response.json([old,verified].map(a=>({draft:false,prerelease:a===verified,tag_name:a.url.split('/').at(-2),assets:[{name:'ExMore.apk',state:'uploaded',browser_download_url:a.url,size:a.size,digest:'sha256:'+a.sha256}]})));
 const calls=[];let submitted=null;
 try{
  const root=releaseManager({el,card,action,select,apps:[{id:'exmore',name:'ExMore',platforms:['android']}],scopeApp:'exmore',production:true,
   api:async(op,input)=>{calls.push(op);if(op==='read')return live;if(op==='readDraft')return draft;if(op==='publish'){submitted=input;return {...verified,state:'published',revision:19,mode:'optional'}}throw Error('unexpected '+op)},
   verification:async(op,project,c)=>{assert.equal(op,'read');return {record:[verified,old,live].find(a=>a.sha256===(c.sha256||c.digest.slice(7)))};}});
  await flush();const channel=find(root,n=>n.label==='نوع الإصدار');channel.value='production';channel.onchange();await flush();
  assert.ok(walk(root).some(n=>n.textContent.includes('4.4.7 (103)')));
  await button(root,'جلب إصدارات GitHub').onclick();
  const list=find(root,n=>n.label==='الإصدار من GitHub');
  assert.equal(list.value,'0');assert.match(list.options[1].textContent,/\(103\)/);
  list.value='1';await list.onchange();
  assert.equal(button(root,'معاينة التحديث').disabled,true);assert.equal(button(root,'اعتماد ونشر الإصدار').disabled,true);
  await button(root,'اعتماد ونشر الإصدار').onclick();assert.equal(submitted,null);
  list.value='0';await list.onchange();button(root,'معاينة التحديث').onclick();assert.equal(submitted,null);
  assert.ok(walk(root).some(n=>n.textContent.includes('4.4.7 (103)')));
  assert.equal(button(root,'اعتماد ونشر الإصدار').disabled,false);
  assert.equal(calls.includes('publish'),false);
 }finally{globalThis.fetch=oldFetch;globalThis.confirm=oldConfirm}
});
