"use strict";
const modules={releases:"إدارة الإصدارات",notifications:"الإشعارات",analytics:"الإحصائيات",crashes:"مراقبة الأعطال",remote:"التحكم عن بُعد",alerts:"تنبيهات الإدارة",web:"مراقبة الموقع",content:"إدارة المحتوى",database:"قواعد البيانات العامة"};
const common=["releases","notifications","analytics","crashes","remote","alerts"];
const profiles={exmore:common,"3al-tabloh":[...common,"web","content","database"]};
const nav=document.querySelector("#nav"),main=document.querySelector("#main");
let apps=[],connected=false,active="overview";
function selected(a){return Array.isArray(a.modules)?a.modules.filter(m=>Object.hasOwn(modules,m)):profiles[a.id]||[];}
const simpleEnglish = {
 'اختر مجموعة الأدوات التي تحتاجها.':'Choose the tools you need.','العمليات والخدمات':'Operations and services','البيانات والتقارير':'Data and reports','الأمان والسجلات':'Security and logs','أدوات التطبيقات':'Application tools','تغييرات غير محفوظة.':'Unsaved changes.','لا توجد أجهزة مطابقة للتصفية.':'No devices match the filter.','تابع حالة الخدمات والتطبيقات من مكان واحد.':'Monitor services and applications in one place.',
 'إجراءات التطبيق':'App actions','اختر ما تريد عمله.':'Choose what to do.','تفاصيل المنصات والتكامل':'Platform and integration details','تفاصيل الإدارة':'Administration details','إضافة تطبيق جديد':'Add new app','نوع الإشعار':'Notification type','اختر المستلمين أولًا، ثم أكمل رسالة واحدة.':'Choose recipients, then complete one message.','إشعار اختبار أو جهاز محدد':'Test or selected device','إشعار عام أو لإصدار محدد':'General or specific version','اختيار التطبيق والمستلم':'Choose app and recipients','كتابة الرسالة':'Write message','المعاينة والإرسال':'Review and send','اختيار التطبيق':'Choose app','تعديل الخصائص':'Edit features','المعاينة والنشر':'Review and publish','معاينة التغييرات':'Review changes','معاينة الإعلان':'Preview announcement','كتابة الإعلان':'Write announcement','اختيار القناة':'Choose channel','المظهر والتكاملات':'Appearance and integrations','روابط الخدمات الخارجية':'External service links','كل التثبيتات':'All installations','أجهزتي (المسماة)':'My named devices','جهاز غير مسمى':'Unnamed device','تسمية الجهاز':'Name device','عرض':'View','خيارات الحارس المتقدمة':'Advanced guardian settings','سجل الدورات':'Run history','التنبيهات الوقائية':'Preventive alerts','الأعطال والتحليلات':'Crashes and analytics','تشغيل':'On','إيقاف':'Off',
 'هناك عملية متابعة قائمة. راجع سجل العمليات.':'A monitoring operation is pending. Review the operation history.',
 'الرئيسية':'Home','إضافة تطبيق':'Add app','اسم التطبيق':'App name','معرف التطبيق':'App identifier','تسجيل تطبيق جديد في قاعدة الإدارة.':'Register a new application.',
 'لا توجد تطبيقات مطابقة.':'No matching applications.','المحتوى':'Content','المحتوى الديناميكي':'Dynamic content','تحديث الملخص':'Refresh summary',
 'آخر فحص محفوظ — لا يمثل نسبة التوافر التاريخية.':'Latest saved check, not historical uptime.','لا توجد نتيجة فحص محفوظة بعد.':'No saved check result.',
 'وقت الفحص غير متاح':'Check time unavailable','لم يتم الاختبار':'Not checked','عرض النتائج':'Show results','جاري التحميل...':'Loading…','جارٍ التحميل...':'Loading…',
 'لا توجد قدرات مفعلة':'No enabled capabilities','موضوع إشعارات الاختبار':'Test notification topic','إشعار تثبيت محدد':'Selected installation notification',
 'تحكم عن بُعد للاختبار':'Pilot remote control','تحكم عن بُعد':'Remote control','إصدار Android معتمد':'Verified Android release',
 'تحديث Android اختياري قائم':'Existing optional Android updates','مسار إصدار Web باشتراط التحقق':'Web release requires verification',
 'قدرات التكامل V2':'V2 integration capabilities','إعلانات التطبيقات لا تثبت التنفيذ الفعلي ولا تتيح صلاحيات جديدة.':'Client declarations are advisory and do not grant permissions.',
 'اسم الجهاز':'Device name','اسم الجهاز في أجهزتي':'Name in My devices','حُفظ في أجهزتي':'Saved in My devices','تعذر حفظ الاسم':'Could not save name',
 'لا توجد سجلات في العينة. لا يعني ذلك عدم وجود مستخدمين.':'No records in this sample; this does not mean there are no users.',
 'تثبيت':'Installation','اشتراك Web':'Web subscription','ربط قديم':'Legacy pairing','سجل إدارة':'Admin record','منصة غير متاحة':'Platform unavailable','الإصدار غير متاح':'Version unavailable','وقت الاتصال غير متاح':'Last seen unavailable',
 'تغيرت الإعدادات في جلسة أخرى. أعد تحميلها ثم راجع التغيير قبل الحفظ.':'Settings changed in another session. Reload and review before saving.',
 'يوجد إشعار قيد المعالجة. راجع السجل قبل إرسال طلب جديد.':'A notification is pending. Review history before submitting another.',
 'انتهت جلسة الإدارة. سجل الدخول مجددًا؛ لم نعد إرسال الطلب.':'Admin session ended. Sign in again; the request was not resent.',
 'تعذر الاتصال بالخدمة. قد يكون الطلب محفوظًا؛ راجع حالة العملية قبل إعادة المحاولة.':'Connection failed. The request may be saved; check its status before retrying.',
 'تعذر إكمال العملية. راجع الأدوات المتقدمة للتفاصيل؛ لم نفترض نجاحها.':'Action could not be confirmed. See Advanced tools for details.',
 'راجع المستلم المحدد قبل الإرسال.':'Review the recipient before sending.','لا يوجد مستلم متحقق في هذا المسار.':'No verified recipient is available.',
 'أكمل العنوان والمحتوى والمستلم المحدد.':'Enter a title, message and recipient.','حُفظ الطلب. راجع نتيجة مزود الإشعارات في السجل.':'Request saved. Check provider status in history.',
 'الطلب محفوظ — راجع حالته':'Request saved — check status','فحص نتيجة التشغيل':'Check workflow result','قبله مزود الإشعارات':'Accepted by notification provider',
 'تعذر تأكيد الإرسال':'Delivery unconfirmed','ملغى':'Cancelled','جارٍ الإرسال':'Sending','محفوظ وينتظر التشغيل':'Saved; awaiting execution','جارٍ طلب التشغيل':'Requesting execution',
 'طُلب التشغيل':'Execution requested','تعذر تأكيد بدء التشغيل':'Execution not confirmed','غير متاح':'Unavailable',
 'لا توجد طلبات محفوظة.':'No saved requests.','الإصدار المنشور الحالي يدعم وضع الصيانة والخصائص فقط. رسالة الصيانة والحد الأدنى للإصدار محفوظان في المسودة ولا يصلان إلى التطبيقات بعقد v1.':'The current release supports maintenance and flags; message and minimum version are not delivered by v1.',
 'حمّل المسودة قبل التعديل.':'Load settings before editing.','حمّل المسودة لهذا النطاق.':'Load settings for this scope.','تم تحميل المسودة. راجع القيم قبل الحفظ.':'Settings loaded. Review before saving.',
 'حُفظت المسودة؛ لم تُنشر بعد.':'Draft saved; not published.','تعذرت قراءة سجلات الإصدارات':'Could not read releases','لا يوجد سجل إصدار منشور':'No published release',
 'تعذرت قراءة الإحصائيات لهذا التطبيق.':'Could not read analytics for this app.','لا توجد عينة مؤكدة':'No verified sample','التوزيع متوقف':'Distribution stopped',
 'تمت قراءة سجل التطبيق من البوابة بحساب الإدارة.':'Application record read through the owner gateway.','السجل محفوظ. يلزم إعداد اتصال معتمد لهذا التطبيق.':'Record saved. An approved connection is still required.',

 'مركز القيادة الموحد':'App command center','إدارة التطبيقات والعمليات وصحة الخدمات من مكان واحد.':'Manage apps, operations and service health in one place.',
 'التطبيقات المدارة':'Managed apps','الوحدات المخصصة':'Enabled modules','التطبيقات المتصلة':'Connected apps','حالة النظام':'System status',
 'تطبيقاتي':'My applications','التطبيقات':'Applications','إدارة التطبيقات':'Manage applications','إدارة التطبيق':'Manage app','إضافة تطبيق':'Add application',
 'عرض التطبيقات وهويتها وإعدادات خدماتها.':'View apps, their identity and service settings.','بحث بالاسم أو المعرف...':'Search by name or ID…',
 'حالة الخدمات تُفحص بصورة مستقلة.':'Service status is checked separately.','الربط مسجل':'Connection registered','الربط غير مؤكد':'Connection unconfirmed',
 'إدارة التطبيق والمنصات المدعومة':'Manage the app and supported platforms','كل التطبيقات':'All applications','جميع المنصات':'All platforms',
 'منصات التطبيق':'App platforms','اختر منصة لعرض الوظائف المتحققة؛ الأدوات التقنية في القسم المتقدم.':'Choose a platform to see available capabilities. Technical tools are under Advanced tools.',
 'إدارة الإصدارات':'Manage releases','إعدادات التطبيق':'App settings','المتابعة':'Monitoring','الإعدادات':'Settings','إرسال إشعار':'Send notification',
 'اختر تطبيقًا ومنصة ومستلمًا، ثم راجع النطاق قبل الإرسال.':'Choose an app, platform and recipient, then review before sending.',
 'إشعار اختباري':'Test notification','الإرسال العام غير متاح من هذا المسار. نجاح التشغيل لا يثبت وصول الإشعار.':'This route sends only to test audiences or a selected installation. Check the provider status after submitting.',
 'أجهزة الاختبار فقط':'Test devices only','النطاق: ':'Audience: ','التطبيق':'Application','المنصة':'Platform','المستلم':'Recipient','العنوان':'Title',
 'معاينة النطاق':'Preview audience','تأكيد الإرسال لهذا النطاق':'Confirm sending to this audience','سجل الإشعارات':'Notification history',
 'تحديث السجل':'Refresh history','استئناف الطلب المحفوظ':'Resume saved request','إلغاء الطلب غير المرسل':'Cancel unclaimed request','لا توجد طلبات محفوظة.':'No saved requests.',
 'يعرض حالة الطلب ومزود الإشعارات. لا يمثل إثبات استلام الجهاز.':'Shows request and provider status. Delivery to a device may still be unconfirmed.',
 'سجل الدخول بحساب الإدارة أولًا.':'Sign in with the owner account first.','حالة الخدمات والبيانات المؤكدة مع مصدرها ووقت آخر فحص.':'Verified service and data status, source and time of the last check.',
 'صحة الخدمات':'Service health','الإحصائيات والتشخيص':'Analytics and diagnostics','فتح التحليلات':'Open analytics','عرض الملخص':'Show summary',
 'الإصدارات والمستخدمون':'Releases and active users','أحدث عينة يومية لكل منصة. لا نجمع المستخدمين بين المنصات.':'Latest daily sample per platform. Users are counted separately for each platform.',
 'إجراءات سريعة':'Quick actions','فحص الخدمات':'Check services','التحديثات':'Updates','الإشعارات':'Notifications','التحكم المرئي':'Remote controls',
 'أقل إصدار مدعوم':'Minimum supported release','وضع الصيانة':'Maintenance mode','رسالة الصيانة':'Maintenance message','البيئة':'Environment',
 'اختبار':'Pilot','إنتاج':'Production','تحميل الإعدادات':'Load settings','حفظ المسودة':'Save draft','نشر الإعدادات':'Publish settings',
 'الأجهزة وأجهزتي':'Devices and My devices','قوائم حديثة محدودة. تُحفظ أسماء الأجهزة في حساب الإدارة.':'Recent device samples. Device names are saved in your admin account.',
 'عرض الأجهزة':'Show devices','حفظ الاسم':'Save name','المحتوى':'Content','اختر التطبيق لإدارة إعلان الاختبار أو المحتوى المدعوم.':'Select an app to manage test announcements or supported content.',
 'التحقق بعد الإضافة':'Verify app connection','اختر التطبيق ثم افحص مسار الاتصال المتاح له.':'Select an app and check its available connection.',
 'فحص الاتصال':'Check connection','الأدوات المتقدمة':'Advanced tools','إدارة متقدمة':'Advanced management',
 'الأدوات التقنية القديمة، والصلاحيات نفسها دون تغيير.':'Existing technical tools use the same permissions.',
 'الحارس الذكي':'Service guardian','اختبار الاتصال':'Check connection','عرض النتائج':'Show results'
};
function tr(text){return document.documentElement.lang==='en'&&typeof text==='string'&&Object.hasOwn(simpleEnglish,text)?simpleEnglish[text]:text}
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=tr(text);if(cls)n.className=cls;return n;}
function card(title,detail){const n=el('section',undefined,'card');n.append(el('h2',title),el('p',detail));return n;}
const legacyPages=[
 ['keepalive','حارس استمرارية الخدمات','Smart Active Keep-Alive','workflow'],
 ["overview","الرئيسية","Overview","home"],["apps","التطبيقات","Applications","layers"],["operations","العمليات وسير العمل","Operations","workflow"],["monitor","المراقبة والصحة","Monitoring","pulse"],["analytics","التحليلات والتشخيص","Analytics","chart"],["notifications","الإشعارات والأجهزة","Notifications","bell"],["content","المحتوى والكتالوجات","Content","database"],["logs","السجل والتدقيق","Audit","terminal"],["settings","الإعدادات والتكاملات","Settings","settings"]
];
const pages=[['overview','الرئيسية','Home','home'],['apps','تطبيقاتي','My applications','layers'],['notifications','الإشعارات','Notifications','bell'],['updates','التحديثات','Updates','workflow'],['accounts','الحسابات المسجلة','Registered Accounts','shield'],['followup','المتابعة','Monitoring','pulse'],['settings','الإعدادات','Settings','settings'],['about','عن المنظومة','About','info'],['advanced','الأدوات المتقدمة','Advanced tools','terminal'],...legacyPages.filter(p=>!['overview','apps','notifications','settings'].includes(p[0]))];
const simpleKeys=new Set(['overview','apps','notifications','updates','accounts','followup','settings','about']);
const glyphs={download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',home:'<path d="M3 11 12 3l9 8v10h-6v-7H9v7H3z"/>',layers:'<path d="m12 3 10 6-10 6L2 9zM2 13l10 6 10-6M2 17l10 6 10-6"/>',workflow:'<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M5 17v-5h14v5"/>',pulse:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',chart:'<path d="M4 3v18h17M8 17v-5m5 5V7m5 10V4"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8m-8 11a2 2 0 0 0 4 0"/>',database:'<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 4 18 4 18 0V5M3 12c0 4 18 4 18 0"/>',terminal:'<rect x="2" y="3" width="20" height="18" rx="3"/><path d="m6 8 4 4-4 4m7 0h5"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',shield:'<path d="m12 2 9 4v6c0 5-5 8-9 10-4-2-9-5-9-10V6zM8 12l3 3 5-6"/>',device:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/>',arrow:'<path d="M20 12H4m7-7-7 7 7 7"/>',code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-14-4 16"/>'};
function icon(name){const n=el('span',undefined,'ui-icon');n.setAttribute('aria-hidden','true');n.innerHTML='<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">'+(glyphs[name]||glyphs.layers)+'</svg>';return n}
function badge(label,tone='neutral'){return el('span',label,'status-pill '+tone)}
function action(label,fn,primary=false){const b=el('button',label,primary?'primary':undefined);b.type='button';b.onclick=fn;return b}
function heading(title,detail,english){const n=el('div',undefined,'page-heading'),t=el('div');t.append(el('p','APPCORE / '+english.toUpperCase(),'eyebrow'),el('h1',title),el('p',detail));n.append(t);main.append(n);return n}
function grid(cards,cls='card-grid'){const n=el('div',undefined,cls);n.append(...cards.filter(Boolean));return n}
function metric(label,value,ico,detail){const n=el('section',undefined,'card metric-card'),r=el('div',undefined,'metric-icon');r.append(el('p',label),icon(ico));n.append(r,el('div',String(value),'metric'),el('small',detail));return n}
function sectionHeading(label){const n=el('div',undefined,'section-heading');n.append(el('h2',label));main.append(n);return n}
function rawDetails(value){const d=el('details',undefined,'structured-details');d.append(el('summary','عرض البيانات التقنية (JSON)'),el('pre',JSON.stringify(value,null,2),'console-output'));return d}
function empty(text){return el('div',text,'empty')}
function appAvatar(a){
 const id=a.id==='altabloh'?'3al-tabloh':a.id,n=el('div',undefined,'app-avatar'),i=el('img');
 const fallback=()=>{n.replaceChildren(icon('layers'));n.classList.add('logo-unavailable');n.title='لم يتوفر شعار موثق لهذا التطبيق'};
 if(id!=='appcore'&&!/^[a-z0-9][a-z0-9-]{1,49}$/.test(id||'')){fallback();return n}
 i.alt='';i.width=48;i.height=48;i.decoding='async';i.onerror=fallback;i.src=id==='appcore'?'./brand.svg':'./app-logos/'+id+'.png';n.append(i);n.title='شعار '+(a.name||id);return n
}
function applicationCard(a){const c=el('article',undefined,'card app-card'),head=el('div',undefined,'app-heading'),t=el('div',undefined,'app-title');t.append(el('h2',a.name||a.id));head.append(appAvatar(a),t,badge(a.connected?'الربط مسجل':'الربط غير مؤكد',a.connected?'good':'neutral'));const meta=el('div',undefined,'meta-line');for(const v of (simpleOptions(a).length?simpleOptions(a):a.requestedPlatforms||[]))meta.append(el('span',String(v).toUpperCase(),'tag'));c.append(head,meta,el('p',simpleOptions(a).length?'حالة الخدمات تُفحص بصورة مستقلة.':(document.documentElement.lang==='en'?'Requested platforms only; integration is not active.':'منصات مطلوبة فقط؛ التكامل غير مفعّل.')));const row=el('div',undefined,'card-actions');row.append(action('إدارة التطبيق',()=>{advancedApp=false;navigate(a.id)},true));c.append(row);return c}
let updateNotice=null;
let settingsTask='remote';
let scopeApp='',appTab='summary',lastSnapshot=null,advancedApp=false;
function activeApp(){return apps.find(a=>a.id===scopeApp)||apps[0]}
function supported(a){return a&&['exmore','3al-tabloh'].includes(a.id)}
function permitted(a,k){return a&&selected(a).includes(k)}
function useAppPicker(key,eligible=()=>true){const list=apps.filter(eligible);if(!list.length){main.append(empty('لا توجد تطبيقات متاحة لهذا القسم. سجل الدخول أو راجع الخدمات المخصصة.'));return null}const a=list.find(x=>x.id===scopeApp)||list[0];scopeApp=a.id;const t=el('div',undefined,'toolbar'),l=el('label','التطبيق المحدد'),s=el('select');s.setAttribute('aria-label','التطبيق المحدد');for(const x of list){const o=el('option',x.name||x.id);o.value=x.id;s.append(o)}s.value=a.id;s.onchange=()=>{scopeApp=s.value;show(key)};l.append(s);t.append(appAvatar(a),l,badge('نطاق التطبيق','info'));main.append(t);return a}
function gatewayPanel(a){const p=card('Cloudflare Gateway','اختبار قراءة سجل التطبيق بحساب الإدارة، لا يثبت اتصال أجهزة المستخدمين.');const r=el('p','لم يتم الاختبار');r.setAttribute('role','status');const b=action('اختبار الاتصال',async()=>{b.disabled=true;try{await window.appcoreCheckGateway(a.id);r.textContent='نجحت القراءة عبر Cloudflare وFirestore'}catch(e){r.textContent='تعذر الاتصال: '+e.message}finally{b.disabled=false}});p.append(b,r);return p}
function modulePanel(a){const form=el('form',undefined,'card'),list=el('div',undefined,'module-grid'),inputs=[];form.append(el('h2','الخدمات المخصصة'),el('p','تغيير الوحدات يحدد وظائف الإدارة؛ لا يعني اكتمال تكاملها.'));for(const [m,label] of Object.entries(modules)){const row=el('label',undefined,'module-option'),i=el('input');i.type='checkbox';i.checked=selected(a).includes(m);inputs.push([m,i]);row.append(i,el('span',label));list.append(row)}const save=el('button','حفظ إعدادات الخدمات','primary'),status=el('p','');save.type='submit';status.setAttribute('role','status');form.append(list,save,status);form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{await window.appcoreSaveModules(a.id,inputs.filter(x=>x[1].checked).map(x=>x[0]));status.textContent='تم الحفظ'}catch(e){status.textContent='تعذر الحفظ: '+(e.code||e.message)}finally{save.disabled=false}};return form}
function createAppPanel(){
 const english=document.documentElement.lang==='en',t=(ar,en)=>english?en:ar;
 const form=el('form',undefined,'card'),name=el('input'),id=el('input'),repo=el('input'),packageId=el('input'),save=el('button',t('إضافة التطبيق','Add application'),'primary'),status=el('p');
 form.append(el('h2',t('إضافة تطبيق جديد','Add a new app')),el('p',t('سجل التطبيق واحتياجاته أولًا. التحقق من التكامل خطوة مستقلة.','Register the app and its requested services first. Integration verification is separate.')));
 name.required=true;name.maxLength=100;id.required=true;id.pattern='[a-z0-9][a-z0-9-]{1,49}';id.placeholder='my-app';repo.placeholder='repository-name';repo.maxLength=100;packageId.placeholder='com.example.app';packageId.maxLength=150;
 name.oninput=()=>{if(!id.dataset.edited)id.value=name.value.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,50)};
 id.oninput=()=>{id.dataset.edited='yes'};
 const field=(label,node)=>{const l=el('label',label);l.append(node);form.append(l)};
 field(t('اسم التطبيق','App name'),name);field(t('اسم مختصر بالإنجليزية','Short English identifier'),id);
 const platforms=Object.fromEntries(['android','web','ios'].map(p=>{const x=el('input');x.type='checkbox';return [p,x]}));
 form.append(el('h3',t('منصات التشغيل','Platforms')));for(const [p,x] of Object.entries(platforms))field(p==='ios'?'iOS':p==='web'?'Web':'Android',x);
 const technical=el('details');technical.append(el('summary',t('بيانات الربط (اختياري الآن)','Connection details (optional now)')));
 for(const [label,node] of [[t('اسم المستودع في GitHub','GitHub repository name'),repo],[t('معرف حزمة Android / iOS','Android / iOS package ID'),packageId]]){const l=el('label',label);l.append(node);technical.append(l)}
 form.append(technical,el('h3',t('الخدمات المطلوبة','Requested services')));
 const choices=Object.entries(modules).map(([key,label])=>{const x=el('input');x.type='checkbox';x.checked=['releases','notifications','remote'].includes(key);field(label,x);return [key,x]});
 status.setAttribute('role','status');save.type='submit';form.append(save,status);
 form.onsubmit=async e=>{e.preventDefault();const chosen=Object.entries(platforms).filter(([,x])=>x.checked).map(([p])=>p);
  if(!chosen.length){status.textContent=t('اختر منصة تشغيل واحدة على الأقل.','Choose at least one platform.');return}
  save.disabled=true;
  try{await window.appcoreCreateApp(id.value,name.value,{platforms:chosen,modules:choices.filter(([,x])=>x.checked).map(([key])=>key),repository:repo.value,applicationId:packageId.value});status.textContent=t('تم تسجيل التطبيق؛ لم تُفعّل الخدمات قبل التحقق.','App registered; services remain disabled until verified.')}
  catch(error){status.textContent=friendlyError(error)}finally{save.disabled=false}
 };return form;
}
function healthSummary(){const p=card('صحة الخدمات','آخر فحص محفوظ — لا يمثل نسبة التوافر التاريخية.'),out=el('div');const b=action('تحديث الملخص',async()=>{b.disabled=true;out.textContent='جارٍ تحميل آخر فحص...';try{const rows=await window.appcoreHealthRuns('list');lastSnapshot=rows[0]||null;draw()}catch{out.textContent='تعذر تحميل سجل الفحص'}finally{b.disabled=false}});function draw(){out.replaceChildren();if(!lastSnapshot){out.append(empty('لا توجد نتيجة فحص محفوظة بعد.'));return}const r=lastSnapshot,items=Array.isArray(r.results)?r.results:[],ok=items.filter(x=>x.ok).length;out.append(badge(ok+' / '+items.length+' سليمة',ok===items.length&&items.length?'good':'warn'),el('p',r.createdAt?.toDate?.()?.toLocaleString()||'وقت الفحص غير متاح'));const max=Math.max(1,...items.map(x=>Number(x.latencyMs)||0));for(const v of items){const row=el('div',undefined,'service-row'),n=el('strong',String(v.name||'خدمة')),m=el('small',Number.isFinite(v.latencyMs)?v.latencyMs+' ms':'—'),track=el('div',undefined,'bar-track'),fill=el('div',undefined,'bar-fill');fill.style.width=Math.max(0,Math.min(100,(Number(v.latencyMs)||0)/max*100))+'%';track.append(fill);row.append(n,badge(v.ok?'OK':'FAILED',v.ok?'good':'bad'),m,track);out.append(row)}}p.append(out,b);b.disabled=!connected;draw();if(connected)void b.onclick();return p}
function quickActions(){const p=card('إجراءات سريعة','انتقل إلى الأداة المناسبة، دون تنفيذ أو إرسال تلقائي.'),r=el('div',undefined,'quick-grid');for(const [key,label,ico] of [['updates','التحديثات','workflow'],['followup','فحص الخدمات','pulse'],['notifications','إرسال إشعار','bell'],['apps','إدارة التطبيقات','layers']]){const b=action(label,()=>navigate(key));b.prepend(icon(ico));r.append(b)}p.append(r);return p}
function overview(){const h=el('section',undefined,'hero'),t=el('div'),img=el('img');img.src='./brand.svg';img.alt='';t.append(el('p','CONTROL CENTER / OVERVIEW','eyebrow'),el('h1','مركز القيادة الموحد'),el('p','إدارة التطبيقات والعمليات وصحة الخدمات من مكان واحد.'));h.append(t,img);main.append(h,quickActions(),healthSummary());sectionHeading('التطبيقات');main.append(apps.length?grid(apps.map(applicationCard)):empty('سجل الدخول بحساب الإدارة لعرض التطبيقات.'));if(connected)main.append(disclosure('الإصدارات والمستخدمون',simpleAppMetrics()),disclosure('تفاصيل الإدارة',grid([metric('التطبيقات المدارة',apps.length,'layers','سجلات Firestore'),metric('الوحدات المخصصة',apps.reduce((n,a)=>n+selected(a).length,0),'code','ليست عدد الخدمات العاملة'),metric('الربط المسجل',apps.filter(a=>a.connected===true).length,'device','حالة التسجيل فقط'),metric('اتصال الإدارة','OK','shield','تم التحقق من Firestore')],'grid')))}
function applications(){heading('إدارة التطبيقات','عرض التطبيقات وهويتها وإعدادات خدماتها.','Applications');const search=el('input');search.type='search';search.placeholder='بحث بالاسم أو المعرف...';search.setAttribute('aria-label','بحث التطبيقات');const toolbar=el('div',undefined,'app-filter'),list=el('div',undefined,'card-grid');toolbar.append(search);main.append(toolbar,list);function draw(){const q=search.value.toLocaleLowerCase().trim();const matches=apps.filter(a=>[a.name,a.id,a.projectId,a.applicationId].some(v=>String(v||'').toLocaleLowerCase().includes(q)));list.replaceChildren(...matches.map(applicationCard));if(!matches.length)list.append(empty('لا توجد تطبيقات مطابقة.'))}search.oninput=draw;draw();if(connected){
 if(!apps.some(a=>a.id==='hatchtracker')){
  const pilot=card('HatchTracker','تسجيل هوية التطبيق في بيئة الاختبار فقط؛ لا يفعّل خدمات الإنتاج.');
  const status=el('p'),register=action('تسجيل HatchTracker للاختبار',async()=>{
   if(!confirm('تسجيل HatchTracker Android في نطاق الاختبار فقط؟'))return;
   register.disabled=true;
   try{await window.registerHatchtrackerPilot(true);status.textContent='تم حفظ الهوية التجريبية. أعد تحميل الصفحة لعرض التطبيق.'}catch(e){status.textContent=friendlyError(e);register.disabled=false}
  });
  pilot.append(register,status);main.append(pilot);
 }
 main.append(disclosure('إضافة تطبيق جديد',createAppPanel()),disclosure('التحقق بعد الإضافة',connectionSetupPanel()));
}}
const tabs=[['summary','نظرة عامة','Overview','home'],['notifications','الإشعارات','Notifications','bell'],['releases','الإصدارات','Releases','download'],['remote','التحكم','Controls','settings'],['devices','الأجهزة','Devices','device'],['analytics','التحليلات','Analytics','chart'],['content','المحتوى','Content','database'],['operations','العمليات','Operations','workflow'],['audit','السجل','Audit','terminal']];
function appTabs(a){if(a.id==='sona3')return tabs.filter(([key])=>!['releases','remote','notifications'].includes(key)||permitted(a,key));return tabs.filter(([k])=>k==='summary'||k==='audit'||(k==='devices'&&simpleOptions(a).length>0)||(k==='operations'&&supported(a))||(k==='analytics'&&(permitted(a,'analytics')||permitted(a,'crashes')))||(k==='content'&&(permitted(a,'content')||permitted(a,'database')))||(['releases','remote','notifications'].includes(k)&&permitted(a,k)))}
function appSection(a,k){
 if(a.id==='sona3'){
  switch(k){
   case 'summary':return [applicationCard(a),gatewayPanel(a),modulePanel(a)];
   case 'releases':return [pilotReleasePanel(a),sonaReleasePanel(a)];
   case 'remote':return [configDraftPanel(a)];
   case 'notifications':return [sonaInstallationsPanel(),pilotPairPanel(a)];
   case 'devices':return [sonaInstallationsPanel(),pilotPairPanel(a),deviceRegistryPanel(a)];
   case 'analytics':return [sona3MetricsPanel(a),sona3ProviderPanel(),sona3GaDailyPanel()];
   case 'content':return [bulletinPanel(a)];
   case 'operations':return [keepAlivePanel()];
   case 'audit':return [controlAuditPanel(a),sona3AlertPanel()];
   default:return [];
  }
 }
 const s=supported(a);switch(k){case 'summary':return [applicationCard(a),s?gatewayPanel(a):null,modulePanel(a)];case 'releases':return [permitted(a,'releases')?draftPanel(a,'releases'):null,s?pilotReleasePanel(a):null];case 'remote':return [permitted(a,'remote')?configDraftPanel(a):null,s?omegaRenewPanel(a):null,s?bulletinPanel(a):null];case 'notifications':return [permitted(a,'notifications')?draftPanel(a,'notifications'):null,s&&permitted(a,'notifications')?operationsNotificationPanel(a):null,s&&a.id==='3al-tabloh'&&permitted(a,'notifications')?webPushPanel():null,s?bulletinPanel(a):null];case 'devices':return s?[registeredDevicePanel(a),pilotPairPanel(a),deviceRegistryPanel(a)]:[];case 'analytics':return [permitted(a,'analytics')?servicePanel(a,'analytics'):null,permitted(a,'crashes')?servicePanel(a,'crashes'):null,s&&(permitted(a,'crashes')||permitted(a,'analytics'))?diagnosticSnapshotPanel(a):null];case 'content':return [permitted(a,'content')?servicePanel(a,'content'):null,permitted(a,'database')?servicePanel(a,'database'):null,a.id==='3al-tabloh'?catalogPublishPanel():null];case 'operations':return [s?operationsDiagnosticsPanel(a):null,s?externalStatusPanel():null,s?healthHistoryPanel():null,permitted(a,'web')?servicePanel(a,'web'):null];case 'audit':return [s?controlAuditPanel(a):null,servicePanel(a,'audit'),permitted(a,'alerts')?servicePanel(a,'alerts'):null];default:return []}}
