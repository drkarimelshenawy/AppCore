import {LICENSE_API} from './licensing-config.mjs';
const D=86400000,H=3600000,M=60000,MAX=3650*D;
const units={days:[D,'يوم'],hours:[H,'ساعة'],minutes:[M,'دقيقة']};
const durationText=(n,permanent=false)=>{
 if(permanent)return 'دائم ♾️';
 if(!Number.isFinite(n)||n<=0)return '—';
 if(n===365*D)return 'سنوي (365 يوم)';
 if(n===30*D)return 'شهري (30 يوم)';
 for(const [scale,label] of Object.values(units))if(n%scale===0)return n/scale+' '+label;
 return n/M+' دقيقة';
};
const expiryText=l=>l.permanent===true?'دائم ♾️':date(l.expiresAt)+(l.expiresAt==null?' (يبدأ عند التفعيل)':'');
const states={active:'نشط',pending:'بانتظار التفعيل',suspended:'موقوف مؤقتًا',revoked:'ملغى نهائيًا',expired:'منتهي',activation_expired:'انتهت مهلة التفعيل'};
const policies={
 fixed:['حساب وجهاز ثابتان','يرتبط بأول حساب وجهاز مرخّصين؛ التغيير استثناء موثق بموافقتك.'],
 'replace-device':['استبدال الجهاز بموافقتك','نفس حساب Google، ويمكنك السماح بجهاز بديل بعد انتهاء التصريح السابق.'],
 'replace-account':['تغيير الحساب بموافقتك','تستطيع تحديد بريد بديل مع بقاء قيود الأجهزة. ينتظر انتهاء التصاريح القديمة.']
};
const labels={trial_binding_fixed:'لا يمكن تغيير حساب أو جهاز التجربة المجانية قبل الترقية إلى كامل.',trial_disabled:'التجربة المجانية مغلقة.',trial_already_used:'سبق الاستفادة من التجربة المجانية.',code_vault_unconfigured:'خزينة الأكواد غير مهيأة بعد. لا يمكن حفظ كود جديد قبل تهيئتها.',code_vault_unavailable:'تعذر فتح خزينة الأكواد المشفرة.',code_not_applicable:'هذا الترخيص يتم تفعيله بالبريد ولا يحتاج كودًا.',code_not_saved:'الكود القديم غير محفوظ في الخزينة.',code_does_not_match:'الكود لا يخص هذا الترخيص؛ لم يتم حفظه.',code_already_saved:'الكود محفوظ بالفعل؛ استخدم زر الإظهار.',rate_limited:'طلبات كثيرة، انتظر قليلًا ثم حاول مجددًا.',account_mismatch:'الحساب غير مطابق',device_limit:'تم استنفاد الأجهزة المسموحة',account_limit:'تم استنفاد الحسابات المسموحة',account_retired:'هذا الحساب تم استبداله',unknown_account:'حدد الحساب المطلوب استبداله',device_reset_pending:'بانتظار انتهاء تصريح الجهاز القديم',account_drain_pending:'بانتظار انتهاء التصاريح السابقة',fixed_binding_override_required:'يلزم سبب وموافقة صريحة لتجاوز الارتباط الثابت',licensing_disabled:'خدمة التراخيص متوقفة',storage_unavailable:'تعذر الاتصال بقاعدة البيانات',gateway_unavailable:'تعذر التحقق من هوية خدمة التخزين',invalid_options:'راجع المدد وعدد الأجهزة وطريقة التفعيل',invalid_email:'البريد الإلكتروني غير صحيح',invalid_duration:'المدة غير صحيحة',gmail_license_exists:'يوجد ترخيص مرتبط بهذا الحساب',not_found:'العنصر غير موجود',invalid_id:'حدد ترخيصًا أو قالبًا صالحًا',signing_unavailable:'خدمة التوقيع غير جاهزة',signing_key_mismatch:'مفاتيح التوقيع غير متطابقة',gateway_unconfigured:'حساب التخزين المخصص غير جاهز',policy_unconfigured:'حدد أقل إصدار مسموح أولًا',invalid_status:'الإجراء غير متاح لهذه الحالة',unknown_device:'حدد الجهاز الصحيح',revoked:'الترخيص ملغى نهائيًا',delete_requires_revocation:'ألغِ الترخيص نهائيًا أولًا ثم احذفه.'};
const date=n=>n===null||n===undefined?'—':new Date(n).toLocaleString('ar-EG',{dateStyle:'medium',timeStyle:'short'});
const stateOf=l=>l.effectiveStatus==='active'&&l.activatedAt==null?'pending':l.effectiveStatus;
const textState=l=>states[stateOf(l)]||'غير معروف';
const tierText=l=>l.tier==='trial'?(l.autoTrialGeneration?'تجربة مجانية تلقائية':'تجريبي'):'كامل';
const accountCount=l=>(l.maxAccounts??1)>1?(l.accounts||[]).filter(a=>a.uid!==null).length:(l.uid||l.email?1:0);
const scopeText=(accounts,devices)=>accounts===1&&devices===1?'حساب وجهاز ثابتان':accounts===1?'حساب واحد وأجهزة متعددة':devices===1?'جهاز واحد وحسابات متعددة':'حسابات وأجهزة متعددة';
const identity=l=>(l.maxAccounts??1)>1?((l.accounts||[]).find(a=>a.uid!==null)?.email||l.targetEmails?.[0]||'ترخيص متعدد الحسابات')+' · '+(l.maxAccounts??1)+' حساب':l.email||l.targetEmail||'ترخيص بكود غير مرتبط';
export function licensingPanel({el,card,action,connected,request,endpointConfigured=Boolean(LICENSE_API),appName="CashTracker"}){
 const panel=card('إدارة التراخيص',appName);panel.classList.add('license-shell');
 if(!connected){panel.append(el('p','سجل الدخول بحساب الإدارة أولًا.'));return panel;}
 if(!endpointConfigured){panel.append(el('p','منظومة التراخيص غير منشورة بعد.'));return panel;}
 const tabs=el('nav',undefined,'license-tabs');tabs.setAttribute('aria-label','أقسام التراخيص');
 const views={},tabButtons={};
 let busy=false,view='list',selected=null,listRows=[],listNext=null,logKind=null,logNext=null;
 const status=el('p','', 'license-status');status.setAttribute('role','status');status.hidden=true;
 panel.append(tabs,status);
 const tell=(message,error=false)=>{status.textContent=message;status.className='license-status'+(error?' error':'');status.hidden=!message;};
 function button(label,fn,primary=false,cls=''){
   const b=action(label,fn,primary);b.type='button';if(cls)b.classList.add(...cls.split(' '));return b;
 }
 function field(parent,label,type,value,choices=[],bounds={},help=''){
   const wrap=el('label',undefined,'license-field');wrap.append(el('span',label));
   const input=el(type==='select'?'select':'input');input.setAttribute('aria-label',label);
   if(type==='select')for(const [v,l] of choices){const o=el('option',l);o.value=v;input.append(o);}
   else input.type=type;
   Object.assign(input,bounds);input.value=value;wrap.append(input);if(help)wrap.append(el('small',help));parent.append(wrap);return input;
 }
 function durationControl(parent,label,allowPermanent=true){
   const mode=field(parent,label,'select','monthly',[...(allowPermanent?[['permanent','دائم (مدى الحياة)']]:[]),['annual','سنوي — 365 يوم'],['monthly','شهري — 30 يوم'],['custom','مدة مخصصة']]);
   const custom=el('div',undefined,'license-two');parent.append(custom);
   const count=field(custom,'العدد','number','30',[],{min:1,max:3650,step:1,required:true});
   const unit=field(custom,'وحدة المدة','select','days',Object.entries(units).map(([v,x])=>[v,x[1]]));
   const refresh=()=>{custom.hidden=mode.value!=='custom';custom.style.display=custom.hidden?'none':'';count.disabled=unit.disabled=custom.hidden;count.max=String(MAX/units[unit.value][0]);};
   mode.addEventListener('change',refresh);unit.addEventListener('change',refresh);refresh();
   return {mode,count,unit,refresh,ms:()=>mode.value==='permanent'?null:mode.value==='annual'?365*D:mode.value==='monthly'?30*D:Number(count.value)*units[unit.value][0],
    load:(n,permanent=false)=>{mode.value=permanent&&allowPermanent?'permanent':n===30*D?'monthly':n===365*D?'annual':'custom';
     if(mode.value==='custom'){for(const [v,[scale]] of Object.entries(units))if(n%scale===0){unit.value=v;count.value=String(n/scale);break;}}
     refresh();}};
 }
 function form(parent){const f=el('form',undefined,'license-fields');f.addEventListener('submit',e=>e.preventDefault());parent.append(f);return f;}
 function block(parent,title,detail=''){const s=el('section',undefined,'license-block');if(title)s.append(el('h3',title));if(detail)s.append(el('p',detail,'license-muted'));parent.append(s);return s;}
 function disclosure(parent,title,detail=''){const d=el('details',undefined,'license-disclosure');d.append(el('summary',title));if(detail)d.append(el('p',detail,'license-muted'));parent.append(d);return d;}
 function badge(l){return el('span',textState(l),'license-badge '+stateOf(l));}
 function setView(key){
   if(busy)return;
   view=key;for(const [name,node] of Object.entries(views)){node.hidden=name!==key;tabButtons[name].classList.toggle('active',name===key);tabButtons[name].setAttribute('aria-pressed',String(name===key));}
   tell('');
 }
 for(const [key,label] of [['list','التراخيص'],['issue','إصدار جديد'],['settings','الإعدادات والسجلات']]){
   const b=button(label,()=>{setView(key);if(key==='list'&&!selected&&!listRows.length)loadList();if(key==='settings'&&!currentTrial)loadTrial();});tabButtons[key]=b;tabs.append(b);
   views[key]=el('section',undefined,'license-view');views[key].hidden=key!=='list';panel.append(views[key]);
 }
 async function call(op,params,onResult,{silent=false}={}){
   if(busy||!panel.isConnected)return false;
   busy=true;panel.setAttribute('aria-busy','true');
   const newlyDisabled=[];for(const b of panel.querySelectorAll('button'))if(!b.disabled){b.disabled=true;newlyDisabled.push(b);}
   if(!silent)tell('جارٍ التحقق…');
   try{
     const result=await request(op,params);
     if(!panel.isConnected)return false;
     onResult?.(result);if(!silent)tell('تمت العملية بنجاح.');return true;
   }catch(e){if(panel.isConnected)tell('لم تتم العملية: '+(labels[e.message]||'تعذر إتمام الطلب، راجع الاتصال وحاول مجددًا.'),true);return false;}
   finally{busy=false;panel.removeAttribute('aria-busy');for(const b of newlyDisabled)if(b.isConnected)b.disabled=false;syncPaging();}
 }
 const listView=views.list,listWrap=el('div'),detailWrap=el('div');detailWrap.hidden=true;listView.append(listWrap,detailWrap);
 const listHead=el('div',undefined,'license-toolbar');
 const title=el('div');title.append(el('h3','التراخيص الحالية'),el('p','اختر رخصة لإدارتها','license-muted'));
 listHead.append(title,button('+ إصدار جديد',()=>setView('issue'),true));listWrap.append(listHead);
 const searchBar=el('div',undefined,'license-list-controls'),search=el('input');search.type='search';search.placeholder='بحث بالبريد أو المعرف';search.setAttribute('aria-label','بحث في التراخيص المعروضة');
 searchBar.append(search,button('تحديث',()=>loadList()));listWrap.append(searchBar);
 const listContainer=el('div',undefined,'license-list');const listPager=button('تحميل المزيد',()=>loadList(listNext,true));listPager.hidden=true;listWrap.append(listContainer,listPager);
 let listLoaded=false;
 function syncPaging(){listPager.hidden=!listNext;listPager.disabled=busy||!listNext;if(logMore){logMore.hidden=!logNext;logMore.disabled=busy||!logNext;}}
 function renderList(){
   const q=search.value.trim().toLowerCase();
   const rows=q?listRows.filter(l=>[l.email,l.targetEmail,l.id,...(l.targetEmails||[]),...(l.accounts||[]).map(a=>a.email)].some(v=>String(v||'').toLowerCase().includes(q))):listRows;
   listContainer.replaceChildren();
   if(!rows.length){listContainer.append(el('p',q?'لا توجد نتائج مطابقة في التراخيص المحمّلة.':listLoaded?'لا توجد تراخيص بعد.':'جارٍ تحميل التراخيص…','license-empty'));return;}
   for(const l of rows){
     const item=el('article',undefined,'license-entry');
     const main=el('div',undefined,'license-entry-main');main.append(el('strong',identity(l),'license-identity'),badge(l));
     const meta=el('div',undefined,'license-meta');meta.append(el('span',tierText(l)),el('span',l.method==='gmail'?'Google بدون كود':'كود تفعيل'),el('span',accountCount(l)+' / '+(l.maxAccounts??1)+' حساب'),el('span',(l.devices||[]).length+' / '+l.maxDevices+' جهاز'));
     const footer=el('div',undefined,'license-entry-foot');footer.append(el('small',l.activatedAt==null?'مهلة التفعيل: '+date(l.activateBy):'الانتهاء: '+expiryText(l)),button('عرض وإدارة',()=>openLicense(l.id),false,'license-compact'));
     item.append(main,meta,footer);listContainer.append(item);
   }
 }
 search.addEventListener('input',renderList);
 function loadList(cursor=null,append=false){
   selected=null;listWrap.hidden=false;detailWrap.hidden=true;
   return call('licenses',{cursor},r=>{listLoaded=true;listRows=append?[...listRows,...(r.rows||[]).filter(x=>!listRows.some(old=>old.id===x.id))]:r.rows||[];listNext=r.next||null;renderList();},{silent:false});
 }
 function openLicense(id){return call('read',{licenseId:id},r=>{if(r.license)showLicense(r.license);});}
 function showLicense(l){
   selected=l;view='list';for(const [name,node] of Object.entries(views)){node.hidden=name!=='list';tabButtons[name].classList.toggle('active',name==='list');tabButtons[name].setAttribute('aria-pressed',String(name==='list'));}
   listWrap.hidden=true;detailWrap.hidden=false;detailWrap.replaceChildren();
   const head=el('div',undefined,'license-toolbar');head.append(button('رجوع للتراخيص',()=>{selected=null;listWrap.hidden=false;detailWrap.hidden=true;loadList();}),badge(l));detailWrap.append(head);
   const summary=block(detailWrap,identity(l),tierText(l)+' · '+(l.method==='gmail'?'تفعيل بالبريد دون كود':'تفعيل بكود'));
   const grid=el('dl',undefined,'license-facts');
   for(const [label,value] of [['الحسابات المرتبطة',accountCount(l)+' / '+(l.maxAccounts??1)],['الأجهزة المرتبطة',(l.devices||[]).length+' / '+l.maxDevices],['تاريخ التفعيل',date(l.activatedAt)],['مدة الترخيص',durationText(l.durationMs,l.permanent===true)],['انتهاء الترخيص',expiryText(l)],['آخر موعد للتفعيل',date(l.activateBy)],['مدة العمل دون إنترنت',durationText(l.offlineMs)],['نطاق الترخيص',scopeText(l.maxAccounts??1,l.maxDevices)],['انتظار تغيير الحساب',date(l.accountChangeAt)]]){
     if(label==='انتظار تغيير الحساب'&&l.accountChangeAt==null)continue;
     grid.append(el('dt',label),el('dd',value));
   }summary.append(grid);
   if((l.maxAccounts??1)>1){
     const accountList=disclosure(summary,'الحسابات والبريد المسموح');
     for(const a of l.accounts||[])accountList.append(el('p',a.email+(a.uid===null?' · ينتظر التفعيل':''),'license-muted'));
     for(const mail of l.targetEmails||[])if(!(l.accounts||[]).some(a=>a.email===mail))accountList.append(el('p',mail+' · لم يفعّل بعد','license-muted'));
     if(!(l.accounts||[]).length&&!(l.targetEmails||[]).length)accountList.append(el('p','لم يرتبط أي حساب بعد.','license-muted'));
   }
   const technical=disclosure(summary,'المعرف الداخلي وتواريخ الإصدار','هذا المعرف للإدارة فقط، وليس كود التفعيل.');
   const id=el('code',l.id,'license-id');technical.append(id,el('p','تاريخ الإصدار: '+date(l.issuedAt),'license-muted'));
   const codeBlock=block(detailWrap,'كود التفعيل');
   if(l.method==='gmail'){
     codeBlock.append(el('p','هذا الترخيص مرتبط بالبريد ولا يحتاج كود تفعيل.','license-muted'));
   }else if(l.codeSaved===true){
     codeBlock.append(el('p','محفوظ مشفرًا لهذه الرخصة. يُظهره المالك عند الحاجة فقط.','license-muted'),button('إظهار ونسخ الكود',()=>call('code-reveal',{licenseId:l.id},r=>issued(r,'reveal')),true));
   }else{
     codeBlock.append(el('p','هذا كود قديم غير مسترجع من البصمة. إذا كان معك، اربطه هنا؛ لن يتم قبول كود تابع لرخصة أخرى.','license-muted'));
     const old=disclosure(codeBlock,'ربط الكود القديم');
     const legacy=form(old);
     const code=field(legacy,'الكود الأصلي','password','',[],{required:true,maxLength:32,autocomplete:'off',spellcheck:false});
     legacy.append(button('التحقق وحفظ الكود المشفر',()=>{
       if(!legacy.reportValidity()||!/^[A-Za-z0-9_-]{32}$/.test(code.value.trim())){tell('أدخل كود التفعيل الأصلي كما هو.',true);return;}
       if(!window.confirm('حفظ هذا الكود مشفرًا بعد التأكد أنه يخص هذه الرخصة؟'))return;
       return call('code-import',{licenseId:l.id,code:code.value.trim()},r=>{code.value='';if(r.license)showLicense(r.license);});
     },true));
   }
   let editing=null;
   const actions=block(detailWrap,'إدارة الترخيص');
   const bar=el('div',undefined,'license-actions');actions.append(bar);
   const update=(op,data={})=>call(op,{licenseId:l.id,...data},r=>{if(r.license)showLicense(r.license);});
   const confirm=(msg,fn)=>{if(window.confirm(msg))return fn();};
   if(l.effectiveStatus==='revoked'){
     actions.append(el('p','هذا الترخيص ملغى نهائيًا ولا يمكن استعادته.','license-muted'));
     const danger=disclosure(actions,'حذف سجل الترخيص','يحذف تفاصيل الترخيص والكود المحفوظ من القائمة، ويظل الإلغاء نهائيًا. يبقى سجل أمان مختصر لمنع إعادة التفعيل.');
     danger.append(button('حذف سجل الترخيص',()=>confirm('حذف سجل هذا الترخيص الملغى نهائيًا؟',()=>confirm('تأكيد الحذف النهائي؟',()=>call('delete',{licenseId:l.id,confirm:true},r=>{
       if(r.deleted===true){listRows=listRows.filter(x=>x.id!==l.id);selected=null;detailWrap.replaceChildren();detailWrap.hidden=true;listWrap.hidden=false;renderList();}
     }))),false,'license-danger'));
     return;
   }
   if(l.effectiveStatus==='suspended')bar.append(button('استئناف الترخيص',()=>confirm('استئناف هذا الترخيص؟',()=>update('resume')),true));
   else if(l.effectiveStatus==='active')bar.append(button('إيقاف مؤقت',()=>confirm('إيقاف الترخيص مؤقتًا؟ سيتوقف الوصول عند التأكد من الحالة أو انتهاء الصلاحية المحلية.',()=>update('suspend'))));
   const actionEditor=el('div',undefined,'license-action-editor');actions.append(actionEditor);
   function chooseEditor(op){
     if(busy)return;editing=op;actionEditor.replaceChildren();
     const f=form(actionEditor);
     if(op==='extend'||op==='upgrade'){
       const duration=durationControl(f,op==='upgrade'?'المدة الإضافية للترخيص الكامل':'مدة التمديد',false);
       f.append(button(op==='upgrade'?'تأكيد الترقية':'تأكيد التمديد',()=>{if(!f.reportValidity())return;return confirm('تأكيد العملية: '+durationText(duration.ms())+'؟',()=>update(op,{durationMs:duration.ms()}));},true));
     }else{
       const device=op==='reset-device'?field(f,'الجهاز المطلوب فكه','select','',[['','اختر الجهاز'],...(l.devices||[]).filter(d=>d.releaseAt==null).map((d,i)=>[d.id,'جهاز '+(i+1)+' · آخر اتصال '+date(d.lastSeen)])],{required:true}):null;
       const account=op==='reset-gmail'&&(l.maxAccounts??1)>1?field(f,'الحساب المطلوب استبداله','select','',[['','اختر حسابًا'],...(l.accounts||[]).map(a=>[a.email,a.email])],{required:true}):null;
       const email=op==='reset-gmail'?field(f,'بريد Google الجديد','email','',[],{required:true}):null;
       const allowed=op==='reset-device'?l.policy==='replace-device':l.policy==='replace-account';
       f.append(el('p',op==='reset-device'?'سيُمنع الجهاز القديم بعد انتهاء تصريحه، ويصبح مكانه متاحًا للجهاز البديل.':'لن يعمل الحساب الجديد حتى انتهاء التصاريح الموقعة للحساب القديم.','license-muted'));
       let override=null,reason=null;
       if(!allowed){
         const label=el('label',undefined,'license-check');override=el('input');override.type='checkbox';label.append(override,el('span','أوافق على تجاوز سياسة الارتباط الثابت لهذه الرخصة'));f.append(label);
         reason=field(f,'سبب الاستثناء (إلزامي)','text','',[],{required:true,maxLength:200});
       }
       f.append(button(op==='reset-device'?'تأكيد فك الارتباط':'تأكيد تغيير الحساب',()=>{
         if(!f.reportValidity()||(override&&!override.checked)){tell('يلزم تأكيد الاستثناء وكتابة سببه.',true);return;}
         const data=op==='reset-device'?{deviceId:device.value}:{email:email.value.trim(),...(account?{accountEmail:account.value}:{})};
         if(override){data.overrideFixed=true;data.reason=reason.value.trim();if(!data.reason){tell('اكتب سبب الاستثناء.',true);return;}}
         return confirm('تأكيد هذا التغيير؟ لن يُحذف أي سجل للعميل.',()=>update(op,data));
       },true));
     }
     actionEditor.append(button('إلغاء',()=>{editing=null;actionEditor.replaceChildren();}));
   }
   if(l.permanent!==true)bar.append(button('تمديد الصلاحية',()=>chooseEditor('extend')));
   if(l.tier==='trial')bar.append(button('ترقية إلى كامل',()=>chooseEditor('upgrade')));
   if(!(l.tier==='trial'&&l.autoTrialGeneration)&&(l.devices||[]).some(d=>d.releaseAt==null))bar.append(button('استبدال جهاز',()=>chooseEditor('reset-device')));
   if(!(l.tier==='trial'&&l.autoTrialGeneration)&&((l.maxAccounts??1)===1||(l.accounts||[]).length))bar.append(button('استبدال حساب',()=>chooseEditor('reset-gmail')));
   const danger=disclosure(detailWrap,'إجراءات نهائية','الإلغاء النهائي لا يمكن التراجع عنه.');
   danger.append(button('إلغاء الترخيص نهائيًا',()=>confirm('هل أنت متأكد من إلغاء الترخيص نهائيًا؟ لا يمكن استئنافه بعد ذلك.',()=>confirm('تأكيد نهائي للإلغاء؟',()=>update('revoke'))),false,'license-danger'));
 }
 // New license: essential fields first; advanced fields are visible on demand.
 const issue=views.issue;
 const issueTitle=block(issue,'ترخيص جديد','اختر طريقة التفعيل ثم حدد نوع ومدّة الترخيص.');
 const issueForm=form(issueTitle);
 const method=field(issueForm,'طريقة التفعيل','select','gmail',[['gmail','حساب Google — بدون كود'],['code','كود تفعيل']]);
 const methodHelp=el('p','','license-muted');issueForm.append(methodHelp);
 const email=field(issueForm,'بريد Google للعميل','email','',[],{autocomplete:'off'});
 const tier=field(issueForm,'نوع الترخيص','select','trial',[['trial','تجريبي'],['full','كامل']]);
 const basics=el('div',undefined,'license-two');issueForm.append(basics);
 const accounts=field(basics,'عدد الحسابات','number','1',[],{min:1,max:50,step:1,required:true});
 const devices=field(basics,'عدد الأجهزة','number','1',[],{min:1,max:100,step:1,required:true});
 const scopeHelp=el('p','','license-muted');issueForm.append(scopeHelp);
 const duration=durationControl(issueForm,'مدة الترخيص');
 const lifetimeHelp=el('small','دائم بلا انتهاء؛ يظل قابلًا للإلغاء أو الإيقاف، مع صلاحية أوفلاين محدودة.'+(appName==='CashTracker'?' النسخة الحالية من CashTracker قد تعرض تاريخًا بعيدًا حتى تحديثها القادم.':''),'license-muted');issueForm.append(lifetimeHelp);
 const advanced=disclosure(issueForm,'خيارات متقدمة','تُترك الإعدادات الافتراضية آمنة؛ غيّرها فقط عند الحاجة.');
 let selectedPolicy='fixed';
 const policyHelp=el('p','استبدال حساب أو جهاز إجراء مستقل من إدارة الترخيص، بعد الموافقة.','license-policy-help');advanced.append(policyHelp);
 const offlineRow=el('div',undefined,'license-two');advanced.append(offlineRow);
 const offline=field(offlineRow,'العمل دون إنترنت','number','72',[],{min:1,max:720,step:1,required:true});
 const offlineUnit=field(offlineRow,'وحدة العمل دون إنترنت','select','hours',Object.entries(units).map(([v,x])=>[v,x[1]]));
 const offlineHelp=el('p','','license-muted');advanced.append(offlineHelp);
 const activate=field(advanced,'مهلة التفعيل (أيام)','number','7',[],{min:1,max:365,step:1,required:true},'آخر موعد يمكن للعميل التفعيل فيه لأول مرة.');
 const start=field(advanced,'بداية حساب المدة','select','activation',[['activation','من أول تفعيل للعميل'],['issue','من لحظة الإصدار']]);
 const review=el('div',undefined,'license-review');issueForm.append(review);
 const isPermanent=()=>duration.mode.value==='permanent';
 const offlineValue=()=>Number(offline.value)*units[offlineUnit.value][0];
 const effectiveOffline=()=>Math.min(offlineValue(),isPermanent()?30*D:duration.ms());
 const emailValues=()=>email.value.split(/[,،;\s]+/).map(x=>x.trim()).filter(Boolean);
 const options=()=>({method:method.value,email:Number(accounts.value)===1?email.value.trim():'',...(Number(accounts.value)>1?{emails:emailValues()}:{}),policy:selectedPolicy,tier:tier.value,maxAccounts:Number(accounts.value),maxDevices:Number(devices.value),durationMs:duration.ms(),...(isPermanent()?{permanent:true}:{}),offlineMs:effectiveOffline(),activationMs:Number(activate.value)*D,start:start.value});
 function refreshReview(){
   duration.refresh();const forever=isPermanent();lifetimeHelp.hidden=!forever;
   if(forever)tier.value='full';
   tier.disabled=forever;start.disabled=forever;
   offline.max=String(30*D/units[offlineUnit.value][0]);
   offlineHelp.textContent=effectiveOffline()<offlineValue()?'تم تقليص مدة الأوفلاين تلقائيًا إلى '+durationText(effectiveOffline())+' لأنها لا تتجاوز مدة الترخيص.':'بعد '+durationText(effectiveOffline())+' يجب التحقق من الخدمة.';
   const multi=Number(accounts.value)>1,byMail=method.value==='gmail';
   email.required=byMail;email.type=multi?'text':'email';
   methodHelp.textContent=byMail?(multi?'أدخل بريد كل حساب مسموح، مفصولًا بفاصلة. كل حساب يسجل الدخول دون كود.':'العميل يسجل الدخول بهذا البريد، ولا يحتاج أي كود.'):
     multi?'كود واحد لأول '+accounts.value+' حساب؛ يمكنك تقييده بقائمة بريد محددة اختياريًا.':'تستلم كودًا واحدًا ترسله للعميل. يمكن تقييده ببريد محدد اختياريًا.';
   email.parentElement.querySelector('span').textContent=multi?(byMail?'حسابات Google المسموحة (بفواصل)':'الحسابات المسموحة (اختياري، بفواصل)'):(byMail?'بريد Google المرخّص':'البريد المسموح به (اختياري)');
   email.setAttribute('aria-label',email.parentElement.querySelector('span').textContent);
   scopeHelp.textContent=scopeText(Number(accounts.value),Number(devices.value))+' · عدد الأجهزة إجمالي لكل الحسابات، وليس لكل حساب.';
   advanced.querySelector('summary').textContent='خيارات متقدمة';
   review.textContent=(tier.value==='trial'?'تجريبي':'كامل')+' · '+durationText(duration.ms(),forever)+' · '+accounts.value+' حساب · '+devices.value+' جهاز · '+(forever?'دون انتهاء':start.value==='activation'?'يبدأ عند التفعيل':'يبدأ عند الإصدار')+' · '+durationText(effectiveOffline())+' أوفلاين';
 }
 issueForm.addEventListener('input',refreshReview);issueForm.addEventListener('change',refreshReview);refreshReview();
 const modal=el('dialog',undefined,'license-issued-dialog');modal.setAttribute('aria-label','نتيجة إصدار الترخيص');panel.append(modal);
 let copyValue=null,wasCopied=false,codeRecoverable=false;
 function closeIssued(force=false){
   if(copyValue&&!codeRecoverable&&!wasCopied&&!force&&!window.confirm('لم تنسخ الكود بعد. إغلاق النافذة سيخفيه نهائيًا. إغلاق؟'))return;
   copyValue=null;codeRecoverable=false;modal.replaceChildren();if(modal.open&&typeof modal.close==='function')modal.close();else modal.removeAttribute('open');
 }
 modal.addEventListener('cancel',e=>{e.preventDefault();closeIssued();});
 function issued(r,mode='issue'){
   if(!r.license)return;
   modal.replaceChildren();copyValue=typeof r.code==='string'&&r.code?r.code:null;wasCopied=false;codeRecoverable=r.license.codeSaved===true;
   modal.append(el('div','✓','license-issued-check'),el('h3',mode==='reveal'?'كود التفعيل المحفوظ':'تم إصدار الترخيص'));
   if(copyValue){
     modal.append(el('p','كود التفعيل — أرسله للعميل فقط.','license-muted'));
     const input=el('textarea');input.readOnly=true;input.rows=2;input.value=copyValue;input.dir='ltr';input.setAttribute('aria-label','كود التفعيل');input.className='license-code-box';input.addEventListener('focus',()=>input.select());modal.append(input);
     const copyState=el('p',codeRecoverable?'الكود محفوظ مشفرًا في تفاصيل الترخيص ويمكنك إظهاره لاحقًا.':'احفظ الكود الآن؛ لن يُعرض مرة أخرى بعد الإغلاق.','license-code-hint');
     const copyButton=button('نسخ كود التفعيل',async()=>{
       if(!copyValue)return;
       try{await navigator.clipboard.writeText(copyValue);wasCopied=true;copyButton.textContent='✓ تم نسخ الكود';copyState.textContent='تم النسخ. يمكنك إرساله إلى العميل.';}
       catch{input.focus();input.select();copyState.textContent='تعذر النسخ تلقائيًا؛ انسخ الكود المحدد يدويًا.';}
     },true,'license-copy');
     modal.append(copyButton,copyState);
   }else modal.append(el('p','تم ربط الترخيص بالبريد: '+identity(r.license)+' — يسجل العميل الدخول بالحساب دون كود.','license-muted'));
   modal.append(el('p',tierText(r.license)+' · '+durationText(r.license.durationMs,r.license.permanent===true)+' · '+(r.license.maxAccounts??1)+' حساب · '+r.license.maxDevices+' جهاز','license-review'));
   modal.append(button('عرض تفاصيل الترخيص',()=>{if(copyValue&&!codeRecoverable&&!wasCopied&&!window.confirm('هل حفظت الكود؟ لن يظهر مرة أخرى.'))return;closeIssued(true);showLicense(r.license);}),button('إغلاق',()=>closeIssued()));
   if(typeof modal.showModal==='function')modal.showModal();else modal.setAttribute('open','');
 }
 issueForm.append(button('إصدار الترخيص',()=>{
   if(!issueForm.checkValidity()){advanced.open=true;issueForm.reportValidity();return;}
   const opts=options();
   if(opts.maxAccounts>1&&(opts.method==='gmail'||opts.emails.length>0)&&(opts.emails.length!==opts.maxAccounts||new Set(opts.emails.map(x=>x.toLowerCase())).size!==opts.maxAccounts||opts.emails.some(x=>!/^\S+@[^\s@]+\.[^\s@]+$/.test(x)))){tell('أدخل '+opts.maxAccounts+' بريدًا مختلفًا وصحيحًا أو اتركه فارغًا للكود غير المقيد.',true);return;}
   if(!opts.permanent&&opts.offlineMs>opts.durationMs){advanced.open=true;tell('مدة العمل دون إنترنت يجب ألا تتجاوز مدة الترخيص.',true);return;}
   if(!window.confirm('إصدار الترخيص بهذه الإعدادات؟'))return;
   return call('issue',opts,issued);
 },true,'license-issue-submit'));
 // Owner-only administrative functions are preserved, but no longer mixed with everyday issuance.
 const settings=views.settings;
 const trialBlock=block(settings,'التجربة المجانية التلقائية',appName+' · حساب Google وجهاز واحد، مرة واحدة. لا تؤثر على التراخيص اليدوية أو الكاملة.');
 const trialForm=form(trialBlock);
 let currentTrial=null;
 const trialEnabled=field(trialForm,'التجربة المجانية','select','off',[['off','إيقاف'],['on','تشغيل']]);
 const trialDuration=durationControl(trialForm,'مدة التجربة المجانية',false);
 trialDuration.load(7*D);
 const trialStop=field(trialForm,'عند الإيقاف','select','new-only',[['new-only','إيقاف التجارب الجديدة فقط'],['all','إلغاء التجارب التلقائية الحالية والجديدة']]);
 const trialHelp=el('p','اقرأ الإعدادات الحالية أولًا قبل الحفظ.','license-muted');
 function renderTrial(t){
   currentTrial=t;trialEnabled.value=t.enabled?'on':'off';trialDuration.load(t.durationMs);
   trialStop.value='new-only';trialHelp.textContent=t.enabled?'التجربة التلقائية مفعلة: '+durationText(t.durationMs):'التجربة التلقائية متوقفة.';
 }
 function trialRefresh(){
   trialStop.parentElement.hidden=trialEnabled.value==='on';
   trialStop.disabled=trialEnabled.value==='on';
 }
 trialEnabled.addEventListener('change',trialRefresh);trialRefresh();
 const loadTrial=()=>call('trial-policy-read',{},r=>{if(r.autoTrial){renderTrial(r.autoTrial);trialRefresh();}});
 trialForm.append(button('قراءة إعدادات التجربة',loadTrial),button('حفظ إعدادات التجربة',()=>{
   if(!currentTrial){tell('اقرأ إعدادات التجربة الحالية أولًا.',true);return;}
   const enabled=trialEnabled.value==='on',durationMs=trialDuration.ms(),stopMode=trialStop.value;
   if(!trialForm.reportValidity()||!Number.isSafeInteger(durationMs)||durationMs<M||durationMs>365*D){tell('مدة التجربة من دقيقة حتى 365 يومًا.',true);return;}
   const payload={enabled,durationMs,...(!enabled?{stopMode}: {})};
   if(!enabled&&stopMode==='all'){if(!window.confirm('إلغاء جميع التجارب المجانية التلقائية الحالية؟ لن تتأثر التراخيص اليدوية أو الكاملة.')||!window.confirm('تأكيد نهائي: لن تعود هذه التجارب للعمل عند إعادة تشغيل التجربة المجانية.'))return;return call('trial-policy',{...payload,confirm:true},r=>{renderTrial(r.autoTrial);trialRefresh();});}
   if(!window.confirm(enabled?'تشغيل التجربة المجانية للحسابات الجديدة؟':'منع التجارب الجديدة وترك الحالية تكمل مدتها؟'))return;
   return call('trial-policy',payload,r=>{renderTrial(r.autoTrial);trialRefresh();});
 },true),trialHelp);

 const ready=block(settings,'حالة الخدمة');const readyOutput=el('div',undefined,'license-result');ready.append(button('فحص جاهزية الخدمة',()=>call('readiness',{},r=>{
   readyOutput.replaceChildren();
   for(const [label,value] of [['التخزين',r.storage===true],['التوقيع',r.signing],['محرك التحقق',r.attestationRuntime],['ربط Google',r.attestationConfigured],['التحقق',r.attestationEnabled],['فحص الحالة',r.statusEnabled],['محدد الطلبات',r.rateLimitBinding],['خزينة الأكواد المشفرة',r.codeVaultConfigured]])readyOutput.append(el('p',label+': '+(value?'جاهز ✓':'غير جاهز')));
   readyOutput.append(el('p','الخدمة: '+(r.enabled?'مفعلة':r.ownerTestEnabled?'اختبار الإدارة فقط':'متوقفة')));
 })),readyOutput);
 const policyBlock=disclosure(settings,'سياسة الإصدار','تغيير أقل إصدار يؤثر على كل الأجهزة؛ لا تغيّره دون قصد.');
 const pf=form(policyBlock);const minimum=field(pf,'أقل رقم بناء مسموح','number','10',[],{min:1,max:2100000000,step:1,required:true});
 const policyResult=el('p','','license-muted');pf.append(button('قراءة السياسة الحالية',()=>call('policy-read',{},r=>{minimum.value=r.minimumVersion??'';policyResult.textContent=r.minimumVersion==null?'لا توجد سياسة محددة.':'أقل إصدار مسموح: '+r.minimumVersion;})),button('حفظ السياسة',()=>{if(!pf.reportValidity()||!window.confirm('تغيير أقل إصدار مسموح؟'))return;return call('policy',{minimumVersion:Number(minimum.value)},r=>{policyResult.textContent='أقل إصدار مسموح: '+r.minimumVersion;});},true),policyResult);
 const templateBlock=disclosure(settings,'قوالب إعدادات الترخيص','احفظ الإعدادات المختارة في نموذج الإصدار أو حمّل قالبًا محفوظًا.');
 const tf=form(templateBlock),templateName=field(tf,'اسم القالب','text','',[],{maxLength:80});
 const templateId=field(tf,'معرف قالب موجود (اختياري)','text','');
 const templateResult=el('div',undefined,'license-result');
 function readTemplate(id){return call('template-read',{id},r=>{
   const t=r.template;if(!t)return;templateId.value=r.id||t.id;templateName.value=t.name;
   method.value=t.method;selectedPolicy=t.policy||'fixed';tier.value=t.tier;devices.value=t.maxDevices;accounts.value=t.maxAccounts??1;email.value='';duration.load(t.durationMs,t.permanent===true);for(const [v,[scale]] of Object.entries(units))if(t.offlineMs%scale===0){offlineUnit.value=v;offline.value=String(t.offlineMs/scale);break;}activate.value=t.activationMs/D;start.value=t.start;refreshReview();
   for(const [name,node] of Object.entries(views)){node.hidden=name!=='issue';tabButtons[name].classList.toggle('active',name==='issue');tabButtons[name].setAttribute('aria-pressed',String(name==='issue'));}view='issue';
 });}
 tf.append(button('حفظ إعدادات الإصدار كقالب',()=>{if(!templateName.value.trim()){tell('اكتب اسم القالب.',true);return;}if((!isPermanent()&&(!Number.isSafeInteger(duration.ms())||duration.ms()<M||duration.ms()>MAX))||!offline.checkValidity()||!Number.isSafeInteger(effectiveOffline())||effectiveOffline()<M){tell('راجع إعدادات المدة أولًا.',true);return;}if(!window.confirm('حفظ القالب بهذه الإعدادات؟'))return;return call('template-save',{...(templateId.value.trim()?{id:templateId.value.trim()}:{}),name:templateName.value,options:options()},r=>{templateResult.replaceChildren(el('p','تم حفظ القالب.'));});}),button('تحميل قالب بالمعرف',()=>{if(!templateId.value.trim()){tell('اختر قالبًا أو أدخل المعرف.',true);return;}return readTemplate(templateId.value.trim());}),templateResult);
 const logs=block(settings,'السجلات والقوالب');const logBar=el('div',undefined,'license-actions'),logOutput=el('div',undefined,'license-result');
 let logMore;
 function showLogs(op,rows,append=false){if(!append)logOutput.replaceChildren();if(!rows.length&&!append)logOutput.append(el('p','لا توجد نتائج.','license-empty'));for(const r of rows){
   const item=el('article',undefined,'license-log-row');
   if(op==='templates')item.append(el('strong',r.name),el('small',(r.method==='gmail'?'Google':'كود')+' · '+tierText(r)),button('تحميل',()=>readTemplate(r.id)));
   else item.append(el('strong',r.action||r.code||'حدث'),el('small',date(r.at)),el('small',r.licenseId||r.code||''));
   logOutput.append(item);
 }}
 function loadLogs(op,cursor=null,append=false){return call(op,{cursor},r=>{logKind=op;logNext=r.next||null;showLogs(op,r.rows||[],append);});}
 for(const [label,op] of [['القوالب','templates'],['سجل التفعيل والإدارة','history'],['أحداث الأمان','security']])logBar.append(button(label,()=>loadLogs(op)));
 logMore=button('تحميل المزيد',()=>loadLogs(logKind,logNext,true));logMore.hidden=true;logs.append(logBar,logOutput,logMore);
 setView('list');renderList();queueMicrotask(()=>{if(panel.isConnected)loadList();});
 return panel;
}
