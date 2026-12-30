"use strict";
const modules={releases:"إدارة الإصدارات",notifications:"الإشعارات",analytics:"الإحصائيات",crashes:"مراقبة الأعطال",remote:"التحكم عن بُعد",alerts:"تنبيهات الإدارة",web:"مراقبة الموقع",content:"إدارة المحتوى",database:"قواعد البيانات العامة"};
const common=["releases","notifications","analytics","crashes","remote","alerts"];
const exmoreModules=['releases','notifications','remote','content'];
const profiles={exmore:exmoreModules,"3al-tabloh":[...common,"web","content","database"]};
const nav=document.querySelector("#nav"),main=document.querySelector("#main");
let apps=[],connected=false,active="overview";
function selected(a){const v=Array.isArray(a.modules)?a.modules.filter(m=>Object.hasOwn(modules,m)):profiles[a.id]||[];return a.id==='exmore'?v.filter(m=>exmoreModules.includes(m)):v;}
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function card(title,detail){const n=el('section',undefined,'card');n.append(el('h2',title),el('p',detail));return n;}
const pages=[
 ['licensing','التراخيص','Licensing','shield'],
 ['accounts','الحسابات المسجلة','Registered Accounts','shield'],
 ['updates','التحديثات','Updates','download'],['followup','المتابعة','Monitoring','pulse'],['advanced','الأدوات المتقدمة','Advanced tools','terminal'],['devices','الأجهزة والحسابات','Devices & Accounts','device'],['remote','التحكم عن بُعد','Remote controls','settings'],
 ['keepalive','حارس استمرارية الخدمات','Smart Active Keep-Alive','workflow'],
 ["overview","الرئيسية","Overview","home"],["apps","التطبيقات","Applications","layers"],["operations","العمليات وسير العمل","Operations","workflow"],["monitor","المراقبة والصحة","Monitoring","pulse"],["analytics","التحليلات والتشخيص","Analytics","chart"],["notifications","الإشعارات والأجهزة","Notifications","bell"],["logs","السجل والتدقيق","Audit","terminal"],["settings","الإعدادات والتكاملات","Settings","settings"]
];
const glyphs={download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',home:'<path d="M3 11 12 3l9 8v10h-6v-7H9v7H3z"/>',layers:'<path d="m12 3 10 6-10 6L2 9zM2 13l10 6 10-6M2 17l10 6 10-6"/>',workflow:'<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M5 17v-5h14v5"/>',pulse:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',chart:'<path d="M4 3v18h17M8 17v-5m5 5V7m5 10V4"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8m-8 11a2 2 0 0 0 4 0"/>',database:'<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 4 18 4 18 0V5M3 12c0 4 18 4 18 0"/>',terminal:'<rect x="2" y="3" width="20" height="18" rx="3"/><path d="m6 8 4 4-4 4m7 0h5"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',shield:'<path d="m12 2 9 4v6c0 5-5 8-9 10-4-2-9-5-9-10V6zM8 12l3 3 5-6"/>',device:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/>',arrow:'<path d="M20 12H4m7-7-7 7 7 7"/>',code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-14-4 16"/>'};
function icon(name){const n=el('span',undefined,'ui-icon');n.setAttribute('aria-hidden','true');n.innerHTML='<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">'+(glyphs[name]||glyphs.layers)+'</svg>';return n}
function badge(label,tone='neutral'){return el('span',label,'status-pill '+tone)}
// Presentation-only status of the existing authenticated read-only Gateway check.
// In-memory per session: no Firestore writes, device claims or new API endpoints.
const appLinkChecks=new Map();
let appLinkSession=0;
const appLinkMaxAge=5*60*1000;
function canCheckAppLink(id){return ['exmore','3al-tabloh','altabloh','sona3','hatchtracker','cashtracker'].includes(id)}
function appLinkView(id){
 const state=appLinkChecks.get(id);
 if(state?.phase==='checking')return ['جارٍ فحص الربط','neutral','فحص اتصال الإدارة فقط'];
 const at=state?.at?new Date(state.at).toLocaleString():'';
 if(state?.phase==='ok')return ['ربط الإدارة ناجح','good',(['hatchtracker','cashtracker'].includes(id)?'آخر قراءة ناجحة لسجل الإدارة في Firestore: ':'آخر فحص ناجح عبر Cloudflare وFirestore: ')+at+' — لا يثبت اتصال أجهزة المستخدمين.'];
 if(state?.phase==='error')return ['تعذر فحص الربط','warn','آخر محاولة: '+at+' — لا يعني بالضرورة توقف التطبيق.'];
 return ['لم يُفحص الربط','neutral','لم يُتحقق من اتصال الإدارة في هذه الجلسة.'];
}
function paintAppLink(node,id){
 const [label,tone,detail]=appLinkView(id);node.className='status-pill '+tone;node.textContent=label;node.title=detail;
}
function refreshAppLink(id){
 for(const node of document.querySelectorAll('[data-app-link-status]'))if(node.dataset.appLinkStatus===id)paintAppLink(node,id);
}
function checkAppLink(id,force=false){
 if(!connected||!canCheckAppLink(id)||(id==='hatchtracker'?typeof window.appcoreHatchtrackerPilot!=='function':id==='cashtracker'?typeof window.appcoreCashtrackerRead!=='function':typeof window.appcoreCheckGateway!=='function'))return Promise.resolve(null);
 const old=appLinkChecks.get(id);
 if(old?.phase==='checking')return old.promise;
 if(!force&&old?.at&&Date.now()-old.at<appLinkMaxAge)return Promise.resolve(old);
 const session=appLinkSession,state={phase:'checking',promise:null};
 appLinkChecks.set(id,state);refreshAppLink(id);
 state.promise=Promise.resolve().then(async()=>id==='hatchtracker'?{ok:(await window.appcoreHatchtrackerPilot('read')).registered===true,appId:id}:id==='cashtracker'?{ok:(await window.appcoreCashtrackerRead()).registered===true,appId:id}:window.appcoreCheckGateway(id)).then(result=>{
  if(result?.ok!==true||result.appId!==id)throw Error('Unexpected gateway response');
  return {phase:'ok',at:Date.now()};
 }).catch(error=>({phase:'error',at:Date.now(),message:error?.message||'Unknown error'})).then(result=>{
  if(session!==appLinkSession||!connected||appLinkChecks.get(id)!==state)return null;
  appLinkChecks.set(id,result);refreshAppLink(id);return result;
 });
 return state.promise;
}
function appLinkBadge(a){
 const node=badge('لم يُفحص الربط');node.dataset.appLinkStatus=a.id;node.setAttribute('aria-live','polite');
 paintAppLink(node,a.id);
 if(connected&&canCheckAppLink(a.id)){void checkAppLink(a.id);paintAppLink(node,a.id)}
 return node;
}
function action(label,fn,primary=false){const b=el('button',label,primary?'primary':undefined);b.type='button';b.onclick=fn;return b}
function heading(title,detail,english){const n=el('div',undefined,'page-heading'),t=el('div');t.append(el('h1',title));if(detail)t.append(el('p',detail));n.append(t);main.append(n);return n}
function grid(cards,cls='card-grid'){const n=el('div',undefined,cls);n.append(...cards.filter(Boolean));return n}
function metric(label,value,ico,detail){const n=el('section',undefined,'card metric-card'),r=el('div',undefined,'metric-icon');r.append(el('p',label),icon(ico));n.append(r,el('div',String(value),'metric'),el('small',detail));return n}
function sectionHeading(label){const n=el('div',undefined,'section-heading');n.append(el('h2',label));main.append(n);return n}
const dailyNav=[['licensing','التراخيص'],['overview','الرئيسية'],['apps','التطبيقات'],['updates','التحديثات'],['notifications','الإشعارات'],['devices','الأجهزة والحسابات'],['followup','الخدمات'],['logs','سجل العمليات'],['settings','الإعدادات']];
function fold(title,...nodes){const d=el('details',undefined,'daily-fold');d.append(el('summary',title),...nodes.filter(Boolean));return d}
function stack(nodes){const d=el('div',undefined,'daily-stack');d.append(...nodes.filter(Boolean));return d}
function step(n,title,...nodes){const box=el('section',undefined,'daily-step'),h=el('div',undefined,'daily-step-heading');h.append(el('span',String(n),'daily-step-number'),el('h2',title));box.append(h,...nodes.filter(Boolean));return box}
function chooseTool(nodes){const list=nodes.filter(Boolean);if(!list.length)return empty('لا توجد أدوات متاحة لهذا النطاق.');if(list.length===1)return list[0];const root=el('div',undefined,'daily-tools'),label=el('label','اختر المهمة'),select=el('select');select.setAttribute('aria-label','اختر المهمة');const area=el('div');list.forEach((n,i)=>{const o=el('option',n.querySelector('h2')?.textContent||'أداة '+(i+1));o.value=String(i);select.append(o);n.hidden=i!==0;area.append(n)});select.onchange=()=>list.forEach((n,i)=>{n.hidden=String(i)!==select.value;if(!n.hidden)n.dispatchEvent(new Event('appcore-tool-open'))});label.append(select);root.append(label,area);return root}
function rawDetails(value){const d=el('details',undefined,'structured-details');d.append(el('summary','عرض البيانات التقنية (JSON)'),el('pre',JSON.stringify(value,null,2),'console-output'));return d}
function empty(text){return el('div',text,'empty')}
function hatchtrackerIconSource(){return document.body.classList.contains('light')?'./app-logos/hatchtracker-light.png':'./app-logos/hatchtracker.png'}
function refreshThemeIcons(){for(const img of document.querySelectorAll('img[data-hatchtracker-icon]'))img.src=hatchtrackerIconSource()}
function appAvatar(a){
 const id=a.id==='altabloh'?'3al-tabloh':a.id,n=el('div',undefined,'app-avatar'),i=el('img');
 const fallback=()=>{n.replaceChildren(icon('layers'));n.classList.add('logo-unavailable');n.title='لم يتوفر شعار موثق لهذا التطبيق'};
 if(id!=='appcore'&&!/^[a-z0-9][a-z0-9-]{1,49}$/.test(id||'')){fallback();return n}
 i.alt='';i.width=48;i.height=48;i.decoding='async';i.onerror=fallback;i.src=id==='appcore'?'./brand.svg':id==='hatchtracker'?hatchtrackerIconSource():'./app-logos/'+id+'.png';if(id==='hatchtracker')i.dataset.hatchtrackerIcon='true';n.append(i);n.title='شعار '+(a.name||id);return n
}
function applicationRow(a){
 const b=action('',()=>navigate(a.id,savedAppTab(a)));b.className='app-list-row';b.setAttribute('aria-label','إدارة '+(a.name||a.id));b.append(appAvatar(a));
 const info=el('span',undefined,'app-row-info');info.append(el('strong',a.name||a.id),el('small',(a.platforms||[]).map(v=>String(v).toLowerCase()==='android'?'Android':String(v).toLowerCase()==='web'?'Web':String(v)).join(' · ')));b.append(info,appLinkBadge(a),icon('arrow'));return b
}
function formatRecordedTime(value){const d=value?.toDate?.()??(value instanceof Date?value:null);return d instanceof Date&&Number.isFinite(d.getTime())?d.toLocaleString('ar-EG',{dateStyle:'medium',timeStyle:'short'}):'غير متاح'}
function applicationOverview(a){
 const p=card('نظرة عامة','حالة الإدارة من السجلات المتاحة، وليست إثباتًا لوصول الأوامر للأجهزة.');p.classList.add('app-overview');
 const top=el('div',undefined,'overview-link');top.append(appLinkBadge(a),el('small',(a.platforms||[]).map(x=>x==='web'?'Web':'Android').join(' · ')));p.append(top);
 const tiles=el('div',undefined,'overview-tiles');p.append(tiles);
 const session=appLinkSession,platforms=(a.platforms||[]).filter(x=>['android','web'].includes(x));
 function tile(label,reader,detail){const c=el('div',undefined,'overview-tile'),value=el('strong','جارٍ القراءة…');c.append(el('small',label),value,el('small',detail));tiles.append(c);Promise.resolve().then(reader).then(text=>{if(p.isConnected&&connected&&session===appLinkSession)value.textContent=text}).catch(()=>{if(p.isConnected&&session===appLinkSession)value.textContent='تعذر التحقق'});}
 let hatchRead;const hatch=()=>hatchRead??=readOnce('hatch:overview-devices',()=>window.appcoreHatchtrackerPilot('read'));
 for(const platform of platforms){const name=platform==='web'?'Web':'Android';
 if(permitted(a,'releases'))tile('الإصدار المنشور · '+name,async()=>{const v=await window.appcoreSimpleRelease('read',{app:a.id,platform,channel:'production'});return v?v.versionName+' · '+(v.stopped?'التوزيع متوقف':'التوزيع متاح'):'لا يوجد إصدار منشور'},'نسخة نهائية');
 if(permitted(a,'remote'))tile('الصيانة · '+name,async()=>{if(a.id==='hatchtracker'){const v=await hatch();if(!v.registered)return 'لم يُتحقق من الربط';return v.maintenance?.maintenance===true?'مفعّلة':v.maintenance?'متوقفة':'لا يوجد إعداد منشور'}const v=await window.appcoreRemoteState(a.id,platform,'production');return !v.published?'لا يوجد إعداد منشور':v.config?.maintenance===true?'مفعّلة':'متوقفة'},'الإعداد المنشور فقط');
 }
 if(a.id==='hatchtracker')tile('الأجهزة في العينة',async()=>{const v=await hatch();return v.registered?String(v.devices.length):'لم يُتحقق من الربط'},'أحدث 50 تسجيلًا، ليس الإجمالي');
 else if(a.id==='cashtracker')tile('الأجهزة في العينة',async()=>String((await readOnce('cash:devices',()=>window.appcoreCashtrackerRead())).devices.length),'أحدث 50 تسجيلًا، ليس الإجمالي');
 else if(a.id==='sona3')tile('الأجهزة في العينة',async()=>String((await readOnce('sona:devices',()=>window.appcoreSonaInstallations())).length),'أحدث 100 تسجيلًا، ليس الإجمالي');
 else if(['exmore','3al-tabloh'].includes(a.id))tile('أجهزة Android في العينة',async()=>String((await readOnce('devices:'+a.id,()=>window.appcoreRegisteredDevices(a.id))).sampled),'أحدث 100 تسجيلًا، ليس الإجمالي');
 if(accountRegistryReady(a))tile('الحسابات المسجلة',async()=>{const v=await readOnce('accounts:'+accountProject(a)+':first',()=>window.appcoreRegisteredAccounts(accountProject(a),null));return v.next?v.rows.length+'+':String(v.rows.length)},'سجل الحسابات المتاح للإدارة');
 p.append(fold('بيانات التطبيق',el('p',a.projectId||a.id),a.applicationId?el('p',a.applicationId):null));return p;
}
function applicationCard(a){const c=el('article',undefined,'card app-card'),head=el('div',undefined,'app-heading'),t=el('div',undefined,'app-title');t.append(el('h2',a.name||a.id));t.append(appLinkBadge(a));head.append(appAvatar(a),t);const meta=el('div',undefined,'meta-line');for(const v of (a.platforms||[]))meta.append(el('span',String(v).toUpperCase(),'tag'));c.append(head,meta);c.append(fold('بيانات التطبيق',el('p',a.projectId||a.id),a.applicationId?el('p',a.applicationId):null,el('small',selected(a).length+' خدمات مخصصة — حالة التشغيل تُفحص بشكل مستقل.')));return c}
function readUiPreference(key){try{return localStorage.getItem('appcore:ui:'+key)||''}catch{return ''}}
function writeUiPreference(key,value){try{localStorage.setItem('appcore:ui:'+key,value)}catch{}}
const appTabKeys=new Set(['summary','releases','remote','notifications','devices','accounts','analytics','operations','audit']);
function savedAppTab(a){const value=readUiPreference('tab:'+a.id);return appTabKeys.has(value)&&(value!=='accounts'||hasAccountScope(a))?value:'summary'}
let scopeApp=readUiPreference('app'),appTab='summary',lastSnapshot=null;
const recentOperationReceipts=new Map(),pendingReads=new Map();let observedReleaseHistory=new Map();
function readOnce(key,reader){const current=pendingReads.get(key);if(current)return current;const request=Promise.resolve().then(reader);pendingReads.set(key,request);const clear=()=>{if(pendingReads.get(key)===request)pendingReads.delete(key)};request.then(clear,clear);return request}
function confirmScoped(a,prompt,scope=''){return confirm((a?.name||a?.id||'AppCore')+(scope?' · '+scope:'')+'\n\n'+prompt)}
window.addEventListener('appcore-operation-receipt',e=>{if(!connected)return;const d=e.detail;if(!/^[a-f0-9]{40}$/.test(d?.commit||'')||typeof d.operation!=='string')return;recentOperationReceipts.set(d.commit,{operation:d.operation,commit:d.commit,requestedAt:Date.now(),status:'requested'});while(recentOperationReceipts.size>20)recentOperationReceipts.delete(recentOperationReceipts.keys().next().value)});
window.addEventListener('appcore-operation-state',e=>{if(!connected)return;const d=e.detail,row=recentOperationReceipts.get(d?.commit);if(row){row.status=d.status;row.conclusion=d.conclusion;row.url=d.url;row.failureStage=d.failureStage}});
function operationStatusLabel(row){if(row.status==='completed')return row.conclusion==='success'?'اكتمل التشغيل بنجاح — لا يثبت التسليم':row.conclusion==='cancelled'?'أُلغي التشغيل':row.conclusion?'انتهى التشغيل: '+row.conclusion:'اكتمل دون نتيجة مؤكدة';return ({requested:'تم طلب التشغيل',queued:'في الانتظار',waiting:'في الانتظار',pending:'في الانتظار',in_progress:'قيد التنفيذ','not-observed':'لم يظهر التشغيل بعد','read-error':'تعذر التحقق — لا تعِد الطلب'})[row.status]||'حالة غير مؤكدة'}
function operationTimelineStates(row){
 const status=row.status,conclusion=row.conclusion,observed=['queued','waiting','pending','in_progress','completed'].includes(status),started=status==='in_progress'||status==='completed'&&!['skipped','startup_failure','cancelled'].includes(conclusion);
 return ['done',observed?'done':status==='not-observed'||status==='requested'?'active':'unknown',started?'done':status==='completed'?'unknown':'pending',status==='completed'?(conclusion==='success'?'done':conclusion?'failed':'unknown'):status==='in_progress'?'active':'pending'];
}
function recentOperationsPanel(){
 const p=card('العمليات الأخيرة','آخر 20 طلب تشغيل مسجل في GitHub، بالإضافة إلى إيصالات الجلسة. لا يمثل السجل أرشيفًا كاملًا.'),out=el('div'),status=el('p');status.setAttribute('role','status');
 const render=()=>{out.replaceChildren();const rows=[...recentOperationReceipts.values()].sort((a,b)=>b.requestedAt-a.requestedAt);if(!rows.length){out.append(empty('لا توجد إيصالات تشغيل متاحة.'));return}for(const row of rows){const name=({broadcast:'إشعار جماعي أو تحديث',webnotify:'إشعار لجهاز أو اختبار',verifyapk:'فحص APK',notify:'إشعار اختبار'})[row.operation]||row.operation;const item=el('div',undefined,'service-row operation-timeline-card');item.append(el('strong',name+' · '+row.commit.slice(0,8)),el('small',new Date(row.requestedAt).toLocaleString('ar-EG')),badge(operationStatusLabel(row),row.status==='completed'&&row.conclusion==='success'?'good':row.status==='completed'?'neutral':'warn'));const timeline=el('div',undefined,'operation-milestones');const labels=['تسجيل الطلب','ظهور التشغيل','بدء التنفيذ','نتيجة التشغيل'];for(const [i,state] of operationTimelineStates(row).entries()){const step=el('div',undefined,'operation-milestone');step.dataset.state=state;const mark=el('b',({done:'✓',active:'◷',pending:'○',unknown:'?',failed:'!'})[state]);mark.setAttribute('aria-hidden','true');step.append(mark,el('span',labels[i]+' · '+({done:'تم',active:'جارٍ / انتظار',pending:'لم يبدأ',unknown:'غير مؤكد',failed:'لم ينجح'})[state]));timeline.append(step)}item.append(timeline);if(row.status!=='completed'&&Number.isFinite(row.requestedAt)){const seconds=Math.max(0,Math.floor((Date.now()-row.requestedAt)/1000));item.append(el('small','المدة منذ الطلب: '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')))}if(row.failureStage){const label=({request_validation:'فشل التحقق من الطلب',apk_verification:'فشلت خطوة فحص APK',operation_execution:'فشلت خطوة التنفيذ',operation_tests:'فشلت الاختبارات',android_setup:'فشل تجهيز Android',apk_job:'فشلت مهمة فحص APK',operation_job:'فشلت مهمة التشغيل'})[row.failureStage];if(label)item.append(el('small',label))}if(typeof row.url==='string'&&/^https:\/\/github\.com\/drkarimelshenawy\/AppCore\/actions\/runs\/[0-9]+$/.test(row.url)){const link=el('a','سجل التشغيل');link.href=row.url;link.target='_blank';link.rel='noopener noreferrer';item.append(link)}out.append(item)}};
 const refresh=action('تحديث حالة الطلبات',async()=>{refresh.disabled=true;status.textContent='جارٍ التحقق…';const session=appLinkSession;const rows=[...recentOperationReceipts.values()].filter(x=>x.status!=='completed').reverse().slice(0,20);try{for(const row of rows){if(!p.isConnected||!connected||session!==appLinkSession)return;try{const d=await window.appcoreOperationStatus(row.commit);if(session!==appLinkSession)return;Object.assign(row,{status:d.status,conclusion:d.conclusion,url:d.url,failureStage:d.failureStage})}catch{if(session!==appLinkSession)return;row.status='read-error'}}if(p.isConnected&&session===appLinkSession){status.textContent='تمت مراجعة الطلبات غير المكتملة.';render()}}finally{refresh.disabled=false}});
 const history=action('تحميل سجل الطلبات المحفوظ',async()=>{history.disabled=true;const session=appLinkSession;status.textContent='جارٍ قراءة السجل…';try{const v=await window.appcoreOperationHistory();if(!p.isConnected||!connected||session!==appLinkSession)return;if(!Array.isArray(v.rows)||v.rows.length>20)throw Error('Invalid history');for(const row of v.rows){if(!/^[a-f0-9]{40}$/.test(row.commit||'')||!Number.isFinite(row.requestedAt)||typeof row.operation!=='string')continue;const prior=recentOperationReceipts.get(row.commit);recentOperationReceipts.set(row.commit,{...row,...(prior&&row.status==='not-observed'&&prior.status==='completed'?prior:{})})}const sorted=[...recentOperationReceipts.values()].sort((a,b)=>b.requestedAt-a.requestedAt);recentOperationReceipts.clear();for(const row of sorted.slice(0,20))recentOperationReceipts.set(row.commit,row);status.textContent='تمت قراءة آخر الطلبات المسجلة.';render()}catch{if(p.isConnected&&session===appLinkSession)status.textContent='تعذر قراءة السجل المركزي؛ إيصالات الجلسة الحالية محفوظة.'}finally{history.disabled=false}});
 p.append(history,refresh,status,out);render();return p;
}
function sampledVersionBreakdown(rows){
 const counts=new Map();for(const row of rows){const platform=['android','web'].includes(row.platform)?row.platform:'غير محدد',version=Number.isSafeInteger(row.versionCode)&&row.versionCode>0?row.versionCode:'غير محدد';const key=platform+' · '+version;counts.set(key,(counts.get(key)||0)+1)}
 const box=el('details',undefined,'version-breakdown');box.append(el('summary','توزيع العينة حسب المنصة ورقم البناء'));if(!rows.length){box.append(empty('لا توجد تسجيلات في العينة.'));return box}
 for(const [key,count] of [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))){const row=el('div',undefined,'version-sample-row'),bar=el('div',undefined,'version-sample-bar'),fill=el('span');fill.style.width=(100*count/rows.length)+'%';bar.append(fill);row.append(el('strong',key),el('small',count+' من '+rows.length),bar);box.append(row)}return box;
}
function activeApp(){return apps.find(a=>a.id===scopeApp)||apps[0]}
function supported(a){return a&&['exmore','3al-tabloh'].includes(a.id)}
function permitted(a,k){return a&&selected(a).includes(k)}
function useAppPicker(key,eligible=()=>true){const list=apps.filter(eligible);if(!list.length){main.append(empty('لا توجد تطبيقات متاحة لهذا القسم. سجل الدخول أو راجع الخدمات المخصصة.'));return null}const a=list.find(x=>x.id===scopeApp)||list[0];scopeApp=a.id;writeUiPreference('app',scopeApp);const t=el('div',undefined,'toolbar'),l=el('label','التطبيق المحدد'),s=el('select');s.setAttribute('aria-label','التطبيق المحدد');for(const x of list){const o=el('option',x.name||x.id);o.value=x.id;s.append(o)}s.value=a.id;s.onchange=()=>{scopeApp=s.value;writeUiPreference('app',scopeApp);show(key)};l.append(s);t.append(appAvatar(a),l);main.append(t);return a}
function gatewayPanel(a){const p=card('فحص الربط','اختبار قراءة سجل التطبيق بحساب الإدارة، لا يثبت اتصال أجهزة المستخدمين.');const r=el('p','لم يتم الاختبار');r.setAttribute('role','status');const b=action('اختبار الاتصال',async()=>{b.disabled=true;r.textContent='جارٍ فحص اتصال الإدارة...';try{const result=await checkAppLink(a.id,true);if(result?.phase==='ok')r.textContent=['hatchtracker','cashtracker'].includes(a.id)?'نجحت قراءة سجل الإدارة في Firestore':'نجحت القراءة عبر Cloudflare وFirestore';else if(result?.phase==='error')r.textContent='تعذر الاتصال: '+result.message;else r.textContent='لم يُؤكد الفحص في الجلسة الحالية'}finally{b.disabled=false}});p.append(b,r);return p}
function modulePanel(a){const form=el('form',undefined,'card'),list=el('div',undefined,'module-grid'),inputs=[];form.append(el('h2','الخدمات المخصصة'),el('p','تغيير الوحدات يحدد وظائف الإدارة؛ لا يعني اكتمال تكاملها.'));for(const [m,label] of Object.entries(modules)){if(a.id==='exmore'&&!exmoreModules.includes(m)||a.id==='cashtracker'&&!['releases','notifications'].includes(m))continue;const row=el('label',undefined,'module-option'),i=el('input');i.type='checkbox';i.checked=selected(a).includes(m);inputs.push([m,i]);row.append(i,el('span',label));list.append(row)}const save=el('button','حفظ إعدادات الخدمات','primary'),status=el('p','');save.type='submit';status.setAttribute('role','status');form.append(list,save,status);form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{await window.appcoreSaveModules(a.id,inputs.filter(x=>x[1].checked).map(x=>x[0]));status.textContent='تم الحفظ'}catch(e){status.textContent='تعذر الحفظ: '+(e.code||e.message)}finally{save.disabled=false}};return form}
function createAppPanel(){const form=el('form',undefined,'card'),id=el('input'),name=el('input'),save=el('button','إضافة تطبيق','primary'),status=el('p','');form.append(el('h2','إضافة تطبيق'),el('p','تسجيل تطبيق جديد في قاعدة الإدارة.'));id.pattern='[a-z0-9][a-z0-9-]{1,49}';id.placeholder='app-id';id.required=true;name.required=true;name.maxLength=100;for(const [title,i] of [['معرف التطبيق',id],['اسم التطبيق',name]]){const l=el('label',title);l.append(i);form.append(l)}status.setAttribute('role','status');form.append(save,status);form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{await window.appcoreCreateApp(id.value,name.value);status.textContent='تم طلب الإضافة'}catch(e){status.textContent='تعذر الإضافة: '+(e.code||e.message)}finally{save.disabled=false}};return form}
function healthSummary(){const p=card('صحة الخدمات','نتيجة آخر فحص محفوظ، وليست حالة لحظية.'),out=el('div');const b=action('تحديث الملخص',async()=>{b.disabled=true;out.textContent='جارٍ تحميل آخر فحص...';try{const rows=await window.appcoreHealthRuns('list');lastSnapshot=rows[0]||null;draw()}catch{out.textContent='تعذر تحميل سجل الفحص'}finally{b.disabled=false}});function draw(){out.replaceChildren();if(!lastSnapshot){out.append(empty('لا توجد نتيجة فحص محفوظة بعد.'));return}const r=lastSnapshot,items=Array.isArray(r.results)?r.results:[],ok=items.filter(x=>x.ok).length;const at=r.createdAt?.toDate?.()?.getTime(),fresh=Number.isFinite(at)&&at<=Date.now()&&Date.now()-at<=60*60*1000;out.append(badge(ok+' / '+items.length+' سليمة وقت الفحص',fresh&&ok===items.length&&items.length?'good':'warn'),el('p','آخر فحص: '+formatRecordedTime(r.createdAt)));if(!fresh)out.append(el('small','النتيجة قديمة أو وقتها غير مؤكد؛ نفّذ فحصًا مباشرًا من الخدمات.'));const max=Math.max(1,...items.map(x=>Number(x.latencyMs)||0));for(const v of items){const row=el('div',undefined,'service-row'),n=el('strong',String(v.name||'خدمة')),m=el('small',Number.isFinite(v.latencyMs)?v.latencyMs+' ms':'—'),track=el('div',undefined,'bar-track'),fill=el('div',undefined,'bar-fill');fill.style.width=Math.max(0,Math.min(100,(Number(v.latencyMs)||0)/max*100))+'%';track.append(fill);row.append(n,badge(v.ok?'OK':'FAILED',v.ok?'good':'bad'),m,track);out.append(row)}}p.append(out,b);b.disabled=!connected;draw();if(connected)void b.onclick();return p}
function quickActions(){const p=el('section',undefined,'quick-section'),r=el('div',undefined,'quick-grid');p.append(el('h2','إجراءات سريعة'));for(const [key,label,ico] of [['updates','التحديثات','download'],['followup','الخدمات','pulse'],['notifications','الإشعارات','bell'],['apps','التطبيقات','layers']]){const b=action('',()=>navigate(key));b.setAttribute('aria-label',label);b.append(icon(ico),el('span',label));r.append(b)}p.append(r);return p}
function overview(){const lead=el('section',undefined,'overview-lead'),copy=el('div'),mark=el('img');mark.src='brand.svg';mark.alt='';copy.append(el('small','مساحة العمل'),el('h1','لوحة التحكم'),el('p','إدارة تطبيقاتك وإصداراتها وإشعاراتها من مكان واحد'));lead.append(copy,mark);main.append(lead,quickActions());sectionHeading('تطبيقاتي');main.append(apps.length?grid(apps.map(applicationRow),'app-list overview-apps'):empty('سجل الدخول بحساب الإدارة لعرض التطبيقات.'));main.append(healthSummary());main.append(fold('تفاصيل الإدارة',grid([metric('التطبيقات المدارة',connected?apps.length:'—','layers','سجلات Firestore'),metric('الوحدات المخصصة',connected?apps.reduce((n,a)=>n+selected(a).length,0):'—','code','ليست عدد الخدمات العاملة'),metric('الربط المسجل',connected?apps.filter(a=>a.connected===true).length:'—','device','حالة التسجيل فقط'),metric('اتصال الإدارة',connected?'OK':'—','shield','تم التحقق من Firestore')],'grid')))}
function applications(){heading('إدارة التطبيقات','عرض التطبيقات وهويتها وإعدادات خدماتها.','Applications');const search=el('input');search.type='search';search.placeholder='بحث بالاسم أو المعرف...';search.setAttribute('aria-label','بحث التطبيقات');const toolbar=el('div',undefined,'app-filter'),list=el('div',undefined,'app-list');toolbar.append(search);main.append(toolbar,list);function draw(){const q=search.value.toLocaleLowerCase().trim();const matches=apps.filter(a=>[a.name,a.id,a.projectId,a.applicationId].some(v=>String(v||'').toLocaleLowerCase().includes(q)));list.replaceChildren(...matches.map(applicationRow));if(!matches.length)list.append(empty('لا توجد تطبيقات مطابقة.'))}search.oninput=draw;draw();if(connected)main.append(fold('إضافة تطبيق جديد',createAppPanel()))}
const tabs=[['summary','نظرة عامة'],['releases','التحديثات'],['remote','التحكم'],['management','الإدارة'],['notifications','الإشعارات'],['devices','الأجهزة والحسابات'],['analytics','التحليلات'],['operations','العمليات'],['audit','السجل']];
function accountProject(a){return a.id==='3al-tabloh'?'altabloh':a.id}
function hasAccountScope(a){return ['exmore','3al-tabloh','hatchtracker','cashtracker'].includes(a.id)}
function accountRegistryReady(a){return hasAccountScope(a)&&window.appcoreAccountRegistryAvailable?.(accountProject(a))===true}
function appTabs(a){return tabs.map(([key,label])=>[key,key==='devices'&&!hasAccountScope(a)?'الأجهزة':label]).filter(([k])=>k==='summary'||k==='audit'||(k==='devices'&&['exmore','3al-tabloh','sona3','hatchtracker','cashtracker'].includes(a.id))||(a.id==='3al-tabloh'&&['operations','management'].includes(k))||(a.id==='3al-tabloh'&&k==='analytics'&&(permitted(a,'analytics')||permitted(a,'crashes')))||(['releases','remote','notifications'].includes(k)&&permitted(a,k)))}
function appSection(a,k){
 if(k==='summary')return [applicationOverview(a),canCheckAppLink(a.id)?gatewayPanel(a):null];
 if(k==='releases')return [];
 if(k==='management'&&a.id==='3al-tabloh')return [alTablohManagementPanel()];
 if(k==='remote')return [a.id==='hatchtracker'?hatchtrackerSection('maintenance'):configDraftPanel(a)];
 if(k==='devices'){
  if(a.id==='hatchtracker')return [hatchtrackerSection('devices')];
  if(a.id==='cashtracker')return [cashtrackerDevicesPanel()];
  if(a.id==='sona3')return [sonaInstallationsPanel()];
  if(a.id==='exmore')return [registeredDevicePanel(a)];
  if(a.id==='3al-tabloh')return [universalInstallationsPanel(a),registeredDevicePanel(a)];
 }
 if(k==='analytics'&&a.id==='3al-tabloh')return [permitted(a,'analytics')?servicePanel(a,'analytics'):null,permitted(a,'crashes')?servicePanel(a,'crashes'):null,permitted(a,'crashes')||permitted(a,'analytics')?diagnosticSnapshotPanel(a):null];
 if(k==='operations'&&a.id==='3al-tabloh')return [externalStatusPanel(),healthHistoryPanel(),permitted(a,'web')?servicePanel(a,'web'):null];
 if(k==='audit')return [a.id==='hatchtracker'?null:controlAuditPanel(a)];
 return [];
}

function cashtrackerDevicesPanel(){
 const p=card('الأجهزة المسجلة','تسجيلات مجهولة خاصة بـCashTracker فقط، لا بيانات تحصيل أو عملاء.'),out=el('div');
 const load=action('تحديث الأجهزة',async()=>{load.disabled=true;out.textContent='جارٍ القراءة...';try{const v=await window.appcoreCashtrackerRead();out.replaceChildren();if(!v.devices.length)out.append(empty('لا توجد أجهزة مسجلة بعد'));for(const x of v.devices){out.append(el('p','Android · '+x.versionCode+' · '+formatRecordedTime(x.lastSeen)));}}catch{out.textContent='تعذر قراءة السجل'}finally{load.disabled=false}});
 p.append(load,out);void load.onclick();return p;
}
function universalInstallationsPanel(a,metricsOnly=false){
 const p=card(metricsOnly?'مؤشرات التكامل V2':'التثبيتات التلقائية V2','عينة بحد أقصى 100 تثبيت لكل منصة — لا تمثل عدد المستخدمين، ولا تُجمع مع السجلات القديمة.');
 const platform=el('select'),out=el('div');platform.setAttribute('aria-label','منصة التثبيتات');for(const k of a.id==='exmore'?['android']:['android','web']){const o=el('option',k);o.value=k;platform.append(o)}
 const load=action('عرض البيانات',async()=>{load.disabled=platform.disabled=true;out.textContent='جارٍ التحميل...';try{const v=await window.appcoreUniversalInstallations(a.id,platform.value),s=v.summary;out.replaceChildren();
 if(!s.sampled){out.append(empty('لا توجد تقارير V2 بعد. لا يعني ذلك عدم وجود مستخدمين.'));return}
 out.append(el('p','التثبيتات في العينة: '+s.sampled+' • إشعارات مفعلة بحسب التقرير: '+s.pushEnabled));
 for(const item of s.versions)out.append(el('p','الإصدار '+item.code+': '+item.count+' تثبيت في العينة'));
 if(metricsOnly){if(!s.metrics){out.append(empty('لا توجد عدادات تشغيلية مبلّغ عنها بعد.'));return}out.append(el('p','عدد التثبيتات التي أرسلت عدادات: '+s.metricsSampled));for(const [key,label] of [['updatesSucceeded','تحديثات ناجحة'],['updatesFailed','تحديثات فاشلة'],['notificationsReceived','إشعارات مستلمة'],['notificationsOpened','إشعارات مفتوحة']])out.append(el('p',label+': '+s.metrics[key]));out.append(el('small','عدادات تراكمية مبلّغ عنها ذاتيًا من العينة، وليست إيصالات موثوقة أو إجماليًا لجميع المستخدمين.'));return}
 for(const [i,d] of v.rows.entries()){const c=card(d.name||'تثبيت '+(i+1),'رقم البناء '+d.versionCode);c.append(el('p','آخر تسجيل: '+formatRecordedTime(d.lastSeen)));const name=el('input');name.maxLength=60;name.placeholder='اسم اختياري';name.value=d.name;const save=action('حفظ الاسم',async()=>{save.disabled=true;try{await window.appcoreUniversalAlias(a.id,platform.value,d.id,name.value);await load.onclick()}catch{out.prepend(el('p','تعذر حفظ الاسم'))}finally{save.disabled=false}});c.append(fold('تسمية التثبيت (لا تمنحه صلاحية المالك)',name,save));out.append(c)}
 }catch{out.textContent='تعذر قراءة التقارير'}finally{load.disabled=platform.disabled=false}});platform.onchange=()=>{out.replaceChildren()};p.append(platform,load,out);return p;
}
function broadcastV2Panel(a,audienceType='all'){
 const p=card(audienceType==='version'?'إشعار حسب الإصدار':'إشعار جماعي',audienceType==='version'?'حدد رقم بناء الإصدار المستهدف.':'أرسل إشعارًا للمشتركين المؤهلين.');
 p.classList.add('notification-composer');
 const projectId=a.id==='3al-tabloh'?'altabloh':a.id,platform=el('select'),audience=el('select'),version=el('input'),title=el('input'),body=el('textarea'),status=el('p'),history=el('div'),preview=el('div',undefined,'notification-preview'),readinessText=el('div',undefined,'notification-readiness');
 const presentation=projectId==='cashtracker'?el('select'):null;
 const presentationNames={internal:'داخل البرنامج',external:'إشعار خارجي',both:'داخل وخارج البرنامج'};
 const presentationScope=(mode='both')=>presentationNames[mode]+' · '+(mode==='both'?'النسخ المتوافقة والقديمة المشتركة':'النسخ المشتركة الداعمة لاختيار مكان الإشعار فقط');
 if(presentation){for(const k of ['both','internal','external']){const o=el('option',presentationNames[k]);o.value=k;presentation.append(o)}presentation.value='both';}
 const fields=[platform,audience,version,title,body,...(presentation?[presentation]:[])];
 let caps={},busy=false,reviewed=false,readiness='loading',historyBusy=false,activeJobs=new Set(),latestJob=null;
 const platforms=['exmore','hatchtracker','cashtracker'].includes(a.id)?['android']:['android','web'];
 const platformName=k=>({android:'Android',web:'Web',all:'كل المنصات'})[k]||k;
 for(const k of [...platforms,...(platforms.length>1?['all']:[])]){const o=el('option',platformName(k));o.value=k;platform.append(o)}
 if(platforms.length>1)platform.value='all';
 for(const [k,l] of (audienceType==='version'?[['version','إصدار محدد']]:[['all','كل المشتركين المؤهلين']])){const o=el('option',l);o.value=k;audience.append(o)}
 version.type='number';version.min='1';version.max='2100000000';version.placeholder='مثال: 62010';title.maxLength=80;title.placeholder='عنوان الإشعار';body.maxLength=400;body.placeholder='اكتب رسالة عامة بدون بيانات شخصية';status.setAttribute('role','status');
 readinessText.setAttribute('aria-live','polite');
 const label=(name,node)=>{const l=el('label',name);l.append(node);return l};
 const versionRow=label('رقم بناء الإصدار المستهدف',version);
 const api=(action,input={})=>window.appcoreBroadcastV2(action,{projectId,...input});
 const enabled=()=>true;
 const scopeText=()=>platformName(platform.value)+' · '+(audience.value==='version'?'بناء '+version.value:'كل المشتركين المؤهلين')+(presentation?' · '+presentationScope(presentation.value):'');
 const gate=el('p',undefined,'notification-gate');
 function refresh(){
  versionRow.hidden=audience.value!=='version';version.hidden=versionRow.hidden;send.disabled=busy;send.hidden=reviewed;approve.hidden=!reviewed;approve.disabled=busy||!enabled();preview.hidden=!reviewed;edit.hidden=!reviewed;edit.disabled=busy;
  readinessText.replaceChildren();
  for(const k of platforms){
   const ok=readiness==='ready'&&caps[k]?.[audience.value==='all'?'all':'version']===true;
   const state=readiness==='loading'||readiness==='idle'?'جارٍ فحص الجاهزية…':readiness==='error'?'تعذر فحص الاعتماد — أعد المحاولة':ok?'تم التحقق من الاستقبال':'لم يُختبر الاستقبال لهذه الفئة بعد';
   const row=el('div',undefined,'notification-readiness-row');row.append(el('strong',platformName(k)),badge(state,ok?'good':'neutral'));readinessText.append(row);
   // Screen reader summary and compact visible explanation for unavailable platforms.
   if(readiness==='ready'&&!ok)readinessText.append(el('small',platformName(k)+' — الاستقبال غير مؤكد؛ الاختبار اختياري.'));
  }
  gate.textContent='قبول مزود الإشعارات لا يؤكد وصول الرسالة إلى الهاتف. الفحص اختياري؛ الإرسال يحتاج المعاينة والتأكيد.';
  gate.dataset.ready=String(enabled());
  load.disabled=readiness==='loading';load.textContent=readiness==='loading'?'جارٍ فحص الجاهزية…':'إعادة فحص الجاهزية';syncNoticeWizard();
 }
 function reset(){reviewed=false;preview.replaceChildren();latestJob=null;status.textContent='';delete status.dataset.state;refresh()}
 const send=action('معاينة الإشعار',()=>{
  if(busy)return;const code=audience.value==='version'?Number(version.value):0;
  if(!title.value.trim()||!body.value.trim()){status.textContent='أكمل عنوان الإشعار والرسالة.';return}if(audience.value==='version'&&(!Number.isSafeInteger(code)||code<1||code>2100000000)){status.textContent='حدد رقم بناء الإصدار المستهدف.';return}
  preview.replaceChildren(el('small',a.name+' • '+scopeText()),el('strong',title.value.trim()),el('p',body.value.trim()));reviewed=true;
  status.textContent='راجع الرسالة قبل الإرسال.';refresh();
 });
 const approve=action('إرسال الإشعار',async()=>{
  if(busy||!reviewed||!enabled())return;const code=audience.value==='version'?Number(version.value):0;
  if(!confirmScoped(a,'إرسال الإشعار إلى المستلمين المحددين؟',scopeText()))return;
  busy=true;for(const n of fields)n.disabled=true;refresh();
  let queued;
  try{queued=await api('queue',{platform:platform.value,audience:audience.value,versionCode:code,title:title.value,body:body.value,...(presentation?{presentation:presentation.value}:{}),confirm:true});reviewed=false;preview.replaceChildren();activeJobs.add(queued.id);latestJob=queued.id;status.dataset.state='sending';status.textContent='جارٍ إرسال الطلب…';const result=await api('send',{id:queued.id,confirm:true});status.textContent=result.status==='requested'?'تم طلب الإرسال. تابع الحالة في السجل.':'لم يتأكد التشغيل. تابع السجل ولا تكرر الطلب.';await loadHistory();followLatest(queued.id)}
  catch(e){status.textContent=queued?'تم حفظ الطلب؛ لم يتأكد تشغيله. تابع السجل دون تكرار.':'تعذر حفظ الطلب: '+e.message}
  finally{busy=false;for(const n of fields)n.disabled=false;refresh()}
 },true);
 const states={queued:'قيد الانتظار',sending:'جارٍ الإرسال',accepted_by_fcm:'أُرسل للمزود — الوصول غير مؤكد',cancelled:'ملغى',unknown_or_failed:'إرسال غير مؤكد — لا تكرر',no_eligible_recipients:'لا يوجد مستلمون مؤهلون',blocked_capacity:'تجاوز حد الدفعة'};
 const historySearch=el('input');historySearch.type='search';historySearch.placeholder='بحث في سجل الإرسال';
 const historyType=el('select'),historyState=el('select'),historyDate=el('input');historyDate.type='date';
 const historyOption=(select,value,label)=>{const o=el('option',label);o.value=value;select.append(o)};
 for(const [value,label] of [['','كل الأنواع'],['all','جماعي'],['version','حسب الإصدار'],['update','إشعار تحديث']])historyOption(historyType,value,label);
 historyOption(historyState,'','كل الحالات');for(const [value,label] of Object.entries(states))historyOption(historyState,value,label);
 let historyEntries=[],showOlder=false;
 const historyMore=action('عرض الأرشيف المتاح',()=>{showOlder=!showOlder;filterHistory()});
 const historySummary=el('small',undefined,'history-summary');
 function filterHistory(){
  const q=historySearch.value.trim().toLocaleLowerCase(),filtered=historyEntries.filter(({d,jobScope})=>{
   const time=d.createdAt?.toDate?.(),date=time instanceof Date&&!Number.isNaN(time.getTime())?[time.getFullYear(),String(time.getMonth()+1).padStart(2,'0'),String(time.getDate()).padStart(2,'0')].join('-'):'';
   return (!q||[d.title,d.body,jobScope].join(' ').toLocaleLowerCase().includes(q))&&(!historyType.value||d.audience===historyType.value)&&(!historyState.value||d.status===historyState.value)&&(!historyDate.value||date===historyDate.value);
  });
  const searching=!!(q||historyType.value||historyState.value||historyDate.value),visible=new Set((showOlder||searching?filtered:filtered.slice(0,5)).map(x=>x.row));
  for(const e of historyEntries)e.row.hidden=!visible.has(e.row);
  historyMore.textContent=showOlder?'عرض أحدث 5 رسائل':'عرض الأرشيف المتاح';historyMore.hidden=searching||filtered.length<=5;
  historySummary.textContent='عرض '+visible.size+' من '+historyEntries.length+' في العينة الأخيرة؛ لا تُحذف السجلات.';
 }
 for(const n of [historySearch,historyType,historyState,historyDate])n.addEventListener('input',filterHistory);

 async function loadHistory(){
  if(historyBusy)return;historyBusy=true;historyLoad.disabled=true;historyLoad.textContent='جارٍ تحميل السجل…';
  try{const rows=await api('list');history.replaceChildren();historyEntries=[];if(!rows.length)history.append(empty('لا توجد طلبات في العينة الأخيرة.'));
   for(const d of rows){
    const jobScope=platformName(d.platform)+' · '+(d.audience==='update'?'إشعار تحديث · بناء '+d.versionCode:d.audience==='version'?'بناء '+d.versionCode:'كل المشتركين المؤهلين')+(presentation&&d.audience!=='update'?' · '+presentationScope(d.presentation):'');
    const c=card(d.title,jobScope);
    if(d.id===latestJob){status.textContent=states[d.status]||'حالة غير مؤكدة';status.dataset.state=d.status;}c.classList.add('notification-history-item');c.append(el('p',d.body||''),badge(states[d.status]||'حالة غير مؤكدة',d.status==='accepted_by_fcm'?'good':d.status==='queued'||d.status==='sending'?'warn':'neutral'));
    if(d.createdAt?.toDate)c.append(el('small',d.createdAt.toDate().toLocaleString()));
    if(d.status==='queued'){
     const result=el('p');result.setAttribute('role','status');
     const run=action('تشغيل الإرسال',async()=>{
      if(activeJobs.has(d.id)||!confirmScoped(a,'إرسال هذا الطلب العام الآن؟',jobScope))return;activeJobs.add(d.id);run.disabled=cancel.disabled=true;
      try{const r=await api('send',{id:d.id,confirm:true});result.textContent=r.status==='requested'?'تم طلب التشغيل. حدّث السجل للتحقق من النتيجة.':'التشغيل غير مؤكد. حدّث السجل قبل أي محاولة أخرى.'}
      catch(e){result.textContent=e.message}
      // Keep this request locked in the current panel until a fresh history read confirms a different state.
     },true);
     const cancel=action('إلغاء الطلب',async()=>{if(activeJobs.has(d.id)||!confirm('إلغاء هذا الطلب؟'))return;activeJobs.add(d.id);run.disabled=cancel.disabled=true;try{await api('cancel',{id:d.id,confirm:true});activeJobs.delete(d.id);await loadHistory()}catch(e){result.textContent='تعذر الإلغاء؛ حدّث السجل للتحقق.'}});
     run.disabled=cancel.disabled=activeJobs.has(d.id);if(!activeJobs.has(d.id)){cancel.classList.add('danger');const actions=el('div',undefined,'daily-actions');actions.append(run,cancel);c.append(fold('إدارة الطلب المعلّق',actions,result));}
    }else activeJobs.delete(d.id);
    const row=el('details',undefined,'notification-compact-record'),summary=el('summary'),info=el('span',undefined,'notification-record-info');
    info.append(el('strong',d.title||'إشعار'),el('small',d.createdAt?.toDate?.()?.toLocaleString?.()||jobScope));summary.append(info,badge(states[d.status]||'حالة غير مؤكدة',d.status==='accepted_by_fcm'?'good':d.status==='queued'||d.status==='sending'?'warn':'neutral'));row.append(summary,c);history.append(row);historyEntries.push({d,jobScope,row});
   }filterHistory();
  }catch{historyEntries=[];historySummary.textContent='';historyMore.hidden=true;history.replaceChildren(empty('تعذر تحميل سجل الإرسال. أعد المحاولة.'))}
  finally{historyBusy=false;historyLoad.disabled=false;historyLoad.textContent='تحديث سجل الإرسال'}
 }
 const load=action('إعادة فحص الجاهزية',async()=>{if(load.disabled)return;readiness='loading';caps={};refresh();try{caps=await api('capabilities');readiness='ready'}catch{readiness='error'}finally{refresh()}});
 function followLatest(id,attempt=0){if(typeof window.setTimeout!=='function'||attempt>=15)return;window.setTimeout(async()=>{if(latestJob!==id||!p.isConnected)return;await loadHistory();if(['queued','sending',undefined].includes(status.dataset.state))followLatest(id,attempt+1)},4000)}
 const historyLoad=action('تحديث سجل الإرسال',loadHistory);
 const historyView=el('section',undefined,'notification-history-view'),filters=el('div',undefined,'notification-history-filters');filters.append(historySearch,label('نوع الإشعار',historyType),label('الحالة',historyState),label('التاريخ',historyDate));historyView.hidden=true;historyView.append(el('h3','سجل الإرسال'),historyLoad,filters,historySummary,history,historyMore);
 const scope=el('div',undefined,'notification-scope');scope.append(label('المنصة',platform),label('المستلمون',audience));if(presentation)scope.append(label('مكان ظهور الإشعار',presentation),el('small','اختيار مكان واحد يستهدف فقط النسخ التي تدعم هذا الاختيار. عدد المستلمين غير مؤكد.'));
 const readinessBox=el('div',undefined,'notification-readiness-box');readinessBox.append(readinessText,gate,load);
 const buttons=el('div',undefined,'daily-actions notification-actions');buttons.append(send);const edit=action('تعديل الرسالة',()=>{reset();selectNoticeStep(1)});edit.classList.add('notification-edit');const confirmActions=el('div',undefined,'daily-actions notification-actions');confirmActions.append(approve,edit);
 const readinessView=el('section',undefined,'notification-readiness-view');readinessView.hidden=true;readinessView.append(el('h3','فحص جاهزية الإشعارات'),el('p','فحص تقني اختياري، لا يرسل رسالة ولا يثبت وصولها.'),readinessBox);if(platforms.includes('web'))readinessView.append(el('small','حد Web: 200 موافقة لكل دفعة.'));
 status.classList.add('notification-result');
 const compose=el('div',undefined,'notification-compose-view'),noticeSteps=[step(1,'المستلمون',scope,versionRow),step(2,'الرسالة',label('العنوان',title),label('الرسالة',body)),step(3,'المراجعة والإرسال',buttons,preview,confirmActions,status)];
 let noticeStep=0;
 const noticeNav=el('div',undefined,'release-wizard-nav notice-wizard-nav');noticeNav.setAttribute('aria-label','خطوات الإشعار');
 const noticeStepButtons=['المستلمون','الرسالة','المراجعة'].map((name,i)=>{const b=action('',()=>selectNoticeStep(i));b.append(el('b',String(i+1)),el('span',name));noticeNav.append(b);return b});
 const noticeActions=el('div',undefined,'release-wizard-actions notice-wizard-actions'),noticeBack=action('السابق',()=>selectNoticeStep(noticeStep-1)),noticeNext=action('التالي',()=>selectNoticeStep(noticeStep+1),true);
 function validNoticeScope(){return audience.value!=='version'||(Number.isSafeInteger(Number(version.value))&&Number(version.value)>0&&Number(version.value)<=2100000000)}
 function syncNoticeWizard(){
  noticeSteps.forEach((node,i)=>node.hidden=i!==noticeStep);
  noticeStepButtons.forEach((b,i)=>{b.setAttribute('aria-current',i===noticeStep?'step':'false');b.dataset.complete=String(i<noticeStep);b.disabled=busy||(i>0&&!validNoticeScope())||(i>1&&(!title.value.trim()||!body.value.trim()));});
  noticeBack.hidden=noticeStep===0;noticeBack.disabled=busy;noticeNext.hidden=noticeStep===2;
  noticeNext.disabled=busy||(noticeStep===0&&!validNoticeScope())||(noticeStep===1&&(!title.value.trim()||!body.value.trim()));
 }
 function selectNoticeStep(i){if(busy||i<0||i>2||i>0&&!validNoticeScope()||i>1&&(!title.value.trim()||!body.value.trim()))return;noticeStep=i;syncNoticeWizard();}
 noticeActions.append(noticeBack,noticeNext);compose.append(noticeNav,...noticeSteps,noticeActions);
 const viewSwitch=el('div',undefined,'operation-view-switch notification-view-switch'),composeTab=action('إرسال جديد',()=>setNotificationView('compose')),historyTab=action('سجل الإرسال',()=>setNotificationView('history')),readinessTab=action('فحص الجاهزية',()=>setNotificationView('readiness'));
 function setNotificationView(view){compose.hidden=view!=='compose';historyView.hidden=view!=='history';readinessView.hidden=view!=='readiness';composeTab.setAttribute('aria-pressed',String(view==='compose'));historyTab.setAttribute('aria-pressed',String(view==='history'));readinessTab.setAttribute('aria-pressed',String(view==='readiness'));}
 viewSwitch.append(composeTab,historyTab,readinessTab);p.append(viewSwitch,compose,historyView,readinessView);setNotificationView('compose');
 for(const n of fields)n.addEventListener('input',()=>{reset();syncNoticeWizard()});
 syncNoticeWizard();
 // Allow first read even though readiness is initially loading.
 readiness='idle';refresh();void load.onclick();void loadHistory();return p;
}

function exmoreIndividualPanel(project='exmore'){
 const hatch=project==='hatchtracker',cash=project==='cashtracker',name=cash?'CashTracker':hatch?'HatchTracker':'ExMore';
 const loadDevices=()=>cash?window.appcoreCashtrackerPushDevices():hatch?window.appcoreHatchtrackerPushDevices():window.appcoreExmorePushDevices();
 const push=(...args)=>cash?window.appcoreCashtrackerInstallationPush(...args):hatch?window.appcoreHatchtrackerInstallationPush(...args):window.appcoreExmoreInstallationPush(...args);
 const pushStatus=id=>cash?window.appcoreCashtrackerPushStatus(id):hatch?window.appcoreHatchtrackerPushStatus(id):window.appcoreExmorePushStatus(id);
 const p=card('إشعار لجهاز '+name+' محدد',(hatch||cash)?'اختر جهازًا له اشتراك إشعارات مسجل.':'اختر تثبيتًا من الإصدار 84 أو أحدث له اشتراك إشعارات مسجل.'),recipient=el('select'),title=el('input'),body=el('textarea'),preview=el('div'),status=el('p'),receipt=el('div');
 let rows=[],reviewed=false,busy=false,jobId=null;
 title.maxLength=80;body.maxLength=400;title.placeholder='عنوان الإشعار';body.placeholder='رسالة عامة دون بيانات شخصية';recipient.setAttribute('aria-label','جهاز '+name);status.setAttribute('role','status');
 const label=(name,node)=>{const l=el('label',name);l.append(node);return l};
 const current=()=>rows.find(r=>r.id===recipient.value);
 const valid=()=>!!current()&&!!title.value.trim()&&!!body.value.trim();
 function refresh(){load.disabled=busy;recipient.disabled=title.disabled=body.disabled=busy;review.disabled=busy||!valid();send.disabled=busy||!reviewed||!valid();send.hidden=!reviewed;}
 function reset(){reviewed=false;preview.replaceChildren();refresh()}
 function populate(){recipient.replaceChildren();const placeholder=el('option','اختر الجهاز');placeholder.value='';recipient.append(placeholder);for(const [i,r] of rows.entries()){const option=el('option',(r.name||'جهاز '+(i+1))+' · Build '+r.versionCode+' · '+(r.lastSeen?.toDate?.()?.toLocaleString()||'—'));option.value=r.id;recipient.append(option)}reset()}
 const load=action('تحميل أجهزة '+name,async()=>{busy=true;refresh();try{rows=await loadDevices();populate();status.textContent=rows.length?'اختر جهازًا من القائمة.':'لا توجد اشتراكات مؤهلة بعد.'}catch{rows=[];populate();status.textContent='تعذر تحميل الأجهزة.'}finally{busy=false;refresh()}});
 const review=action('معاينة الإشعار',()=>{if(!valid())return;reviewed=true;preview.replaceChildren(el('p',recipient.selectedOptions[0].textContent),el('strong',title.value.trim()),el('p',body.value.trim()));refresh()});
 const follow=action('متابعة نتيجة الطلب',async()=>{if(!jobId)return;follow.disabled=true;try{const v=await pushStatus(jobId);status.textContent=({queued:'الطلب محفوظ ولم يؤكد الإرسال',sending:'جارٍ تنفيذ الطلب',accepted_by_fcm:'قبله FCM؛ وصول الجهاز غير مؤكد',unknown_or_failed:'الإرسال غير مؤكد؛ لا تكرر الطلب',cancelled:'أُلغي'})[v]||'حالة غير مؤكدة'}catch{status.textContent='تعذر قراءة حالة الطلب'}finally{follow.disabled=false}});
 const send=action('تأكيد إرسال الإشعار',async()=>{if(!reviewed||!valid()||!confirm('إرسال إلى الجهاز المحدد فقط؟'))return;busy=true;refresh();let id=null;try{id=await push(current().id,{title:title.value,body:body.value},true);jobId=id;reset();receipt.replaceChildren(el('small','معرف الطلب: '+id),follow);await window.appcoreDispatchOperation('webnotify',id);status.textContent='تم طلب التشغيل؛ تابع النتيجة.'}catch{status.textContent=id?'حُفظ الطلب؛ التشغيل غير مؤكد. تابع النتيجة دون إعادة الإرسال.':'تعذر إنشاء الطلب.'}finally{busy=false;refresh()}},true);
 for(const n of [recipient,title,body])n.addEventListener('input',reset);
 p.classList.add('notification-composer');p.append(step(1,'اختيار الجهاز',load,label('التثبيت',recipient)),step(2,'كتابة الإشعار',label('العنوان',title),label('الرسالة',body)),step(3,'المراجعة والإرسال',review,preview,send,status,receipt));populate();return p;
}
function notificationWorkspace(a){
 const root=el('section',undefined,'notification-workspace'),choices=el('div',undefined,'notification-choices notification-choices-compact'),area=el('div',undefined,'notification-tool-area');
 const options=[];
 const add=(key,label,description,build)=>options.push({key,label,description,build});
 if(permitted(a,'notifications')){
  if(['exmore','3al-tabloh','sona3','hatchtracker','cashtracker'].includes(a.id)){
   add('broadcast','إشعار جماعي','كل المشتركين المؤهلين',()=>broadcastV2Panel(a,'all'));
   add('version','إشعار حسب الإصدار','استهداف رقم بناء محدد',()=>broadcastV2Panel(a,'version'));
  }
  if(a.id==='exmore')add('individual','إشعار لجهاز محدد','اختر تثبيتًا مسجلًا',()=>exmoreIndividualPanel());
  else if(a.id==='sona3')add('individual','إشعار لجهاز محدد','اختر تثبيتًا مسجلًا',()=>sonaInstallationsPanel(true));
  else if(a.id==='hatchtracker')add('individual','إشعار لجهاز محدد','اختر تثبيتًا مسجلًا',()=>exmoreIndividualPanel('hatchtracker'));
  else if(a.id==='cashtracker')add('individual','إشعار لجهاز محدد','اختر تثبيتًا مسجلًا',()=>exmoreIndividualPanel('cashtracker'));
  else if(a.id==='3al-tabloh')add('individual','إشعار لجهاز Web','اشتراك Web واحد',()=>webPushPanel());
  if(a.id==='hatchtracker')add('bulletin','إعلان داخل التطبيق','إعلان داخلي وليس Push',()=>hatchtrackerSection('bulletin'));
  else if(['sona3','cashtracker'].includes(a.id)||supported(a))add('bulletin','إعلان داخل التطبيق','إعلان داخلي وليس Push',()=>bulletinPanel(a));
 }
 if(!options.length){root.append(empty('لا توجد وظائف إشعارات معتمدة لهذا التطبيق.'));return root}
 const cache=new Map();
 const selectTool=key=>{for(const b of choices.children)b.setAttribute('aria-pressed',String(b.dataset.key===key));for(const [k,n] of cache)n.hidden=k!==key;
  if(!cache.has(key)){const item=options.find(x=>x.key===key);const n=item.build();cache.set(key,n);area.append(n)}cache.get(key).hidden=false;
 };
 for(const item of options){const b=action('',()=>selectTool(item.key));b.dataset.key=item.key;b.className='notification-choice';b.append(...(typeof icon==='function'?[icon(({broadcast:'bell',version:'layers',individual:'device',bulletin:'layers'})[item.key]||'bell')]:[]),el('strong',item.label));b.title=item.description;b.setAttribute('aria-label',item.label);choices.append(b)}
 root.append(choices,area);selectTool(options[0].key);return root;
}

function alTablohManagementPanel(){
 const root=el('section');root.append(empty('جارٍ تحميل إدارة ع التابلوه…'));
 import('./altabloh-management-panel.mjs').then(({managementPanel})=>{
  if(!root.isConnected)return;
  if(!connected||typeof window.appcoreAlTablohManagement!=='function'){root.replaceChildren(empty('سجّل الدخول بحساب المالك لفتح إدارة ع التابلوه.'));return}
  root.replaceChildren(managementPanel({el,card,api:window.appcoreAlTablohManagement,confirm:message=>window.confirm(message),canWrite:['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com'].includes(location.origin)}));
 }).catch(()=>{if(root.isConnected)root.replaceChildren(empty('تعذّر تحميل قسم الإدارة.'))});
 return root;
}
function integrationSection(a,k){return appSection(a,k)}
function v2ReleasePanel(scopeApp){
 const root=el('div');root.append(el('p','جارٍ تحميل مركز التحديثات V2...'));
 const eligible=apps.filter(a=>a.id===scopeApp&&['exmore','3al-tabloh','sona3','hatchtracker','cashtracker'].includes(a.id)&&permitted(a,'releases'));
 if(!eligible.length){root.replaceChildren(empty('لا توجد تطبيقات مخصصة للتحديثات.'));return root}
 const select=(entries,label)=>{const s=el('select');s.setAttribute('aria-label',label);for(const [value,text] of entries){const o=el('option',text);o.value=value;s.append(o)}return s};
 import('./release-manager.mjs?v=post-update-notice-exmore-1').then(({releaseManager})=>{
  if(!root.isConnected||!connected)return;
  if(typeof window.appcoreSimpleRelease!=='function'){root.replaceChildren(empty('اتصال إدارة التحديثات غير جاهز. أعد فتح القسم.'));return}
  root.replaceChildren(releaseManager({el,card,action,select,apps:eligible,scopeApp,fixedApp:true,api:(...a)=>window.appcoreSimpleRelease(...a),observedHistory:observedReleaseHistory,production:['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com'].includes(location.origin),verification:(...a)=>window.appcoreApkVerification(...a),stageApk:(...a)=>window.appcoreStageApk(...a),listRequests:(...a)=>window.appcoreApkRequests(...a),onNotify:id=>navigate(id,'notifications'),readNotice:(projectId,versionCode,id)=>window.appcoreBroadcastV2('readUpdate',{projectId,versionCode,id}),enableNotice:projectId=>window.appcoreBroadcastV2('enableUpdate',{projectId,confirm:true}),updateNotify:async(projectId,versionCode,resend=false)=>{const q=await window.appcoreBroadcastV2('queueUpdate',{projectId,versionCode,resend,confirm:true});if(q.status!=='queued'||(q.existing&&!resend))return q;return {...q,...await window.appcoreBroadcastV2('send',{projectId,id:q.id,confirm:true})}}}));
 }).catch(()=>root.replaceChildren(empty('تعذر تحميل مركز التحديثات. أعد فتح القسم.')));
 return root;
}
function appWorkspace(a){
 scopeApp=a.id;
 const h=heading(a.name||a.id,a.projectId||a.id,'Application');h.classList.add('compact-app-heading');h.prepend(appAvatar(a));
 const back=action('كل التطبيقات',()=>navigate('apps'));back.classList.add('app-back');back.prepend(icon('arrow'));h.append(back);
 const accountRequested=appTab==='accounts';if(accountRequested)appTab='devices';
 const available=appTabs(a);if(!available.some(([k])=>k===appTab))appTab='summary';writeUiPreference('app',a.id);writeUiPreference('tab:'+a.id,accountRequested&&appTab==='devices'&&hasAccountScope(a)?'accounts':appTab);
 const order=['summary','notifications','releases','remote','management','devices','analytics','operations','audit'];
 const glyphFor={summary:'home',notifications:'bell',releases:'download',remote:'settings',management:'layers',devices:'device',analytics:'chart',operations:'workflow',audit:'terminal'};
 const navBox=el('div',undefined,'app-section-navigation'),t=el('div',undefined,'tabs app-section-strip');navBox.dataset.view=appTab;t.setAttribute('role','tablist');t.setAttribute('aria-label','أقسام التطبيق');
 let selectedTab;
 const primaryKeys=new Set(['summary','notifications','releases','devices']);
 const morePanel=el('div',undefined,'app-section-more-panel');morePanel.hidden=true;morePanel.setAttribute('aria-label','أقسام أخرى');
 for(const key of order){const entry=available.find(x=>x[0]===key);if(!entry)continue;const label=entry[1],ico=glyphFor[key]||'layers';const b=action(label==='التحكم عن بُعد'?'التحكم':label,()=>navigate(a.id,key));b.prepend(icon(ico));b.setAttribute('aria-label',label);b.setAttribute('role','tab');b.setAttribute('aria-selected',String(key===appTab));b.dataset.primary=String(primaryKeys.has(key));if(key===appTab)selectedTab=b;t.append(b);
  if(!primaryKeys.has(key)){const alt=action(label,()=>navigate(a.id,key));alt.prepend(icon(ico));alt.setAttribute('aria-current',key===appTab?'page':'false');morePanel.append(alt)}
 }
 const moreToggle=action('المزيد',()=>{morePanel.hidden=!morePanel.hidden;moreToggle.setAttribute('aria-expanded',String(!morePanel.hidden));});moreToggle.className='app-section-more-toggle';moreToggle.prepend(icon('layers'));moreToggle.setAttribute('aria-expanded','false');moreToggle.setAttribute('aria-current',primaryKeys.has(appTab)?'false':'page');moreToggle.hidden=!morePanel.children.length;t.append(moreToggle);navBox.addEventListener('keydown',e=>{if(e.key==='Escape'&&!morePanel.hidden){morePanel.hidden=true;moreToggle.setAttribute('aria-expanded','false');moreToggle.focus();}});
 navBox.append(t,morePanel);main.append(navBox);
 queueMicrotask(()=>{if(!t.isConnected||!selectedTab)return;const outer=t.getBoundingClientRect(),inner=selectedTab.getBoundingClientRect();if(inner.left<outer.left)t.scrollBy({left:inner.left-outer.left-8,behavior:'instant'});else if(inner.right>outer.right)t.scrollBy({left:inner.right-outer.right+8,behavior:'instant'});});
 if(appTab==='notifications'){main.append(notificationWorkspace(a));return}
 if(appTab==='devices'){main.append(devicesAccountsWorkspace(a,accountRequested?'accounts':'devices',view=>navigate(a.id,view)));return}
 const nodes=integrationSection(a,appTab);
 if(appTab==='summary'){main.append(...nodes.filter(Boolean).slice(0,1),fold('إعدادات الربط والخدمات',...nodes.filter(Boolean).slice(1)))}
 else if(appTab==='releases')main.append(v2ReleasePanel(a.id));
 else main.append(chooseTool(nodes));
}
function settingsPanel(){const p=card('بيئة العمل والتكاملات','إعدادات العرض فقط؛ لا تتغير صلاحيات الخدمات أو مفاتيحها من هذا القسم.'),r=el('div',undefined,'service-row');r.append(el('strong','المظهر'),action('تبديل فاتح / داكن',()=>toggleTheme()));p.append(r);for(const [name,url] of [['Firebase','https://console.firebase.google.com/project/appcore-2026/overview'],['Cloudflare','https://dash.cloudflare.com/'],['GitHub','https://github.com/drkarimelshenawy/AppCore/actions'],['Google Cloud','https://console.cloud.google.com/'],['Sentry','https://sentry.io/']]){const row=el('div',undefined,'service-row'),a=el('a','فتح '+name);a.href=url;a.target='_blank';a.rel='noopener noreferrer';row.append(el('strong',name),a);p.append(row)}const links=Array.from(p.querySelectorAll('.service-row')).slice(1);p.append(fold('روابط الخدمات الخارجية',...links));return p}
function closeHeaderMenus(except){for(const d of document.querySelectorAll('.minimal-header .header-disclosure'))if(d!==except)d.open=false;}
function closeNav(){document.querySelector('.sidebar').classList.remove('open');document.querySelector('#menu').setAttribute('aria-expanded','false')}
function navigate(key,tab='summary'){appTab=tab;const hash='#'+encodeURIComponent(key)+(pages.some(p=>p[0]===key)?'':'/'+encodeURIComponent(tab));if(location.hash!==hash)history.pushState(null,'',hash);show(key);closeNav();closeHeaderMenus();main.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'})}
function show(key){active=key;updateMobileDock(key);main.replaceChildren();for(const b of nav.children)b.setAttribute('aria-current',String(b.dataset.key===key||(b.dataset.key==='devices'&&key==='accounts')||(b.dataset.key==='apps'&&apps.some(a=>a.id===key))||(b.dataset.key==='followup'&&['monitor','keepalive'].includes(key))||(b.dataset.key==='advanced'&&key==='operations')));const page=pages.find(p=>p[0]===key);document.title='AppCore | '+(page?.[1]||apps.find(a=>a.id===key)?.name||'مركز التحكم');if(key==='overview'){overview();return}if(key==='apps'){applications();return}if(key==='accounts'||key==='devices'){registeredDevicesAccounts(key);return}if(key==='hatch-pilot'){navigate('hatchtracker');return}if(key==='content'){navigate('overview');return}const a=apps.find(a=>a.id===key);if(a){appWorkspace(a);return}if(!page){overview();return}
 const [,,en]=page;const descriptions={operations:'اعتماد عمليات التشغيل الآمنة، وقراءة نتائج GitHub.',monitor:'فحص لحظي وسجل محفوظ؛ لا يعادل قياس التوافر المستمر.',analytics:'إحصائيات Android وWeb منفصلة، ولقطات تشخيص مجمعة.',notifications:'حدد التطبيق ونوع الرسالة، ثم راجع المستلمين والنتيجة.',content:'إدارة المسودات والنشر في نطاق الاختبار أو الإنتاج.',logs:'سجلات التحكم والتدقيق والتنبيهات الإدارية.',settings:'هوية المنصة وروابط إعداد الخدمات الخارجية.'};heading(page[1],descriptions[key],en);
 if(key==='advanced'){const p=card('مركز الأدوات المتقدمة','أدوات فنية واستثنائية، منفصلة عن الإدارة اليومية.');p.append(action('العمليات الفنية',()=>navigate('operations')),action('المراقبة التفصيلية',()=>navigate('monitor')),action('حارس الخدمات',()=>navigate('keepalive')));main.append(p);if(connected){const a=useAppPicker('advanced',x=>permitted(x,'remote'));if(a)main.append(a.id==='hatchtracker'?hatchtrackerSection('maintenance'):advancedConfigPanel(a),fold('استيراد تقارير الفحص',healthHistoryPanel()))}return}
 if(key==='followup'){main.append(publicHealthPanel(),healthSummary(),fold('عمليات المتابعة',action('فتح العمليات',()=>navigate('operations'))),fold('سجل الفحص والتنبيهات',action('فتح المراقبة',()=>navigate('monitor'))),fold('الحارس الذكي',action('فتح الحارس',()=>navigate('keepalive'))));return}
 if(key==='updates'||key==='remote'){
  if(!connected){main.append(empty('سجل الدخول بحساب الإدارة لفتح أدوات هذا القسم.'));return}
  const tab=key==='updates'?'releases':key;const target=useAppPicker(key,x=>appTabs(x).some(([k])=>k===tab));if(!target)return;
  const nodes=integrationSection(target,tab);
  if(key==='updates')main.append(v2ReleasePanel(target.id));else main.append(chooseTool(nodes));return
 }
 if(key==='keepalive'){main.append(connected?keepAlivePanel():empty('سجل الدخول بحساب المالك.'));return;}
 if(key==='monitor'){main.append(grid([publicHealthPanel(),healthSummary(),connected&&apps.some(x=>x.id==='sona3')?sona3AlertPanel():null]));return}
 if(key==='licensing'){const selected=useAppPicker(key,x=>['cashtracker','exmore'].includes(x.id));if(!selected)return;const placeholder=card('التراخيص','جارٍ تحميل الوحدة…');main.append(placeholder);import('./licensing.mjs?v=license-exmore-phase1-1').then(({licensingPanel})=>{if(active==='licensing'&&placeholder.isConnected)placeholder.replaceWith(licensingPanel({el,card,action,connected,appName:selected.name||selected.id,request:(op,d)=>window.appcoreLicensing(op,d,selected.id)}));}).catch(()=>{if(placeholder.isConnected)placeholder.replaceChildren(el('p','تعذر تحميل وحدة التراخيص.'));});return}
 if(key==='settings'){main.append(settingsPanel(),fold('الأدوات الفنية',action('فتح الأدوات المتقدمة',()=>navigate('advanced')),action('التحكم عن بُعد',()=>navigate('remote')),action('التحليلات المتاحة',()=>navigate('analytics'))),connected?fold('حالة التكاملات الخارجية',externalStatusPanel()):empty('سجل الدخول لعرض التكاملات.'));return}
 if(!connected){main.append(empty('سجل الدخول بحساب الإدارة لفتح أدوات هذا القسم.'));return}
 const target=useAppPicker(key,key==='analytics'?x=>appTabs(x).some(([k])=>k==='analytics'):key==='notifications'?x=>supported(x)||permitted(x,'notifications'):key==='operations'?x=>appTabs(x).some(([k])=>k==='operations'):()=>true);if(!target)return;
 if(key==='notifications'){main.append(notificationWorkspace(target));return}if(key==='logs')main.append(recentOperationsPanel());const cards=integrationSection(target,key==='logs'?'audit':key);main.append(stack(cards))}
for(const [key,label] of dailyNav){const [, ,en,ico]=pages.find(p=>p[0]===key);const b=action(label,()=>navigate(key));b.className='nav-item';b.prepend(icon(ico));b.dataset.key=key;b.title=en;nav.append(b)}
const mobileDock=el('nav',undefined,'mobile-dock');mobileDock.setAttribute('aria-label','التنقل السريع');
for(const [key,label,ico] of [['overview','الرئيسية','home'],['apps','التطبيقات','layers'],['updates','التحديثات','download'],['notifications','الإشعارات','bell']]){const b=action('',()=>{const scoped=apps.find(a=>a.id===active);if(scoped&&(key==='updates'||key==='notifications')){const tab=key==='updates'?'releases':'notifications';if(appTabs(scoped).some(([k])=>k===tab)){if(appTab!==tab)navigate(scoped.id,tab);return;}}navigate(key)});b.className='mobile-dock-item';b.dataset.key=key;b.append(icon(ico),el('span',label));mobileDock.append(b)}
document.body.append(mobileDock);
function updateMobileDock(key){const scoped=apps.some(a=>a.id===key);document.body.classList.toggle('app-scoped',scoped);document.body.classList.toggle('appcore-home',key==='overview');if(scoped)document.body.dataset.appScope=key;else delete document.body.dataset.appScope;const activeDock=scoped?(appTab==='releases'?'updates':appTab==='notifications'?'notifications':'apps'):key;for(const b of mobileDock.children)b.setAttribute('aria-current',b.dataset.key===activeDock?'page':'false');}

function syncThemeColor(){const meta=document.querySelector('meta[name=theme-color]');if(meta)meta.content=document.body.classList.contains('light')?'#eff5fa':'#0b1322';}
function toggleTheme(){const light=document.body.classList.toggle('light');refreshThemeIcons();syncThemeColor();try{localStorage.setItem('appcore:theme',light?'light':'dark')}catch{}document.querySelector('#theme').setAttribute('aria-pressed',String(light))}
try{if(localStorage.getItem('appcore:theme')==='light')document.body.classList.add('light')}catch{}
syncThemeColor();
document.querySelector('#theme').setAttribute('aria-pressed',String(document.body.classList.contains('light')));document.querySelector('#theme').onclick=toggleTheme;
const menu=document.querySelector('#menu');menu.onclick=()=>{closeHeaderMenus();const open=document.querySelector('.sidebar').classList.toggle('open');menu.setAttribute('aria-expanded',String(open))};document.addEventListener('click',e=>{const side=document.querySelector('.sidebar');if(side.classList.contains('open')&&!side.contains(e.target)&&!menu.contains(e.target))closeNav()});document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeNav();closeHeaderMenus();document.querySelector('#search-results').hidden=true}});
const search=document.querySelector('#navigation-search'),results=document.querySelector('#search-results');search.oninput=()=>{results.replaceChildren();const q=search.value.trim().toLocaleLowerCase();results.hidden=!q;if(!q)return;for(const [key,label,en] of [...dailyNav.map(([k,l])=>[k,l,pages.find(p=>p[0]===k)?.[2]||'']),...apps.map(a=>[a.id,a.name||a.id,a.projectId||a.id])])if((label+' '+en).toLocaleLowerCase().includes(q)){results.append(action(label,()=>{search.value='';results.hidden=true;navigate(key)}))}if(!results.children.length)results.append(empty('لا توجد نتائج'))};search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();results.querySelector('button')?.click()}};
// Header disclosures are mutually exclusive and never perform admin actions.
const headerMenus=Array.from(document.querySelectorAll('.minimal-header .header-disclosure'));
for(const d of headerMenus){d.addEventListener('toggle',()=>{if(!d.open)return;closeHeaderMenus(d);closeNav();if(d.id==='search-menu')search.focus()})}
document.addEventListener('click',e=>{if(!document.querySelector('.minimal-header').contains(e.target))closeHeaderMenus()});
document.querySelector('#theme').addEventListener('click',()=>closeHeaderMenus());
document.querySelector('#login').addEventListener('click',()=>closeHeaderMenus());
function readLocation(){try{const [key,tab]=location.hash.slice(1).split('/').map(decodeURIComponent);appTab=tab||'summary';return key||'overview'}catch{return 'overview'}}
window.addEventListener('popstate',()=>show(readLocation()));window.addEventListener('hashchange',()=>show(readLocation()));
window.addEventListener('appcore-data',e=>{const was=connected;apps=Array.isArray(e.detail?.apps)?e.detail.apps:[];connected=e.detail?.connected===true;if(!connected){lastSnapshot=null;appLinkSession++;appLinkChecks.clear();recentOperationReceipts.clear();observedReleaseHistory.clear();observedReleaseHistory=new Map();pendingReads.clear();}const c=document.querySelector('#connection');c.className='status-pill '+(connected?'good':'neutral');c.textContent=connected?'متصل بقاعدة البيانات':'غير متصل';c.title=c.textContent;const requested=readLocation();show(pages.some(p=>p[0]===requested)||apps.some(a=>a.id===requested)?requested:was&&!connected?'overview':active)});
show(readLocation());
// Surface auth failures in the compact strip without changing login or authorization.
const authStatusText=document.querySelector('#auth-status');
new MutationObserver(()=>{const message=authStatusText.textContent||'',strip=document.querySelector('#connection');if(!connected&&/تعذر تسجيل الدخول|غير مصرح/.test(message)){strip.className='status-pill warn';strip.textContent='مشكلة في تسجيل الدخول';strip.title=strip.textContent;}}).observe(authStatusText,{childList:true,characterData:true,subtree:true});

