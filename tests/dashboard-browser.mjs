import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
import {approvedApks} from '../dashboard/verified-apks.mjs';
const signed=process.env.APPCORE_SIGNED_APK, full=Boolean(signed&&process.env.FIRESTORE_EMULATOR_HOST);
let env, release, notice, dispatchCalls=0;
const verified=approvedApks[0];
if(full){
 const firebase=await import('firebase/firestore');
 const {initializeTestEnvironment}=await import('@firebase/rules-unit-testing');
 const {centralReleaseStore}=await import('../dashboard/central-release.mjs');
 const {centralNotifications}=await import('../dashboard/central-operations.mjs');
 const rules=await readFile('firestore.rules','utf8');
 env=await initializeTestEnvironment({projectId:'demo-appcore',firestore:{rules}});
 await env.clearFirestore();
 const owner=rules.match(/request.auth.uid == '([^']+)'/)[1];
 const db=env.authenticatedContext(owner).firestore();
 await firebase.setDoc(firebase.doc(db,'apps','exmore'),{modules:['notifications']});
 const args={...firebase,db,assertOwner:()=>()=>{}};
 release=centralReleaseStore({...args,publicOrigin:()=>false});
 notice=centralNotifications({...args,dispatch:async()=>{dispatchCalls++;throw Error('Isolated runner: no real send')}});
}

const root=resolve('dashboard'),server=createServer(async(req,res)=>{
 try{const p=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname==='/'
 ?'/index.html':new URL(req.url,'http://localhost').pathname));if(!p.startsWith(root+sep))throw Error('path');const body=await readFile(p);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[extname(p)]||'application/octet-stream');res.end(body)}catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const review=process.env.APPCORE_VISUAL_REVIEW==='1';