function appWorkspace(a){scopeApp=a.id;const h=heading(a.name||a.id,'إدارة التطبيق والمنصات المدعومة','Application');h.prepend(appAvatar(a));h.append(action('كل التطبيقات',()=>navigate('apps')));const available=appTabs(a);if(!available.some(([k])=>k===appTab))appTab='summary';const strip=el('nav',undefined,'tabs app-section-strip');strip.setAttribute('aria-label',document.documentElement.lang==='en'?'Application sections':'أقسام التطبيق');let selectedTab;for(const [key,label,en,ico] of available){const b=action(document.documentElement.lang==='en'?en:label,()=>navigate(a.id,key));b.prepend(icon(ico));b.setAttribute('aria-current',key===appTab?'page':'false');if(key===appTab)selectedTab=b;strip.append(b)}main.append(strip);queueMicrotask(()=>{if(strip.isConnected&&selectedTab){const outer=strip.getBoundingClientRect(),inner=selectedTab.getBoundingClientRect();if(inner.left<outer.left)strip.scrollLeft+=inner.left-outer.left-8;else if(inner.right>outer.right)strip.scrollLeft+=inner.right-outer.right+8}});if(!advancedApp&&appTab==='releases'){simpleUpdates(false);return}if(!advancedApp&&appTab==='notifications'){simpleNotifications(false);return}if(!advancedApp&&appTab==='remote'){main.append(simpleRemote());return}if(appTab==='devices'&&!advancedApp||appTab==='devices'&&a.id==='hatchtracker'){main.append(simpleDeviceDirectory());return}if(!advancedApp&&appTab==='content'){main.append(simpleContentPanel());return}if(!advancedApp&&appTab==='summary'){const p=card('منصات التطبيق','اختر منصة لعرض الوظائف المتحققة؛ الأدوات التقنية في القسم المتقدم.'),s=simpleSelect([['all','جميع المنصات'],...simpleOptions(a).map(k=>[k,k==='android'?'Android':'Web'])],'المنصة'),body=el('div');s.onchange=()=>{body.replaceChildren();for(const k of (s.value==='all'?simpleOptions(a):[s.value])){const row=el('div',undefined,'service-row');row.append(el('strong',k==='android'?'Android':'Web'));
  const abilities=[];
  if(permitted(a,'notifications')){
   if(k==='android'&&['exmore','3al-tabloh'].includes(a.id))abilities.push('موضوع إشعارات الاختبار');
   if(a.id==='sona3'||a.id==='3al-tabloh'&&k==='web')abilities.push('إشعار تثبيت محدد');
  }
  if(permitted(a,'remote'))abilities.push(a.id==='sona3'?'تحكم عن بُعد للاختبار':'تحكم عن بُعد');
  if(permitted(a,'releases')&&k==='android')abilities.push(a.id==='sona3'?'إصدار Android معتمد':'تحديث Android اختياري قائم');
  if(permitted(a,'releases')&&k==='web')abilities.push('مسار إصدار Web باشتراط التحقق');
  for(const ability of abilities)row.append(badge(ability,'info'));
  if(!abilities.length)row.append(badge('لا توجد قدرات مفعلة','neutral'));
  body.append(row)}};s.onchange();const tasks=el('div',undefined,'quick-grid');if(permitted(a,'notifications'))tasks.append(action('إرسال إشعار',()=>{scopeApp=a.id;navigate('notifications')},true));if(permitted(a,'releases'))tasks.append(action('التحديثات',()=>{scopeApp=a.id;navigate('updates')}));if(permitted(a,'remote'))tasks.append(action('إعدادات التطبيق',()=>{scopeApp=a.id;settingsTask='remote';navigate('settings')}));if(simpleOptions(a).length)tasks.append(action('الأجهزة وأجهزتي',()=>{scopeApp=a.id;settingsTask='devices';navigate('settings')}),action('المتابعة',()=>{scopeApp=a.id;navigate('followup')}));if(permitted(a,'content')||permitted(a,'database')||['sona3','hatchtracker'].includes(a.id))tasks.append(action('المحتوى',()=>{scopeApp=a.id;settingsTask='content';navigate('settings')}));p.querySelector('h2').textContent=tr('إجراءات التطبيق');p.querySelector('p').textContent=tr('اختر ما تريد عمله.');p.append(tasks,disclosure('تفاصيل المنصات والتكامل',s,body,capabilityPanel(a,s)));main.append(p);return}main.append(grid(appSection(a,appTab)))}