function publicHealthPanel(){
 const panel=card('فحص الخدمات العامة','فحص مباشر؛ يوضح استجابة الخدمة ولا يثبت تسليم الإشعارات أو وصول الإعدادات إلى الأجهزة.');
 const button=el('button','فحص الآن'),status=el('p','لم يبدأ الفحص'),list=el('div');
 status.setAttribute('role','status');panel.append(button,status,list);
 button.onclick=async()=>{button.disabled=true;status.textContent='جارٍ الفحص';list.replaceChildren();
  try{const {checkPublicHealth}=await import('./public-health.mjs');const rows=await checkPublicHealth();
   for(const row of rows){const item=card(row.name,row.ok?'متاح — '+row.latencyMs+' ms':'غير متاح أو استجابة غير صالحة');if(row.status!==null)item.append(el('p','HTTP '+row.status));list.append(item)}
   status.textContent='اكتمل الفحص: '+rows.filter(row=>row.ok).length+' / '+rows.length;
  }catch{status.textContent='تعذر إجراء الفحص'}finally{button.disabled=false}}
 return panel;
}

function draftPanel(a,kind){
 const release=kind==="releases",panel=card(modules[kind],"مسودات — التشغيل يتطلب نشر الخادم"),form=el("form"),fields={};
 for(const [key,label,type] of release?[["version","الإصدار","text"],["code","Version code","number"],["url","رابط APK","url"],["notes","التغييرات","textarea"],["mandatory","تحديث إجباري","checkbox"]]:[["title","العنوان","text"],["body","المحتوى","textarea"]]){
 const l=el("label",label),input=el(type==="textarea"?"textarea":"input");if(type!=="textarea")input.type=type;input.required=!["notes","mandatory"].includes(key);if(type==="number"){input.min="1";input.max="2100000000";input.step="1";}fields[key]=input;l.append(input);form.append(l);}
 let editing;const save=el("button","حفظ المسودة"),status=el("p",""),list=el("div");const cancel=el("button","إلغاء التعديل");cancel.type="button";cancel.hidden=true;function reset(){editing=undefined;form.reset();save.textContent="حفظ المسودة";cancel.hidden=true;}cancel.onclick=reset;status.setAttribute("role","status");form.append(save,cancel,status);panel.append(form,list);
 async function refresh(){const rows=await window.appcoreDrafts(a.id,kind);list.replaceChildren();for(const d of rows){const c=card(release?d.version:d.title,d.status||"");if(d.status==="draft"){const edit=el("button","تعديل"),del=el("button","حذف");edit.onclick=()=>{editing=d.id;for(const [k,v] of Object.entries(fields)){if(v.type==="checkbox")v.checked=d[k]===true;else v.value=d[k]??"";}save.textContent="حفظ التعديل";cancel.hidden=false;};del.onclick=async()=>{if(!confirm("حذف المسودة نهائيًا؟"))return;del.disabled=true;try{await window.appcoreDrafts(a.id,kind,null,d.id);if(editing===d.id)reset();await refresh();}catch(err){status.textContent="تعذر الحذف: "+(err.code||err.message);}finally{del.disabled=false;}};const publish=el("button",release?"اعتماد سجل إصدار اختياري":"إرسال اختبار (غير مفعّل)");publish.disabled=!release;publish.onclick=async()=>{if(!confirm("اعتماد سجل الإصدار فقط؟ لا يتم توزيع APK تلقائيًا."))return;publish.disabled=true;try{await window.appcoreCall(release?"publishRelease":"sendTestNotification",{appId:a.id,draftId:d.id,confirm:true});status.textContent="تم اعتماد سجل الإصدار";await refresh();}catch(e){status.textContent=e.message;}finally{publish.disabled=false;}};c.append(edit,del,publish);}list.append(c);}if(!rows.length)list.append(el("p","لا توجد مسودات"));}
 form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{await window.appcoreDrafts(a.id,kind,Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.type==="checkbox"?v.checked:v.value])),editing);reset();status.textContent="تم حفظ المسودة";await refresh();}catch(err){status.textContent="تعذر إكمال العملية: "+(err.code||err.message);}finally{save.disabled=false;}};
 refresh().catch(err=>{status.textContent="تعذر تحميل المسودات: "+(err.code||err.message);});return panel;
}