const browser=await chromium.launch({headless:!review});const failures=[];
const fixture=`
window.__calls=[];
const stamp={toDate:()=>new Date('2026-11-28T02:12:00Z')};
window.appcoreHealthRuns=async()=>[{createdAt:stamp,failed:0,results:[{name:'gateway',ok:true,latencyMs:136},{name:'web',ok:true,latencyMs:300}]}];
window.appcoreDrafts=async()=>[];window.appcoreDevices=async()=>[];
window.appcoreBulletin=async(id,mode,v)=>{window.__calls.push([mode,v?.scope]);return {revision:0,active:false}};
window.appcoreConfigDraft=async()=>({revision:1,config:{maintenance:false,flags:{}}});
window.appcorePublishConfig=async(...x)=>{window.__calls.push(['publishConfig',...x]);return {revision:2}};
window.appcoreOperationalQueue=async(id,op,input)=>{window.__calls.push(['queue',id,op,input]);return op==='queue'?'b'.repeat(8)+'-bbbb-4bbb-8bbb-'+ 'b'.repeat(12):[]};window.appcoreOperationStatus=async commit=>({commit,status:'completed',conclusion:'success'});window.appcoreWebPush=async()=>[];window.appcoreSonaInstallations=async()=>[];window.appcoreDiagnosticSnapshot=async()=>null;
window.appcoreCall=async(name)=>name==='getAnalyticsSummary'?{status:'available',rows:[{id:'2026-11-27',activeUsers:3,sessions:4,eventCount:8}],web:{status:'no-data',rows:[]}}:{items:[],entries:[],alerts:[],issues:[]};
window.appcoreExternalStatus=async()=>({github:{status:'not-configured'},sentry:{status:'not-configured'}});
window.appcoreDispatchOperation=async(op)=>{window.__calls.push(['dispatch',op]);return 'a'.repeat(40)};
window.appcoreExmorePushDevices=async()=>[];
window.appcoreRegisteredDevices=async()=>({active24h:1,sampled:1,rows:[]});
window.appcoreSimpleRelease=async()=>null;
window.appcoreSimpleOverview=async()=>null;
window.appcoreSimpleAliases=async()=>({});
window.appcoreSimpleNotifications={list:async()=>[],submit:async input=>{
 window.__calls.push(['queue',input]);window.__calls.push(['dispatch','notify']);return 'fixture';
}};
window.__session=(connected=true)=>window.dispatchEvent(new CustomEvent('appcore-data',{detail:{connected,apps:connected?[{id:'exmore',name:'ExMore',projectId:'exmore',applicationId:'com.exmore.app',platforms:['android'],connected:true},{id:'3al-tabloh',name:'ع التابلوه',projectId:'altabloh',platforms:['android','web'],connected:true}]:[]}}));
document.querySelector('#login').disabled=false;
`;
async function run(width,height){
 const page=await browser.newPage({viewport:{width,height}});page.on('pageerror',e=>failures.push(e.message));
 await page.route('**/auth.js?*',route=>route.fulfill({status:200,contentType:'text/javascript',body:fixture+(full?`
 const originalSession=window.__session;
 window.__session=(connected=true)=>{originalSession(connected);if(connected)window.dispatchEvent(new CustomEvent('appcore-data',{detail:{connected:true,apps:[
 {id:'exmore',name:'ExMore',connected:true,platforms:['android']},{id:'3al-tabloh',name:'ع التابلوه',connected:true,platforms:['android','web']},
 {id:'sona3',name:'Sona3',connected:true,modules:['releases'],platforms:['android','web']} ]}}))};
 const request=async (method,data)=>{const r=await fetch('/__phase3/'+method,{method:'POST',body:JSON.stringify(data)});const result=await r.json();if(!r.ok)throw Error(result.error);return result};
 window.appcoreSimpleRelease=(command,input)=>request('release',{command,input});
 window.appcoreSimpleNotifications={list:()=>request('list',{}),submit:async input=>{
 const id=await request('submit',input);window.__calls.push(['queue',input],['dispatch',id]);return id;
 },cancel:id=>request('cancel',id)};
 `:'')}));

 await page.route(url=>!url.href.startsWith(base),route=>route.abort());
 if(full){
  await page.route('**/__phase3/*',async route=>{
   try{
    const method=new URL(route.request().url()).pathname.split('/').at(-1);
    const input=route.request().postDataJSON();
    const result=await (method==='release'?release(input.command,input.input):method==='list'?notice.list():method==='cancel'?notice.cancel(input):notice.submit(input));
    await route.fulfill({json:result??null});
   }catch(error){await route.fulfill({status:400,json:{error:error.message}})}
  });
  await page.route('https://api.github.com/repos/drkarimelshenawy/Sona3/releases?per_page=20',route=>route.fulfill({
   headers:{'Access-Control-Allow-Origin':'*'},json:[{tag_name:verified.tag,assets:[{name:verified.url.split('/').at(-1),state:'uploaded',
   browser_download_url:verified.url,size:verified.size,digest:'sha256:'+verified.sha256}]}]
  }));
 }

 await page.goto(base);await page.waitForFunction(()=>typeof window.__session==='function');
 if(review){await page.evaluate(()=>window.__session());await page.pause();await page.close();return}
 assert.equal(await page.locator('#nav button').count(),7);
 assert.equal(await page.locator('img[src="./brand.svg"]').first().evaluate(x=>x.complete&&x.naturalWidth>0),true);
 await page.evaluate(()=>window.__session());await page.locator('.service-row').first().waitFor();
 assert.match(await page.locator('main').innerText(),/2 \/ 2 سليمة/);
 async function go(key){if(width<=850)await page.locator('#menu').click();await page.locator('#nav button[data-key="'+key+'"]').click();await page.waitForFunction(k=>location.hash==='#'+k,key);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'horizontal overflow '+key+' '+width)}
 await go('apps');
 for(const id of ['exmore','3al-tabloh']){const image=page.locator('img[src="./app-logos/'+id+'.png"]').first();await image.waitFor();await image.evaluate(x=>x.decode());assert.ok(await image.evaluate(x=>x.naturalWidth>=48));}
 await page.getByRole('button',{name:'إدارة التطبيق',exact:true}).first().click();
 assert.equal(await page.getByRole('tab').count(),0);
 await go('notifications');
 await page.getByPlaceholder('عنوان الإشعار').fill('اختبار');await page.getByPlaceholder('نص الإشعار').fill('رسالة اختبار');
 await page.getByRole('button',{name:'معاينة النطاق'}).click();assert.match(await page.locator('.simple-preview').innerText(),/أجهزة الاختبار فقط/);
 page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'تأكيد الإرسال لهذا النطاق'}).click();assert.equal(await page.evaluate(()=>window.__calls.filter(c=>c[0]==='queue').length),0);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'تأكيد الإرسال لهذا النطاق'}).click();await page.waitForFunction(()=>window.__calls.some(c=>c[0]==='dispatch'));
 if(full){
  await page.getByText('تعذر تأكيد بدء التشغيل',{exact:false}).waitFor();
  await page.reload();await page.waitForFunction(()=>typeof window.__session==='function');await page.evaluate(()=>window.__session());
  await page.getByText('تعذر تأكيد بدء التشغيل',{exact:false}).waitFor();
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'إلغاء الطلب غير المرسل'}).click();
  await page.getByText('ملغى',{exact:false}).waitFor();
 }
 await go('settings');await page.getByRole('button',{name:'تحميل الإعدادات'}).click();assert.equal(await page.getByLabel('البيئة').inputValue(),'pilot');
 await page.getByLabel('وضع الصيانة').waitFor();
 assert.equal(await page.getByRole('button',{name:'نشر الإعدادات'}).isDisabled(),true);
 await page.getByRole('button',{name:'معاينة التغييرات'}).click();assert.equal(await page.getByRole('button',{name:'نشر الإعدادات'}).isEnabled(),true);
 await page.getByLabel('وضع الصيانة').check();assert.equal(await page.getByRole('button',{name:'نشر الإعدادات'}).isDisabled(),true);
 await page.getByRole('button',{name:'الأجهزة وأجهزتي',exact:true}).click();assert.equal(await page.getByRole('button',{name:'تحميل الإعدادات'}).count(),0);
 await page.getByRole('button',{name:'التحكم عن بُعد',exact:true}).click();
 await go('updates');await page.getByRole('heading',{name:'مركز الإصدارات'}).waitFor();assert.match(await page.locator('main').innerText(),/اختياري/);
 assert.equal(await page.locator('.release-step').count(),4);
 assert.equal(await page.locator('.release-advanced').filter({has:page.getByText('خيارات متقدمة',{exact:true})}).evaluate(x=>x.open),false);
 assert.equal(await page.getByLabel('اختيار APK').isVisible(),false);
 assert.deepEqual(await page.getByRole('combobox',{name:'سياسة التحديث'}).locator('option').evaluateAll(nodes=>nodes.map(n=>n.value)),['optional']);
 await page.getByRole('combobox',{name:'التطبيق',exact:true}).selectOption('3al-tabloh');
 await page.getByRole('combobox',{name:'سياسة التحديث'}).selectOption('deadline');
 assert.equal(await page.getByLabel('موعد بدء الإلزام').isVisible(),true);
 await page.getByRole('combobox',{name:'سياسة التحديث'}).selectOption('optional');
 assert.equal(await page.getByLabel('موعد بدء الإلزام').isVisible(),false);
 if(full && width===1440){
  await page.getByRole('combobox',{name:'التطبيق',exact:true}).selectOption('sona3');
  await page.getByRole('button',{name:'جلب إصدارات GitHub'}).click();
  await page.getByRole('combobox',{name:'الإصدار من GitHub'}).selectOption('0');
  await page.getByText('تم التحقق من الملف والتوقيع',{exact:false}).waitFor();
  const technical=page.locator('details').filter({has:page.getByText('تفاصيل فنية (اختياري)',{exact:true})});
  assert.equal(await technical.evaluate(x=>x.open),false);
  await technical.locator('summary').click();
  await technical.getByText('com.sona3.app',{exact:false}).waitFor();
  await page.getByRole('combobox',{name:'مصدر التحديث'}).selectOption('file');
  await page.getByLabel('اختيار APK').setInputFiles(signed);
  await page.getByText('الملف مطابق للإصدار الموقّع المعتمد.').waitFor();
  await page.getByRole('button',{name:'حفظ المسودة'}).click();
  await page.getByText('حُفظت المسودة.').waitFor();
  assert.equal(await page.getByRole('button',{name:'اعتماد ونشر الإصدار'}).isDisabled(),true);
  await page.getByRole('button',{name:'معاينة رسالة التحديث'}).click();
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'اعتماد ونشر الإصدار'}).click();
  await page.getByText('نُشر سجل الإصدار.',{exact:false}).waitFor();
  await page.reload();await page.waitForFunction(()=>typeof window.__session==='function');await page.evaluate(()=>window.__session());
  await page.getByRole('combobox',{name:'التطبيق',exact:true}).selectOption('sona3');
  await page.getByText('الإصدار المنشور: 6.2.6',{exact:false}).waitFor();
 }
 await go('followup');await go('advanced');assert.match(await page.locator('main').innerText(),/الأدوات التقنية/);
 for(const key of ['overview','apps','settings'])await go(key);
 await page.locator('#theme').click();assert.equal(await page.locator('body').evaluate(e=>e.classList.contains('light')),true);
 await page.reload();assert.equal(await page.locator('body').evaluate(e=>e.classList.contains('light')),true);
 await page.evaluate(()=>window.__session());await page.locator('#navigation-search').fill('الإشعارات');await page.locator('#search-results button').first().click();assert.equal(await page.evaluate(()=>location.hash),'#notifications');
 await page.evaluate(()=>window.__session(false));assert.match(await page.locator('main').innerText(),/سجل الدخول/);assert.equal(await page.getByRole('button',{name:'تأكيد الإرسال لهذا النطاق'}).count(),0);
 await page.close();console.log('PASS browser '+width+'x'+height+': layout, navigation, data cards, theme, search, pilot default, confirmation and sign-out');
}
try{await run(1440,900);if(!review)await run(360,800);assert.deepEqual(failures,[]);if(full&&!review){assert.equal(dispatchCalls,2);console.log('PASS Chromium to Firestore emulator: verified APK, prepare/publish/reload, uncertain notification/cancel/reload')}}finally{await browser.close();server.close();await env?.cleanup()}