function settingsPanel(){const p=card('بيئة العمل والتكاملات','إعدادات العرض فقط؛ لا تتغير صلاحيات الخدمات أو مفاتيحها من هذا القسم.'),r=el('div',undefined,'service-row');r.append(el('strong','المظهر'),action('تبديل فاتح / داكن',()=>toggleTheme()));p.append(r);for(const [name,url] of [['Firebase','https://console.firebase.google.com/project/appcore-2026/overview'],['Cloudflare','https://dash.cloudflare.com/'],['GitHub','https://github.com/drkarimelshenawy/AppCore/actions'],['Google Cloud','https://console.cloud.google.com/'],['Sentry','https://sentry.io/']]){const row=el('div',undefined,'service-row'),a=el('a','فتح '+name);a.href=url;a.target='_blank';a.rel='noopener noreferrer';row.append(el('strong',name),a);p.append(row)}const links=Array.from(p.querySelectorAll('.service-row')).slice(1);p.append(disclosure('روابط الخدمات الخارجية',...links));return p}
// All simple controls call the existing owner-only operations. A displayed capability
// describes an observed client path; it does not assert delivery or device adoption.
const simplePlatforms={exmore:['android'],'3al-tabloh':['android','web'],sona3:['android','web'],hatchtracker:['android']};
function simpleOptions(a){return a?simplePlatforms[a.id]||[]:[]}
function simpleSelect(options,aria){const s=el('select');s.setAttribute('aria-label',tr(aria));for(const [value,label] of options){const o=el('option',label);o.value=value;s.append(o)}return s}
function simpleAppSelect(eligible=()=>true){const s=simpleSelect(apps.filter(eligible).map(a=>[a.id,a.name||a.id]),'التطبيق');if([...s.options].some(o=>o.value===scopeApp))s.value=scopeApp;return s}
function disclosure(title,...children){const d=el('details',undefined,'daily-disclosure');d.append(el('summary',title),...children.filter(Boolean));return d}
function dailyStep(n,title,...children){const s=el('section',undefined,'daily-step');const h=el('div',undefined,'release-step-heading');h.append(el('span',String(n),'release-step-number'),el('h3',title));s.append(h,...children.filter(Boolean));return s}
function dailyField(label,node){const l=el('label',label);l.append(node);return l}
function taskPicker(entries,initial=entries[0]?.[0],onChoose=()=>{}){const root=el('div',undefined,'daily-task-picker'),bar=el('div',undefined,'daily-task-buttons'),body=el('div');const buttons=[];function choose(key){onChoose(key);for(const [k,b] of buttons)b.setAttribute('aria-pressed',String(k===key));body.replaceChildren();const entry=entries.find(x=>x[0]===key);if(entry)body.append(entry[2]());}for(const [key,label] of entries){const b=action(label,()=>choose(key));buttons.push([key,b]);bar.append(b)}root.append(bar,body);choose(initial);return root}
function simpleStatus(p){const s=el('p','', 'simple-status');s.setAttribute('role','status');p.append(s);return s}
function friendlyError(e){const message=String(e?.message||'');if(/Another maintenance operation is pending/.test(message))return tr('هناك عملية متابعة قائمة. راجع سجل العمليات.');if(/Another notification is pending/.test(message))return tr('يوجد إشعار قيد المعالجة. راجع السجل قبل إرسال طلب جديد.');if(/Revision conflict|Draft changed/.test(message))return tr('تغيرت الإعدادات في جلسة أخرى. أعد تحميلها ثم راجع التغيير قبل الحفظ.');if(/Unauthorized|Session changed/.test(message))return tr('انتهت جلسة الإدارة. سجل الدخول مجددًا؛ لم نعد إرسال الطلب.');if(/Gateway|fetch|network/i.test(message))return tr('تعذر الاتصال بالخدمة. قد يكون الطلب محفوظًا؛ راجع حالة العملية قبل إعادة المحاولة.');return 'تعذر إكمال العملية. راجع الأدوات المتقدمة للتفاصيل؛ لم نفترض نجاحها.'}
function simpleNotifications(showHeading=true){if(showHeading)heading('إرسال إشعار','اختر تطبيقًا ومنصة ومستلمًا، ثم راجع النطاق قبل الإرسال.','Notifications');if(!connected){main.append(empty('سجل الدخول بحساب الإدارة أولًا.'));return}const p=card('إشعار اختباري','الإرسال العام غير متاح من هذا المسار. نجاح التشغيل لا يثبت وصول الإشعار.'),app=simpleAppSelect(a=>simpleOptions(a).length&&permitted(a,'notifications')),platform=simpleSelect([],'المنصة'),recipient=simpleSelect([],'المستلم'),title=el('input'),body=el('textarea'),preview=el('div',undefined,'simple-preview'),send=action('معاينة النطاق',()=>{},true),out=simpleStatus(p);title.maxLength=80;title.required=true;body.maxLength=400;body.required=true;title.placeholder=document.documentElement.lang==='en'?'Notification title':'عنوان الإشعار';body.placeholder=document.documentElement.lang==='en'?'Notification message':'نص الإشعار';const line=(caption,node)=>{const l=el('label',caption);l.append(node);return l};let audience=[];function reset(){preview.replaceChildren();send.textContent=tr('معاينة النطاق');send.dataset.ready='';out.textContent=''}function platforms(){reset();platform.replaceChildren();const a=apps.find(x=>x.id===app.value);for(const k of simpleOptions(a)){const o=el('option',k==='android'?'Android':'Web');o.value=k;platform.append(o)}void recipients()}
 let recipientRevision=0;
 async function recipients(){
  const revision=++recipientRevision;
  reset();recipient.replaceChildren();send.disabled=true;audience=[];
  const a=apps.find(x=>x.id===app.value),k=platform.value;
  if(!a)return;
  try{
   let targets;
   if(a.id==='exmore'||a.id==='3al-tabloh'&&k==='android'){
    targets=[['test','أجهزة الاختبار فقط']];
   }else{
    const web=a.id==='3al-tabloh';
    const [rows,aliases]=await Promise.all([
     web?window.appcoreWebPush('list'):a.id==='hatchtracker'?window.appcoreHatchtrackerRecipients():window.appcoreSonaInstallations(),
     window.appcoreSimpleAliases(a.id).catch(()=>({}))
    ]);
    targets=rows.filter(r=>web||r.platform===k).map((r,i)=>{
     const name=aliases[(web?'subscription:':a.id==='hatchtracker'?'registered:':'installation:')+r.id];
     const last=(web?r.updatedAt:r.lastSeen)?.toDate?.()?.toLocaleString();
     return [r.id,(name||(web?'اشتراك ':'جهاز ')+(i+1))+(r.versionCode?' · '+r.versionCode:'')+(last?' · '+last:'')];
    });
   }
   if(revision!==recipientRevision)return;
   audience=targets;
   for(const [id,label] of audience){const o=el('option',label);o.value=id;recipient.append(o)}
   out.textContent=audience.length?'راجع المستلم المحدد قبل الإرسال.':'لا يوجد مستلم متحقق في هذا المسار.';
   send.disabled=!audience.length;
  }catch(e){if(revision===recipientRevision)out.textContent=friendlyError(e)}
 }
 app.onchange=platforms;platform.onchange=()=>void recipients();recipient.onchange=reset;title.oninput=body.oninput=reset;send.onclick=async()=>{const a=apps.find(x=>x.id===app.value),k=platform.value,target=recipient.value;if(!a||!audience.some(x=>x[0]===target)||!title.value.trim()||!body.value.trim()){out.textContent=tr('أكمل العنوان والمحتوى والمستلم المحدد.');return}if(send.dataset.ready!=='yes'){preview.replaceChildren(el('strong',title.value.trim()),el('p',body.value.trim()),el('p','النطاق: '+(a.name||a.id)+' · '+k+' · '+recipient.selectedOptions[0].textContent));send.dataset.ready='yes';send.textContent=tr('تأكيد الإرسال لهذا النطاق');return}if(!confirm('تأكيد إرسال إشعار واحد إلى: '+(a.name||a.id)+' / '+k+' / '+recipient.selectedOptions[0].textContent+'؟'))return;send.disabled=true;let id;
 try{
  id=await window.appcoreSimpleNotifications.submit({app:a.id,platform:k,target,title:title.value,body:body.value,confirm:true});
  out.textContent=tr('حُفظ الطلب. راجع نتيجة مزود الإشعارات في السجل.');
  receiptDetails.open=true;void reload();
 }catch(e){out.textContent=friendlyError(e)}
 finally{send.disabled=!!id;send.dataset.ready='';send.textContent=id?'الطلب محفوظ — راجع حالته':'معاينة النطاق'}
 };p.classList.add('daily-flow');p.append(dailyStep(1,'اختيار التطبيق والمستلم',line('التطبيق',app),line('المنصة',platform),line('المستلم',recipient)),dailyStep(2,'كتابة الرسالة',line('العنوان',title),line('المحتوى',body)),dailyStep(3,'المعاينة والإرسال',preview,send));p.append(out);const receipts=card('سجل الإشعارات','يعرض حالة الطلب ومزود الإشعارات. لا يمثل إثبات استلام الجهاز.');
 const history=el('div'),refresh=action('تحديث السجل',()=>reload());receipts.append(refresh,history);const receiptDetails=disclosure('سجل الإشعارات',receipts);
 async function reload(){
  refresh.disabled=true;
  try{
   const rows=await window.appcoreSimpleNotifications.list();
   history.replaceChildren();
   if(rows.some(r=>['queued','sending'].includes(r.providerStatus)||['queued','dispatching','uncertain'].includes(r.phase)))receiptDetails.open=true;
   for(const row of rows){
    const state=({accepted_by_fcm:'قبله مزود الإشعارات',unknown_or_failed:'تعذر تأكيد الإرسال',cancelled:'ملغى',sending:'جارٍ الإرسال'})[row.providerStatus]
     || ({queued:'محفوظ وينتظر التشغيل',dispatching:'جارٍ طلب التشغيل',dispatched:'طُلب التشغيل',uncertain:'تعذر تأكيد بدء التشغيل'})[row.phase] || 'غير متاح';
    const item=el('div',undefined,'service-row');
    item.append(el('span',(apps.find(a=>a.id===row.projectId||(a.id==='3al-tabloh'&&row.projectId==='altabloh'))?.name||row.projectId)+' · '+row.platform+' · '+state));
    if(row.phase==='queued'&&row.providerStatus==='queued')item.append(action('استئناف الطلب المحفوظ',async()=>{await window.appcoreSimpleNotifications.run(row.id);await reload()}));
    if(row.commit&&row.providerStatus==='queued')item.append(action('فحص نتيجة التشغيل',async e=>{
      const button=e.currentTarget;
      button.disabled=true;
      try{
        const result=await window.appcoreOperationStatus(row.commit);
        item.append(el('span',result.status==='completed'?
          (result.conclusion==='success'?'اكتمل التشغيل دون تأكيد من مزود الإشعارات.':'تعثر التشغيل؛ لم يؤكد المزود الإرسال.'):
          'لا توجد نتيجة نهائية للتشغيل بعد.'));
      }catch(error){item.append(el('span',friendlyError(error)))}finally{button.disabled=false}
    }));
    if(row.providerStatus==='queued')item.append(action('إلغاء الطلب غير المرسل',async()=>{
      if(!confirm('إلغاء هذا الطلب إذا لم يطالب به المرسل بعد؟'))return;
      try{await window.appcoreSimpleNotifications.cancel(row.id);await reload()}catch(e){history.append(empty(friendlyError(e)))}
    }));
    history.append(item);
   }
   if(!rows.length)history.append(empty('لا توجد طلبات محفوظة.'));
  }catch(e){history.textContent=friendlyError(e)}finally{refresh.disabled=false}
 }
 if(updateNotice){title.value=updateNotice.title;body.value=updateNotice.body;updateNotice=null}
 const broadcast=typeof window.appcoreBroadcastCapabilities==='function'?simpleBroadcastPanel(()=>{receiptDetails.open=true;void reload()}):null;
 if(broadcast){const kind=simpleSelect([['direct','إشعار اختبار أو جهاز محدد'],['general','إشعار عام أو لإصدار محدد']],'نوع الإشعار');const chooser=card('نوع الإشعار','اختر المستلمين أولًا، ثم أكمل رسالة واحدة.');chooser.append(dailyField('نوع الإشعار',kind));kind.onchange=()=>{p.hidden=kind.value==='general';broadcast.hidden=!p.hidden};main.append(chooser,p,broadcast,receiptDetails);kind.onchange();}else main.append(p,receiptDetails);
 platforms();void reload();
}
function simpleUpdates(showHeading=true){
 const english=document.documentElement.lang==='en';
 if(showHeading)heading(english?'Updates':'التحديثات',english?'Prepare and publish an update by platform.':'جهّز وانشر التحديث حسب المنصة.','Updates');
 if(!connected){main.append(empty(english?'Sign in to manage releases.':'سجل الدخول لإدارة الإصدارات.'));return}
 const placeholder=empty(english?'Loading release manager…':'جارٍ فتح مركز الإصدارات…');
 main.append(placeholder);
 import('./release-manager.mjs').then(({releaseManager})=>{
  if(!placeholder.isConnected)return;
  placeholder.replaceWith(releaseManager({el,card,action,select:simpleSelect,scopeApp,english,
   apps:apps.filter(a=>permitted(a,'releases')&&simpleOptions(a).length).map(a=>({...a,platforms:simpleOptions(a)})),
   api:(...a)=>window.appcoreSimpleRelease(...a),verification:(...a)=>window.appcoreApkVerification(...a),stageApk:(...a)=>window.appcoreStageApk(...a),listRequests:(...a)=>window.appcoreApkRequests(...a),
   onNotify:(id,release)=>{
    scopeApp=id;
    updateNotice={title:'إصدار جديد '+release.versionName,body:release.notes.slice(0,400)||'تم نشر إصدار جديد.'};
    navigate('notifications');
   },
   production:['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com'].includes(location.origin)}));
 }).catch(()=>{placeholder.textContent=english?'The release manager could not be opened.':'تعذر فتح مركز الإصدارات.'});
}
function simpleRemote(){
 const p=card('التحكم المرئي','اختر التطبيق، عدّل الخصائص، ثم راجع واحفظ.');p.classList.add('daily-flow');
 const app=simpleAppSelect(a=>permitted(a,'remote')&&simpleOptions(a).length),platform=simpleSelect([],'المنصة'),scope=simpleSelect([['pilot','اختبار'],['production','إنتاج']],'البيئة'),maintenance=el('input'),flags=el('div'),load=action('تحميل الإعدادات',()=>{}),save=action('حفظ المسودة',()=>{}),publish=action('نشر الإعدادات',()=>{},true),out=el('p'),review=el('div',undefined,'simple-preview'),preview=action('معاينة التغييرات',()=>{});
 out.setAttribute('role','status');maintenance.type='checkbox';let revision=null,original={},busy=false,dirty=false,reviewed=false,generation=0;
 const controls=el('div');controls.append(dailyField('وضع الصيانة',maintenance),flags);
 function buttons(){controls.hidden=revision===null;save.disabled=busy||revision===null||!dirty;preview.disabled=busy||revision===null;publish.disabled=busy||revision===null||!reviewed;load.disabled=busy||!app.value||!platform.value;for(const n of [maintenance,...flags.querySelectorAll('input')])n.disabled=busy;}
 function resetReview(){reviewed=false;review.replaceChildren();buttons()}
 function changed(){dirty=true;resetReview();out.textContent=tr('تغييرات غير محفوظة.');}
 function value(){return {...original,maintenance:maintenance.checked,message:original.message||'',minimumVersion:original.minimumVersion||0,flags:Object.fromEntries([...flags.querySelectorAll('input')].map(i=>[i.dataset.flag,i.checked]))}}
 function choose(){platform.replaceChildren();for(const k of simpleOptions(apps.find(a=>a.id===app.value))){const o=el('option',k==='android'?'Android':'Web');o.value=k;platform.append(o)}scope.value='pilot';scope.disabled=['sona3','hatchtracker'].includes(app.value);void read()}
 async function read(){const g=++generation;revision=null;dirty=false;resetReview();out.textContent=tr('جارٍ التحميل...');if(!app.value||!platform.value){busy=false;buttons();out.textContent=tr('لا توجد تطبيقات مطابقة.');return}busy=true;buttons();
  try{const d=await window.appcoreConfigDraft(app.value,platform.value,undefined,undefined,scope.value);if(g!==generation)return;revision=d.revision;original=d.config;maintenance.checked=!!original.maintenance;flags.replaceChildren();for(const [name,on] of Object.entries(original.flags||{})){const checkbox=el('input');checkbox.type='checkbox';checkbox.checked=!!on;checkbox.dataset.flag=name;checkbox.onchange=changed;const l=dailyField(name,checkbox);l.classList.add('daily-switch');flags.append(l)}out.textContent=tr('تم تحميل المسودة. راجع القيم قبل الحفظ.')}
  catch(e){if(g===generation)out.textContent=friendlyError(e)}finally{if(g===generation){busy=false;buttons()}}
 }
 async function run(fn){if(busy||revision===null)return;busy=true;app.disabled=platform.disabled=scope.disabled=true;buttons();try{await fn()}catch(e){out.textContent=friendlyError(e);resetReview()}finally{busy=false;app.disabled=platform.disabled=false;scope.disabled=['sona3','hatchtracker'].includes(app.value);buttons()}}
 async function persist(){const d=await window.appcoreConfigDraft(app.value,platform.value,value(),revision,scope.value);revision=d.revision;original=d.config||value();dirty=false;}
 load.onclick=()=>void read();app.onchange=choose;platform.onchange=scope.onchange=()=>void read();maintenance.onchange=changed;
 save.onclick=()=>run(async()=>{await persist();resetReview();out.textContent=tr('حُفظت المسودة؛ لم تُنشر بعد.')});
 preview.onclick=()=>{const v=value();review.replaceChildren(el('strong',app.selectedOptions[0].textContent+' · '+platform.value+' · '+scope.selectedOptions[0].textContent),el('p',tr('وضع الصيانة')+' · '+tr(v.maintenance?'تشغيل':'إيقاف')),...Object.entries(v.flags).filter(([k,on])=>on!==!!original.flags?.[k]).map(([k,on])=>el('p',k+' · '+tr(on?'تشغيل':'إيقاف'))));reviewed=true;buttons()};
 publish.onclick=()=>run(async()=>{if(!reviewed)return;if(!confirm('نشر إعدادات '+scope.selectedOptions[0].textContent+' لتطبيق '+app.selectedOptions[0].textContent+' على '+platform.value+'؟'))return;if(dirty)await persist();const d=await window.appcorePublishConfig(app.value,platform.value,revision,true,scope.value);resetReview();out.textContent='نُشر الإصدار '+d.revision+'؛ وصوله للأجهزة لم يُتحقق منه.'});
 p.append(dailyStep(1,'اختيار التطبيق',dailyField('التطبيق',app),dailyField('المنصة',platform),dailyField('البيئة',scope),load),dailyStep(2,'تعديل الخصائص',controls),dailyStep(3,'المعاينة والنشر',preview,review,save,publish,out));choose();return p
}
function simpleFollowup(){heading('المتابعة','تابع حالة الخدمات والتطبيقات من مكان واحد.','Monitoring');main.append(healthSummary(),publicHealthPanel());if(connected){main.append(simpleMaintenancePanel(),disclosure('الإصدارات والمستخدمون',simpleAppMetrics()),disclosure('الأعطال والتحليلات',action('فتح التحليلات',()=>navigate('analytics'))),...(apps.some(a=>a.id==='sona3')?[disclosure('الحارس الذكي',keepAlivePanel())]:[]))}}
function simpleAdvanced(){heading('الأدوات المتقدمة','الأدوات التقنية القديمة، والصلاحيات نفسها دون تغيير.','Advanced');const p=card('إدارة متقدمة','اختر مجموعة الأدوات التي تحتاجها.');for(const [title,items] of [['العمليات والخدمات',[['operations','العمليات'],['monitor','فحص الخدمات'],['keepalive','حارس الخدمات']]],['البيانات والتقارير',[['analytics','التحليلات والتشخيص'],['content','المحتوى والكتالوجات']]],['الأمان والسجلات',[['logs','السجل والتدقيق']]]]){const r=el('div',undefined,'daily-task-buttons');for(const [key,label] of items)r.append(action(label,()=>navigate(key)));p.append(disclosure(title,r))}main.append(p);if(connected)main.append(disclosure('أدوات التطبيقات',grid(apps.map(a=>{const c=card(a.name||a.id,'كل أدوات التطبيق الحالية');c.append(action('فتح مساحة الإدارة المتقدمة',()=>{advancedApp=true;navigate(a.id)}));return c}))))}