function servicePanel(a,kind){
 if(kind==='remote')return configDraftPanel(a);
 const names={analytics:'getAnalyticsSummary',crashes:'getCrashSummary',alerts:'getAdminAlerts',web:'checkWebsite',content:'listManagedDrafts',database:'listManagedDrafts',audit:'getAuditLog'};
 const p=card(modules[kind]||'سجل التدقيق',''),out=el('div'),status=el('p');status.setAttribute('role','status');
 let busy=false,rows=[];
 const load=action(kind==='web'?'فحص الموقع':'تحديث البيانات',()=>refresh());
 async function call(name,data){return window.appcoreCall(name,{...data,appId:a.id,kind})}
 async function refresh(){if(busy)return;busy=true;load.disabled=true;try{const r=await call(names[kind],{});rows=r.items||r.alerts||[];out.replaceChildren(renderServiceResult(kind,r));if(kind==='alerts'){for(const item of rows){if(!item.id||item.acknowledged)continue;const btn=action('تأكيد الاطلاع: '+(item.title||item.id),async()=>{btn.disabled=true;try{await call('acknowledgeAdminAlert',{alertId:item.id});await refresh()}catch(e){status.textContent='تعذر التأكيد: '+e.message;btn.disabled=false}});out.append(btn)}}if(kind==='content'||kind==='database')drawOptions();status.textContent=''}catch(e){status.textContent='تعذر تحميل البيانات: '+e.message}finally{busy=false;load.disabled=false}}
 let drawOptions=()=>{};
 p.append(out,load,status);
 if(kind==='content'||kind==='database'){
  const pick=el('select'),key=el('input'),title=el('input'),body=el('textarea'),form=el('div',undefined,'managed-editor');let revision=0;key.placeholder='معرف مختصر بالإنجليزية';title.placeholder='العنوان';body.placeholder='المحتوى';pick.setAttribute('aria-label','اختيار السجل');
  const type=el('select'),source=el('input'),verification=el('select');source.placeholder='المصدر';
  for(const [v,t] of [['vehicle','مركبة'],['maintenance','صيانة']]){const o=el('option',t);o.value=v;type.append(o)}
  for(const [v,t] of [['unverified','غير موثق'],['estimated','تقديري'],['verified','موثق']]){const o=el('option',t);o.value=v;verification.append(o)}
  let original={};const lab=(text,n)=>{const l=el('label',text);l.append(n);return l};
  drawOptions=()=>{pick.replaceChildren();const first=el('option','سجل جديد');first.value='';pick.append(first);for(const d of rows){const o=el('option',d.title||d.id);o.value=d.id;pick.append(o)}};
  pick.onchange=()=>{const d=rows.find(x=>x.id===pick.value);key.value=d?.id||'';key.disabled=!!d;title.value=d?.title||'';revision=d?.revision||0;original={};body.value=kind==='content'?d?.body||'':'';if(kind==='database'){try{original=JSON.parse(d?.body||'{}')}catch{}type.value=original.type||'vehicle';source.value=original.source||'';verification.value=original.verification||'unverified'}};
  const save=action('حفظ السجل',async()=>{if(!key.value.trim()||!title.value.trim()||(kind==='content'?!body.value.trim():!source.value.trim())){status.textContent='أكمل الحقول المطلوبة.';return}save.disabled=true;try{await call('saveManagedDraft',{id:key.value.trim(),title:title.value.trim(),body:kind==='database'?JSON.stringify({...original,type:type.value,source:source.value.trim(),verification:verification.value}):body.value,expectedRevision:revision});await refresh();pick.value=key.value.trim();pick.onchange();status.textContent='تم حفظ السجل'}catch(e){status.textContent='تعذر الحفظ: '+e.message}finally{save.disabled=false}},true);
  form.append(lab('السجل',pick),lab('المعرف',key),lab('العنوان',title));if(kind==='database')form.append(lab('النوع',type),lab('المصدر',source),lab('حالة التوثيق',verification),el('small','الحقول المتخصصة الموجودة تُحفظ دون تغيير؛ هذه الأداة تعدّل البيانات الأساسية فقط.'));else form.append(lab('المحتوى',body));form.append(save);p.prepend(form);drawOptions()
 }
 if(kind!=='web')void refresh();return p;
}

