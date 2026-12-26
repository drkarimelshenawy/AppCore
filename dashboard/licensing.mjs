import {LICENSE_API} from './licensing-config.mjs';
const D=86400000,H=3600000;
const states={active:'نشط',suspended:'معلق',revoked:'ملغى نهائيًا',expired:'منتهي',activation_expired:'انتهت مهلة التفعيل'};
const labels={account_mismatch:'الحساب غير مطابق',device_limit:'تم استنفاد الأجهزة المسموحة',device_reset_pending:'بانتظار انتهاء تصريح الجهاز القديم',account_drain_pending:'بانتظار انتهاء التصاريح السابقة',fixed_binding_override_required:'يلزم سبب وموافقة صريحة لتجاوز الارتباط الثابت',licensing_disabled:'خدمة التراخيص متوقفة',storage_unavailable:'تعذر الاتصال بقاعدة البيانات',gateway_unavailable:'تعذر التحقق من هوية خدمة التخزين',invalid_options:'راجع المدد وعدد الأجهزة وطريقة التفعيل',invalid_email:'البريد الإلكتروني غير صحيح',gmail_license_exists:'يوجد ترخيص مرتبط بهذا الحساب',not_found:'العنصر غير موجود',invalid_id:'حدد ترخيصًا أو قالبًا صالحًا',signing_unavailable:'خدمة التوقيع غير جاهزة',signing_key_mismatch:'مفاتيح التوقيع غير متطابقة',gateway_unconfigured:'حساب التخزين المخصص غير جاهز',policy_unconfigured:'حدد أقل إصدار مسموح أولًا'};
const date=n=>n===null||n===undefined?'—':new Date(n).toLocaleString('ar-EG');
export function licensingPanel({el,card,action,connected,request,endpointConfigured=Boolean(LICENSE_API)}){
 const panel=card('التراخيص','إدارة تراخيص CashTracker التجريبية والكاملة.');
 if(!connected){panel.append(el('p','سجل الدخول بحساب الإدارة أولًا.'));return panel;}
 if(!endpointConfigured){panel.append(el('p','منظومة التراخيص غير منشورة بعد. سيُتاح الإصدار بعد تهيئة خدمة التحقق والتوقيع والتخزين.'));return panel;}
 const status=el('p'),output=el('div'),secret=el('div'),buttons=[],forms=[];
 status.setAttribute('role','status');
 function section(title){const s=el('section',undefined,'license-section');s.append(el('h3',title));panel.append(s);return s;}
 function form(s){const f=el('form',undefined,'license-fields');f.addEventListener('submit',e=>e.preventDefault());s.append(f);forms.push(f);return f;}
 function field(f,label,type,value,options=[],bounds={}){
   const wrapper=el('label',label),input=el(type==='select'?'select':'input');input.setAttribute('aria-label',label);
   if(type==='select'){for(const [v,l] of options){const o=el('option',l);o.value=v;input.append(o);}}
   else input.type=type;
   Object.assign(input,bounds);input.value=value;wrapper.append(input);f.append(wrapper);return input;
 }
 const issuer=section('إصدار ترخيص'),f=form(issuer);
 const method=field(f,'طريقة التفعيل','select','code',[['code','كود تفعيل'],['gmail','حساب Google']]);
 const email=field(f,'حساب Google (اختياري للكود)','email','');
 const policy=field(f,'سياسة الارتباط','select','fixed',[['fixed','الجهاز والحساب ثابتان'],['replace-device','استبدال جهاز بموافقة الإدارة'],['replace-account','تغيير الحساب بموافقة الإدارة']]);
 const tier=field(f,'نوع الترخيص','select','trial',[['trial','تجريبي'],['full','كامل']]);
 const devices=field(f,'عدد الأجهزة','number','1',[],{min:1,max:100,step:1,required:true});
 const duration=field(f,'مدة الترخيص بالأيام','number','30',[],{min:1,max:3650,step:1,required:true});
 const offline=field(f,'أقصى مدة أوفلاين بالساعات','number','72',[],{min:1,max:720,step:1,required:true});
 const activate=field(f,'مهلة التفعيل بالأيام','number','7',[],{min:1,max:365,step:1,required:true});
 const start=field(f,'بداية الصلاحية','select','activation',[['activation','أول تفعيل'],['issue','تاريخ الإصدار']]);
 method.onchange=()=>{email.required=method.value==='gmail';};method.onchange();
 const options=()=>({method:method.value,email:email.value.trim(),policy:policy.value,tier:tier.value,maxDevices:Number(devices.value),durationMs:Number(duration.value)*D,offlineMs:Number(offline.value)*H,activationMs:Number(activate.value)*D,start:start.value});
 const manage=section('إدارة التراخيص'),mf=form(manage);
 const licenseId=field(mf,'معرف الترخيص','text','');
 const deviceId=field(mf,'الجهاز المطلوب فك ارتباطه','select','',[['','اختر جهازًا من الترخيص']]);
 const newEmail=field(mf,'الحساب الجديد','email','');
 const extend=field(mf,'مدة التمديد أو الترقية بالأيام','number','30',[],{min:1,max:3650,step:1});
 const resetReason=field(mf,'سبب تجاوز الارتباط الثابت (عند الضرورة)','text','',[],{maxLength:200});
 const settings=section('سياسة الإصدار والقوالب'),sf=form(settings);
 const minimum=field(sf,'أقل رقم بناء مسموح','number','10',[],{min:1,max:2100000000,step:1});
 const templateName=field(sf,'اسم القالب','text','',[],{maxLength:80});
 const templateId=field(sf,'معرف القالب','text','');
 const logs=section('التراخيص والسجلات');
 const result=section('النتائج');result.append(status,secret,output);
 const id=()=>({licenseId:licenseId.value.trim()});
 let busy=false,listedOp=null,next=null;
 function showLicense(l){
   licenseId.value=l.id;deviceId.replaceChildren();
   const none=el('option','اختر جهازًا');none.value='';deviceId.append(none);
   for(const d of l.devices||[]){const option=el('option',d.id.slice(0,12)+'… | '+date(d.leaseUntil));option.value=d.id;deviceId.append(option);}
   const dl=el('dl');
   for(const [label,value] of [['الحالة',states[l.effectiveStatus]||l.effectiveStatus],['المعرف',l.id],['طريقة التفعيل',l.method==='gmail'?'Google':'كود'],['الحساب',l.email||l.targetEmail||'لم يرتبط'],['الأجهزة',(l.devices||[]).length+' / '+l.maxDevices],['تاريخ الإصدار',date(l.issuedAt)],['آخر موعد للتفعيل',date(l.activateBy)],['انتهاء الترخيص',date(l.expiresAt)],['مدة أوفلاين',l.offlineMs/H+' ساعة'],['انتظار تغيير الحساب',date(l.accountChangeAt)]]){
     dl.append(el('dt',label),el('dd',value));
   }output.append(dl);
 }
 function showRows(op,rows){
   if(!rows.length){output.append(el('p','لا توجد نتائج.'));return;}
   const list=el('div',undefined,'license-list');
   for(const r of rows){
     const item=el('div',undefined,'license-result-row');
     if(op==='licenses'){
       item.append(el('strong',r.email||r.targetEmail||r.id),el('span',(states[r.effectiveStatus]||r.effectiveStatus)+' · '+date(r.expiresAt)),action('إدارة',()=>call('read',{licenseId:r.id})));
     }else if(op==='templates')item.append(el('strong',r.name),el('span',r.method+' · '+r.tier),action('تحميل',()=>call('template-read',{id:r.id})));
     else item.append(el('strong',r.action||r.code||'حدث'),el('span',date(r.at)),el('span',r.licenseId||r.code||''));
     list.append(item);
   }output.append(list);
 }
 async function call(op,d){
   if(busy||!panel.isConnected)return;
   busy=true;buttons.forEach(b=>b.disabled=true);status.textContent='جارٍ التحقق…';output.replaceChildren();
   // An issued code is intentionally only held in the current panel session.
   secret.replaceChildren();
   try{
     const r=await request(op,d);if(!panel.isConnected)return;
     if(r.license)showLicense(r.license);
     if(r.code){const code=el('code',r.code);const copy=action('نسخ الكود',async()=>{try{await navigator.clipboard.writeText(r.code);status.textContent='تم نسخ الكود.';}catch{status.textContent='تعذر النسخ؛ انسخ الكود يدويًا.';}});secret.append(el('p','احفظ كود التفعيل الآن؛ لن يظهر مرة أخرى.'),code,copy);}
     if(r.storage===true){output.append(el('p','التخزين: متصل · التوقيع: '+(r.signing?'جاهز':'غير جاهز')+' · محرك التحقق: '+(r.attestationRuntime?'متصل':'غير متصل')+' · ربط Google: '+(r.attestationConfigured?'مهيأ':'غير مهيأ')+' · التحقق: '+(r.attestationEnabled?'مفعل':'متوقف')+' · فحص الحالة: '+(r.statusEnabled?'مفعل':'متوقف')+' · محدد الطلبات: '+(r.rateLimitBinding?'موجود':'غير موجود')+' · الخدمة: '+(r.enabled?'مفعلة':r.ownerTestEnabled?'اختبار الإدارة فقط':'متوقفة')));}
     if(r.minimumVersion!==undefined){minimum.value=r.minimumVersion??'';output.append(el('p',r.minimumVersion===null?'لم يتم تحديد سياسة الإصدار.':'أقل إصدار مسموح: '+r.minimumVersion));}
     if(r.template){const t=r.template;templateId.value=r.id||t.id;templateName.value=t.name;method.value=t.method;policy.value=t.policy;tier.value=t.tier;devices.value=t.maxDevices;duration.value=t.durationMs/D;offline.value=t.offlineMs/H;activate.value=t.activationMs/D;start.value=t.start;method.onchange();output.append(el('p','تم تحميل القالب: '+t.name));}
     if(Array.isArray(r.rows)){listedOp=op;next=r.next||null;showRows(op,r.rows);}else{listedOp=null;next=null;}
     status.textContent='تم تأكيد العملية.';
   }catch(e){if(panel.isConnected)status.textContent='لم تتم العملية: '+(labels[e.message]||String(e.message||e));}
   finally{busy=false;buttons.forEach(b=>b.disabled=false);nextButton.disabled=!next;}
 }
 function btn(s,label,op,build,confirm=false,validate=null){
   const b=action(label,()=>{if(validate&&!validate.reportValidity())return;if(confirm&&!window.confirm(label+'؟'))return;return call(op,build());});b.type='button';buttons.push(b);s.append(b);return b;
 }
 btn(issuer,'إصدار ترخيص','issue',options,true,f);
 btn(manage,'قراءة الترخيص','read',id);
 btn(manage,'تعليق','suspend',id,true);btn(manage,'استئناف','resume',id,true);btn(manage,'إلغاء نهائي','revoke',id,true);
 btn(manage,'تمديد','extend',()=>({...id(),durationMs:Number(extend.value)*D}),true);
 btn(manage,'ترقية إلى كامل','upgrade',()=>({...id(),durationMs:Number(extend.value)*D}),true);
 btn(manage,'فك ارتباط الجهاز','reset-device',()=>({...id(),deviceId:deviceId.value,overrideFixed:!!resetReason.value.trim(),reason:resetReason.value.trim()}),true);
 btn(manage,'تغيير الحساب','reset-gmail',()=>({...id(),email:newEmail.value.trim(),overrideFixed:!!resetReason.value.trim(),reason:resetReason.value.trim()}),true);
 btn(settings,'فحص جاهزية الخدمة','readiness',()=>({}));
 btn(settings,'قراءة سياسة الإصدار','policy-read',()=>({}));
 btn(settings,'تحديد أقل إصدار','policy',()=>({minimumVersion:Number(minimum.value)}),true);
 btn(settings,'حفظ قالب','template-save',()=>({...(templateId.value.trim()?{id:templateId.value.trim()}:{}),name:templateName.value,options:options()}),true);
 btn(settings,'تحميل قالب','template-read',()=>({id:templateId.value.trim()}));
 for(const [label,op] of [['قائمة التراخيص','licenses'],['قائمة القوالب','templates'],['سجل التفعيل والإدارة','history'],['أحداث الأمان','security']])btn(logs,label,op,()=>({cursor:null}));
 const nextButton=action('الصفحة التالية',()=>{if(next&&listedOp)call(listedOp,{cursor:next});});nextButton.disabled=true;logs.append(nextButton);
 return panel;
}
