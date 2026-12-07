import {fuelFields} from './altabloh-management.mjs';
const statusLabels={queued:'الإشعار في قائمة الانتظار.',sending:'يجري إرسال الإشعار.',accepted_by_fcm:'قبلت خدمة FCM الإشعار. لا يؤكد ذلك وصوله لكل جهاز.',failed_by_fcm:'رفضت FCM طلب الإشعار.',partially_accepted:'قبلت FCM بعض المسارات فقط.',unknown_or_failed:'نتيجة الإرسال غير مؤكدة؛ لم يُعَد الإرسال تلقائيًا.',cancelled:'أُلغي إرسال الإشعار.',unconfirmed:'الإشعار غير مؤكد.',no_eligible_recipients:'لم يظهر جمهور مؤهل للإشعار.',stale_fuel_prices:'تجاوزته تسعيرة أحدث.'};
const errors={'edit-conflict':'فيه تعديل أحدث. حمّل آخر إعدادات قبل ما تحفظ.','notifications-disabled':'الإشعارات غير مفعّلة لتطبيق ع التابلوه في AppCore؛ لم تُنشر الأسعار.','invalid-prices':'ادخل سعر كل نوع من ٠٫٠١ إلى ١٠٠٠ جنيه، بخانتين عشريتين كحد أقصى.','notice-not-queued':'الإشعار مش في قائمة الانتظار.','not-confirmed':'الحفظ متاح من لوحة الإنتاج وبعد التأكيد فقط.'};
const features=[['assistant','مساعد الصيانة الذكي',[['hidden','مخفي'],['off','موقوف'],['beta','تجريبي'],['final','نهائي']]],['drive','Drive Mode',[['hidden','مخفي'],['off','موقوف'],['on','يعمل']]],['autohome','AutoHome',[['hidden','مخفي'],['off','موقوف'],['on','يعمل']]]];
export function managementPanel({el,card,api,confirm,canWrite}){
 const root=el('section'),prices=card('تحديث أسعار المحروقات في مصر','انشر الأسعار الخمسة مرة واحدة. يستخدم التطبيق السعر الأحدث للتفويلات الجديدة، ولا يغيّر العمليات المسجلة سابقًا.'),controls=card('إدارة ميزات ع التابلوه','الإيقاف يُبقي اسم الميزة ظاهرًا مع منع فتحها. الإخفاء يزيلها من القوائم ويمنع فتحها من رابط مباشر.');
 const head=el('p'),tariff=el('p'),receipt=el('p'),status=el('p');status.setAttribute('role','status');receipt.setAttribute('role','status');
 const inputs=new Map(),selects=new Map(),pform=el('form',undefined,'form'),cform=el('form',undefined,'form');
 for(const [key,name,unit] of fuelFields){
  const row=el('label',undefined,'service-row'),input=el('input');input.type='number';input.min='0.01';input.max='1000';input.step='0.01';input.required=true;input.inputMode='decimal';input.name=key;
  row.append(el('span',name+' · '+unit),input);pform.append(row);inputs.set(key,input);
 }
 for(const [key,name,list] of features){
  const row=el('label',undefined,'service-row'),input=el('select');input.name=key;
  for(const [value,text] of list){const option=el('option',text);option.value=value;input.append(option)}
  row.append(el('span',name),input);cform.append(row);selects.set(key,input);
 }
 const button=(text,type='button')=>{const b=el('button',text);b.type=type;return b};
 const publish=button('نشر الأسعار وإرسال إشعار','submit'),save=button('حفظ أوضاع الميزات','submit'),reload=button('إعادة تحميل الحالة'),retry=button('إرسال الإشعار المعلّق');
 pform.append(publish);cform.append(save);prices.append(tariff,pform,receipt,retry);
 controls.append(cform);root.append(head,reload,status,prices,controls);
 let state=null,notice=null,busy=false;
 const policy=()=>{for(const field of [...inputs.values(),...selects.values(),publish,save])field.disabled=busy||!canWrite||!state;reload.disabled=busy;retry.hidden=notice?.status!=='queued';retry.disabled=busy||!canWrite};
 function paint(data){
  state=data.management;notice=data.notice;
  head.textContent=canWrite?'مراجعة إعدادات الإدارة: '+state.revision:'عرض فقط. النشر متاح من لوحة الإنتاج.';
  for(const [k,f] of inputs)f.value=state.fuel?.prices[k]??'';
  for(const [k,f] of selects)f.value=state.features[k];
  tariff.textContent=state.fuel?'آخر تسعيرة منشورة: '+new Intl.DateTimeFormat('ar-EG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Cairo'}).format(state.fuel.publishedAt):'لم تُنشر تسعيرة من هذه اللوحة بعد.';
  receipt.textContent=notice?statusLabels[notice.status]||'حالة الإشعار غير متاحة.':'';
 }
 async function work(operation){if(busy)return;busy=true;policy();status.textContent='جارٍ التعامل مع الطلب…';try{await operation()}catch(e){status.textContent=errors[e?.message]||'تعذّر إكمال الطلب. راجع الاتصال والصلاحية وأعد تحميل الحالة.'}finally{busy=false;policy()}}
 reload.onclick=()=>work(async()=>{paint(await api('read'));status.textContent='';});
 cform.onsubmit=e=>{e.preventDefault();if(!state||busy||!canWrite||!confirm('تأكيد تغيير أوضاع ميزات ع التابلوه؟'))return;void work(async()=>{
  const result=await api('features',{confirm:true,expectedRevision:state.revision,features:Object.fromEntries([...selects].map(([k,v])=>[k,v.value]))});
  paint(await api('read'));status.textContent=result.status==='unchanged'?'لم تتغير أوضاع الميزات.':'تم حفظ أوضاع الميزات.';
 })};
 pform.onsubmit=e=>{e.preventDefault();if(!state||busy||!canWrite||!pform.reportValidity()||!confirm('نشر الأسعار الخمسة للتفويلات الجديدة وطلب إشعار للمستخدمين المؤهلين؟'))return;void work(async()=>{
  const result=await api('publishFuel',{confirm:true,expectedRevision:state.revision,prices:Object.fromEntries([...inputs].map(([k,v])=>[k,v.valueAsNumber]))});
  status.textContent=result.status==='unchanged'?'الأسعار مطابقة لآخر تسعيرة؛ لم يُرسل إشعار جديد.':result.notice==='requested'?'نُشرت الأسعار وطُلب إرسال الإشعار.':'نُشرت الأسعار، لكن لم يتأكد طلب الإرسال.';
  try{paint(await api('read'))}catch{state=null;status.textContent+=' أعد تحميل الحالة قبل أي تعديل.'}
 })};
 retry.onclick=()=>{if(!confirm('طلب إرسال نفس الإشعار المعلّق؟ لا يُنشأ إشعار جديد.'))return;void work(async()=>{
  const result=await api('dispatchPending',{confirm:true});status.textContent=result.status==='requested'?'طُلب إرسال الإشعار المعلّق.':'لم يتأكد طلب الإرسال.';
  try{paint(await api('read'))}catch{state=null}
 })};
 policy();reload.onclick();return root;
}