function configDraftPanel(a){
 const p=card('التحكم عن بُعد','إعدادات الإنتاج مستمرة حتى تعديلها، وإعدادات الاختبار مؤقتة؛ الوظائف المحلية تبقى متاحة.'),scope=el('select'),platform=el('select'),status=el('p'),fields=el('div',undefined,'remote-fields');
 scope.setAttribute('aria-label','بيئة التحكم');platform.setAttribute('aria-label','المنصة');
 for(const [v,t] of [['production','المستخدمون'],['pilot','اختبار منفصل']]){const o=el('option',t);o.value=v;scope.append(o)}
 for(const k of a.id==='exmore'?['android']:['android','web']){const o=el('option',k==='android'?'Android':'Web');o.value=k;platform.append(o)}
 let state=null,busy=false,controls=[];
 const reload=action('تحديث الإعدادات',()=>load()),apply=action('حفظ وتطبيق',()=>commit(),true),reset=action('استعادة الافتراضي',()=>{for(const [key,i] of controls)i.checked=false;status.textContent='تم اختيار القيم الافتراضية؛ اضغط حفظ وتطبيق لاعتمادها.'});
 status.setAttribute('role','status');
 function lock(){scope.disabled=platform.disabled=reload.disabled=busy;apply.disabled=busy||!state||!state.allowed;reset.disabled=apply.disabled;for(const [,i] of controls)i.disabled=apply.disabled}
 function toggle(key,title,description,value){const l=el('label',undefined,'remote-toggle'),box=el('span',undefined,'remote-copy'),i=el('input');i.type='checkbox';i.checked=value===true;box.append(el('strong',title),el('small',description));l.append(box,i);fields.append(l);controls.push([key,i])}
 async function load(){if(busy)return;busy=true;state=null;controls=[];fields.replaceChildren();lock();status.textContent='جارٍ تحميل الإعدادات…';try{
  state=await window.appcoreRemoteState(a.id,platform.value,scope.value);
  const cfg=state.config;
  toggle('maintenance','وضع الصيانة',a.id==='sona3'?'عرض تنبيه الصيانة دون تعطيل الوظائف المحلية.':'التحكم في وضع الصيانة وفق الوظائف المدعومة داخل التطبيق.',cfg.maintenance);
  if(a.id!=='exmore')toggle('disable_bulletins','إيقاف الإعلانات الداخلية','إخفاء الإعلانات داخل التطبيق عند تفعيل هذا الخيار.',cfg.flags?.disable_bulletins);
  status.textContent=!state.allowed?'النشر العام غير معتمد لهذه المنصة؛ اختر الاختبار أو راجع التكامل.':state.published?(scope.value==='production'?'الإعداد المنشور مستمر حتى تعديله.':'إعداد الاختبار صالح حتى '+new Date(state.expiresAt).toLocaleString()):'لا توجد إعدادات منشورة سارية؛ القيم الافتراضية معروضة.';
  }catch(e){status.textContent='تعذر تحميل الإعدادات. حاول مجددًا. '+e.message;}finally{busy=false;lock()}}
 async function commit(){if(busy||!state?.allowed)return;if(!confirm(scope.value==='production'?'تطبيق الإعدادات على المستخدمين؟':'تطبيق إعدادات الاختبار؟'))return;
  busy=true;lock();status.textContent='جارٍ التطبيق…';
  try{const cfg={...state.draft.config,...state.config,flags:{...state.draft.config.flags,...state.config.flags}};for(const [key,i] of controls){if(key==='maintenance')cfg.maintenance=i.checked;else cfg.flags[key]=i.checked}
   const draft=await window.appcoreConfigDraft(a.id,platform.value,cfg,state.draft.revision,scope.value);
   state.draft=draft;const result=await window.appcorePublishConfig(a.id,platform.value,draft.revision,true,scope.value);
   state.config={maintenance:result.maintenance,flags:result.flags};state.expiresAt=result.expiresAt;state.published=true;
   status.textContent='تم النشر · '+(scope.value==='production'?'مستمر حتى تعديله':'صالح حتى '+new Date(result.expiresAt).toLocaleString())+' · وصول الأجهزة غير مؤكد بعد.';
  }catch(e){status.textContent='تعذر إتمام التطبيق. حدّث الإعدادات قبل إعادة المحاولة. '+e.message;state=null;}finally{busy=false;lock()}}
 scope.onchange=platform.onchange=load;const row=el('div',undefined,'remote-scope');row.append(scope,platform);const actions=el('div',undefined,'daily-actions');actions.append(apply,reset);p.append(row,fields,status,actions,reload);lock();void load();return p
}

