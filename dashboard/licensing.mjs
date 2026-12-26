import {LICENSE_API} from './licensing-config.mjs';
const D=86400000,H=3600000;
export function licensingPanel({el,card,action,connected,request}){
 const panel=card('التراخيص','إدارة تراخيص CashTracker وإصدار التصاريح التجريبية والكاملة.');
 if(!connected){panel.append(el('p','سجل الدخول بحساب الإدارة أولًا.'));return panel;}
 if(!LICENSE_API){panel.append(el('p','منظومة التراخيص غير منشورة بعد. سيُتاح الإصدار بعد تهيئة خدمة التحقق والتوقيع والتخزين.'));return panel;}
 const form=el('form'),status=el('p'),output=el('div'),result=el('pre');
 status.setAttribute('role','status');result.style.whiteSpace='pre-wrap';result.style.overflowWrap='anywhere';
 function field(label,type,defaultValue,options=[]){
   const wrapper=el('label',label),input=el(type==='select'?'select':'input');
   input.setAttribute('aria-label',label);
   if(type==='select'){for(const [v,l] of options){const o=el('option',l);o.value=v;input.append(o);}}
   else input.type=type;
   input.value=defaultValue;wrapper.append(input);form.append(wrapper);return input;
 }
 const method=field('طريقة التفعيل','select','code',[['code','كود تفعيل'],['gmail','حساب Google']]);
 const email=field('الجيميل المحدد مسبقًا (اختياري للكود)','email','');
 const policy=field('سياسة الارتباط','select','fixed',[['fixed','الجهاز والحساب ثابتان'],['replace-device','يمكن استبدال جهاز بموافقة الإدارة'],['replace-account','يمكن تغيير الحساب بموافقة الإدارة']]);
 const tier=field('نوع الترخيص','select','trial',[['trial','تجريبي'],['full','كامل']]);
 const devices=field('عدد الأجهزة','number','1'),duration=field('مدة الترخيص بالأيام','number','30'),offline=field('أقصى مدة أوفلاين بالساعات','number','72'),activate=field('مهلة التفعيل بالأيام','number','7');
 const start=field('بداية الصلاحية','select','activation',[['activation','أول تفعيل'],['issue','تاريخ الإصدار']]);
 const licenseId=field('معرف الترخيص للإدارة','text','');
 const deviceId=field('معرف الجهاز لإعادة الربط','text','');
 const newEmail=field('الحساب الجديد لإعادة الربط','email','');
 const extend=field('مدة التمديد أو الترقية بالأيام','number','30');
 const minimum=field('أقل رقم بناء مسموح','number','10');
 const resetReason=field('سبب تجاوز الارتباط الثابت (عند الضرورة)','text','');
 const templateName=field('اسم القالب','text','');
 const templateId=field('معرف القالب','text','');
 const cursor=field('مؤشر الصفحة التالية (اختياري)','text','');
 const controls=el('div'),buttons=[];
 const call=async (op,d)=>{
   buttons.forEach(b=>b.disabled=true);status.textContent='جارٍ التحقق…';result.textContent='';
   try{
     const r=await request(op,d);
     if(!panel.isConnected)return;
     if(r.license?.id)licenseId.value=r.license.id;
     if(r.next!==undefined)cursor.value=r.next||'';
     if(r.template){templateId.value=r.id||r.template.id;templateName.value=r.template.name;method.value=r.template.method;policy.value=r.template.policy;tier.value=r.template.tier;devices.value=r.template.maxDevices;duration.value=r.template.durationMs/D;offline.value=r.template.offlineMs/H;activate.value=r.template.activationMs/D;start.value=r.template.start;}
     // Codes are displayed only in this session and never persisted.
     result.textContent=JSON.stringify(r,null,2);status.textContent='تم تأكيد العملية.';
   }catch(e){if(panel.isConnected)status.textContent='لم تتم العملية: '+String(e.message||e);}
   finally{buttons.forEach(b=>b.disabled=false);}
 };
 const btn=(label,op,build,confirm=false)=>{
   const b=action(label,()=>{if(confirm&&!window.confirm(label+'؟'))return;return call(op,build());});
   b.type='button';buttons.push(b);controls.append(b);
 };
 const id=()=>({licenseId:licenseId.value.trim()});
 const options=()=>({method:method.value,email:email.value,policy:policy.value,tier:tier.value,maxDevices:Number(devices.value),durationMs:Number(duration.value)*D,offlineMs:Number(offline.value)*H,activationMs:Number(activate.value)*D,start:start.value});
 btn('إصدار ترخيص','issue',options,true);
 btn('قراءة الترخيص','read',id);
 btn('تعليق','suspend',id,true);btn('استئناف','resume',id,true);btn('إلغاء نهائي','revoke',id,true);
 btn('تمديد','extend',()=>({...id(),durationMs:Number(extend.value)*D}),true);
 btn('ترقية إلى كامل','upgrade',()=>({...id(),durationMs:Number(extend.value)*D}),true);
 btn('فك ارتباط الجهاز','reset-device',()=>({...id(),deviceId:deviceId.value.trim(),overrideFixed:!!resetReason.value.trim(),reason:resetReason.value.trim()}),true);
 btn('تغيير الحساب','reset-gmail',()=>({...id(),email:newEmail.value,overrideFixed:!!resetReason.value.trim(),reason:resetReason.value.trim()}),true);
 btn('تحديد أقل إصدار','policy',()=>({minimumVersion:Number(minimum.value)}),true);
 btn('حفظ قالب','template-save',()=>({...(templateId.value.trim()?{id:templateId.value.trim()}:{}),name:templateName.value,options:options()}),true);
 btn('تحميل قالب','template-read',()=>({id:templateId.value.trim()}));
 btn('قائمة القوالب','templates',()=>({cursor:cursor.value.trim()||null}));
 btn('سجل التفعيل والإدارة','history',()=>({cursor:cursor.value.trim()||null}));
 btn('أحداث الأمان','security',()=>({cursor:cursor.value.trim()||null}));
 form.addEventListener('submit',e=>e.preventDefault());
 output.append(status,result);panel.append(form,controls,output);return panel;
}