function closeNav(){document.querySelector('.sidebar').classList.remove('open');document.querySelector('#menu').setAttribute('aria-expanded','false')}
function navigate(key,tab='summary'){appTab=tab;const hash='#'+encodeURIComponent(key)+(pages.some(p=>p[0]===key)?'':'/'+encodeURIComponent(tab));if(location.hash!==hash)history.pushState(null,'',hash);show(key);closeNav();main.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'})}
function show(key){active=key;main.replaceChildren();for(const b of nav.children)b.setAttribute('aria-current',String(b.dataset.key===key||(b.dataset.key==='apps'&&apps.some(a=>a.id===key))));const page=pages.find(p=>p[0]===key);document.title='AppCore | '+(page?.[document.documentElement.lang==='en'?2:1]||apps.find(a=>a.id===key)?.name||(document.documentElement.lang==='en'?'Control Center':'مركز التحكم'));if(key==='overview'){overview();return}if(key==='apps'){advancedApp=false;applications();return}if(key==='notifications'){simpleNotifications();return}if(key==='updates'){simpleUpdates();return}if(key==='accounts'){registeredAccounts();return}if(key==='followup'){simpleFollowup();return}if(key==='about'){appcoreAbout();return}if(key==='advanced'){simpleAdvanced();return}const a=apps.find(a=>a.id===key);if(a){appWorkspace(a);return}if(!page){overview();return}
 const [,,en]=page;const descriptions={operations:'اعتماد عمليات التشغيل الآمنة، وقراءة نتائج GitHub.',monitor:'فحص لحظي وسجل محفوظ؛ لا يعادل قياس التوافر المستمر.',analytics:'إحصائيات Android وWeb منفصلة، ولقطات تشخيص مجمعة.',notifications:'طلبات اختبار، إعلانات، وتسجيلات الأجهزة الاختيارية.',content:'إدارة المسودات والنشر في نطاق الاختبار أو الإنتاج.',logs:'سجلات التحكم والتدقيق والتنبيهات الإدارية.',settings:'هوية المنصة وروابط إعداد الخدمات الخارجية.'};heading(page[1],descriptions[key],en);
 if(key==='keepalive'){main.append(connected?keepAlivePanel():empty('سجل الدخول بحساب المالك.'));return;}
 if(key==='monitor'){main.append(grid([publicHealthPanel(),healthSummary(),connected?healthHistoryPanel():null,connected&&apps.some(x=>x.id==='sona3')?sona3AlertPanel():null]));return}
 if(key==='settings'){if(!connected){main.append(settingsPanel());return}const entries=[['remote','التحكم عن بُعد',simpleRemote],['devices','الأجهزة وأجهزتي',simpleDeviceDirectory],['content','المحتوى',simpleContentPanel],['display','المظهر والتكاملات',settingsPanel]];main.append(taskPicker(entries,settingsTask,k=>{settingsTask=k}));return}
 if(!connected){main.append(empty('سجل الدخول بحساب الإدارة لفتح أدوات هذا القسم.'));return}
 const target=useAppPicker(key,key==='content'?x=>x.id==='sona3'||permitted(x,'content')||permitted(x,'database'):key==='analytics'?x=>x.id==='sona3'||permitted(x,'analytics')||permitted(x,'crashes'):key==='notifications'?x=>supported(x)||permitted(x,'notifications'):key==='operations'?x=>x.id==='sona3'||supported(x):()=>true);if(!target)return;
 const cards=appSection(target,key==='logs'?'audit':key);if(key==='notifications'&&supported(target))cards.push(...appSection(target,'devices'));main.append(grid(cards))}
function renderSimpleNavigation(){
 nav.replaceChildren();
 const english=document.documentElement.lang==='en';
 for(const [key,label,en,ico] of pages.filter(p=>simpleKeys.has(p[0])||p[0]==='advanced')){
  const b=action(english?en:label,()=>navigate(key));b.className='nav-item';b.prepend(icon(ico));b.dataset.key=key;b.title=english?label:en;nav.append(b);
 }
}
const language=document.querySelector('#language');
function languageMode(english){
 document.documentElement.lang=english?'en':'ar';
 document.documentElement.dir=english?'ltr':'rtl';
 language.textContent=english?'العربية':'English';
 document.querySelector('#menu').setAttribute('aria-label',english?'Menu':'القائمة');
 document.querySelector('#navigation-search').placeholder=english?'Search sections…':'بحث في الأقسام...';
 renderSimpleNavigation();
}
let englishPreference=false;
try{englishPreference=localStorage.getItem('appcore:language')==='en'}catch{}
languageMode(englishPreference);
language.onclick=()=>{
 const en=document.documentElement.lang!=='en';
 try{localStorage.setItem('appcore:language',en?'en':'ar')}catch{}
 languageMode(en);show(active);
};
function toggleTheme(){const light=document.body.classList.toggle('light');try{localStorage.setItem('appcore:theme',light?'light':'dark')}catch{}document.querySelector('#theme').setAttribute('aria-pressed',String(light))}
try{if(localStorage.getItem('appcore:theme')==='light')document.body.classList.add('light')}catch{}
document.querySelector('#theme').setAttribute('aria-pressed',String(document.body.classList.contains('light')));document.querySelector('#theme').onclick=toggleTheme;
const menu=document.querySelector('#menu');menu.onclick=()=>{const open=document.querySelector('.sidebar').classList.toggle('open');menu.setAttribute('aria-expanded',String(open))};document.addEventListener('click',e=>{const side=document.querySelector('.sidebar');if(side.classList.contains('open')&&!side.contains(e.target)&&!menu.contains(e.target))closeNav()});document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeNav();document.querySelector('#search-results').hidden=true}});
const search=document.querySelector('#navigation-search'),results=document.querySelector('#search-results');search.oninput=()=>{results.replaceChildren();const q=search.value.trim().toLocaleLowerCase();results.hidden=!q;if(!q)return;for(const [key,label,en] of [...pages,...apps.map(a=>[a.id,a.name||a.id,a.projectId||a.id])])if((label+' '+en).toLocaleLowerCase().includes(q)){results.append(action(label,()=>{search.value='';results.hidden=true;navigate(key)}))}if(!results.children.length)results.append(empty('لا توجد نتائج'))};search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();results.querySelector('button')?.click()}};
function readLocation(){try{const [key,tab]=location.hash.slice(1).split('/').map(decodeURIComponent);appTab=tab||'summary';return key||'overview'}catch{return 'overview'}}
window.addEventListener('popstate',()=>show(readLocation()));window.addEventListener('hashchange',()=>show(readLocation()));
window.addEventListener('appcore-data',e=>{const was=connected;apps=Array.isArray(e.detail?.apps)?e.detail.apps:[];connected=e.detail?.connected===true;if(!connected)lastSnapshot=null;const c=document.querySelector('#connection');c.className='status-pill '+(connected?'good':'neutral');c.textContent=connected?'متصل بـ Firestore':'غير متحقق';const requested=readLocation();show(pages.some(p=>p[0]===requested)||apps.some(a=>a.id===requested)?requested:was&&!connected?'overview':active)});
show(readLocation());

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
 const names={analytics:"getAnalyticsSummary",crashes:"getCrashSummary",remote:"getRemoteConfig",alerts:"getAdminAlerts",web:"checkWebsite",content:"listManagedDrafts",database:"listManagedDrafts",audit:"getAuditLog"};
 const panel=card(modules[kind]||"سجل التدقيق","SERVER / "+kind),out=el("div","لم يتم التحميل"),load=el("button",kind==="web"?"فحص الموقع":"تحميل البيانات");panel.append(load,out);
 let revision=null;
 const editor=el("textarea");editor.setAttribute("aria-label","JSON");editor.value="{}";
 async function run(name,data){load.disabled=true;try{const result=await window.appcoreCall(name,{...data,appId:a.id});out.replaceChildren();out.append(renderServiceResult(kind,result));return result;}catch(e){out.textContent="ERROR: "+e.message;throw e;}finally{load.disabled=false;}}
 load.onclick=async()=>{try{const result=await run(names[kind],{kind});if(kind==="remote"){revision=result.revision;editor.value=JSON.stringify(result.flags,null,2);}}catch{}};
 if(kind==="remote"||kind==="content"||kind==="database"||kind==="alerts"){
 const save=el("button",kind==="alerts"?"تأكيد الاطلاع":"حفظ");panel.append(editor,save);
 save.onclick=async()=>{if(kind==="remote"&&revision===null){out.textContent="حمّل الإعدادات الحالية أولاً";return;}if(!confirm("تأكيد التعديل؟"))return;save.disabled=true;try{const data=JSON.parse(editor.value);const result=await run(kind==="remote"?"updateRemoteConfig":kind==="alerts"?"acknowledgeAdminAlert":"saveManagedDraft",kind==="remote"?{flags:data,expectedRevision:revision,confirm:true}:{...data,kind});if(kind==="remote")revision=result.revision;}catch(e){out.textContent="ERROR: "+e.message;}finally{save.disabled=false;}};
 }
 return panel;
}