function advancedConfigPanel(a){const p=card("إعدادات التحكم عن بُعد","إعدادات الإنتاج مستمرة حتى تعديلها، والاختبار مؤقت. لا يعطل النشر الوظائف المحلية. إنتاج صُنّاع الحياة يتطلب اعتماد المنصة أولًا.");const scope=el("select");for(const [v,t] of [["pilot","اختبار — منفصل"],["production","إنتاج — للمستخدمين"]]){const o=el("option",t);o.value=v;scope.append(o)}const platform=el("select"),editor=el("textarea"),load=el("button","تحميل المسودة"),save=el("button","حفظ المسودة"),publish=el("button","نشر المسودة المحفوظة"),status=el("p","");for(const k of (a.id==="exmore"?["android"]:["android","web"])){const o=el("option",k);o.value=k;platform.append(o);}let revision=null,busy=false;function refresh(){load.disabled=busy;platform.disabled=scope.disabled=busy;save.disabled=busy||revision===null;publish.disabled=busy||!revision||!(["exmore","3al-tabloh","sona3"].includes(a.id));}function reset(){revision=null;editor.value="{}";refresh();}platform.onchange=scope.onchange=reset;reset();async function act(fn){if(busy)return;busy=true;refresh();try{await fn();}catch(e){status.textContent=e.message;}finally{busy=false;refresh();}}load.onclick=()=>act(async()=>{const d=await window.appcoreConfigDraft(a.id,platform.value,undefined,undefined,scope.value);revision=d.revision;editor.value=JSON.stringify(d.config,null,2);status.textContent="تم التحميل";});save.onclick=()=>act(async()=>{const d=await window.appcoreConfigDraft(a.id,platform.value,JSON.parse(editor.value),revision,scope.value);revision=d.revision;editor.value=JSON.stringify(d.config,null,2);status.textContent="تم حفظ المسودة";});publish.onclick=()=>{if(!confirm(scope.value==="production"?"تأكيد تغيير إعدادات الإنتاج للمستخدمين؟":"نشر إعدادات الاختبار المعزولة؟"))return;return act(async()=>{const d=await window.appcorePublishConfig(a.id,platform.value,revision,true,scope.value);status.textContent="تم حفظ الإعداد المنشور — الإصدار "+d.revision+"؛ وصوله للأجهزة غير متحقق بعد.";});};p.append(step(1,'اختيار المنصة والبيئة',scope,platform,load),step(2,'تعديل المسودة',editor,save),step(3,'اعتماد النشر',publish,status));return p;}

// APPCORE_DEVICE_REGISTRY_V1
function deviceRegistryPanel(a) {
  const panel = card(
    "إدارة الأجهزة",
    "سجل الأجهزة التجريبية — التسجيل اليدوي"
  );

  const platform = el("select");

  for (const p of (
    a.id === "exmore" ? ["android"] : ["android","web"]
  )) {
    const option = el("option",p);
    option.value = p;
    platform.append(option);
  }

  const version = el("input");
  version.type = "number";
  version.min = "1";
  version.max = "2100000000";
  version.placeholder = "Version Code";

  const register = el("button","تسجيل جهاز تجريبي");
  const refresh = el("button","تحديث القائمة");
  const status = el("p","");
  const list = el("div");

  status.setAttribute("role","status");

  panel.append(
    platform,version,register,refresh,status,list
  );

  let busy = false;

  async function load() {
    const rows = await window.appcoreDevices(
      a.id,"list"
    );

    list.replaceChildren();

    status.textContent =
      "السجلات المعروضة: " + rows.length;

    for (const d of rows) {
      const seen = d.lastSeen?.toDate?.();

      const c = card(
        d.platform + " — " + d.versionCode,
        d.id
      );

      c.append(el("p",
        "آخر تحديث يدوي: " +
        (seen ? seen.toLocaleString() : "غير متاح")
      ));

      const touch = el("button","تحديث النشاط يدويًا");
      const remove = el("button","حذف التسجيل");

      touch.onclick = () => act(async () => {
        await window.appcoreDevices(
          a.id,"touch",{id:d.id}
        );
      });

      remove.onclick = () => {
        if (!confirm("حذف تسجيل الجهاز؟")) return;

        return act(async () => {
          await window.appcoreDevices(
            a.id,"delete",{id:d.id}
          );
        });
      };

      c.append(touch,remove);
      list.append(c);
    }
  }

  async function act(fn) {
    if (busy) return;

    busy = true;
    register.disabled = true;
    refresh.disabled = true;

    try {
      await fn();
      await load();
    } catch(e) {
      status.textContent =
        "تعذر التنفيذ: " + e.message;
    } finally {
      busy = false;
      register.disabled = false;
      refresh.disabled = false;
    }
  }

  register.onclick = () => act(async () => {
    await window.appcoreDevices(
      a.id,"register",{
        platform:platform.value,
        versionCode:version.value
      }
    );
  });

  refresh.onclick = () => act(async () => {});

  refresh.onclick();

  return panel;
}


// APPCORE_CONTROL_V2

function bulletinPanel(a){
 const p=card('إعلان داخل التطبيق','رسالة تظهر داخل التطبيق، وليست إشعارًا في شريط الهاتف.'),scope=el('select'),title=el('input'),body=el('textarea'),status=el('p'),preview=el('div',undefined,'bulletin-preview');
 for(const [v,t] of (a.id==='cashtracker'?[['production','المستخدمون']]:[['production','المستخدمون'],['pilot','اختبار منفصل']])){const o=el('option',t);o.value=v;scope.append(o)}
 scope.setAttribute('aria-label','مستلمو الإعلان');title.placeholder='عنوان الإعلان';title.maxLength=100;body.placeholder='محتوى الإعلان';body.maxLength=1000;status.setAttribute('role','status');preview.hidden=true;
 let revision=null,busy=false,active=false,reviewed=false;
 const reload=action('تحديث الإعلان',()=>load()),review=action('معاينة',()=>{preview.replaceChildren(el('strong',title.value.trim()),el('p',body.value.trim()));reviewed=true;preview.hidden=false;lock()}),publish=action('نشر الإعلان',()=>write('publish'),true),revoke=action('إيقاف الإعلان',()=>write('revoke'));revoke.classList.add('danger');
 function lock(){scope.disabled=reload.disabled=title.disabled=body.disabled=busy;review.disabled=busy||revision===null||!title.value.trim()||!body.value.trim();publish.disabled=review.disabled||!reviewed;revoke.disabled=busy||revision===null||!active}
 function invalidate(){reviewed=false;preview.hidden=true;lock()}
 title.oninput=body.oninput=invalidate;
 async function read(){const d=await window.appcoreBulletin(a.id,'read',{scope:scope.value});revision=d?.revision||0;active=d?.active===true;title.value=d?.title||'';body.value=d?.body||'';invalidate();status.textContent=(active?'إعلان منشور — ظهور الإعلان يتطلب نسخة داعمة.':'لا يوجد إعلان نشط.')+(d?' · آخر تعديل: '+formatRecordedTime(d.updatedAt):'');publish.textContent=active?'اعتماد تعديل الإعلان':'نشر الإعلان';}
 async function load(){if(busy)return;busy=true;revision=null;active=false;title.value=body.value='';invalidate();status.textContent='جارٍ التحميل…';try{await read()}catch(e){status.textContent='تعذر تحميل الإعلان: '+e.message}finally{busy=false;lock()}}
 async function write(op){if(busy||revision===null||(op==='publish'&&!reviewed)||(op==='revoke'&&!active))return;if(!confirmScoped(a,op==='publish'?(scope.value==='production'?'نشر الإعلان للمستخدمين؟':'نشر إعلان الاختبار فقط؟'):'إلغاء الإعلان الحالي؟',scope.selectedOptions[0]?.textContent))return;busy=true;lock();try{await window.appcoreBulletin(a.id,op,{scope:scope.value,revision,title:title.value,body:body.value,confirm:true});await read()}catch(e){status.textContent='تعذر التنفيذ: '+e.message;revision=null;invalidate()}finally{busy=false;lock()}}
 scope.onchange=load;const actions=el('div',undefined,'daily-actions');actions.append(review,publish);p.append(scope,status,title,body,preview,actions,revoke,fold('خيارات إضافية',reload));lock();void load();return p
}

function controlAuditPanel(a){
  const panel=card(
    "سجل عمليات التحكم",
    "آخر عمليات النشر والإلغاء"
  );

  const load=el("button","تحديث السجل");
  const list=el("div");

  load.onclick=async()=>{
    load.disabled=true;

    try{
      const rows=await window.appcoreControlAudit(a.id);

      list.replaceChildren();

      if(!rows.length)
        list.append(el("p","لا توجد عمليات مسجلة"));

      for(const d of rows){
        list.append(el("p",
          d.action+" — "+
          (d.createdAt?.toDate?.()?.toLocaleString()||"")
        ));
      }
    }catch(e){
      list.textContent=e.message;
    }finally{
      load.disabled=false;
    }
  };

  panel.append(load,list);

  return panel;
}

function healthHistoryPanel(){
 const panel=card('مراقبة الخدمات','استيراد تقرير الفحص وعرض سجل الأعطال');
 const file=el('input');file.type='file';file.accept='.json,application/json';
 const save=el('button','حفظ تقرير الفحص');
 const load=el('button','تحديث سجل الخدمات');
 const out=el('div');
 async function refresh(){
  const rows=await window.appcoreHealthRuns('list');
  out.replaceChildren();
  for(const r of rows){
   out.append(el('h3',(r.createdAt?.toDate?.()?.toLocaleString()||'')+' — '+(r.failed?'تنبيه: '+r.failed+' خدمات متعثرة':'جميع الخدمات سليمة')));
   for(const v of r.results)out.append(el('p',v.name+' — '+(v.ok?'OK':'FAILED')+' — '+v.latencyMs+' ms'));
  }
 }
 async function act(fn){save.disabled=load.disabled=true;try{await fn();await refresh()}catch(e){out.textContent=e.message}finally{save.disabled=load.disabled=false}}
 save.onclick=()=>act(async()=>{const f=file.files[0];if(!f||f.size>16384)throw Error('Invalid report');await window.appcoreHealthRuns('save',JSON.parse(await f.text()))});
 load.onclick=()=>act(async()=>{});
 const pilot=el('button','حالة الأجهزة المرتبطة');const summary=el('p','');pilot.onclick=async()=>{pilot.disabled=true;try{summary.textContent=(await window.appcoreTitanSummary()).map(v=>v.id+': '+v.active+' active / '+v.sampled+' sampled / '+v.pending+' pending').join(' | ')}catch(e){summary.textContent=e.message}finally{pilot.disabled=false}};
 panel.append(file,save,load,out,pilot,summary);return panel;
}

