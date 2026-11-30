import {canonicalProjectId} from './identity.mjs';
import {localizedPresentation,presentationLimits} from './release-presentation.mjs';
import {isCentralAsset} from './apk-trust.mjs';
import {approvedApks} from './verified-apks.mjs';
import {discoverReleases,inspectSelectedApk,matchAttestation,verifyWebMarker} from './release-sources.mjs';

export function releaseManager({el,card,action,select,apps,scopeApp,api,production,onNotify,english = false,verification,stageApk,listRequests}) {
  const t = (ar,en) => english ? en : ar;
  const panel = card(t('مركز الإصدارات','Release manager'),t('اختر التطبيق والمنصة وقناة النشر.','Choose an application, platform and release channel.'));
  const app = select(apps.map(a => [a.id,a.name || a.id]),t('التطبيق','Application'));
  if (apps.some(a => a.id === scopeApp)) app.value = scopeApp;
  const platform = select([],t('المنصة','Platform'));
  const channel = select([['pilot',t('اختبار','Pilot')],...(production ? [['production',t('إنتاج','Production')]] : [])],t('القناة','Channel'));
  const assets = select([],t('الإصدار من GitHub','GitHub release'));
  const file = el('input'); file.type='file'; file.accept='.apk'; file.setAttribute('aria-label',t('اختيار APK','Choose APK'));
  const mode = select([],t('سياسة التحديث','Update policy'));
  const minimum = el('input');minimum.type='number';minimum.min='0';minimum.step='1';minimum.value='0';
  const available = el('input');available.type='datetime-local';
  const deadline = el('input');deadline.type='datetime-local';
  const stopped = el('input');stopped.type='checkbox';
  const legacy = el('input');legacy.type='checkbox';
  const notes = el('textarea');notes.maxLength=2000;
  const messages=Object.fromEntries(Object.entries(presentationLimits).map(([key,max])=>{
    const node=el(key.includes('title')?'input':'textarea');node.maxLength=max;return [key,node];
  }));
  const messageFields=el('details');messageFields.append(el('summary',t('رسالة التحديث (اختياري)','Update message (optional)')));
  const preview=el('div',undefined,'simple-preview');preview.hidden=true;
  const status = el('p');status.setAttribute('role','status');
  const current = el('p'), metadata = el('p'), technical=el('details'), technicalText=el('p');
  technical.append(el('summary',t('تفاصيل فنية (اختياري)','Technical details (optional)')),technicalText);technical.hidden=true;
  const notify=action(t('تجهيز إشعار الإصدار','Prepare release notification'),()=>{
    if(published&&channel.value==='production'&&!published.stopped)onNotify(app.value,published);
  });
  notify.hidden=true;
  const wrap = (label,node) => {const row=el('label',label);row.append(node);return row};
  let staged=null;
  let selected, candidates=[], published=null, draft=null, generation=0, busy=false;
  const target = () => ({app:app.value,platform:platform.value,channel:channel.value});
  let dynamic=[];
  const pins = () => [...approvedApks,...dynamic].filter(a=>a.projectId===canonicalProjectId(app.value));
  const option = (s,value,label) => {const node=el('option',label);node.value=value;s.append(node)};
  const report = message => {status.textContent=message};
  function display(value) {
    selected=value;
    metadata.textContent=value ? value.versionName+' ('+value.versionCode+')'+(value.size ? ' · '+(value.size/1048576).toFixed(2)+' MB · '+t('تم التحقق من الملف والتوقيع','APK and signature verified') : ' · '+t('تم التحقق من الإصدار','Version verified')) : '';
    technical.hidden=!value;technical.open=false;
    technicalText.textContent=value?(value.applicationId||'')+' · '+(value.sha256||'')+' · '+(value.signerSha256||'')+' · '+value.url:'';
    legacy.disabled=!!(value&&isCentralAsset(canonicalProjectId(app.value),value.url,value.sha256));if(legacy.disabled)legacy.checked=false;
    save.disabled=publish.disabled=busy || !selected;
    notify.hidden=!published||channel.value!=='production'||published.stopped;
  }
  const describe = record => record ? record.versionName+' ('+record.versionCode+') · '+(record.stopped?t('التوزيع متوقف','Distribution stopped'):record.mode) : t('لا يوجد إصدار منشور في هذه القناة.','No published release in this channel.');
  async function load() {
    const request=++generation, scope=target();
    display(null); published=draft=null; current.textContent='';report('');
    mode.value='optional';minimum.value='0';available.value=deadline.value=notes.value='';stopped.checked=false;
    for(const node of Object.values(messages))node.value='';preview.hidden=true;
    if (!scope.app || !scope.platform) return;
    try {
      const [live,work]=await Promise.all([api('read',scope),api('readDraft',scope)]);
      if (request!==generation) return;
      published=live; draft=work;
      current.textContent=t('الإصدار المنشور: ','Published: ')+describe(live);
      const saved=work && (!live || work.updatedAt?.toMillis?.()>live.updatedAt?.toMillis?.()) ? work : live;
      mode.value=saved?.mode || 'optional';minimum.value=saved?.minimumVersion || 0;
      const localDate = ms => {if (!ms) return '';const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
      available.value=localDate(saved?.availableAt);deadline.value=localDate(saved?.mandatoryAt);
      stopped.checked=saved?.stopped===true;notes.value=saved?.notes||'';
      for(const [key,node] of Object.entries(messages))node.value=saved?.[key]||'';
      if (scope.platform==='android' && saved) {
        let value=pins().find(a=>a.url===saved.url && a.versionCode===saved.versionCode);
        if(!value&&saved.sha256&&verification){const result=await verification('read',scope.app,saved);value=result.record;}
        if(request===generation)display(value);
      }
    } catch {if(request===generation)report(t('تعذر قراءة القناة. تحقق من اتصال الحساب وقواعد الوصول.','Could not read this channel. Check authentication and access rules.'))}
  }
  async function run(fn) {
    if(busy)return;
    busy=true;
    for(const node of [app,platform,channel,assets,file,discover,save,publish])node.disabled=true;
    try{await fn()}catch(error){report(error.message==='Revision conflict'?t('عُدّل السجل في جلسة أخرى. أعد تحميل القناة.','Another session changed this record. Reload the channel.'):t('تعذر إكمال الإجراء: ','Action failed: ')+error.message)}
    finally{
      busy=false;
      for(const node of [app,platform,channel,assets,file,discover])node.disabled=false;
      display(selected);
    }
  }
  const discover = action(t('جلب إصدارات GitHub','Discover GitHub releases'),()=>run(async()=>{
    if(platform.value==='web'){
      display(await verifyWebMarker(canonicalProjectId(app.value)));
      report(t('تم التحقق من إصدار Web على الموقع.','Web version verified on its deployed host.'));
      return;
    }
    candidates=await discoverReleases(canonicalProjectId(app.value));
    assets.replaceChildren();option(assets,'',t('اختر إصدارًا','Select a release'));
    for(const [i,c] of candidates.entries())option(assets,String(i),c.name+(matchAttestation(c,pins())?' ✓':t(' — بانتظار اعتماد التوقيع',' — signer verification pending')));
    report(candidates.length?t('اختر ملفًا بعلامة التحقق.','Choose a verified asset.'):t('لم يعثر GitHub على ملفات APK عامة.','GitHub returned no public APK assets.'));
  }));
  const verify=action(t('فحص التوقيع تلقائيًا / متابعة','Verify signature / check result'),()=>run(async()=>{
    const candidate=candidates[Number(assets.value)];
    if(assets.value===''||!candidate||!verification)return;
    let result=await verification('read',app.value,candidate);
    if(!result.record&&['not-requested','queued','retryable','trust-required'].includes(result.status)){
      if(!confirm(t('فحص هذا الملف دون نشره؟','Verify this APK without publishing?')))return;
      result=await verification('request',app.value,{...candidate,confirm:true});
    }
    if(result.record){dynamic.push(result.record);display(result.record);report(t('تم فحص التوقيع والملف بنجاح.','Signature and APK verified.'));}
    else {
      const descriptions={
        'not-requested':t('لم يبدأ الفحص','Not requested'),
        'queued':t('طلب الفحص محفوظ','Verification queued'),
        'queued-or-processed':t('الطلب محفوظ بالفعل','Request already saved'),
        'requested':t('تم طلب تشغيل الفحص','Verification requested'),
        'busy':t('الخادم مشغول، حاول لاحقًا','Runner busy; try later'),
        'unconfirmed':t('تعذر تأكيد تشغيل الفحص، راجع النتيجة','Dispatch unconfirmed; check result'),
        'trust-required':t('شهادة توقيع التطبيق تحتاج اعتمادًا رسميًا مرة واحدة','Official signing identity requires one-time approval'),
        'retryable':t('تعذر تنزيل الملف، يمكن إعادة الفحص','Download failed; verification may be retried'),
        'rejected':t('رُفض الملف: الهوية أو التوقيع أو البصمة غير متوافقة','Rejected: identity, signature or digest mismatch')
      };
      report(t('حالة الفحص: ','Verification: ')+(descriptions[result.status]||t('غير مؤكدة','Unconfirmed')));
    }
  }));
  assets.onchange=()=>run(async()=>{
    report('');display(null);
    if(assets.value==='')return;
    const candidate=candidates[Number(assets.value)];
    let match=matchAttestation(candidate,pins());
    if(!match&&verification&&/^sha256:[a-f0-9]{64}$/.test(candidate.digest||'')){
      const result=await verification('read',app.value,candidate);match=result.record;
      if(match)dynamic.push(match);
    }
    display(match);
    if(!match)report(t('اضغط فحص التوقيع قبل النشر.','Verify the signature before publishing.'));
  });
  const upload=action(t('رفع وفحص APK جديد','Upload and verify new APK'),()=>run(async()=>{
    if(!stageApk||!verification||!file.files[0])return;
    if(!confirm(t('رفع الملف كمسودة خاصة ثم إتاحة ملف التوزيع العام فقط إذا نجح الفحص؟ لن يُنشر تحديث للمستخدمين الآن.','Stage the APK privately and make only the distribution file public after verification? This does not publish an update policy.')))return;
    staged=await stageApk(app.value,file.files[0],true);
    const result=await verification('request',app.value,staged);
    if(result.record){dynamic.push(result.record);display(result.record);}
    report(result.record?t('تم الفحص، ويمكن تجهيز التحديث.','Verified; ready to prepare the update.'):t('طلب الفحص محفوظ. تابع نتيجة الملف قبل نشر التحديث.','Verification requested. Check the result before publishing an update.'));
  }));
  const pending=select([],t('طلبات الفحص المحفوظة','Saved verification requests'));
  let savedRequests=[];
  const showRequests=action(t('عرض الملفات السابقة وطلبات الفحص','Show previous files and checks'),()=>run(async()=>{
    if(!listRequests)return;
    savedRequests=await listRequests(app.value);
    pending.replaceChildren();option(pending,'',t('اختر ملفًا محفوظًا','Choose a saved file'));
    for(const [i,r] of savedRequests.entries())option(pending,String(i),r.url.split('/').at(-1)+' · '+(r.createdAt?.toDate?.()?.toLocaleString()||'')+' · '+(r.size/1048576).toFixed(2)+' MB');
    report(savedRequests.length?t('اختر طلبًا لمتابعته.','Choose a request to resume.'):t('لا توجد طلبات فحص محفوظة.','No saved verification requests.'));
  }));
  pending.onchange=()=>run(async()=>{
    staged=pending.value===''?null:savedRequests[Number(pending.value)];display(null);
    if(!staged||!verification)return;
    const result=await verification('read',app.value,staged);
    if(result.record){dynamic.push(result.record);display(result.record);report(t('تم التحقق من الملف.','APK verified.'));}
    else report(t('تابع فحص الملف المحفوظ.','Check the saved APK.'));
  });
  const checkUpload=action(t('متابعة فحص الملف المرفوع','Check uploaded APK'),()=>run(async()=>{
    if(!staged||!verification)return;
    let result=await verification('read',app.value,staged);
    if(!result.record&&['queued','retryable','trust-required','not-requested'].includes(result.status)&&confirm(t('استئناف فحص نفس الملف؟','Resume verification of the same file?')))result=await verification('request',app.value,staged);
    if(result.record){dynamic.push(result.record);display(result.record);report(t('تم الفحص ويمكن نشر التحديث.','Verified; update can be prepared.'));}
    else report(t('الفحص غير مكتمل. ','Verification incomplete. ')+result.status);
  }));
  file.onchange=()=>run(async()=>{
    display(null);staged=null;
    try{display(await inspectSelectedApk(file.files[0],pins()));report(t('الملف مطابق للإصدار الموقّع المعتمد.','File matches the verified signed release.'));}
    catch(error){if(!file.files[0]||!stageApk||!production)throw error;report(t('ملف جديد: استخدم رفع وفحص APK.','New file: use Upload and verify APK.'));}
  });
  function write(command){
    return run(async()=>{
      if(!selected)return;
      const policy={mode:mode.value,minimumVersion:Number(minimum.value),availableAt:available.value?Date.parse(available.value):0,
        mandatoryAt:deadline.value?Date.parse(deadline.value):0,stopped:stopped.checked};
      if(command==='publish' && !confirm(t('نشر الإصدار والسياسة في قناة '+channel.selectedOptions[0].textContent+'؟','Publish this release and policy to '+channel.value+'?'))) return;
      const result=await api(command,{...target(),policy,url:selected.url,versionCode:selected.versionCode,
        sha256:selected.sha256,presentation:Object.fromEntries(Object.entries(messages).map(([k,v])=>[k,v.value])),expectedRevision:(command==='prepare'?draft:published)?.revision||0,notes:notes.value,confirm:true,legacy:legacy.checked});
      if(command==='prepare')draft=result;
      else {published=result;current.textContent=t('الإصدار المنشور: ','Published: ')+describe(result)}
      report(command==='prepare'?t('حُفظت المسودة.','Draft saved.'):t('نُشر سجل الإصدار. التطبيق يحتاج دعم v2 لتطبيق هذه السياسة.','Release record published. Clients need v2 support for this policy.'));
    });
  }
  for(const [key,label] of Object.entries({titleAr:'عنوان التحديث بالعربية / Arabic title',titleEn:'English title',messageAr:'رسالة التحديث بالعربية / Arabic message',messageEn:'English message',notesEn:'English release notes'}))messageFields.append(wrap(label,messages[key]));
  const previewMessage=action(t('معاينة رسالة التحديث','Preview update message'),()=>{
    const content=localizedPresentation({...Object.fromEntries(Object.entries(messages).map(([k,v])=>[k,v.value])),notes:notes.value},english?'en':'ar');
    preview.replaceChildren(el('strong',content.title),el('p',selected?selected.versionName+(selected.size?' · '+(selected.size/1048576).toFixed(2)+' MB':''):t('لم يُحدد إصدار','No release selected')),el('p',content.message),el('p',content.notes),el('p',platform.value==='web'?t('تحديث سريع للتطبيق','Quick app update'):t('تحديث الآن','Update now')));
    preview.hidden=false;
  });
  const save=action(t('حفظ المسودة','Save draft'),()=>write('prepare'));
  const publish=action(t('اعتماد ونشر الإصدار','Approve and publish'),()=>write('publish'),true);
  const apkRow=wrap(t('اختيار ملف APK من الجهاز','Signed APK from a verified release'),file);
  const ghRow=wrap(t('ملفات GitHub','GitHub assets'),assets);
  const legacyRow=wrap(t('نشر اختيارياً أيضًا لتطبيق Android الحالي','Also publish an optional update to the current Android client'),legacy);
  function platformChanged(){
    mode.replaceChildren();
    for(const [key,label] of [['optional',t('اختياري','Optional')],['required',t('إجباري للخدمات المتصلة','Required for online services')],
      ['deadline',t('اختياري ثم إجباري','Optional until deadline')],['scheduled',t('مجدول','Scheduled')],
      ...(platform.value==='web'?[['silent',t('تحديث سريع للتطبيق','Quick app update')]]:[])])option(mode,key,label);
    assets.replaceChildren();file.value='';staged=null;legacy.checked=false;
    upload.hidden=platform.value==='web'||!production||!stageApk;
    checkUpload.hidden=pending.hidden=showRequests.hidden=platform.value==='web'||!listRequests;
    pending.replaceChildren();savedRequests=[];
    apkRow.hidden=ghRow.hidden=verify.hidden=platform.value==='web';
    legacyRow.hidden=channel.value!=='production'||platform.value!=='android';
    discover.textContent=platform.value==='web'?t('التحقق من النسخة المنشورة','Verify deployed version'):t('جلب إصدارات GitHub','Discover GitHub releases');
    void load();
  }
  app.onchange=()=>{platform.replaceChildren();for(const p of apps.find(a=>a.id===app.value)?.platforms||[])option(platform,p,p==='web'?'Web':'Android');platformChanged()};
  platform.onchange=channel.onchange=platformChanged;
  panel.append(wrap(t('التطبيق','Application'),app),wrap(t('المنصة','Platform'),platform),wrap(t('القناة','Channel'),channel),current,discover,ghRow,verify,apkRow,upload,showRequests,pending,checkUpload,metadata,technical,
    wrap(t('سياسة التحديث','Update policy'),mode),wrap(t('الحد الأدنى للإصدار','Minimum version code'),minimum),
    wrap(t('موعد الإتاحة','Available from'),available),wrap(t('موعد الإلزام','Required from'),deadline),
    wrap(t('إيقاف التوزيع','Stop distribution'),stopped),wrap(t('ملاحظات الإصدار','Release notes'),notes),messageFields,previewMessage,preview,legacyRow,save,publish,notify,status);
  app.onchange();
  return panel;
}