function configDraftPanel(a){const p=card("إعدادات التحكم عن بُعد","النشر اختياري ومؤقت ولا يعطل الوظائف المحلية.");const scope=el("select");for(const [v,t] of [["pilot","اختبار — منفصل"],["production","إنتاج — للمستخدمين"]]){const o=el("option",t);o.value=v;scope.append(o)}const platform=el("select"),editor=el("textarea"),load=el("button","تحميل المسودة"),save=el("button","حفظ المسودة"),publish=el("button","نشر المسودة المحفوظة"),status=el("p","");for(const k of (a.id==="exmore"?["android"]:["android","web"])){const o=el("option",k);o.value=k;platform.append(o);}let revision=null,busy=false;function refresh(){load.disabled=busy;platform.disabled=scope.disabled=busy;save.disabled=busy||revision===null;publish.disabled=busy||!revision||!(["exmore","3al-tabloh"].includes(a.id)||(a.id==="sona3"&&scope.value==="pilot"));}function reset(){revision=null;editor.value="{}";refresh();}platform.onchange=scope.onchange=reset;reset();async function act(fn){if(busy)return;busy=true;refresh();try{await fn();}catch(e){status.textContent=e.message;}finally{busy=false;refresh();}}load.onclick=()=>act(async()=>{const d=await window.appcoreConfigDraft(a.id,platform.value,undefined,undefined,scope.value);revision=d.revision;editor.value=JSON.stringify(d.config,null,2);status.textContent="تم التحميل";});save.onclick=()=>act(async()=>{const d=await window.appcoreConfigDraft(a.id,platform.value,JSON.parse(editor.value),revision,scope.value);revision=d.revision;editor.value=JSON.stringify(d.config,null,2);status.textContent="تم حفظ المسودة";});publish.onclick=()=>{if(!confirm(scope.value==="production"?"تأكيد تغيير إعدادات الإنتاج للمستخدمين؟":"نشر إعدادات الاختبار المعزولة؟"))return;return act(async()=>{const d=await window.appcorePublishConfig(a.id,platform.value,revision,true,scope.value);status.textContent="تم حفظ الإعداد المنشور — الإصدار "+d.revision+"؛ وصوله للأجهزة غير متحقق بعد.";});};p.append(scope,platform,load,editor,save,publish,status);return p;}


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
  const panel=card(
    "الإعلانات المركزية",
    "نشر إعلان قابل للقراءة من التطبيق"
  );

  const scope=el("select");for(const [v,t] of (a.id==="hatchtracker"?[["pilot","اختبار — منفصل"]]:[["pilot","اختبار — منفصل"],["production","إنتاج — للمستخدمين"]])){const o=el("option",t);o.value=v;scope.append(o)}
  const title=el("input");
  title.placeholder="عنوان الإعلان";
  title.maxLength=100;

  const body=el("textarea");
  body.placeholder="محتوى الإعلان";
  body.maxLength=1000;

  const load=el("button","تحميل الإعلان");
  const publish=el("button","نشر الإعلان");
  const revoke=el("button","إلغاء الإعلان");
  const status=el("p",""),preview=el('div',undefined,'simple-preview');
  let reviewed=false;
  const review=action('معاينة الإعلان',()=>{if(revision===null||!title.value.trim()||!body.value.trim())return;preview.replaceChildren(el('strong',title.value),el('p',body.value),el('p',scope.selectedOptions[0].textContent));reviewed=true;publish.disabled=false});
  function invalidate(){reviewed=false;preview.replaceChildren();publish.disabled=true}
  title.oninput=body.oninput=invalidate;
  let revision=null,busy=false;

  async function refresh(){
    const d=await window.appcoreBulletin(a.id,'read',{scope:scope.value});

    revision=d?.revision||0;invalidate();
    title.value=d?.title||"";
    body.value=d?.body||"";

    status.textContent=d?.active
      ?"إعلان منشور — "+revision
      :"لا يوجد إعلان نشط";
  }

  async function act(fn){
    if(busy)return;

    busy=true;
    scope.disabled=load.disabled=publish.disabled=revoke.disabled=review.disabled=title.disabled=body.disabled=true;

    try{
      await fn();
      await refresh();
    }catch(e){
      status.textContent=e.message;
    }finally{
      busy=false;
      scope.disabled=load.disabled=false;
      review.disabled=revoke.disabled=revision===null;title.disabled=body.disabled=false;publish.disabled=!reviewed||revision===null;
    }
  }

  load.onclick=()=>act(async()=>{});
  scope.onchange=()=>{revision=null;title.value=body.value='';publish.disabled=revoke.disabled=true;load.onclick()};

  publish.onclick=()=>{
    if(!reviewed)return;
    if(!confirm(scope.value==="production"?"نشر إعلان للمستخدمين؟":"نشر إعلان اختبار معزول؟"))return;

    return act(()=>window.appcoreBulletin(
      a.id,'publish',{
        title:title.value,
        body:body.value,
        revision,
        scope:scope.value,
        confirm:true
      }
    ));
  };

  revoke.onclick=()=>{
    if(!confirm(scope.value==="production"?"إلغاء إعلان الإنتاج؟":"إلغاء إعلان الاختبار؟"))return;

    return act(()=>window.appcoreBulletin(
      a.id,'revoke',{revision,scope:scope.value,confirm:true}
    ));
  };

  publish.disabled=revoke.disabled=true;

  panel.classList.add('daily-flow');panel.append(dailyStep(1,'اختيار القناة',scope,load),dailyStep(2,'كتابة الإعلان',title,body),dailyStep(3,'المعاينة والنشر',review,preview,publish,revoke,status));

  load.onclick();

  return panel;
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
 const p=card('نشر المحتوى العام','الاختبار معزول عن كتالوج الإنتاج؛ المحتوى في النطاقين عام، لا تضع بيانات خاصة.');const scope=el('select');for(const [v,t] of [['pilot','اختبار — منفصل'],['production','إنتاج — للمستخدمين']]){const o=el('option',t);o.value=v;scope.append(o)}const kind=el('select');for(const v of ['content','database']){const o=el('option',v);o.value=v;kind.append(o)}const key=el('input');key.placeholder='Draft ID';const out=el('p');
 for(const active of [true,false]){const b=el('button',active?'نشر':'إلغاء النشر');b.onclick=async()=>{if(!confirm(scope.value==='production'?'تأكيد تعديل محتوى الإنتاج للمستخدمين؟':'تأكيد العملية في نطاق الاختبار المنفصل؟'))return;b.disabled=true;try{await window.appcoreCatalogPublish(kind.value,key.value,active,true,scope.value);out.textContent='تم حفظ حالة النشر — '+scope.value}catch(e){out.textContent=e.message}finally{b.disabled=false}};p.append(b)}p.append(scope,kind,key,out);return p;
}