function sona3GaDailyPanel(){
 const p=card('GA4 — إحصائيات يومية','آخر سبعة أيام مكتملة UTC من المسارين المعتمدين؛ البيانات غير لحظية.'),out=el('div');
 const b=action('تحميل الإحصائيات',async()=>{
  b.disabled=true;out.replaceChildren(el('p','جارٍ التحميل…'));
  try{
   const data=await window.appcoreSona3DailyAnalytics();out.replaceChildren();
   for(const [key,name] of [['android','Android'],['web','Web']]){
    const rows=data[key],panel=el('section');panel.append(el('h3',name));
    if(!rows.length)panel.append(empty('لا توجد إحصائيات مستوردة للفترة المحددة.'));
    for(const row of rows){
     const line=el('div',undefined,'service-row');line.append(el('strong',row.day),el('span','مستخدمون نشطون: '+row.activeUsers+' · جلسات: '+row.sessions+' · أحداث: '+row.eventCount));panel.append(line);
    }
    out.append(panel);
   }
  }catch{out.replaceChildren(empty('تعذر تحميل الإحصائيات المجمعة.'))}finally{b.disabled=false}
 });
 p.append(b,out);b.onclick();return p;
}
function sona3AlertPanel(){
 const p=card('صُنّاع الحياة — الحارس والتنبيهات','حالة الحارس من Worker وسجل التنبيهات الموثق؛ لا يُرسل هذا العرض أي إشعار أو طلب نشاط إلى Supabase.'),out=el('div');
 const fmt=value=>value?new Intl.DateTimeFormat('ar-EG',{timeZone:'Africa/Cairo',dateStyle:'short',timeStyle:'medium'}).format(new Date(value)):'غير متاح';
 const b=action('تحديث الحالة والتنبيهات',async()=>{
  b.disabled=true;
  try{
   const s=await window.appcoreKeepAlive();out.replaceChildren(el('p','الحالة: '+s.status),el('p','آخر دورة ناجحة: '+fmt(s.lastSuccess)+' | التالية: '+fmt(s.nextAt)));
   const labels={warning:'تحذير',critical:'حرج',blocked:'توقف',recovered:'استعادة',budget_warning:'اقتراب حد الاستهلاك',scheduler_stalled:'توقف الجدولة',scheduler_recovered:'عودة الجدولة'};
   const alerts=Array.isArray(s.alerts)?s.alerts.slice(0,20):[];
   if(!alerts.length)out.append(empty('لا توجد تنبيهات محفوظة. لا يثبت ذلك خلو الخدمات من الأعطال.'));
   for(const v of alerts)out.append(el('p',fmt(v.at)+' · '+(labels[v.severity]??'تنبيه')+' · '+(v.delivery==='accepted'?'قبل مزود الإرسال الطلب':'لم يؤكد تسليم خارجي')));
  }catch{out.replaceChildren(empty('تعذر قراءة حالة الحارس.'))}finally{b.disabled=false}
 });
 p.append(b,out);b.onclick();return p;
}
function sona3ProviderPanel(){
 const p=card('خدمات Google التفصيلية — Sona3','حالة آخر فحص موثق، لا تعني وجود بيانات حية في كل خدمة.'),out=el('div');
 const b=action('تحديث حالة الخدمات',async()=>{
  b.disabled=true;try{
   const v=await window.appcoreSona3ProviderStatus();out.replaceChildren();
   if(!v){out.append(empty('لا توجد نتيجة فحص محفوظة.'));return;}
   const label=(s)=>({'imported':'تم استيراد أيام فعلية','no-data-returned':'اتصال ناجح — لا توجد صفوف','not-verified':'غير مؤكد'})[s]??'غير مؤكد';
   const http=(n)=>n===404?'الجدول غير موجود':n===200?'الجدول موجود — لا يثبت جمع الأحداث':n===403?'صلاحية مرفوضة':Number.isInteger(n)&&n>0?'HTTP '+n:'غير مؤكد';
   for(const [name,value] of [['GA4 Android',label(v.androidAnalytics)],['GA4 Web',label(v.webAnalytics)],['Crashlytics',http(v.crashlyticsHttp)],['Performance',http(v.performanceHttp)]]){
    const row=el('div',undefined,'service-row');row.append(el('strong',name),el('span',value));out.append(row);
   }
   out.append(el('small','آخر فحص: '+(v.checkedAt?.toDate?.()?.toLocaleString()??'—')));
  }catch{out.textContent='تعذر قراءة نتيجة الفحص'}finally{b.disabled=false}
 });
 p.append(b,out,el('p','القياسات الاختيارية الحالية منفصلة عن GA4 وCrashlytics؛ لا تُفعّل جمع بيانات إضافية من هنا.'));b.onclick();return p;
}
function sona3MetricsPanel(a){
 const p=card('قياسات صُنّاع الحياة','آخر عينة محفوظة لكل جهاز وافق على المشاركة؛ ليست سجل أحداث تراكميًا أو GA4.'),out=el('div'),status=el('p',''),load=el('button','تحديث القياسات');
 status.setAttribute('role','status');
 const render=async()=>{
  load.disabled=true;status.textContent='جارٍ قراءة القياسات…';
  try{
   const {summarizePilotMetrics}=await import('./sona3-metrics.mjs');
   const rows=await window.appcorePairPilot(a.id,'list');const summary=summarizePilotMetrics(rows);
   out.replaceChildren();
   for(const v of summary){
    const panel=card(v.platform==='android'?'Android':'Web','أحدث عينات خلال 24 ساعة');
    panel.append(el('p','أجهزة مرتبطة: '+v.paired+' · أرسلت قياسات: '+v.reporting+' · عينات حديثة: '+v.fresh));
    if(v.fresh){
     const grid=el('div',undefined,'inline-metrics');
     for(const [label,value] of [['التشغيلات في العينات',v.launches],['الأخطاء في العينات',v.errors],...(v.platform==='android'?[['عداد الأعطال الأصلية',v.nativeCrashes]]:[])]){
      const cell=el('div');cell.append(el('strong',String(value)),el('small',label));grid.append(cell);
     }
     panel.append(grid,el('p','فئات زمن بدء التشغيل (عدد العينات):'));
     ['غير مقاس','أقل من 0.5 ثانية','0.5 إلى أقل من 1.5 ثانية','1.5 إلى أقل من 5 ثوانٍ','5 ثوانٍ فأكثر'].forEach((label,i)=>panel.append(el('p',label+' — '+v.buckets[i])));
    }else panel.append(empty('لا توجد قياسات حديثة مؤكدة؛ لا يعني ذلك عدم وجود أخطاء أو أعطال.'));
    if(v.lastReport!==null)panel.append(el('small','آخر عينة: '+new Date(v.lastReport).toLocaleString()));
    out.append(panel);
   }
   status.textContent='تمت القراءة — '+new Date().toLocaleTimeString()+(rows.length===100?' | العينة محدودة إلى أحدث 100 سجل':'');
  }catch{status.textContent='تعذر قراءة القياسات المصرح بها';}finally{load.disabled=false;}
 };
 load.onclick=render;p.append(load,status,out,el('p','القياسات الحالية لا تشمل تقارير Crashlytics أو GA4 التفصيلية. لا ترسل بيانات الحالات أو رسائل الأخطاء أو معلومات الهوية.'));render();return p;
}

function pilotPairPanel(a,readOnly=false){
 const p=readOnly?card('قياسات أجهزة الاختبار','العدادات ومقياس بدء التشغيل من الأجهزة التي سمحت بالمشاركة'):card(a.id==='sona3'?'أجهزة صُنّاع الحياة وإشعاراتها':'ربط أجهزة الاختبار','رمز خاص لكل جهاز؛ لا تشاركه علنًا');
 const platform=el('select');for(const v of (a.id==='exmore'?['android']:['android','web'])){const o=el('option',v);o.value=v;platform.append(o)}
 const create=el('button','إنشاء رمز ربط');const load=el('button','عرض الأجهزة');const out=el('div',undefined,'pilot-pair-output');
 async function act(fn){create.disabled=load.disabled=true;try{await fn()}catch(e){out.textContent=e.message}finally{create.disabled=load.disabled=false}}
 create.onclick=()=>act(async()=>{
  if(!confirm('إنشاء رمز خاص؟'))return;
  const token=await window.appcorePairPilot(a.id,'create',{platform:platform.value,confirm:true});
  const box=el('div',undefined,'pairing-secret'),label=el('p','تم إنشاء رمز '+platform.value+'؛ احتفظ به لهذا الجهاز فقط.');
  const field=el('input');field.type='password';field.readOnly=true;field.value=token;field.dir='ltr';field.autocomplete='off';field.setAttribute('aria-label','رمز الربط الخاص');
  const copy=el('button','نسخ الرمز'),reveal=el('button','إظهار الرمز'),note=el('p','');note.setAttribute('role','status');
  copy.onclick=async()=>{try{await navigator.clipboard.writeText(token);field.type='password';reveal.textContent='إظهار الرمز';note.textContent='تم نسخ الرمز';}catch{field.type='text';field.select();reveal.textContent='إخفاء الرمز';note.textContent='انسخ الرمز المحدد يدويًا';}};
  reveal.onclick=()=>{field.type=field.type==='password'?'text':'password';reveal.textContent=field.type==='password'?'إظهار الرمز':'إخفاء الرمز';};
  box.append(label,field,copy,reveal,note);out.replaceChildren(box);
 });
 load.onclick=()=>act(async()=>{const rows=await window.appcorePairPilot(a.id,'list');out.replaceChildren();for(const r of rows){const line=el('div',undefined,'pilot-device-row');line.append(el('p',r.token.slice(0,8)+' — '+r.platform+' — '+(r.versionCode>0?'مرتبط · بناء '+r.versionCode:'بانتظار الربط')+' — '+r.lastSeen?.toDate?.().toLocaleString()),badge(r.pushToken?'رمز الإشعارات مسجل':'الإشعارات غير مسجلة',r.pushToken?'good':'neutral'));const b=el('button','إلغاء الربط');b.onclick=()=>act(async()=>{if(confirm('إلغاء الربط؟')){await window.appcorePairPilot(a.id,'revoke',{token:r.token,confirm:true});out.textContent='تم الإلغاء'}});if(!readOnly)line.append(b);
 if(a.id==='sona3'){
  const m=r.metrics;
  line.append(el('p',m?'تشغيلات '+m.launches+' · أخطاء '+m.errors+' · أعطال Android '+(m.nativeCrashes??0)+' · فئة بدء التشغيل '+m.startupBucket:'لا قياسات'));
  if(!readOnly&&r.pushToken){
   const title=el('input');title.placeholder='عنوان الإشعار';title.maxLength=80;title.setAttribute('aria-label','عنوان الإشعار');
   const body=el('textarea');body.placeholder='رسالة عامة فقط — لا تكتب بيانات حالات أو أشخاص';body.maxLength=400;body.setAttribute('aria-label','نص الإشعار');
   const send=el('button','إرسال إشعار لهذا الجهاز');send.disabled=r.versionCode<62006;
   send.onclick=()=>act(async()=>{
    if(!title.value.trim()||!body.value.trim())throw Error('اكتب العنوان والرسالة');
    if(!confirm('إرسال هذا الإشعار العام إلى الجهاز المحدد فقط؟'))return;
    send.disabled=true;
    const id=await window.appcoreSonaPush(r.token,true,{title:title.value,body:body.value});
    try{const commit=await window.appcoreDispatchOperation('webnotify',id);out.textContent='تم تسجيل طلب الإرسال؛ لم يؤكد التسليم بعد. '+commit;}
    catch(e){out.textContent='الطلب مسجل: '+id+' — تعذر تأكيد تشغيل الإرسال. شغّل sonanotify لهذا المعرّف فقط من AppCore Operations؛ لا تكرر إنشاء الطلب.';}
   });
   if(r.versionCode<62006)line.append(el('p','يلزم تحديث الجهاز إلى الإصدار 6.2.5 لاستقبال الرسائل العامة.'));
   line.append(title,body,send);
  }
 }
 out.append(line)}});
 if(!readOnly)p.append(platform,create);
 p.append(load,out);return p;
}

function catalogPublishPanel(){
 const p=card('نشر المحتوى العام','المحتوى المنشور عام؛ لا تضف بيانات شخصية.'),scope=el('select'),kind=el('select'),key=el('select'),out=el('p');
 for(const [v,t] of [['pilot','اختبار منفصل'],['production','المستخدمون']]){const o=el('option',t);o.value=v;scope.append(o)}
 for(const [v,t] of [['content','المحتوى'],['database','الكتالوج']]){const o=el('option',t);o.value=v;kind.append(o)}
 let busy=false;const buttons=[];
 const lock=()=>{kind.disabled=scope.disabled=key.disabled=busy;for(const b of buttons)b.disabled=busy||!key.value};
 async function load(){if(busy)return;busy=true;key.replaceChildren();lock();try{const r=await window.appcoreCall('listManagedDrafts',{appId:'3al-tabloh',kind:kind.value});for(const d of r.items||[]){const o=el('option',d.title||d.id);o.value=d.id;key.append(o)}out.textContent=key.options.length?'اختر السجل المراد نشره.':'لا توجد سجلات؛ أضف سجلًا أولًا.'}catch(e){out.textContent='تعذر تحميل السجلات: '+e.message}finally{busy=false;lock()}}
 for(const active of [true,false]){const b=action(active?'نشر السجل':'إلغاء النشر',async()=>{if(busy||!key.value||!confirm(scope.value==='production'?'تأكيد تعديل محتوى المستخدمين؟':'تأكيد تعديل محتوى الاختبار؟'))return;busy=true;lock();try{await window.appcoreCatalogPublish(kind.value,key.value,active,true,scope.value);out.textContent=active?'تم حفظ النشر':'تم إلغاء النشر'}catch(e){out.textContent='تعذر التنفيذ: '+e.message}finally{busy=false;lock()}},active);buttons.push(b)}
 kind.onchange=load;const row=el('div',undefined,'daily-actions');row.append(...buttons);p.append(scope,kind,key,row,action('تحديث السجلات',load),out);lock();void load();return p;
}

function omegaRenewPanel(a){
 const p=card('تجديد صلاحية الإعدادات','تجديد الإعدادات المنشورة دون تغيير قيمها');
 const out=el('p');for(const platform of (a.id==='exmore'?['android']:['android','web'])){
 const b=el('button','تجديد '+(platform==='android'?'Android':'Web'));b.onclick=async()=>{if(!confirm('تجديد الإعدادات الحالية؟'))return;b.disabled=true;try{out.textContent='تم التجديد — مراجعة '+await window.appcoreOmegaRenew(a.id,platform)}catch(e){out.textContent=e.message}finally{b.disabled=false}};p.append(b)}p.append(out);return p;
}

function approvedOperationButton(operation,id,out){
 const b=el('button','اعتماد التشغيل من AppCore');b.type='button';
 b.onclick=async()=>{if(!confirm('اعتماد الطلب؟ النجاح يعني طلب التشغيل فقط، وليس التسليم.'))return;b.disabled=true;try{
  const sha=await window.appcoreDispatchOperation(operation,id),message=el('span','طُلب التشغيل: '+sha.slice(0,8)),check=el('button','تحقق من نتيجة التشغيل');check.type='button';
  check.onclick=async()=>{check.disabled=true;try{const v=await window.appcoreOperationStatus(sha);
   const labels={'not-observed':'لم يظهر التشغيل بعد',queued:'في الانتظار',requested:'تم الطلب',waiting:'في الانتظار',pending:'معلق',in_progress:'قيد التنفيذ',completed:v.conclusion==='success'?'اكتملت العملية بنجاح':v.conclusion==='cancelled'?'أُلغيت العملية':v.conclusion?'انتهت العملية: '+v.conclusion:'اكتملت دون نتيجة مؤكدة'};
   message.textContent=sha.slice(0,8)+' — '+(labels[v.status]||'حالة غير مؤكدة');const previous=out.querySelector('a[data-receipt]');previous?.remove();
   if(typeof v.url==='string'&&/^https:\/\/github\.com\/drkarimelshenawy\/AppCore\/actions\/runs\/[0-9]+$/.test(v.url)){const link=el('a','سجل التشغيل');link.href=v.url;link.target='_blank';link.rel='noopener noreferrer';link.dataset.receipt='1';out.append(link)}
  }catch{message.textContent=sha.slice(0,8)+' — تعذر التحقق من الحالة، لم يُعاد إرسال الطلب'}finally{check.disabled=false}};
  out.replaceChildren(message,document.createTextNode(' '),check);void check.onclick();
 }catch(e){out.textContent=e.message}finally{b.disabled=false}};return b;
}
function operationsNotificationPanel(a){
 const p=card('إشعارات FCM — اختبار حقيقي','إنشاء طلب لا يرسل شيئاً. الإرسال إلى موضوع الاختبار فقط بعد اعتماد طلب التشغيل من AppCore؛ يتطلب تفعيل جسر العمليات. لا تستخدم بيانات خاصة.');
 const form=el('form'),title=el('input'),body=el('textarea'),button=el('button','إنشاء طلب اختبار'),out=el('p',''),list=el('div'),load=el('button','عرض الطلبات');
 title.required=body.required=true;title.maxLength=100;body.maxLength=1000;title.placeholder='العنوان';body.placeholder='الرسالة';out.setAttribute('role','status');
 const link=el('a','فتح GitHub Actions لاعتماد الطلب');link.href='https://github.com/drkarimelshenawy/AppCore/actions/workflows/appcore-operations.yml';link.target='_blank';link.rel='noopener noreferrer';
 form.append(step(1,'كتابة الرسالة',title,body),step(2,'إنشاء طلب الاختبار',button));p.append(form,out,step(3,'متابعة واعتماد الطلب',load,list,fold('رابط التشغيل المتقدم',link)));
 form.onsubmit=async e=>{e.preventDefault();if(!confirm('إنشاء طلب لإشعارات الاختبار فقط؟'))return;button.disabled=true;try{const id=await window.appcoreOperationalQueue(a.id,'queue',{title:title.value,body:body.value,confirm:true});out.textContent='معرف الطلب: '+id+' — لم يُرسل بعد';form.reset()}catch{out.textContent='تعذر إنشاء الطلب'}finally{button.disabled=false}};
 load.onclick=async()=>{load.disabled=true;try{const rows=await window.appcoreOperationalQueue(a.id,'list');list.replaceChildren();for(const r of rows){const line=el('div');line.append(el('p',r.id+' — '+r.status+' — '+(r.createdAt?.toDate?.()?.toLocaleString()||'')));if(r.status==='queued'){const cancel=el('button','إلغاء الطلب');cancel.onclick=async()=>{if(!confirm('إلغاء الطلب؟'))return;cancel.disabled=true;try{await window.appcoreOperationalQueue(a.id,'cancel',{id:r.id,confirm:true});line.textContent='تم إلغاء الطلب'}catch{line.append(el('p','تعذر الإلغاء؛ قد يكون الإرسال بدأ'))}finally{cancel.disabled=false}};line.append(cancel,approvedOperationButton('notify',r.id,out))}list.append(line)}if(!rows.length)list.append(el('p','لا توجد طلبات'))}catch{list.textContent='تعذر تحميل الطلبات'}finally{load.disabled=false}};
 return p;
}

function operationsDiagnosticsPanel(a){
 const p=card('التشخيص والأداء','جمع اختياري على Android. استيراد GA4 إلى إحصائيات AppCore يحتاج إعداد Property وStream. استيراد الأعطال والأداء يعتمد على جداول BigQuery المفعّلة والمتحقق منها.');
 const link=el('a','فتح مشروع Firebase لعرض Crashlytics وPerformance');link.href='https://console.firebase.google.com/project/appcore-2026/overview';link.target='_blank';link.rel='noopener noreferrer';p.append(link);const out=el('p','');out.setAttribute('role','status');for(const [operation,label] of [['health','فحص الخدمات'],['analytics','مزامنة الإحصائيات'],['diagnostics','مزامنة التشخيص'],['cycle','دورة المراقبة']]){const b=approvedOperationButton(operation,'',out);b.textContent=label;p.append(b)}p.append(out);return p;
}

function registeredDevicePanel(a){
 const p=card('الأجهزة والإصدارات — Android','أحدث 100 تسجيل فعلي؛ العينة لا تمثل إجمالي المستخدمين.');
 const btn=el('button','تحميل التسجيلات'),out=el('div');out.setAttribute('role','status');p.append(btn,out);let loaded=false;
 btn.onclick=async()=>{if(btn.disabled)return;btn.disabled=true;try{const v=await readOnce('devices:'+a.id,()=>window.appcoreRegisteredDevices(a.id));loaded=true;out.replaceChildren(el('p','الأجهزة في العينة: '+v.sampled),sampledVersionBreakdown(v.rows));for(const r of v.rows)out.append(el('p',r.platform+' · بناء '+r.versionCode+' · آخر تسجيل: '+formatRecordedTime(r.lastSeen)))}catch{out.textContent='تعذر تحميل التسجيلات'}finally{btn.disabled=false}};
 const initialLoad=()=>{if(p.isConnected&&!p.hidden&&!loaded&&!btn.disabled)void btn.onclick()};p.addEventListener('appcore-tool-open',initialLoad);queueMicrotask(initialLoad);return p;
}

