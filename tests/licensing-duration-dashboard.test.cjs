const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const M=60000,H=60*M,D=24*H;
const id='a'.repeat(32),other='b'.repeat(32);
async function fixture(rows=[],confirm=()=>true){
 const {licensingPanel}=await import('../dashboard/licensing.mjs');
 const dom=new JSDOM('<main></main>',{url:'https://appcore-2026.web.app'});
 const {document}=dom.window;global.window=dom.window;window.confirm=confirm;
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const card=(title,description)=>{const e=el('section');e.append(el('h2',title),el('p',description));return e;};
 const action=(label,cb)=>{const e=el('button',label);e.type='button';e.onclick=cb;return e;};
 const calls=[],root=document.querySelector('main');
 const request=async(op,data)=>{calls.push([op,data]);if(op==='licenses')return {rows};if(op==='trial-policy-read')return {autoTrial:{enabled:true,durationMs:7*D,generation:1,revokedThrough:0}};if(op==='trial-policy')return {autoTrial:{enabled:data.enabled,durationMs:data.durationMs,generation:2,revokedThrough:1}};if(op==='read')return {license:rows.find(l=>l.id===data.licenseId)};if(op==='delete')return {deleted:true,id:data.licenseId};
 if(op==='issue')return {license:{...data,id,codeSaved:false,maxDevices:1,activatedAt:null,effectiveStatus:'active'},code:'test-code'};return {};};
 root.append(licensingPanel({el,card,action,connected:true,request,endpointConfigured:true}));
 const tick=()=>new Promise(r=>setImmediate(r));await tick();
 const button=(label)=>[...root.querySelectorAll('button')].find(x=>x.textContent===label&&!x.closest('[hidden]'));
 const click=async label=>{const b=button(label);assert.ok(b,label);b.click();await tick();};
 const get=label=>root.querySelector('[aria-label="'+label+'"]');
 const set=(label,value)=>{const e=get(label);assert.ok(e,label);e.value=value;e.dispatchEvent(new dom.window.Event('change',{bubbles:true}));return e;};
 const close=()=>{dom.window.close();delete global.window};
 return {root,calls,button,click,get,set,close};
}
test('monthly, annual, custom minute/hour and permanent issue options are exact and short offline is clamped',async()=>{
 const f=await fixture();try{
 await f.click('إصدار جديد');
 f.set('طريقة التفعيل','code');
 for(const [mode,value,unit,expected,offline] of [['monthly',null,null,30*D,72*H],['annual',null,null,365*D,72*H],['custom','3','minutes',3*M,3*M],['custom','2','hours',2*H,2*H],['custom','5','days',5*D,72*H]]) {
   f.set('مدة الترخيص',mode);
   if(mode==='custom'){f.set('وحدة المدة',unit);f.set('العدد',value);assert.equal(f.get('العدد').disabled,false);}
   else assert.equal(f.get('العدد').disabled,true);
   await f.click('إصدار الترخيص');const [op,p]=f.calls.at(-1);assert.equal(op,'issue');assert.equal(p.durationMs,expected);assert.equal(p.offlineMs,offline);assert.ok(!p.permanent);
   await f.click('إغلاق');
 }
 f.set('مدة الترخيص','permanent');assert.equal(f.get('نوع الترخيص').value,'full');assert.equal(f.get('نوع الترخيص').disabled,true);
 await f.click('إصدار الترخيص');const p=f.calls.at(-1)[1];assert.equal(p.permanent,true);assert.equal(p.durationMs,null);assert.equal(p.offlineMs,72*H);
 assert.match(f.root.textContent,/دائم/);
 } finally {f.close();}
});
test('revoked record may be deleted with double confirmation; active record is unaffected',async()=>{
 const l={id,method:'code',tier:'full',effectiveStatus:'revoked',status:'revoked',email:'revoked@example.invalid',maxDevices:1,devices:[],offlineMs:72*H,issuedAt:0,durationMs:30*D,expiresAt:30*D};
 const active={...l,id:other,email:'active@example.invalid',effectiveStatus:'active',status:'active'};
 let confirms=0;const f=await fixture([l,active],()=>{confirms++;return true;});try{
 await f.click('عرض وإدارة');
 assert.ok(f.button('حذف سجل الترخيص'));
 await f.click('حذف سجل الترخيص');assert.equal(confirms,2);assert.deepEqual(f.calls.at(-1),['delete',{licenseId:id,confirm:true}]);
 assert.doesNotMatch(f.root.textContent,/revoked@example.invalid/);assert.match(f.root.textContent,/active@example.invalid/);
 await f.click('عرض وإدارة');assert.equal(f.button('حذف سجل الترخيص'),undefined);
 }finally{f.close();}
});

test('separate account/device quotas; correct code versus direct Google email list',async()=>{
 const f=await fixture();try{
 await f.click('إصدار جديد');
 f.set('طريقة التفعيل','code');f.set('عدد الحسابات','1');f.set('عدد الأجهزة','5');
 assert.match(f.root.textContent,/حساب واحد وأجهزة متعددة/);
 await f.click('إصدار الترخيص');let data=f.calls.at(-1)[1];assert.equal(data.maxAccounts,1);assert.equal(data.maxDevices,5);await f.click('إغلاق');
 f.set('عدد الحسابات','5');f.set('عدد الأجهزة','1');assert.match(f.root.textContent,/جهاز واحد وحسابات متعددة/);
 await f.click('إصدار الترخيص');data=f.calls.at(-1)[1];assert.equal(data.maxAccounts,5);assert.equal(data.maxDevices,1);assert.deepEqual(data.emails,[]);await f.click('إغلاق');
 f.set('طريقة التفعيل','gmail');f.set('عدد الحسابات','2');f.set('الحسابات Google المسموحة (بفواصل)'.replace('الحسابات Google','حسابات Google'),'a@example.com');
 const prior=f.calls.length;await f.click('إصدار الترخيص');assert.equal(f.calls.length,prior);
 f.set('حسابات Google المسموحة (بفواصل)','a@example.com، b@example.com');
 await f.click('إصدار الترخيص');data=f.calls.at(-1)[1];assert.equal(data.maxAccounts,2);assert.equal(data.maxDevices,1);assert.deepEqual(data.emails,['a@example.com','b@example.com']);await f.click('إغلاق');
 }finally{f.close();}
});

test('automatic trial policy supports both stop modes and confirms full cutoff twice',async()=>{
 let confirms=0;const f=await fixture([],()=>{confirms++;return true;});try{
 await f.click('الإعدادات والسجلات');
 assert.equal(f.get('التجربة المجانية').value,'on');
 f.set('التجربة المجانية','off');f.set('عند الإيقاف','new-only');
 await f.click('حفظ إعدادات التجربة');
 assert.deepEqual(f.calls.at(-1),['trial-policy',{enabled:false,durationMs:7*D,stopMode:'new-only'}]);
 assert.equal(confirms,1);
 f.set('عند الإيقاف','all');
 await f.click('حفظ إعدادات التجربة');
 assert.deepEqual(f.calls.at(-1),['trial-policy',{enabled:false,durationMs:7*D,stopMode:'all',confirm:true}]);
 assert.equal(confirms,3);
 }finally{f.close();}
});