function omegaRenewPanel(a){
 const p=card('تجديد صلاحية الإعدادات','تجديد الإعدادات المنشورة دون تغيير قيمها');
 const out=el('p');for(const platform of (a.id==='exmore'?['android']:['android','web'])){
 const b=el('button','Renew '+platform);b.onclick=async()=>{if(!confirm('تجديد الإعدادات الحالية؟'))return;b.disabled=true;try{out.textContent='Revision '+await window.appcoreOmegaRenew(a.id,platform)}catch(e){out.textContent=e.message}finally{b.disabled=false}};p.append(b)}p.append(out);return p;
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
  out.replaceChildren(message,document.createTextNode(' '),check);
 }catch(e){out.textContent=e.message}finally{b.disabled=false}};return b;
}
function operationsNotificationPanel(a){
 const p=card('إشعارات FCM — اختبار حقيقي','إنشاء طلب لا يرسل شيئاً. الإرسال إلى موضوع الاختبار فقط بعد اعتماد طلب التشغيل من AppCore؛ يتطلب تفعيل جسر العمليات. لا تستخدم بيانات خاصة.');
 const form=el('form'),title=el('input'),body=el('textarea'),button=el('button','إنشاء طلب اختبار'),out=el('p',''),list=el('div'),load=el('button','عرض الطلبات');
 title.required=body.required=true;title.maxLength=100;body.maxLength=1000;title.placeholder='العنوان';body.placeholder='الرسالة';out.setAttribute('role','status');
 const link=el('a','فتح GitHub Actions لاعتماد الطلب');link.href='https://github.com/drkarimelshenawy/AppCore/actions/workflows/appcore-operations.yml';link.target='_blank';link.rel='noopener noreferrer';
 form.append(title,body,button);p.append(form,out,link,load,list);
 form.onsubmit=async e=>{e.preventDefault();if(!confirm('إنشاء طلب لإشعارات الاختبار فقط؟'))return;button.disabled=true;try{const id=await window.appcoreOperationalQueue(a.id,'queue',{title:title.value,body:body.value,confirm:true});out.textContent='معرف الطلب: '+id+' — لم يُرسل بعد';form.reset()}catch{out.textContent='تعذر إنشاء الطلب'}finally{button.disabled=false}};
 load.onclick=async()=>{load.disabled=true;try{const rows=await window.appcoreOperationalQueue(a.id,'list');list.replaceChildren();for(const r of rows){const line=el('div');line.append(el('p',r.id+' — '+r.status+' — '+(r.createdAt?.toDate?.()?.toLocaleString()||'')));if(r.status==='queued'){const cancel=el('button','إلغاء الطلب');cancel.onclick=async()=>{if(!confirm('إلغاء الطلب؟'))return;cancel.disabled=true;try{await window.appcoreOperationalQueue(a.id,'cancel',{id:r.id,confirm:true});line.textContent='تم إلغاء الطلب'}catch{line.append(el('p','تعذر الإلغاء؛ قد يكون الإرسال بدأ'))}finally{cancel.disabled=false}};line.append(cancel,approvedOperationButton('notify',r.id,out))}list.append(line)}if(!rows.length)list.append(el('p','لا توجد طلبات'))}catch{list.textContent='تعذر تحميل الطلبات'}finally{load.disabled=false}};
 return p;
}

function operationsDiagnosticsPanel(a){
 const p=card('التشخيص والأداء','جمع اختياري على Android. استيراد GA4 إلى إحصائيات AppCore يحتاج إعداد Property وStream. استيراد الأعطال والأداء يعتمد على جداول BigQuery المفعّلة والمتحقق منها.');
 const link=el('a','فتح مشروع Firebase لعرض Crashlytics وPerformance');link.href='https://console.firebase.google.com/project/appcore-2026/overview';link.target='_blank';link.rel='noopener noreferrer';p.append(link);const out=el('p','');out.setAttribute('role','status');for(const [operation,label] of [['health','فحص الخدمات'],['analytics','مزامنة الإحصائيات'],['diagnostics','مزامنة التشخيص'],['cycle','دورة المراقبة']]){const b=approvedOperationButton(operation,'',out);b.textContent=label;p.append(b)}p.append(out);return p;
}

function registeredDevicePanel(a){
 const p=card('التثبيتات المسجلة اختيارياً','Android فقط — أحدث 100 سجل، ليست إجمالي المستخدمين أو أجهزة موثقة الهوية. لا تعرض معرفات Firebase.');
 const btn=el('button','تحميل التسجيلات'),out=el('div');out.setAttribute('role','status');p.append(btn,out);
 btn.onclick=async()=>{btn.disabled=true;try{const v=await window.appcoreRegisteredDevices(a.id);out.replaceChildren(el('p',v.active24h+' نشط خلال 24 ساعة من '+v.sampled+' في العينة'));for(const r of v.rows)out.append(el('p',r.platform+' — '+r.versionCode+' — '+(r.lastSeen?.toDate?.()?.toLocaleString()||'—')))}catch{out.textContent='تعذر تحميل التسجيلات'}finally{btn.disabled=false}};
 return p;
}

function webPushPanel(){
 const p=card('إشعارات Web — اختبار لجهاز واحد','اختر اشتراكاً؛ إنشاء الطلب لا يرسل الإشعار. اعتمد التشغيل من AppCore بعد تفعيل جسر العمليات. لا تضع بيانات خاصة.');
 const select=el('select'),title=el('input'),body=el('textarea'),load=el('button','تحميل الاشتراكات'),send=el('button','إنشاء طلب'),jobs=el('button','عرض الطلبات'),out=el('p'),list=el('div');title.placeholder='العنوان';body.placeholder='الرسالة';title.maxLength=100;body.maxLength=1000;send.disabled=true;
 load.onclick=async()=>{load.disabled=true;send.disabled=true;try{select.replaceChildren();for(const r of await window.appcoreWebPush('list')){const o=el('option',r.id.slice(0,8)+'… — '+r.updatedAt?.toDate?.()?.toLocaleString());o.value=r.id;select.append(o)}send.disabled=!select.options.length;out.textContent=select.options.length+' اشتراك في العينة'}catch{out.textContent='تعذر التحميل'}finally{load.disabled=false}};
 send.onclick=async()=>{if(!confirm('إنشاء اختبار لاشتراك واحد؟'))return;send.disabled=true;try{out.textContent='معرف الطلب: '+await window.appcoreWebPush('queue',{uid:select.value,title:title.value,body:body.value,confirm:true})+' — لم يرسل بعد'}catch{out.textContent='تعذر إنشاء الطلب'}finally{send.disabled=!select.options.length}};
 jobs.onclick=async()=>{jobs.disabled=true;try{list.replaceChildren();for(const r of await window.appcoreWebPush('jobs')){const line=el('div');line.append(el('p',r.id+' — '+r.status));if(r.status==='queued'){const b=el('button','إلغاء');b.onclick=async()=>{if(!confirm('إلغاء الطلب؟'))return;b.disabled=true;try{await window.appcoreWebPush('cancel',{id:r.id,confirm:true});line.textContent='أُلغي الطلب'}catch{line.append(el('p','تعذر الإلغاء'))}};line.append(b,approvedOperationButton('webnotify',r.id,out))}list.append(line)}}catch{list.textContent='تعذر التحميل'}finally{jobs.disabled=false}};
 p.append(load,select,title,body,send,out,jobs,list);return p;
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
 else if(kind==='crashes'){const rows=result?.issues||[];box.append(rows.length?badge(rows.length+' سجلات في العينة','info'):empty('لا توجد سجلات أعطال مستوردة مؤكدة. لا يعني ذلك عدم وجود أعطال.'))}
 else if(kind==='web'){box.append(el('p','نتيجة الفحص المباشر — راجع الاستجابة أدناه.'))}
 else if(kind==='audit'||kind==='alerts'||kind==='content'||kind==='database'){const rows=result?.entries||result?.alerts||result?.rows||result?.items||result?.drafts||[];if(Array.isArray(rows)){box.append(el('p',rows.length+' سجلات في الاستجابة'));for(const r of rows){const c=card(String(r.title||r.action||r.id||'سجل'),String(r.id||''));if(r.status)c.append(badge(r.status,'neutral'));if(r.revision!==undefined)c.append(el('span','Revision '+r.revision,'tag'));if(r.body)c.append(el('p',String(r.body).slice(0,600)));if(r.createdAt?.toDate)c.append(el('small',r.createdAt.toDate().toLocaleString()));box.append(c)}}}
 box.append(rawDetails(result));return box
}