function webPushPanel(){
 const p=card('إشعار لجهاز Web محدد','اختر اشتراكًا، ثم أنشئ الطلب واعتمد إرساله.');
 const select=el('select'),title=el('input'),body=el('textarea'),load=el('button','تحميل الاشتراكات'),send=el('button','إنشاء طلب'),jobs=el('button','عرض الطلبات'),out=el('p'),list=el('div');title.placeholder='العنوان';body.placeholder='الرسالة';title.maxLength=100;body.maxLength=1000;send.disabled=true;
 load.onclick=async()=>{load.disabled=true;send.disabled=true;try{select.replaceChildren();for(const r of await window.appcoreWebPush('list')){const o=el('option',r.id.slice(0,8)+'… — '+r.updatedAt?.toDate?.()?.toLocaleString());o.value=r.id;select.append(o)}send.disabled=!select.options.length;out.textContent=select.options.length+' اشتراك في العينة'}catch{out.textContent='تعذر التحميل'}finally{load.disabled=false}};
 send.onclick=async()=>{if(!confirm('إنشاء اختبار لاشتراك واحد؟'))return;send.disabled=true;try{out.textContent='معرف الطلب: '+await window.appcoreWebPush('queue',{uid:select.value,title:title.value,body:body.value,confirm:true})+' — لم يرسل بعد'}catch{out.textContent='تعذر إنشاء الطلب'}finally{send.disabled=!select.options.length}};
 jobs.onclick=async()=>{jobs.disabled=true;try{list.replaceChildren();for(const r of await window.appcoreWebPush('jobs')){const line=el('div');line.append(el('p',r.id+' — '+r.status));if(r.status==='queued'){const b=el('button','إلغاء');b.onclick=async()=>{if(!confirm('إلغاء الطلب؟'))return;b.disabled=true;try{await window.appcoreWebPush('cancel',{id:r.id,confirm:true});line.textContent='أُلغي الطلب'}catch{line.append(el('p','تعذر الإلغاء'))}};line.append(b,approvedOperationButton('webnotify',r.id,out))}list.append(line)}}catch{list.textContent='تعذر التحميل'}finally{jobs.disabled=false}};
 p.append(step(1,'اختيار الاشتراك',load,select),step(2,'كتابة الرسالة',title,body),step(3,'إنشاء الطلب ومتابعته',send,out,jobs,list));return p;
}
function diagnosticSnapshotPanel(a){
 const p=card('Crashlytics / Performance — BigQuery','آخر 7 أيام مكتملة (UTC)، بيانات مجمعة وليست لحظية.'),out=el('div');
 const b=action('تحميل آخر استيراد',async()=>{b.disabled=true;try{const v=await window.appcoreDiagnosticSnapshot(a.id);out.replaceChildren();if(!v){out.append(empty('لا يوجد استيراد مؤكد بعد.'));return}const crashes=Array.isArray(v.crashes)?v.crashes:[],perf=Array.isArray(v.performance)?v.performance:[];out.append(el('p','وقت الاستيراد: '+(v.importedAt?.toDate?.()?.toLocaleString()||'—')));const labels={'imported':'تم الاستيراد','no-data-returned':'تمت القراءة — لا بيانات في الفترة','table-not-created':'لم ينشئ Firebase الجدول بعد','failed-metadata':'تعذر قراءة الجدول','failed-query':'تعذر الاستعلام','invalid-table':'هوية الجدول أو منطقته غير مطابقة'};for(const [label,state,http] of [['الأعطال',v.crashStatus,v.crashHttp],['الأداء',v.performanceStatus,v.performanceHttp]]){out.append(el('p',label+': '+(labels[state]||'الحالة غير مؤكدة')+(Number.isInteger(http)&&http>=400&&state!=='table-not-created'?' — HTTP '+http:'')))}const metrics=el('div',undefined,'inline-metrics');for(const [n,t] of [[v.crashStatus==='imported'||v.crashStatus==='no-data-returned'?crashes.length:'—','مشكلات الأعطال في العينة'],[v.performanceStatus==='imported'||v.performanceStatus==='no-data-returned'?perf.length:'—','أيام الأداء المستوردة']]){const item=el('div');item.append(el('strong',String(n)),el('small',t));metrics.append(item)}out.append(metrics);if(v.crashStatus==='no-data-returned')out.append(empty('لم تُرجع الفترة المحددة أعطالًا؛ لا يعادل ذلك ضمان خلو التطبيق من الأعطال.'));for(const c of crashes){const row=el('div',undefined,'service-row');row.append(el('strong','Issue '+c.issueId),badge(c.events+' أحداث','warn'));out.append(row)}if(perf.length){out.append(el('h3','زمن بدء التطبيق P90'));const max=Math.max(1,...perf.map(x=>Number(x.p90Ms)||0));for(const r of perf){const row=el('div',undefined,'service-row'),track=el('div',undefined,'bar-track'),fill=el('div',undefined,'bar-fill');fill.style.width=Math.max(0,Math.min(100,(Number(r.p90Ms)||0)/max*100))+'%';track.append(fill);row.append(el('strong',String(r.day)),el('small',r.p90Ms+' ms · '+r.samples+' samples'),track);out.append(row)}}out.append(rawDetails(v))}catch{out.textContent='تعذر التحميل'}finally{b.disabled=false}});out.append(empty('لم يتم التحميل'));p.append(b,out);return p;
}
function externalStatusPanel(){
 const p=card('GitHub Actions / Sentry','سير العمل والأعطال من الخدمات الخارجية بعد تفعيل صلاحيات القراءة. النتائج عينات محدودة.'),out=el('div');
 const statusNames={'not-configured':'غير مهيأ',unavailable:'غير متاح',partial:'اتصال جزئي',available:'تمت القراءة',success:'نجح',failure:'فشل',cancelled:'أُلغي',in_progress:'قيد التنفيذ',queued:'في الانتظار',pending:'معلق',completed:'مكتمل'};
 const tone=s=>['available','success'].includes(s)?'good':['unavailable','failure'].includes(s)?'bad':['partial','in_progress','queued','pending'].includes(s)?'warn':'neutral';
 function status(s){return badge(statusNames[s]||s||'غير متحقق',tone(s))}
 const b=action('تحميل حالة التكاملات',async()=>{b.disabled=true;try{const v=await window.appcoreExternalStatus();out.replaceChildren();const gh=el('div',undefined,'service-row');gh.append(el('strong','GitHub Actions'),status(v.github?.status));out.append(gh);for(const project of v.github?.projects||[]){const c=card(project.id,project.branch),r=el('div',undefined,'service-row');c.prepend(appAvatar({id:project.id,name:project.id}));r.append(status(project.status));if(project.reason)r.append(el('small',project.reason+(project.upstreamStatus?' HTTP '+project.upstreamStatus:'')));c.append(r);if(!project.runs?.length)c.append(empty('لا توجد نتائج معروضة لهذا الفرع.'));for(const run of project.runs||[]){const row=el('div',undefined,'run-row'),title=el('div',undefined,'service-row');title.append(el('strong',run.name),status(run.conclusion||run.status));row.append(title,el('p',(run.commit||'').slice(0,8)+' · '+(run.updatedAt?new Date(run.updatedAt).toLocaleString():'—')));if(/^https:\/\/github\.com\/drkarimelshenawy\/(AppCore|todo-shift-android|3al-Tabloh)\/actions\/runs\/\d+$/.test(run.url||'')){const link=el('a','عرض سجل التشغيل');link.href=run.url;link.target='_blank';link.rel='noopener noreferrer';row.append(link)}c.append(row)}out.append(c)}const sr=el('div',undefined,'service-row');sr.append(el('strong','Sentry Web'),status(v.sentry?.status));out.append(sr);if(v.sentry?.status==='available'){out.append(el('p',(v.sentry.issues?.length||0)+' مشكلات في العينة — آخر 24 ساعة، ليست عدد الأحداث.'));for(const issue of v.sentry.issues||[]){const r=el('div',undefined,'service-row');r.append(el('strong','Issue '+issue.id),badge(issue.level,'warn'),el('small',issue.lastSeen?new Date(issue.lastSeen).toLocaleString():'—'));out.append(r)}}out.append(el('p','آخر طلب قراءة: '+(v.checkedAt?new Date(v.checkedAt).toLocaleString():'—')),rawDetails(v))}catch(e){out.textContent='تعذر التحميل: '+e.message}finally{b.disabled=false}});
 out.append(empty('لم يتم التحميل'));p.append(b,out);return p;
}
function pilotReleasePanel(a){
 const p=card('اختبار التحديثات المعزول','سجل اصطناعي منفصل لا يصل إلى مسار تحديث الإنتاج، ولا يشير إلى ملف APK.'),out=el('p','');
 out.setAttribute('role','status');
 for(const active of [true,false]){const b=el('button',active?'إنشاء سجل اختبار':'إزالة سجل الاختبار');b.onclick=async()=>{if(!confirm('تأكيد العملية في نطاق الاختبار فقط؟'))return;b.disabled=true;try{await window.appcorePilotReleaseFixture(a.id,active,true);out.textContent=active?'تم إنشاء PILOT-ONLY':'تم إزالة سجل الاختبار'}catch(e){out.textContent=e.message}finally{b.disabled=false}};p.append(b)}
 p.append(out);return p;
}

function renderServiceResult(kind,result){
 const box=el('div');
 function analyticsGroup(label,group){const p=el('section');p.append(el('h3',label));const rows=Array.isArray(group?.rows)?group.rows:[];if(!rows.length){p.append(empty('لا توجد بيانات مستوردة مؤكدة لهذه المنصة.'));return p}const metrics=el('div',undefined,'inline-metrics');for(const [key,title] of [['sessions','الجلسات'],['eventCount','الأحداث']]){const values=rows.map(r=>r[key]);const n=el('div');n.append(el('strong',values.every(v=>Number.isSafeInteger(v)&&v>=0)?String(values.reduce((s,v)=>s+v,0)):'—'),el('small',title+' / الأيام المستوردة'));metrics.append(n)}p.append(metrics,el('p','المستخدمون النشطون يوميًا — لا تجمع القيم لاحتساب مستخدمين فريدين.'));const data=rows.filter(r=>Number.isSafeInteger(r.activeUsers)&&r.activeUsers>=0),max=Math.max(1,...data.map(r=>r.activeUsers));const chart=el('div',undefined,'chart');for(const r of data){const row=el('div',undefined,'chart-row'),track=el('div',undefined,'bar-track'),fill=el('div',undefined,'bar-fill');fill.style.width=r.activeUsers/max*100+'%';track.append(fill);row.append(el('span',String(r.id||r.day||'—')),track,el('span',String(r.activeUsers)));chart.append(row)}p.append(chart);return p}
 if(kind==='analytics'){box.append(analyticsGroup('Android',result));if(result?.web)box.append(analyticsGroup('Web',result.web))}
 else if(kind==='crashes'){const rows=result?.issues||[];box.append(rows.length?badge(rows.length+' سجلات في العينة','info'):empty('لا توجد سجلات أعطال مستوردة مؤكدة. لا يعني ذلك عدم وجود أعطال.'));for(const r of rows){const c=card(String(r.title||r.name||r.id||'عطل'),String(r.status||''));if(r.count!==undefined)c.append(el('p','العدد: '+r.count));if(r.lastSeen?.toDate)c.append(el('small',r.lastSeen.toDate().toLocaleString()));box.append(c)}}
 else if(kind==='web'){box.append(el('p','نتيجة الفحص المباشر — راجع الاستجابة أدناه.'))}
 else if(kind==='audit'||kind==='alerts'||kind==='content'||kind==='database'){const rows=result?.entries||result?.alerts||result?.rows||result?.items||result?.drafts||[];if(Array.isArray(rows)){box.append(el('p',rows.length+' سجلات في الاستجابة'));for(const r of rows){const c=card(String(r.title||r.action||r.id||'سجل'),String(r.id||''));if(r.status)c.append(badge(r.status,'neutral'));if(r.revision!==undefined)c.append(el('span','Revision '+r.revision,'tag'));if(r.body)c.append(el('p',String(r.body).slice(0,600)));if(r.createdAt?.toDate)c.append(el('small',r.createdAt.toDate().toLocaleString()));box.append(c)}}}
 if(kind==='web'){const status=result?.status??result?.httpStatus??result?.statusCode;const latency=result?.latencyMs??result?.durationMs;if(status!==undefined)box.append(el('p','الاستجابة: '+String(status)));if(latency!==undefined)box.append(el('p','زمن الاستجابة: '+String(latency)+' ms'));}box.append(rawDetails(result));return box
}

function keepAlivePanel(){
 const panel=card('صُنّاع الحياة · Supabase','آخر دورة موثقة وموعد التشغيل بتوقيت القاهرة');
 const summary=el('div');
 const countdown=el('p');
 const controls=el('div');
 const history=el('ol');
 const alerts=el('ol');
 const schedule=el('input');
 const options=el('select');
 options.setAttribute('aria-label','نوع الجدولة');
 for(const [value,label] of [['interval','فاصل بالساعات'],['frequency','عدد مرات يوميًا'],['custom','أوقات القاهرة']]){
  const item=el('option',label);item.value=value;options.append(item);
 }
 options.onchange=()=>{
  schedule.value=options.value==='custom'?'00:00, 08:00, 16:00':options.value==='interval'?'8':'3';
 };
 schedule.setAttribute('aria-label','الساعات أو عدد الدورات أو أوقات القاهرة');
 schedule.value='8';
 let state=null,busy=false;
 const fmt=value=>value?new Intl.DateTimeFormat('ar-EG',{timeZone:'Africa/Cairo',dateStyle:'short',timeStyle:'medium'}).format(new Date(value)):'غير متاح';
 const timer=setInterval(()=>{
  if(!panel.isConnected){clearInterval(timer);return;}
  const remaining=state?.enabled&&!state.paused&&state.nextAt?Math.max(0,Math.ceil((state.nextAt-Date.now())/60000)):null;
  countdown.textContent=remaining===null?'':remaining===0?'حان موعد الدورة':'الدورة التالية بعد '+remaining+' دقيقة';
 },1000);
 function render(){
  summary.replaceChildren(
   el('p','الحالة · '+state.status+(state.schedulerStale?' · الجدولة متوقفة':'')+(state.warning?' · '+state.warning:'')),
   el('p','آخر نجاح · '+fmt(state.lastSuccess)+' | التالي · '+fmt(state.nextAt)),
   el('p','طلبات اليوم · '+state.dailyRequests+' / '+state.requestLimit+' | الشهر · '+state.monthlyRequests),
   el('p',state.inspection?'آخر تحقق · '+state.inspection.result+' · '+fmt(state.inspection.at):''),
   el('p','الجدولة · '+(state.schedule.mode==='custom'?state.schedule.times.join('، '):state.schedule.mode==='frequency'?state.schedule.frequency+' مرات يوميًا':'كل '+state.schedule.hours+' ساعة')+(state.blocked?' | سبب التوقف · '+state.blocked:''))
  );
  alerts.replaceChildren(...(state.alerts??[]).map(alert=>el('li',fmt(alert.at)+' · '+alert.severity+' · '+alert.reason+' · '+(alert.delivery??'local'))));
  history.replaceChildren(...state.history.map(run=>el('li',fmt(run.completedAt)+' · '+run.status+' · '+run.attempts+' محاولة'+(run.code?' · '+run.code:''))));
 }
 async function send(operation){
  if(busy)return;
  busy=true;
  for(const button of controls.querySelectorAll('button'))button.disabled=true;
  try{
   if(operation&&!state)throw Error('حدّث الحالة أولًا');
   const input=operation?{action:operation,revision:state.revision}:undefined;
   if(operation==='budget')input.requestLimit=Number(budgetInput.value);
   if(operation==='schedule'){
    input.schedule=options.value==='custom'?{mode:'custom',times:schedule.value.split(',').map(t=>t.trim())}:
     options.value==='interval'?{mode:'interval',hours:Number(schedule.value)}:{mode:'frequency',frequency:Number(schedule.value)};
   }
   state=await window.appcoreKeepAlive(input);
   budgetInput.value=String(state.requestLimit);
   options.value=state.schedule.mode;
   schedule.value=state.schedule.mode==='custom'?state.schedule.times.join(', '):
    String(state.schedule.hours??state.schedule.frequency);
   render();
  }catch(error){summary.replaceChildren(el('p','تعذر التنفيذ · '+error.message));}
  finally{busy=false;for(const button of controls.querySelectorAll('button'))button.disabled=false;}
 }
 for(const [operation,label] of [[null,'تحديث الحالة'],['enable','تشغيل'],['disable','إيقاف'],
  ['pause','إيقاف مؤقت'],['resume','استئناف'],['run','تشغيل الآن'],['reset','إعادة ضبط الخطأ'],['test','اختبار الاتصال'],['verify','تحقق من آخر دورة'],['schedule','حفظ الجدولة'],['budget','حفظ حد الاستهلاك']]){
  const b=action(label,()=>send(operation));b.dataset.guardianAction=operation||'status';controls.append(b);
 }
 const register=action('تسجيل Sona3 للتجربة',async()=>{
  register.disabled=true;
  try{summary.textContent=(await window.registerSona3Pilot()).status==='registered'?'تم تسجيل Sona3':'المشروع مسجل بالفعل';}
  catch{summary.textContent='تعذر تسجيل المشروع';}
  finally{register.disabled=false;}
 });
 const services=el('ul');
 const probe=action('فحص خدمات Sona3',async()=>{
  probe.disabled=true;
  try{
   const data=await window.appcoreKeepAlive(null,true);
   const history=Array.isArray(data.history)?data.history:[];
   services.replaceChildren(...data.services.map(item=>{
    const lastHealthy=history.find(sample=>sample.services.some(service=>service.service===item.service&&service.status==='healthy'));
    return el('li',item.service+' · '+item.status+(item.httpStatus?' · HTTP '+item.httpStatus:'')+
     (item.latencyMs!=null?' · '+item.latencyMs+' ms':'')+(lastHealthy?' · آخر نجاح محفوظ '+fmt(lastHealthy.at):''));
   }),el('li',history.length?'فحوصات دورية محفوظة · '+history.length+' | آخر فحص '+fmt(history[0].at):'لا توجد فحوصات دورية محفوظة'));
  }catch(error){services.replaceChildren(el('li','تعذر الفحص · '+error.message));}
  finally{probe.disabled=false;}
 });
 const budgetInput=el('input');budgetInput.type='number';budgetInput.min='9';budgetInput.max='150';budgetInput.value='150';budgetInput.setAttribute('aria-label','حد الطلبات اليومي');
 const primary=el('div',undefined,'daily-actions'),extra=el('div');for(const b of [...controls.children])(['status','run'].includes(b.dataset.guardianAction)?primary:extra).append(b);controls.append(primary,fold('خيارات الحارس المتقدمة',options,schedule,budgetInput,extra,register,probe,services));panel.append(summary,countdown,controls,fold('التنبيهات الوقائية',alerts),fold('سجل الدورات',history));
 send(null);
 return panel;
}

function sonaReleasePanel(a){
 const panel=card('إصدار Sona3 الموقّع','اعتمد APK موقّعًا من إصدارات Sona3 فقط. التطبيق يتحقق من الملف والتوقيع قبل فتح مثبت Android بموافقة المستخدم.');
 const input=(label)=>{const field=el('input');field.placeholder=label;field.setAttribute('aria-label',label);return field;};
 const version=input('الإصدار'),code=input('Version code'),url=input('GitHub release APK URL'),sha=input('SHA-256'),out=el('p');
 const publish=action('اعتماد الإصدار',async()=>{
  if(!confirm('اعتماد الإصدار للاستخدام العام؟'))return;
  publish.disabled=true;
  try{
   const draftId=await window.appcoreDrafts(a.id,'releases',{version:version.value,code:code.value,url:url.value,sha256:sha.value,mandatory:false});
   await window.appcoreCall('publishRelease',{appId:a.id,draftId,confirm:true});
   out.textContent='تم اعتماد سجل الإصدار';
  }catch(error){out.textContent=error.message;}finally{publish.disabled=false;}
 });
 panel.append(step(1,'بيانات الإصدار',version,code),step(2,'ملف التحديث والتوقيع',url,sha),step(3,'اعتماد الإصدار',publish,out));return panel;
}