function keepAlivePanel(){
 const panel=card('صُنّاع الحياة · Supabase','آخر دورة موثقة وموعد التشغيل بتوقيت القاهرة');
 const summary=el('div');
 const countdown=el('p');
 const controls=el('div');
 const history=el('ol');
 const alerts=el('ol');
 const schedule=el('input');
 schedule.setAttribute('aria-label','جدولة بصيغة JSON');
 schedule.value='{"mode":"interval","hours":8}';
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
   el('p',state.blocked?'سبب التوقف · '+state.blocked:'')
  );
  alerts.replaceChildren(...(state.alerts??[]).map(alert=>el('li',fmt(alert.at)+' · '+alert.severity+' · '+alert.reason+' · '+(alert.delivery??'local'))));
  history.replaceChildren(...state.history.map(run=>el('li',fmt(run.completedAt)+' · '+run.status+' · '+run.attempts+' محاولة'+(run.code?' · '+run.code:''))));
 }
 async function send(operation){
  if(busy)return;
  busy=true;
  for(const button of panel.querySelectorAll('button'))button.disabled=true;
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
  finally{busy=false;for(const button of panel.querySelectorAll('button'))button.disabled=false;}
 }
 const guardianAdvanced=el('div');
 for(const [operation,label] of [[null,'تحديث الحالة'],['enable','تشغيل'],['disable','إيقاف'],
  ['pause','إيقاف مؤقت'],['resume','استئناف'],['run','تشغيل الآن'],['reset','إعادة ضبط الخطأ'],['test','اختبار الاتصال'],['verify','تحقق من آخر دورة'],['schedule','حفظ الجدولة'],['budget','حفظ حد الاستهلاك']]){
  const button=action(label,()=>{if(['disable','enable','pause','resume','reset','schedule','budget'].includes(operation)&&!confirm(label+'؟'))return;return send(operation)},operation==='run');
  (operation===null||operation==='run'?controls:guardianAdvanced).append(button);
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
 panel.append(summary,countdown,controls,disclosure('التنبيهات الوقائية',alerts),disclosure('سجل الدورات',history),disclosure('خيارات الحارس المتقدمة',options,schedule,budgetInput,guardianAdvanced,register,probe,services));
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
 panel.append(version,code,url,sha,publish,out);return panel;
}

function sonaInstallationsPanel(){
 const p=card('أجهزة صُنّاع الحياة المسجلة تلقائيًا','تسجيل مستقل بعد إذن الإشعارات؛ لا أسماء أو بيانات حالات. تعرض أحدث 100 جهاز.'),out=el('div');
 const load=action('عرض الأجهزة',async()=>{
  load.disabled=true;
  try{
   const rows=await window.appcoreSonaInstallations();out.replaceChildren();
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
    row.append(title,body,send);out.append(row);
   }
  }catch{out.replaceChildren(el('p','تعذر تحميل الأجهزة.'))}finally{load.disabled=false;}
 });
 p.append(load,out);return p;
}

function simpleDeviceDirectory(){
 const panel=card('الأجهزة وأجهزتي','الأجهزة المسماة ليست إثبات ملكية. النتائج عينة حديثة.'),app=simpleAppSelect(a=>simpleOptions(a).length),filter=simpleSelect([['all','كل التثبيتات'],['named','أجهزتي (المسماة)']],'عرض'),platform=simpleSelect([['all','جميع المنصات'],['android','Android'],['web','Web']],'المنصة'),out=el('div'),load=action('عرض الأجهزة',async()=>{
  load.disabled=true;out.textContent='جارٍ التحميل...';try{
   const {directoryRows,mergeDirectory,validAlias}=await import('./device-directory.mjs');let rows=[];
   app.disabled=true;
   if(app.value==='sona3')rows=directoryRows(app.value,'installation',await window.appcoreSonaInstallations());
   else {const result=await window.appcoreRegisteredDevices(app.value);rows=directoryRows(app.value,'registered',result.rows);if(app.value==='3al-tabloh')rows.push(...directoryRows(app.value,'subscription',(await window.appcoreWebPush('list')).map(r=>({...r,platform:'web'}))))}
   const legacy=app.value==='hatchtracker'?{paired:[],registrations:[]}:await window.appcoreSimpleLegacyDevices(app.value);
   rows.push(...directoryRows(app.value,'paired',legacy.paired),...directoryRows(app.value,'administrative',legacy.registrations));
   const aliases=await window.appcoreSimpleAliases(app.value);
   out.replaceChildren();for(const r of mergeDirectory(rows)){const row=el('div',undefined,'service-row'),name=el('input');name.maxLength=60;name.placeholder='اسم الجهاز في أجهزتي';name.setAttribute('aria-label','اسم الجهاز');const sourceKey=r.key.slice(r.key.indexOf(':')+1);
    const paired=r.source==='paired'?await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sourceKey)):null;
    const aliasKey=paired?'paired:'+Array.from(new Uint8Array(paired),b=>b.toString(16).padStart(2,'0')).join(''):sourceKey;
    name.value=aliases[aliasKey]||'';
    row.dataset.platform=r.platform;row.dataset.named=String(!!name.value);row.append(el('strong',name.value||tr('جهاز غير مسمى')),el('span',(({registered:'تثبيت',installation:'تثبيت',subscription:'اشتراك Web',paired:'ربط قديم',administrative:'سجل إدارة'})[r.source]||r.source)+' · '+(r.platform==='unknown'?'منصة غير متاحة':r.platform)+' · '+(r.version===null?'الإصدار غير متاح':r.version)+' · '+(r.lastSeen?.toDate?.()?.toLocaleString()||'وقت الاتصال غير متاح')));
    if(r.identityVerified){const save=action('حفظ الاسم',async()=>{save.disabled=true;try{await window.appcoreSimpleAliases(r.app,aliasKey,validAlias(name.value));save.textContent='حُفظ في أجهزتي';row.dataset.named=String(!!name.value);row.querySelector('strong').textContent=name.value||tr('جهاز غير مسمى');applyFilter()}catch{save.textContent='تعذر حفظ الاسم'}finally{save.disabled=false}});row.append(disclosure('تسمية الجهاز',name,save))}out.append(row)
   }if(!rows.length)out.append(empty('لا توجد سجلات في العينة. لا يعني ذلك عدم وجود مستخدمين.'));
  }catch(e){out.textContent=friendlyError(e)}finally{load.disabled=false;app.disabled=false;applyFilter()}
 });function applyFilter(){const rows=[...out.querySelectorAll('[data-platform]')];for(const row of rows)row.hidden=(filter.value==='named'&&row.dataset.named!=='true')||(platform.value!=='all'&&row.dataset.platform!==platform.value);out.querySelector('.daily-filter-empty')?.remove();if(rows.length&&!rows.some(r=>!r.hidden)){const msg=empty('لا توجد أجهزة مطابقة للتصفية.');msg.classList.add('daily-filter-empty');out.append(msg)}}filter.onchange=platform.onchange=applyFilter;app.onchange=()=>{out.replaceChildren();load.click()};panel.append(dailyField('التطبيق',app),dailyField('عرض',filter),dailyField('المنصة',platform),load,out);return panel;
}
function simpleContentPanel(){
 const p=card('المحتوى','اختر التطبيق لإدارة إعلان الاختبار أو المحتوى المدعوم.');
 const app=simpleAppSelect(a=>simpleOptions(a).length);
 const area=el('div');
 app.onchange=()=>{
  const a=apps.find(x=>x.id===app.value);
  area.replaceChildren();
  if(!a)return;
  area.append(bulletinPanel(a));
  if(a.id==='3al-tabloh'&&permitted(a,'database'))area.append(disclosure('الكتالوجات العامة (متقدم)',catalogPublishPanel()));
 };
 p.append(dailyField('التطبيق',app),area);
 app.onchange();
 return p;
}
function connectionSetupPanel(){
 const p=card('التحقق بعد الإضافة','اختر التطبيق ثم افحص مسار الاتصال المتاح له.');
 const app=simpleAppSelect(),out=simpleStatus(p);
 const check=action('فحص الاتصال',async()=>{
  check.disabled=true;
  const target=apps.find(a=>a.id===app.value);
  try{
   if(!target||!simpleOptions(target).length){out.textContent='السجل محفوظ. يلزم إعداد اتصال معتمد لهذا التطبيق.';return}
   await window.appcoreCheckGateway(target.id);
   out.textContent='تمت قراءة سجل التطبيق من البوابة بحساب الإدارة.';
  }catch(error){out.textContent=friendlyError(error)}finally{check.disabled=false}
 });
 p.append(app,check);return p;
}
function simpleAppMetrics(){
 const p=card('الإصدارات والمستخدمون','أحدث عينة يومية لكل منصة. لا نجمع المستخدمين بين المنصات.');
 const app=simpleAppSelect(a=>simpleOptions(a).length),out=el('div');
 const load=action('عرض الملخص',async()=>{
  const id=app.value;
  if(!id)return;
  load.disabled=true;app.disabled=true;
  try{
   const [release,summary]=await Promise.allSettled([
    window.appcoreSimpleOverview(id),
    id==='sona3'?window.appcoreSona3DailyAnalytics():window.appcoreCall('getAnalyticsSummary',{appId:id})
   ]);
   out.replaceChildren();
   if(release.status==='rejected')out.append(el('p','تعذرت قراءة سجلات الإصدارات'));
   else for(const [platform,record] of Object.entries(release.value||{})){
    out.append(el('p',(platform==='web'?'Web':'Android')+' · '+(record?record.version+(record.stopped?' · التوزيع متوقف':''):'لا يوجد سجل إصدار منشور')));
   }
   if(summary.status==='rejected'){out.append(empty('تعذرت قراءة الإحصائيات لهذا التطبيق.'));return}
   const data=summary.value;
   const last=rows=>rows?.filter(r=>Number.isSafeInteger(r.activeUsers)).at(-1);
   for(const platform of simpleOptions(apps.find(a=>a.id===id))){
    const row=last(id==='sona3'?data[platform]:platform==='web'?data.web?.rows:data.rows);
    out.append(el('p',(platform==='web'?'Web':'Android')+' · '+(row?row.activeUsers+' مستخدم نشط · '+(row.day||row.id):'لا توجد عينة مؤكدة')));
   }
  }finally{load.disabled=false;app.disabled=false}
 });
 p.append(app,load,out);
 return p;
}

function capabilityPanel(a,platform){
 const panel=card('قدرات التكامل V2','إعلانات التطبيقات لا تثبت التنفيذ الفعلي ولا تتيح صلاحيات جديدة.'),out=el('div');
 const english=document.documentElement.lang==='en',t=(ar,en)=>english?en:ar;
 if(english){panel.querySelector('h2')?.replaceChildren('V2 integration capabilities');}
 const load=action(t('اكتشاف القدرات المعلنة','Discover declared capabilities'),async()=>{
  load.disabled=true;out.replaceChildren();
  const targets=platform.value==='all'?simpleOptions(a):[platform.value];
  try{
   for(const k of targets){
    const v=await window.appcoreSimpleCapabilities(a.id,k);
    if(!panel.isConnected)return;
    const names={'required-update-v2':t('التحديث الإجباري','Required updates'),'safe-web-activation-v2':t('تحديث سريع للتطبيق','Quick app update'),'notification-receipts-v2':t('إثبات استلام الإشعار','Notification receipts'),'registration-v2':t('التسجيل التلقائي','Automatic registration'),'remote-config-v2':t('التحكم عن بعد V2','Remote control V2')};
    out.append(el('strong',k==='web'?'Web':'Android'));
    out.append(el('p',v.sampled?t('أحدث عينة: ','Recent sample: ')+v.sampled:t('لا توجد إعلانات قدرات من التطبيقات حتى الآن.','No client capability reports yet.')));
    for(const x of v.features)out.append(el('p',names[x.key]+' · '+(x.declared?t('مُعلن ذاتيًا من ','Self-declared by ')+x.declared:t('ينتظر إعلان التطبيق','Awaiting client declaration'))));
   }
  }catch(e){out.append(el('p',friendlyError(e)))}finally{load.disabled=false}
 });
 panel.append(load,out);return panel;
}

function simpleMaintenancePanel(){
 const english=document.documentElement.lang==='en',t=(ar,en)=>english?en:ar;
 const panel=card(t('عمليات المتابعة','Monitoring operations'),t('طلب الفحص أو المزامنة ومتابعة سجل التشغيل بعد إعادة فتح AppCore.','Start checks or sync and review workflow receipts after reopening AppCore.'));
 const out=el('p'),history=el('div'),api=()=>window.appcoreSimpleMaintenance;
 const names={health:t('فحص الخدمات','Check services'),analytics:t('مزامنة الإحصائيات','Sync analytics'),diagnostics:t('مزامنة التشخيص','Sync diagnostics'),cycle:t('فحص ومزامنة شاملة','Check and sync all')};
 const labels={queued:t('محفوظ','Queued'),dispatching:t('جارٍ طلب التشغيل','Dispatching'),dispatched:t('طُلب التشغيل','Requested'),uncertain:t('تعذر تأكيد التشغيل','Unconfirmed'),completed:t('انتهى التشغيل','Workflow ended'),cancelled:t('ملغى','Cancelled'),abandoned:t('أُغلق سجل المتابعة دون تأكيد','Receipt closed without confirmation')};
 const refresh=action(t('عرض سجل العمليات','Show operation history'),()=>reload());
 async function reload(){
  refresh.disabled=true;
  try{
   const rows=await api().list();history.replaceChildren();
   if(!rows.length)history.append(el('p',t('لا توجد عمليات محفوظة.','No saved operations.')));
   for(const row of rows){
    const item=el('div',undefined,'service-row');
    item.append(el('span',names[row.operation]+' · '+labels[row.phase]+(row.conclusion?' · '+(row.conclusion==='success'?t('نجح التشغيل','Workflow succeeded'):t('لم ينجح التشغيل','Workflow did not succeed')):'')));
    const button=(label,fn)=>action(label,async e=>{const control=e.currentTarget;control.disabled=true;try{await fn();await reload()}catch(error){out.textContent=friendlyError(error)}finally{control.disabled=false}});
    if(row.phase==='queued'){
     item.append(button(t('استئناف','Resume'),()=>api().run(row.id)),button(t('إلغاء','Cancel'),()=>api().cancel(row.id)));
    }
    if(row.phase==='dispatched')item.append(button(t('تحقق من النتيجة','Check result'),()=>api().refresh(row.id)));
    if(['uncertain','dispatching'].includes(row.phase))item.append(button(t('إغلاق المتابعة','Close receipt'),()=>{if(confirm(t('لم يتم تأكيد التشغيل. إغلاق السجل لا يلغي عملية قد تكون بدأت. هل تريد المتابعة؟','Execution is unconfirmed. Closing the receipt does not cancel a running job. Continue?')))return api().abandon(row.id,true)}));
    history.append(item);
   }
  }catch(e){out.textContent=friendlyError(e)}finally{refresh.disabled=false}
 }
 const extra=el('div');const receipts=disclosure(t('سجل العمليات','Operation history'),refresh,history);
 for(const [key,label] of Object.entries(names)){
  const button=action(label,async()=>{if(!confirm(t('هل تريد تشغيل ','Start ')+label+'؟'))return;button.disabled=true;
   try{await api().submit(key,true);out.textContent=t('حُفظ طلب التشغيل. راجع السجل للتحقق من النتيجة.','Request saved. Review its receipt for the result.');receipts.open=true;await reload()}
   catch(e){out.textContent=friendlyError(e)}finally{button.disabled=false}
  },key==='cycle');if(key==='cycle'){button.textContent=t('فحص شامل الآن','Full check now');panel.append(button)}else extra.append(button);
 }
 panel.append(out,receipts,disclosure(t('عمليات منفصلة (اختياري)','Individual operations (optional)'),extra));return panel;
}

function simpleBroadcastPanel(onSent=()=>{}){
 const en=document.documentElement.lang==='en',t=(a,b)=>en?b:a,p=card(t('إشعارات عامة','General notifications'),t('للأجهزة المشتركة في الإشعارات العامة فقط. لا تُرسل أي بيانات خاصة.','Only opted-in general notification subscriptions. Never send private data.'));
 const app=simpleAppSelect(a=>simpleOptions(a).length&&permitted(a,'notifications')),platform=simpleSelect([],'المنصة'),audience=simpleSelect([['all',t('جميع المشتركين المؤهلين','All eligible subscriptions')],['version',t('إصدار معين','Specific version')]],t('المستلمون','Audience')),version=el('input'),title=el('input'),body=el('textarea'),out=el('p'),preview=el('div',undefined,'simple-preview');
 version.type='number';version.min='1';version.step='1';title.maxLength=80;body.maxLength=400;
 const label=(name,node)=>{const l=el('label',name);l.append(node);return l};
 const versionRow=label(t('رقم الإصدار المستهدف','Target version code'),version);
 let caps={},generation=0,ready=false;
 const send=action(t('معاينة الإشعار العام','Preview general notification'),async()=>{
  if(!platform.value||!title.value.trim()||!body.value.trim())return;
  const code=audience.value==='version'?Number(version.value):0;
  if(audience.value==='version'&&(!Number.isSafeInteger(code)||code<1)){out.textContent=t('حدد رقم الإصدار الصحيح.','Enter a valid version code.');return}
  if(!ready){preview.replaceChildren(el('strong',title.value),el('p',body.value),el('p',app.selectedOptions[0].textContent+' · '+platform.selectedOptions[0].textContent+' · '+audience.selectedOptions[0].textContent+(code?' · '+code:'')));ready=true;send.textContent=t('تأكيد الإرسال العام','Confirm general send');return}
  if(!confirm(t('إرسال رسالة عامة لكل المشتركين المحددين؟','Send this general message to all selected subscriptions?')))return;
  send.disabled=true;
  try{await window.appcoreSimpleNotifications.submit({app:app.value,platform:platform.value,audience:audience.value,versionCode:code,title:title.value,body:body.value,confirm:true});out.textContent=t('حُفظ الطلب. افتح سجل الإشعارات للتحقق من النتيجة.','Request saved. Check notification history.');onSent();}
  catch(e){out.textContent=friendlyError(e)}
  finally{reset()}
 },true);
 function reset(){ready=false;preview.replaceChildren();send.textContent=t('معاينة الإشعار العام','Preview general notification');send.disabled=!platform.value}
 function options(){
  platform.replaceChildren();const candidates=simpleOptions(apps.find(a=>a.id===app.value)),available=candidates.filter(k=>caps[k]?.[audience.value]);
  for(const k of available){const o=el('option',k==='web'?'Web':'Android');o.value=k;platform.append(o)}
  if(candidates.length>1&&available.length===candidates.length){const o=el('option',t('جميع المنصات','All platforms'));o.value='all';platform.append(o)}
  versionRow.hidden=audience.value!=='version';reset();out.textContent=available.length?t('القدرة متحققة لهذه المنصات. لا يمكن تأكيد عدد المستلمين من المواضيع.','Verified capability on listed platforms. Topic membership totals are unavailable.'):t('الإرسال العام ينتظر اعتماد تكامل التطبيق والمنصة.','General sends await verified app integration.');
 }
 async function load(){const g=++generation;caps={};options();try{const v=await window.appcoreBroadcastCapabilities(app.value);if(g===generation){caps=v;options()}}catch{if(g===generation)out.textContent=t('تعذر التحقق من القدرات.','Capabilities unavailable.')}}
 app.onchange=load;audience.onchange=options;platform.onchange=title.oninput=body.oninput=version.oninput=reset;
 p.classList.add('daily-flow');p.append(dailyStep(1,'اختيار التطبيق والمستلم',label('التطبيق',app),label(t('المستلمون','Audience'),audience),label('المنصة',platform),versionRow),dailyStep(2,'كتابة الرسالة',label('العنوان',title),label('المحتوى',body)),dailyStep(3,'المعاينة والإرسال',preview,send,out));
 void load();return p;
}

function registeredAccounts(){
 const t=(ar,en)=>document.documentElement.lang==='en'?en:ar;
 heading(t('الحسابات المسجلة','Registered Accounts'),t('حسابات Google الموثقة، منفصلة عن الأجهزة.','Verified Google identities, separate from installations.'),'Registered Accounts');
 if(!connected){main.append(empty(t('سجل الدخول بحساب المالك.','Sign in as owner.')));return}
 const projects=[['exmore','ExMore',true],['altabloh','3al-Tabloh',true],['hatchtracker','HatchTracker',true],['sona3','Sona3',false]];
 const config=card(t('التحكم المركزي','Central controls'),t('التكوين المطلوب لكل تطبيق؛ حفظ الإعداد لا يعني اعتماد التكامل أو النشر.','Requested configuration per app; saving does not approve integration or deployment.'));
 for(const [id,name,proposed] of projects){
  const row=el('div',undefined,'accounts-toggle-row'),labels=el('div'),state=el('small',t('جارٍ التحقق…','Checking…')),toggle=el('button',undefined,'accounts-toggle');
  labels.append(el('strong',name),state);toggle.type='button';toggle.setAttribute('role','switch');toggle.setAttribute('aria-label',name+' Registered Accounts');toggle.setAttribute('aria-checked','false');toggle.disabled=true;row.append(labels,toggle);config.append(row);
  let enabled=false;
  function showState(v){enabled=v.enabled;toggle.setAttribute('aria-checked',String(enabled));const base=v.configured?(enabled?t('مطلوب التفعيل','Requested on'):t('متوقف','Off')):t('لم يُضبط بعد','Not configured');state.textContent=base+' · '+(v.integrationApproved?t('عقد البوابة معتمد؛ يلزم اختبار الاتصال','Gateway contract approved; live connection must be verified'):t('التكامل غير معتمد','Integration not approved'))+(v.configured?'':' · '+(proposed?t('المقترح: تشغيل','Proposed: on'):t('المقترح: إيقاف','Proposed: off')));}
  async function refresh(){toggle.disabled=true;try{const v=await window.appcoreAccountSetting(id);if(!config.isConnected||!connected)return;showState(v);toggle.disabled=false}catch{state.textContent=t('تعذر التحقق من الإعداد','Setting unavailable');toggle.disabled=true}}
  toggle.onclick=async()=>{if(toggle.disabled)return;const target=!enabled;if(!confirm(target?t('حفظ طلب تفعيل رصد الحسابات لهذا التطبيق؟ لا ينشر هذا التغيير أي كود.','Save the requested account registration setting? This does not deploy code.'):t('إيقاف طلب التسجيل؟ تظل السجلات السابقة متاحة للحذف.','Disable registration request? Existing records remain available for deletion.')))return;toggle.disabled=true;try{const v=await window.appcoreSetAccountSetting(id,target);if(config.isConnected&&connected)showState(v)}catch{state.textContent=t('لم يتأكد الحفظ؛ أعد فتح الصفحة.','Save not confirmed; reopen this page.');return}finally{if(config.isConnected&&connected&&state.textContent!==t('لم يتأكد الحفظ؛ أعد فتح الصفحة.','Save not confirmed; reopen this page.'))toggle.disabled=false}};
  queueMicrotask(refresh);
 }
 main.append(config);
 const panel=card(t('دليل الحسابات','Account directory'),t('بيانات خاصة بالمالك. المنصة والإصدار معلنان من العميل.','Owner-only data. Platform and version are client-reported.'));
 const select=el('select'),out=el('div'),status=el('p'),search=el('input');
 select.setAttribute('aria-label',t('التطبيق','Application'));for(const [id,name] of projects){const opt=el('option',name);opt.value=id;select.append(opt)}select.value='hatchtracker';
 const load=action(t('تحميل الحسابات','Load accounts'),()=>fetchPage(null),true),next=action(t('الصفحة التالية','Next page'),()=>fetchPage(cursor));next.disabled=true;
 status.setAttribute('role','status');search.type='search';search.placeholder=t('بحث في الصفحة الحالية','Search current page');search.setAttribute('aria-label',search.placeholder);
 let cursor=null,current=null,rows=[],busy=false,sequence=0;
 const date=v=>v?.toDate?v.toDate().toLocaleString(): '—';
 function render(){out.replaceChildren();const q=search.value.trim().toLocaleLowerCase();const matches=rows.filter(r=>[r.email,r.displayName].some(x=>String(x||'').toLocaleLowerCase().includes(q)));
 if(!matches.length){out.append(empty(t('لا توجد نتائج في الصفحة الحالية','No matching accounts on this page')));return}
 for(const r of matches){const item=el('section',undefined,'card'),name=el('h3'),email=el('p');name.textContent=r.displayName||'—';email.textContent=r.email||'—';email.dir='ltr';
 item.append(name,email,el('p',projects.find(p=>p[0]===r.project)?.[1]+' · '+r.platform+' · v'+r.versionCode),el('p',t('أول دخول: ','First sign-in: ')+date(r.firstSeen)),el('p',t('آخر دخول: ','Last sign-in: ')+date(r.lastSeen)));
 const remove=action(t('حذف سجل الحساب','Delete account record'),async()=>{if(busy||!confirm(t('حذف السجل بناءً على طلب صاحبه؟ يبقى مؤشر حذف محدود لمنع إعادة التسجيل دون موافقة جديدة. لا يحذف حساب Google أو بيانات العمل.','Delete at the account holder’s request? A minimal deletion marker prevents registration without fresh consent. Google and workspace data are not deleted.')))return;remove.disabled=true;busy=true;select.disabled=load.disabled=next.disabled=true;try{await window.appcoreDeleteRegisteredAccount(r.project,r.id,true);if(!panel.isConnected||!connected)return;busy=false;await fetchPage(current)}catch{if(panel.isConnected&&connected){rows=[];out.replaceChildren();status.textContent=t('تعذر تأكيد الحذف؛ أعد تحميل الحسابات.','Deletion not confirmed; reload accounts.')}}finally{busy=false;remove.disabled=false;select.disabled=load.disabled=false;next.disabled=!cursor}});item.append(remove);out.append(item)}}
 async function fetchPage(after){if(busy)return;const ticket=++sequence,project=select.value;busy=true;select.disabled=load.disabled=next.disabled=true;out.replaceChildren();rows=[];status.textContent=t('جارٍ التحميل…','Loading…');try{const result=await window.appcoreRegisteredAccounts(project,after);if(ticket!==sequence||!panel.isConnected||!connected)return;rows=result.rows.map(r=>({...r,project}));current=after;cursor=result.next;status.textContent=t('عدد الحسابات في الصفحة: ','Accounts on page: ')+rows.length;render()}catch{cursor=null;status.textContent=t('تعذر قراءة الحسابات؛ تحقق من الصلاحيات والقواعد.','Could not read accounts; verify permissions and rules.')}finally{busy=false;select.disabled=load.disabled=false;next.disabled=!cursor}}
 select.onchange=()=>{sequence++;cursor=current=null;rows=[];out.replaceChildren();next.disabled=true;status.textContent='';};search.oninput=render;panel.append(select,search,load,next,status,out);main.append(panel)
}

function appcoreAbout(){
 const t=(ar,en)=>document.documentElement.lang==='en'?en:ar;
 const head=heading(t('عن المنظومة','About'),t('الهوية والتعريف بمنظومة AppCore','AppCore identity and information'),'About');
 head.append(action(t('الرئيسية','Home'),()=>navigate('overview')));
 const panel=el('section',undefined,'appcore-about');
 const logo=el('img',undefined,'about-brand-logo');logo.src='./brand.svg';logo.alt='AppCore';logo.width=96;logo.height=96;
 const name=el('h2','AppCore','about-brand-name');name.dir='ltr';
 const subtitle=el('p','SIMPLE · Control Center','about-brand-subtitle');subtitle.dir='ltr';
 const tagline=el('p','One Core. All Apps.','about-tagline');tagline.dir='ltr';
 const description=el('p',t('منظومة مركزية لإدارة تطبيقاتك وأجهزتها وإصداراتها وإشعاراتها وتكاملاتها من مكان واحد.','A central workspace for managing your applications, devices, releases, notifications and integrations.'),'about-description');
 const credit=el('div',undefined,'about-developer');
 for(const [theme,file] of [['dark','ka-light.png'],['light','ka-dark.png']]){const img=el('img',undefined,'about-ka about-ka-'+theme);img.src='./'+file;img.alt='K.A';img.width=96;img.height=91;credit.append(img)}
 const label=el('p','Developed by K.A','about-credit');label.dir='ltr';credit.append(label);
 const rights=el('p','© 2026 K.A — All rights reserved.','about-rights');rights.dir='ltr';
 panel.append(logo,name,subtitle,tagline,description,credit,rights);main.append(panel);
}