function sonaGroupTestPanel(){
 const p=card('اختبار جماعي معزول','إرسال تجريبي إلى 1–5 أجهزة تختارها.');
 const platform=el('select'),audience=el('select'),version=el('input'),title=el('input'),body=el('textarea'),devices=el('div',undefined,'notification-test-devices'),preview=el('div',undefined,'notification-preview'),out=el('p'),receipt=el('p');
 out.setAttribute('role','status');receipt.setAttribute('role','status');
 const label=(name,node)=>{const l=el('label',name);l.append(node);return l};
 for(const [v,l] of [['android','Android'],['web','Web'],['all','كل المنصات']]){const o=el('option',l);o.value=v;platform.append(o)}
 for(const [v,l] of [['all','كل إصدارات الأجهزة المختارة'],['version','إصدار محدد']]){const o=el('option',l);o.value=v;audience.append(o)}
 version.type='number';version.min='62011';version.max='2100000000';version.placeholder='62015';title.maxLength=80;title.placeholder='عنوان الاختبار';body.maxLength=400;body.placeholder='رسالة اختبار عامة';
 const vr=label('رقم بناء الإصدار',version);let rows=[],picks=[],reviewed=false,busy=false,loaded=false,jobId=null;
 const selected=()=>picks.filter(x=>x.input.checked).map(x=>x.row);
 const code=()=>audience.value==='all'?0:Number(version.value);
 const valid=()=>selected().length>=1&&selected().length<=5&&(audience.value==='all'||Number.isSafeInteger(code())&&code()>=62011&&code()<=2100000000);
 function refresh(){vr.hidden=audience.value!=='version';review.disabled=busy||!valid();send.hidden=!reviewed;send.disabled=busy||!reviewed||!valid();preview.hidden=!reviewed;load.disabled=busy;follow.hidden=!jobId;for(const x of [platform,audience,version,title,body,...picks.map(x=>x.input)])x.disabled=busy}
 function reset(){reviewed=false;preview.replaceChildren();out.textContent='';refresh()}
 function populate(){picks=[];devices.replaceChildren();const eligible=rows.filter(r=>r.versionCode>=62011&&(platform.value==='all'||r.platform===platform.value)&&(audience.value==='all'||r.versionCode===code()));
  for(const [i,r] of eligible.entries()){const input=el('input');input.type='checkbox';const l=el('label',undefined,'module-option');l.append(input,el('span','جهاز '+(i+1)+' · '+(r.platform==='android'?'Android':'Web')+' · بناء '+r.versionCode+' · '+(r.lastSeen?.toDate?.()?.toLocaleString()||'وقت غير متاح')));picks.push({row:r,input});input.onchange=()=>{if(selected().length>5){input.checked=false;}reset();out.textContent=selected().length+' أجهزة مختارة (1–5)'};devices.append(l)}
  reset();if(loaded&&!eligible.length)devices.append(empty('لا توجد أجهزة مطابقة في السجل. افتح التطبيق وسجّل موافقات V2 أولًا.'));else if(loaded)out.textContent='اختر أجهزة الاختبار التي تملكها أو المصرح بها. يتم التحقق من الموافقات على الخادم.';
 }
 const load=action('تحميل أجهزة الاختبار',async()=>{if(busy)return;busy=true;refresh();out.textContent='جارٍ التحميل…';try{rows=await window.appcoreSonaInstallations();loaded=true;populate()}catch{rows=[];loaded=false;populate();out.textContent='تعذر تحميل الأجهزة.'}finally{busy=false;refresh()}});
 const review=action('معاينة الاختبار',()=>{if(!valid()||busy)return;if(!title.value.trim()||!body.value.trim()){out.textContent='اكتب عنوان الاختبار والرسالة.';return}preview.replaceChildren(el('small',selected().length+' أجهزة اختبار · '+(audience.value==='all'?'كل الإصدارات':'بناء '+code())),el('strong',title.value.trim()),el('p',body.value.trim()));reviewed=true;out.textContent='لم يُرسل شيء.';refresh()});
 const follow=action('متابعة نتيجة الاختبار',async()=>{if(!jobId)return;follow.disabled=true;try{const r=await window.appcoreSonaGroupProbe('read',{id:jobId});const states={queued:'بانتظار التشغيل أو فشل التحقق قبل الإرسال',sending:'جارٍ التنفيذ',accepted_by_fcm:'قبله FCM — تحقق من وصوله لكل جهاز',unknown_or_failed:'نتيجة غير مؤكدة — لا تكرر الطلب',no_eligible_recipients:'لم يصل أي طلب إلى FCM',cancelled:'أُلغي'};receipt.textContent=(states[r.status]||'حالة غير مؤكدة')+(r.accepted===null?'':' · المقبول '+r.accepted+' · المستبعد '+r.skipped+' · غير المؤكد '+r.uncertain)}catch{receipt.textContent='تعذر قراءة نتيجة الاختبار.'}finally{follow.disabled=false}});
 const send=action('إرسال الاختبار الجماعي',async()=>{if(busy||!reviewed||!valid()||!confirm('أؤكد أن الأجهزة المختارة ملكي أو مصرح لي باختبارها. إرسال الاختبار إلى '+selected().length+' أجهزة فقط؟'))return;busy=true;refresh();let id;try{id=await window.appcoreSonaGroupProbe('queue',{ids:selected().map(r=>r.id),platform:platform.value,audience:audience.value,versionCode:code(),title:title.value,body:body.value,confirm:true});jobId=id;reviewed=false;preview.replaceChildren();receipt.textContent='تم حفظ الاختبار. جارٍ طلب التشغيل…';await window.appcoreDispatchOperation('webnotify',id);receipt.textContent='تم طلب التشغيل. استخدم متابعة النتيجة.'}catch(e){receipt.textContent=id?'تم حفظ الاختبار؛ التشغيل غير مؤكد. تابع النتيجة دون التكرار.':'تعذر حفظ الاختبار: '+e.message}finally{busy=false;refresh()}},true);
 platform.onchange=audience.onchange=populate;version.oninput=populate;title.oninput=body.oninput=reset;
 const scope=el('div',undefined,'notification-scope');scope.append(label('المنصة',platform),label('المستلمون',audience));p.classList.add('notification-composer');
 p.append(step(1,'اختيار مجموعة الاختبار',scope,vr,load,devices),step(2,'كتابة رسالة الاختبار',label('العنوان',title),label('الرسالة',body)),step(3,'المعاينة والإرسال',review,preview,send,out,follow,receipt));refresh();return p;
}
function sonaSingleNotificationPanel(){
 const p=card('إشعار لجهاز واحد','أرسل رسالة إلى جهاز محدد.');
 const platform=el('select'),recipient=el('select'),title=el('input'),body=el('textarea'),preview=el('div',undefined,'notification-preview'),out=el('p');
 const label=(name,node)=>{const l=el('label',name);l.append(node);return l};out.setAttribute('role','status');preview.hidden=true;
 let rows=[],selectedRows=[],reviewed=false,busy=false,loaded=false;
 const probe=el('input');probe.type='checkbox';const probeLabel=el('label',undefined,'module-option');probeLabel.append(probe,el('span','اختبار استقبال V2 (جهازك فقط)'));
 for(const [value,name] of [['all','كل المنصات'],['android','Android'],['web','Web']]){const o=el('option',name);o.value=value;platform.append(o)}
 title.maxLength=80;title.placeholder='عنوان الإشعار';body.maxLength=400;body.placeholder='رسالة عامة فقط';
 const deviceName=(r,i)=>'تثبيت '+(i+1)+' • '+(r.platform==='android'?'Android':'Web')+' • بناء '+r.versionCode+' • '+(r.lastSeen?.toDate?.()?.toLocaleString()||'وقت غير متاح');
 function current(){return recipient.value===''?null:selectedRows[Number(recipient.value)]}
 function refresh(){review.disabled=busy||!current()||probe.checked===true&&current().versionCode<62011;send.hidden=!reviewed;send.disabled=busy||!reviewed||!current();preview.hidden=!reviewed;load.disabled=busy;platform.disabled=recipient.disabled=title.disabled=body.disabled=probe.disabled=busy}
 function reset(){reviewed=false;preview.replaceChildren();out.textContent='';refresh()}
 function populate(){selectedRows=rows.filter(r=>platform.value==='all'||r.platform===platform.value);recipient.replaceChildren();const first=el('option','اختر الجهاز');first.value='';recipient.append(first);for(const [i,r] of selectedRows.entries()){const o=el('option',deviceName(r,i));o.value=String(i);recipient.append(o)}recipient.value='';reset();out.textContent=loaded?(selectedRows.length?selectedRows.length+' تثبيت في القائمة — إذن الإشعارات غير مؤكد من هذا السجل.':'لا توجد تثبيتات مطابقة.'):''}
 const load=action('عرض الأجهزة',async()=>{if(busy)return;busy=true;refresh();out.textContent='جارٍ تحميل الأجهزة…';try{rows=await window.appcoreSonaInstallations();loaded=true;populate()}catch{rows=[];loaded=false;populate();out.textContent='تعذر تحميل الأجهزة.'}finally{busy=false;refresh()}});
 const review=action('معاينة الإشعار',()=>{if(busy||!current()||probe.checked===true&&current().versionCode<62011)return;if(!title.value.trim()||!body.value.trim()){out.textContent='اكتب العنوان والرسالة أولًا.';return}preview.replaceChildren(el('small',(probe.checked?'اختبار V2 • ':'')+deviceName(current(),Number(recipient.value))),el('strong',title.value.trim()),el('p',body.value.trim()));reviewed=true;out.textContent='المعاينة فقط — لم يُرسل شيء.';refresh()});
 const send=action('إرسال للجهاز المحدد',async()=>{const r=current();if(busy||!reviewed||!r||probe.checked===true&&r.versionCode<62011||!confirm(probe.checked?'تأكيد أنك اخترت جهازك المصرح باختباره؟ سيُرسل اختبار V2 إلى هذا الجهاز فقط.':'إرسال الإشعار إلى هذا الجهاز فقط؟'))return;busy=true;refresh();let id;
  try{id=await window.appcoreSonaInstallationPush(r.id,{title:title.value,body:body.value,...(probe.checked?{probeVersion:r.versionCode}:{})},true);reviewed=false;preview.replaceChildren();const commit=await window.appcoreDispatchOperation('webnotify',id);out.textContent='تم طلب تشغيل الإرسال؛ الاستلام غير مؤكد.';const follow=action('متابعة نتيجة التشغيل',async()=>{follow.disabled=true;try{const state=await window.appcoreOperationStatus(commit);out.textContent=state.status==='completed'?(state.conclusion==='success'?'اكتمل تشغيل الطلب؛ الاستلام غير مؤكد.':'انتهى التشغيل: '+(state.conclusion||'غير مؤكد')):state.status==='in_progress'?'جارٍ تشغيل الطلب…':'لم تكتمل العملية بعد.'}catch{out.textContent='تعذر التحقق من النتيجة.'}finally{follow.disabled=false}});receipt.replaceChildren(follow)}
  catch{if(id){reviewed=false;preview.replaceChildren();out.textContent='تم حفظ الطلب؛ لم يتأكد تشغيله. لا تكرر الإرسال.';receipt.replaceChildren(el('small','معرّف الطلب: '+id))}else out.textContent='تعذر إنشاء الطلب.'}
  finally{busy=false;refresh()}
 },true);
 const receipt=el('div');platform.onchange=populate;recipient.onchange=reset;for(const n of [title,body,probe])n.addEventListener('input',reset);
 p.classList.add('notification-composer');p.append(step(1,'اختيار الجهاز',label('المنصة',platform),load,label('التثبيت',recipient),fold('اختبار استقبال V2 (اختياري)',probeLabel,el('small','يتطلب نسخة 6.2.10 أو أحدث وموافقة الإشعارات الجماعية.'))),step(2,'كتابة الإشعار',label('العنوان',title),label('الرسالة',body)),step(3,'المعاينة والإرسال',review,preview,send,out,receipt));populate();return p;
}
function sonaInstallationsPanel(single=false){
 if(single)return sonaSingleNotificationPanel();
 const p=card('أجهزة صُنّاع الحياة المسجلة تلقائيًا','أحدث 100 تثبيت من السجل الحالي. التسجيل لا يعني بالضرورة وجود إذن إشعارات صالح. لا تُرسل بيانات شخصية.'),out=el('div');
 const load=action('عرض الأجهزة',async()=>{
  load.disabled=true;
  try{
   const rows=await readOnce('sona:devices',()=>window.appcoreSonaInstallations());out.replaceChildren(sampledVersionBreakdown(rows));
   if(!rows.length)out.append(el('p','لا توجد أجهزة مسجلة تلقائيًا حتى الآن.'));
   for(const r of rows){
    const row=el('div',undefined,'pilot-device-row');row.append(el('p',r.platform+' · '+r.versionCode+' · '+r.id.slice(0,8)+' · '+(r.lastSeen?.toDate?.()?.toLocaleString()??'')));
    const title=el('input'),body=el('textarea');title.placeholder='عنوان الإشعار';title.maxLength=80;body.placeholder='رسالة عامة فقط';body.maxLength=400;
    const send=action('إرسال للجهاز',async()=>{
     if(!title.value.trim()||!body.value.trim()){out.append(el('p','اكتب العنوان والنص'));return;}
     if(!confirm('إرسال إشعار عام لهذا الجهاز فقط؟'))return;
     send.disabled=true;let id;
     try{id=await window.appcoreSonaInstallationPush(r.id,{title:title.value,body:body.value},true);const commit=await window.appcoreDispatchOperation('webnotify',id);out.append(el('p','تم تسجيل طلب الإرسال: '+commit));}
     catch{out.append(el('p',id?'طلب محفوظ: '+id+' — تحقق من حالة التنفيذ ولا تكرر الطلب.':'تعذر تسجيل الطلب.'))}
     finally{send.disabled=false;}
    });
    row.append(fold('إرسال إشعار لهذا الجهاز',title,body,send));out.append(row);
   }
  }catch{out.replaceChildren(el('p','تعذر تحميل الأجهزة.'))}finally{load.disabled=false;}
 });
 p.append(load,out);return p;
}

function registeredDevicesAccounts(key){
 heading('الأجهزة والحسابات','اختر التطبيق ثم السجل المطلوب؛ الحسابات منفصلة عن الأجهزة.','Devices & Accounts');
 if(!connected){main.append(empty('سجل الدخول بحساب الإدارة لعرض السجلات.'));return}
 // Preserve the old #accounts bookmark and prefer a supported application on first entry.
 if(key==='accounts'&&!apps.some(a=>a.id===scopeApp&&appTabs(a).some(([k])=>k==='devices')))scopeApp=apps.find(a=>a.id==='hatchtracker')?.id||apps.find(hasAccountScope)?.id||scopeApp;
 const a=useAppPicker(key,x=>appTabs(x).some(([k])=>k==='devices'));if(!a)return;
 main.append(devicesAccountsWorkspace(a,key==='accounts'?'accounts':'devices',view=>navigate(view==='accounts'?'accounts':'devices')));
}
function devicesAccountsWorkspace(a,requested,onView){
 const root=el('section',undefined,'devices-accounts-workspace');
 if(!connected){root.append(empty('سجل الدخول بحساب الإدارة لعرض السجلات.'));return root}
 const hasAccounts=hasAccountScope(a),view=hasAccounts&&requested==='accounts'?'accounts':'devices';
 if(hasAccounts){
  const control=el('div',undefined,'devices-accounts-switch');control.setAttribute('role','group');control.setAttribute('aria-label','نوع السجل');
  for(const [key,label,ico] of [['devices','الأجهزة','device'],['accounts','الحسابات المسجلة','shield']]){
   const b=action(label,()=>{if(key!==view)onView(key)});b.prepend(icon(ico));b.setAttribute('aria-pressed',String(key===view));control.append(b);
  }
  root.append(control);
 }
 if(view==='accounts')root.append(registeredAccountsPanel(a));else root.append(chooseTool(appSection(a,'devices')));
 return root;
}
function registeredAccountsPanel(a){
 const t=(ar,en)=>document.documentElement.lang==='en'?en:ar;
 const panel=card(t('الحسابات المسجلة','Registered Accounts'),t('البيانات خاصة بالإدارة. السجلات القديمة قد تكون مسجلة مباشرة، والمنصة في السجلات الجديدة تحددها هوية التطبيق المعتمدة.','Owner-only data. Legacy records may be direct registrations; new records derive platform from approved app identity.'));
 if(!accountRegistryReady(a)){panel.append(empty(t('تكامل الحسابات لهذا التطبيق لم يُفعّل بعد.','Account registry for this app is not active yet.')));return panel}
 const project=accountProject(a);
 const integrationState=el('p',t('جارٍ مراجعة إعداد التكامل…','Checking integration configuration…'));integrationState.setAttribute('role','status');panel.append(integrationState);
 async function readIntegration(){try{const state=await window.appcoreAccountSetting(project);if(!panel.isConnected||!connected)return;integrationState.textContent=state.integrationApproved?(state.enabled?t('التكامل معتمد ومفعّل بالإعدادات؛ تحقق من سجلات الحسابات الفعلية.','Integration approved and enabled in settings; verify actual account records.'):t('التكامل معتمد لكن التسجيل غير مفعّل.','Integration approved but registration disabled.')):t('اعتماد التكامل الأمني لم يكتمل.','Security integration approval is pending.')}catch{if(panel.isConnected&&connected)integrationState.textContent=t('تعذر التحقق من اعتماد التكامل.','Integration approval could not be checked.')}}
 queueMicrotask(()=>{if(panel.isConnected&&connected&&typeof window.appcoreAccountSetting==='function')void readIntegration()});
 const out=el('div'),status=el('p'),search=el('input'),load=action(t('تحميل الحسابات','Load accounts'),()=>fetchPage(null),true),next=action(t('الصفحة التالية','Next page'),()=>fetchPage(cursor));
 status.setAttribute('role','status');search.type='search';search.placeholder=t('بحث في الصفحة الحالية','Search current page');search.setAttribute('aria-label',search.placeholder);
 let cursor=null,current=null,rows=[],busy=false;
 next.disabled=true;
 function render(){out.replaceChildren();const q=search.value.trim().toLowerCase();const matches=rows.filter(r=>String(r.displayName||'').toLowerCase().includes(q)||String(r.email||'').toLowerCase().includes(q));if(!matches.length)out.append(empty(t('لا توجد حسابات مطابقة في الصفحة.','No matching accounts on this page.')));
 const date=formatRecordedTime;
 for(const r of matches){
  const item=el('section',undefined,'account-record');const name=el('h3');name.textContent=r.displayName||'—';const email=el('p');email.textContent=r.email||'—';email.dir='ltr';
  item.append(name,email,el('p',(a.name||a.id)+' · '+r.platform+' · v'+r.versionCode),el('p',t('أول دخول: ','First sign-in: ')+date(r.firstSeen)),el('p',t('آخر دخول: ','Last sign-in: ')+date(r.lastSeen)));
  const remove=action(t('حذف سجل الحساب','Delete account record'),async()=>{if(busy||!confirm(t('حذف سجل الحساب بناءً على طلب صاحبه؟ لن تحذف بيانات العمل المحلية أو حساب Google.','Delete this registry record at the account holder’s request? This will not delete local workspace data or the Google account.')))return;remove.disabled=true;try{await window.appcoreDeleteRegisteredAccount(project,r.id,true);await fetchPage(current)}catch{status.textContent=t('تعذر تأكيد الحذف.','Deletion not confirmed.')}finally{remove.disabled=false}});
  item.append(remove);out.append(item)
 }}
 async function fetchPage(after){if(busy)return;busy=true;load.disabled=next.disabled=true;out.replaceChildren();rows=[];status.textContent=t('جارٍ التحميل...','Loading…');try{const result=await window.appcoreRegisteredAccounts(project,after);if(!panel.isConnected||!connected)return;rows=result.rows;current=after;cursor=result.next;status.textContent=t('عدد الحسابات في الصفحة: ','Accounts on page: ')+rows.length;render()}catch{cursor=null;status.textContent=t('تعذر قراءة الحسابات؛ تحقق من الصلاحيات ونشر القواعد.','Could not read accounts; verify permissions and deployed rules.')}finally{busy=false;load.disabled=false;next.disabled=!cursor}}
 search.oninput=render;const first=action(t('الصفحة الأولى','First page'),()=>fetchPage(null));panel.append(search,load,first,next,status,out);queueMicrotask(()=>{if(panel.isConnected&&connected)void fetchPage(null)});return panel
}

function hatchtrackerSection(kind){
 const titles={devices:'الأجهزة والإصدارات',maintenance:'وضع الصيانة',bulletin:'إعلان داخل التطبيق'};
 const details={devices:'أحدث 50 تسجيلًا فعليًا؛ ليست إجمالي الأجهزة.',maintenance:'تنويه مستمر في النسخ المتوافقة حتى إيقافه، دون تعطيل البيانات المحلية.',bulletin:'رسالة تظهر داخل التطبيق، وليست إشعار Push.'};
 const p=card(titles[kind],details[kind]),out=el('div'),status=el('p'),load=action('تحديث الحالة',refresh);status.setAttribute('role','status');p.append(load,status,out);
 let busy=false;
 async function refresh(){load.disabled=true;out.replaceChildren();status.textContent='جارٍ التحقق…';try{
 const state=await (kind==='devices'?readOnce('hatch:overview-devices',()=>window.appcoreHatchtrackerPilot('read')):window.appcoreHatchtrackerPilot('read'));if(!p.isConnected||!connected)return;
 if(!state.registered){status.textContent='لا يوجد سجل إدارة لهذا التطبيق.';return}
 status.textContent='';
 if(kind==='devices'){out.append(el('p','الأجهزة في العينة: '+state.devices.length),sampledVersionBreakdown(state.devices));for(const d of state.devices){const row=el('div',undefined,'service-row');row.append(el('strong',d.platform+' · بناء '+d.versionCode),el('small','آخر تسجيل: '+formatRecordedTime(d.lastSeen)));out.append(row)}}
 if(kind==='maintenance'){const active=state.maintenance?.maintenance===true;out.append(badge(active?'الصيانة مفعلة':'الصيانة متوقفة',active?'warn':'good'),action(active?'إيقاف الصيانة':'تفعيل الصيانة',()=>perform('maintenance',{active:!active,revision:state.maintenance?.revision||0},active?'إيقاف الصيانة؟':'تفعيل تنويه الصيانة؟'),true))}
 if(kind==='bulletin'){const current=state.bulletin,title=el('input'),body=el('textarea'),preview=el('div',undefined,'bulletin-preview');title.placeholder='عنوان الإعلان';title.maxLength=100;title.value=current?.title||'';body.placeholder='نص الإعلان';body.maxLength=1000;body.value=current?.body||'';let reviewed=false;const publish=action(current?.active?'اعتماد تعديل الإعلان':'اعتماد ونشر الإعلان',()=>{if(reviewed)return perform('bulletin',{active:true,title:title.value,body:body.value,revision:current?.revision||0},'نشر الإعلان داخل التطبيق؟')},true);publish.disabled=true;preview.hidden=true;const invalidate=()=>{reviewed=false;publish.disabled=true;preview.hidden=true};title.oninput=body.oninput=invalidate;out.append(badge(current?.active?'إعلان نشط':'لا يوجد إعلان نشط'),el('small',current?'آخر تعديل: '+formatRecordedTime(current.updatedAt):'لا يوجد سجل إعلان سابق'),title,body,action('معاينة الإعلان',()=>{if(!title.value.trim()||!body.value.trim()){status.textContent='أكمل العنوان والنص.';return}preview.replaceChildren(el('strong',title.value.trim()),el('p',body.value.trim()));preview.hidden=false;reviewed=true;publish.disabled=false}),preview,publish);if(current?.active)out.append(action('إيقاف الإعلان',()=>perform('bulletin',{active:false,title:current.title,body:current.body,revision:current.revision},'إيقاف الإعلان؟')))}
 }catch{status.textContent='تعذر قراءة الحالة؛ تحقق من الاتصال.'}finally{load.disabled=false}}
 async function perform(op,input,prompt){if(busy||!confirmScoped({name:'HatchTracker'},prompt))return;busy=true;const controls=[...p.querySelectorAll('button,input,textarea')].map(n=>[n,n.disabled]);for(const [n] of controls)n.disabled=true;try{await window.appcoreHatchtrackerPilot(op,{...input,confirm:true});await refresh()}catch{status.textContent='تعذر تأكيد العملية؛ حدّث الحالة.'}finally{busy=false;for(const [n,disabled] of controls)if(n.isConnected)n.disabled=disabled;load.disabled=false}}
 queueMicrotask(refresh);return p;
}

