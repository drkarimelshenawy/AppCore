import {canonicalProjectId} from './identity.mjs';
import {distributionChoices} from './release-distribution.mjs';
import {localizedPresentation,presentationLimits} from './release-presentation.mjs';
import {isCentralAsset} from './apk-trust.mjs';
import {approvedApks} from './verified-apks.mjs';
import {discoverReleases,inspectSelectedApk,matchAttestation,verifyWebMarker} from './release-sources.mjs';

export function releaseManager({el,card,action,select,apps,scopeApp,api,production,onNotify,english = false,verification,stageApk,listRequests}) {
  const t = (ar,en) => english ? en : ar;
  const panel = card(t('مركز الإصدارات','Release manager'),t('أربع خطوات لنشر تحديث جديد.','Four steps to publish an update.'));
  const app = select(apps.map(a => [a.id,a.name || a.id]),t('التطبيق','Application'));
  if (apps.some(a => a.id === scopeApp)) app.value = scopeApp;
  const platform = select([],t('المنصة','Platform'));
  const channel = select(distributionChoices({production,english}),t('نوع الإصدار','Release type'));
  const distributionHint=el('p',undefined,'release-step-description');
  panel.classList.add('release-simple');
  const source=select([['github',t('إصدار من GitHub','GitHub release')],['file',t('ملف APK من الجهاز','APK from device')]],t('مصدر التحديث','Update source'));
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
  const finalStatus=el('p');finalStatus.setAttribute('role','status');
  let reviewed=false,loading=false,writing=false;
  const current = el('p'), metadata = el('p'), technical=el('details'), technicalText=el('p');
  technical.append(el('summary',t('تفاصيل فنية (اختياري)','Technical details (optional)')),technicalText);technical.hidden=true;
  const notify=action(t('تجهيز إشعار الإصدار','Prepare release notification'),()=>{
    if(published&&channel.value==='production'&&!published.stopped)onNotify(app.value,published);
  });
  notify.hidden=true;
  const emergency=el('div'),stopNow=action(t('إيقاف توزيع V2 الآن','Stop V2 distribution now'),()=>emergencyAction('stop')),removeEnforcement=action(t('إلغاء الإلزام الآن','Remove required update now'),()=>emergencyAction('remove-enforcement'));
  emergency.append(stopNow,removeEnforcement);emergency.hidden=true;
  async function emergencyAction(command){if(!published||!confirm(t('تغيير سياسة الإصدار المنشور فقط؟ لن تتغير تحديثات V1.','Change the published V2 policy only? V1 is unaffected.')))return;await run(async()=>{published=await api(command,{...target(),confirm:true,expectedRevision:published.revision});invalidate();current.textContent=t('الإصدار المنشور: ','Published: ')+describe(published);report(t('تم حفظ سياسة الإصدار المنشور.','Published policy saved.'));});void load();}
  const wrap = (label,node) => {const row=el('label',label);row.append(node);return row};
  let staged=null, verificationState='not-requested';
  let selected, candidates=[], published=null, draft=null, generation=0, busy=false;
  const isHatch=()=>app.value==='hatchtracker';
  const target = () => ({app:app.value,platform:platform.value,channel:isHatch()?'production':channel.value});
  let dynamic=[];
  const pins = () => [...approvedApks,...dynamic].filter(a=>a.projectId===canonicalProjectId(app.value));
  const option = (s,value,label) => {const node=el('option',label);node.value=value;s.append(node)};
  const report = message => { (writing?finalStatus:status).textContent=message; };
  function invalidate(){reviewed=false;preview.hidden=true;finalStatus.textContent='';publish.disabled=true;}
  function updateButtons(){save.disabled=busy||loading||!selected;publish.disabled=busy||loading||!selected||!reviewed;previewMessage.disabled=busy||loading||!selected;}
  function display(value) {
    if(value)verificationState='verified';
    if(selected!==value)invalidate();
    selected=value;
    updateAssetLabels();
    metadata.textContent=value ? value.versionName+' ('+value.versionCode+')'+(value.size ? ' · '+(value.size/1048576).toFixed(2)+' MB · '+t('تم التحقق من الملف والتوقيع','APK and signature verified') : ' · '+t('تم التحقق من الإصدار','Version verified')) : '';
    technical.hidden=!value;technical.open=false;
    technicalText.textContent=value?(value.applicationId||'')+' · '+(value.sha256||'')+' · '+(value.signerSha256||'')+' · '+value.url:'';
    const central=!!(value&&isCentralAsset(canonicalProjectId(app.value),value.url,value.sha256));legacy.disabled=busy||loading||central;if(central)legacy.checked=false;
    updateButtons();
    refreshSource();
    notify.hidden=!published||channel.value!=='production'||published.stopped;
    emergency.hidden=!published;stopNow.disabled=busy||loading||!published||published.stopped;removeEnforcement.disabled=busy||loading||!published||!(published.minimumVersion||['required','deadline'].includes(published.mode));
  }
  const describe = record => record ? record.versionName+' ('+record.versionCode+') · '+(record.stopped?t('التوزيع متوقف','Distribution stopped'):record.mode) : t('لا يوجد إصدار منشور من هذا النوع.','No published release of this type.');
  async function load() {
    const request=++generation, scope=target();
    loading=true;invalidate();display(null); published=draft=null; current.textContent='';report(t('جارٍ تحميل بيانات الإصدار...','Loading release details...'));
    mode.value='optional';minimum.value='0';available.value=deadline.value=notes.value='';stopped.checked=false;policyChanged(false);
    for(const node of Object.values(messages))node.value='';preview.hidden=true;
    if (!scope.app || !scope.platform){loading=false;updateButtons();return;}
    try {
      const [live,work]=await Promise.all([api('read',scope),api('readDraft',scope)]);
      if (request!==generation) return;
      published=live; draft=work;report('');
      current.textContent=t('الإصدار المنشور: ','Published: ')+describe(live);
      const saved=work && (!live || work.updatedAt?.toMillis?.()>live.updatedAt?.toMillis?.()) ? work : live;
      const simpleExmore=['exmore','hatchtracker'].includes(scope.app);
      mode.value=simpleExmore?'optional':saved?.mode || 'optional';minimum.value=simpleExmore?0:saved?.minimumVersion || 0;
      const localDate = ms => {if (!ms) return '';const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
      available.value=simpleExmore?'':localDate(saved?.availableAt);deadline.value=simpleExmore?'':localDate(saved?.mandatoryAt);
      stopped.checked=saved?.stopped===true;notes.value=saved?.notes||'';
      for(const [key,node] of Object.entries(messages))node.value=saved?.[key]||'';
      if(saved?.minimumVersion||saved?.stopped||saved?.availableAt&&saved.mode!=='scheduled'||saved?.mandatoryAt&&saved.mode!=='deadline')advanced.open=true;
      policyChanged(false);
      if (scope.platform==='android' && saved) {
        let value=pins().find(a=>a.url===saved.url && a.versionCode===saved.versionCode);
        if(!value&&saved.sha256&&verification){const result=await verification('read',scope.app,saved);value=result.record;}
        if(request===generation)display(value);
      }
    } catch {if(request===generation)report(t('تعذر قراءة بيانات نوع الإصدار. تحقق من الاتصال والصلاحيات.','Could not read this release type. Check authentication and access rules.'))}
    finally{if(request===generation){loading=false;display(selected);}}
  }
  async function run(fn) {
    if(busy||loading)return;
    busy=true;
    for(const node of [app,platform,channel,source,assets,file,discover,requestCheck,followCheck,upload,showRequests,pending,mode,minimum,available,deadline,stopped,legacy,notes,...Object.values(messages),previewMessage,save,publish,stopNow,removeEnforcement])node.disabled=true;
    try{await fn()}catch(error){report(error.message==='Revision conflict'?t('عُدّل السجل في جلسة أخرى. أعد تحميل بيانات الإصدار.','Another session changed this record. Reload the release.'):t('تعذر إكمال الإجراء: ','Action failed: ')+error.message)}
    finally{
      busy=false;
      for(const node of [app,platform,channel,source,assets,file,discover,requestCheck,followCheck,upload,showRequests,pending,mode,minimum,available,deadline,stopped,legacy,notes,...Object.values(messages)])node.disabled=false;
      display(selected);
    }
  }
  const discover = action(t('جلب إصدارات GitHub','Discover GitHub releases'),()=>run(async()=>{
    if(platform.value==='web'){
      display(await verifyWebMarker(canonicalProjectId(app.value)));
      report(t('تم التحقق من إصدار Web على الموقع.','Web version verified on its deployed host.'));
      return;
    }
    staged=null;verificationState='not-requested';display(null);candidates=await discoverReleases(canonicalProjectId(app.value));
    assets.replaceChildren();option(assets,'',t('اختر إصدارًا','Select a release'));
    for(const [i,c] of candidates.entries())option(assets,String(i),c.name+(matchAttestation(c,pins())?' ✓':t(' — بانتظار اعتماد التوقيع',' — signer verification pending')));
    updateAssetLabels();
    report(candidates.length?t('اختر الإصدار المطلوب ثم اطلب الفحص.','Choose a release. It will be verified before publication.'):t('لم يعثر GitHub على ملفات APK عامة.','GitHub returned no public APK assets.'));
  }));
  const awaiting=new Set(['queued','queued-or-processed','requested','unconfirmed']);
  const requestable=new Set(['not-requested','retryable','busy','trust-required']);
  function activeCandidate(){return staged||(source.value==='github'&&assets.value!==''?candidates[Number(assets.value)]:null)}
  function updateAssetLabels(){
    for(const [i,c] of candidates.entries()){const o=assets.options[i+1];if(!o)continue;const verified=matchAttestation(c,pins());const active=source.value==='github'&&assets.value===String(i)&&!staged;
      o.textContent=c.name+' — '+(verified?t('تم الفحص ✓','Verified ✓'):active&&awaiting.has(verificationState)?t('بانتظار نتيجة الفحص','Awaiting check'):t('لم يُعتمد بعد','Not verified'));}
  }
  function showVerification(result){
    verificationState=result.record?'verified':result.status||'unconfirmed';
    if(result.record){if(!dynamic.some(x=>x.projectId===result.record.projectId&&x.sha256===result.record.sha256))dynamic.push(result.record);display(result.record);report(t('تم فحص التوقيع والملف بنجاح.','Signature and APK verified.'));return;}
    const descriptions={
      'not-requested':t('لم يُطلب الفحص بعد.','Verification not requested.'),
      'queued':t('طلب الفحص محفوظ — بانتظار النتيجة.','Verification queued — awaiting result.'),
      'queued-or-processed':t('الطلب محفوظ — تابع النتيجة.','Request saved — check result.'),
      'requested':t('جارٍ الفحص — بانتظار نتيجة الخادم.','Verification requested — awaiting result.'),
      'busy':t('الخادم مشغول، أعد طلب الفحص لاحقًا.','Runner busy; request verification later.'),
      'unconfirmed':t('لم يتأكد بدء الفحص؛ تابع النتيجة أولًا.','Dispatch unconfirmed; check result first.'),
      'trust-required':t('شهادة توقيع التطبيق تحتاج اعتمادًا رسميًا قبل إعادة الفحص.','Official signer approval required before retry.'),
      'retryable':t('تعذر تنزيل الملف؛ يمكنك إعادة طلب الفحص.','Download failed; request verification again.'),
      'rejected':t('رُفض الملف: الهوية أو التوقيع أو البصمة غير متوافقة.','Rejected: identity, signature or digest mismatch.')};
    report(descriptions[verificationState]||t('نتيجة الفحص غير مؤكدة.','Verification result uncertain.'));display(null);
  }
  const requestCheck=action(t('طلب الفحص','Request verification'),()=>run(async()=>{
    const candidate=activeCandidate();if(!candidate||!verification||!requestable.has(verificationState))return;
    if(!confirm(t('طلب فحص الملف دون نشر سياسة تحديث؟','Request APK verification without publishing an update policy?')))return;
    verificationState='requested';report(t('جارٍ طلب الفحص…','Requesting verification…'));refreshSource();
    try{showVerification(await verification('request',app.value,{...candidate,confirm:true}));}catch(error){verificationState='unconfirmed';refreshSource();throw error;}
  }));
  const followCheck=action(t('متابعة الفحص','Check verification result'),()=>run(async()=>{
    const candidate=activeCandidate();if(!candidate||!verification||!awaiting.has(verificationState))return;
    report(t('جارٍ متابعة نتيجة الفحص…','Checking verification result…'));
    showVerification(await verification('read',app.value,candidate));
  }));
  assets.onchange=()=>run(async()=>{
    staged=null;verificationState='not-requested';report('');display(null);
    if(assets.value==='')return;
    const candidate=candidates[Number(assets.value)],match=matchAttestation(candidate,pins());
    if(match){showVerification({record:match});return;}
    if(!verification||!/^sha256:[a-f0-9]{64}$/.test(candidate.digest||'')){verificationState='unsupported';report(t('لا توجد بصمة موثوقة لهذا الملف. اختر ملفًا آخر أو ارفعه من جهازك.','No trusted digest. Choose another asset or upload from your device.'));return;}
    try{showVerification(await verification('read',app.value,candidate));}catch(error){verificationState='unconfirmed';throw error;}
  });
  const upload=action(t('رفع ملف APK','Upload APK'),()=>run(async()=>{
    if(isHatch()||!stageApk||!verification||!file.files[0])return;
    if(!confirm(t('رفع الملف كمسودة خاصة ثم إتاحة ملف التوزيع العام فقط إذا نجح الفحص؟ لن يُنشر تحديث للمستخدمين الآن.','Stage the APK privately and make only the distribution file public after verification? This does not publish an update policy.')))return;
    staged=await stageApk(app.value,file.files[0],true);verificationState='not-requested';
    showVerification(await verification('read',app.value,staged));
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
    staged=pending.value===''?null:savedRequests[Number(pending.value)];assets.value='';verificationState='not-requested';display(null);
    if(!staged||!verification)return;
    try{showVerification(await verification('read',app.value,staged));}catch(error){verificationState='unconfirmed';throw error;}
  });
  file.onchange=()=>run(async()=>{
    verificationState='not-requested';display(null);staged=null;
    try{display(await inspectSelectedApk(file.files[0],pins()));report(t('الملف مطابق للإصدار الموقّع المعتمد.','File matches the verified signed release.'));}
    catch(error){if(!file.files[0]||!stageApk||!production)throw error;report(t('ملف جديد: ارفع APK ثم اطلب الفحص.','New file: use Upload and verify APK.'));}
  });
  async function write(command){
    if(!selected||command==='publish'&&!reviewed)return;
    writing=true;finalStatus.textContent='';
    try{await run(async()=>{
      if(!selected)return;
      if(mode.value==='deadline'&&!deadline.value){report(t('حدد موعد بدء الإلزام أولًا.','Choose the required-from date first.'));return;}
      if(mode.value==='scheduled'&&!available.value){report(t('حدد موعد النشر أولًا.','Choose the publication date first.'));return;}
      const policy={mode:mode.value,minimumVersion:Number(minimum.value),availableAt:available.value?Date.parse(available.value):0,
        mandatoryAt:deadline.value?Date.parse(deadline.value):0,stopped:stopped.checked};
      if(command==='publish' && !confirm(t('تأكيد نشر الإصدار والسياسة: '+channel.selectedOptions[0].textContent+'؟','Publish this release and policy to '+channel.value+'?'))) return;
      const result=await api(command,{...target(),policy,url:selected.url,versionCode:selected.versionCode,
        sha256:selected.sha256,presentation:Object.fromEntries(Object.entries(messages).map(([k,v])=>[k,v.value])),expectedRevision:(command==='prepare'?draft:published)?.revision||0,notes:notes.value,confirm:true,legacy:!isHatch()&&legacy.checked});
      if(command==='prepare')draft=result;
      else {published=result;reviewed=false;current.textContent=t('الإصدار المنشور: ','Published: ')+describe(result)}
      report(command==='prepare'?t('حُفظت المسودة.','Draft saved.'):t('نُشر سجل الإصدار. التطبيق يحتاج دعم v2 لتطبيق هذه السياسة.','Release record published. Clients need v2 support for this policy.'));
    });}finally{writing=false;}
  }
  for(const [key,label] of Object.entries({titleAr:'عنوان التحديث بالعربية / Arabic title',titleEn:'English title',messageAr:'رسالة التحديث بالعربية / Arabic message',messageEn:'English message',notesEn:'English release notes'}))messageFields.append(wrap(label,messages[key]));
  const previewMessage=action(t('معاينة رسالة التحديث','Preview update message'),()=>{
    if(!selected)return;
    if(mode.value==='deadline'&&!deadline.value){finalStatus.textContent=t('حدد موعد بدء الإلزام أولًا.','Choose the required-from date first.');return;}
    if(mode.value==='scheduled'&&!available.value){finalStatus.textContent=t('حدد موعد النشر أولًا.','Choose the publication date first.');return;}
    const content=localizedPresentation({...Object.fromEntries(Object.entries(messages).map(([k,v])=>[k,v.value])),notes:notes.value},english?'en':'ar');
    preview.replaceChildren(el('p',app.selectedOptions[0]?.textContent+' · '+platform.selectedOptions[0]?.textContent+' · '+channel.selectedOptions[0]?.textContent),el('p',t('نوع التحديث: ','Policy: ')+mode.selectedOptions[0]?.textContent),...(deadline.value?[el('p',t('موعد الإلزام: ','Required from: ')+deadline.value.replace('T',' '))]:[]),...(available.value?[el('p',t('موعد الإتاحة: ','Available from: ')+available.value.replace('T',' '))]:[]),...(minimum.value!=='0'?[el('p',t('الحد الأدنى: ','Minimum version: ')+minimum.value)]:[]),...(stopped.checked?[el('p',t('تنبيه: التوزيع متوقف','Warning: distribution stopped'))]:[]),...(legacy.checked?[el('p',t('يشمل التطبيق الحالي (تحديث اختياري)','Includes current Android client (optional)'))]:[]),el('strong',content.title),el('p',selected?selected.versionName+(selected.size?' · '+(selected.size/1048576).toFixed(2)+' MB':''):t('لم يُحدد إصدار','No release selected')),el('p',content.message),el('p',content.notes),el('p',platform.value==='web'?t('تحديث سريع للتطبيق','Quick app update'):t('تحديث الآن','Update now')));
    preview.hidden=false;reviewed=true;updateButtons();
  });
  const save=action(t('حفظ المسودة','Save draft'),()=>write('prepare'));
  const publish=action(t('اعتماد ونشر الإصدار','Approve and publish'),()=>write('publish'),true);
  const apkRow=wrap(t('اختيار ملف APK من الجهاز','Signed APK from a verified release'),file);
  const ghRow=wrap(t('ملفات GitHub','GitHub assets'),assets);
  const legacyRow=wrap(t('نشر اختياري أيضًا للنسخ القديمة V1 (سجل مستقل)','Also publish optional update to legacy Android clients (independent V1 record)'),legacy);
  const sourceRow=wrap(t('طريقة اختيار الإصدار','Choose release source'),source);
  const deadlineRow=wrap(t('موعد بدء الإلزام','Required from'),deadline);
  const availableRow=wrap(t('موعد الإتاحة','Available from'),available);
  const advanced=el('details',undefined,'release-advanced');advanced.append(el('summary',t('خيارات متقدمة','Advanced options')));
  const history=el('details',undefined,'release-advanced');history.append(el('summary',t('طلبات الفحص السابقة','Previous verification requests')),showRequests,pending);
  const moreTiming=el('details');moreTiming.append(el('summary',t('جدولة النشر (اختياري)','Publication schedule (optional)')));
  const timing=el('div');
  function refreshSource(){
    const web=platform.value==='web',github=source.value==='github';
    if(isHatch())source.value='github';
    sourceRow.hidden=web||isHatch();discover.hidden=!web&&!github;
    for(const node of [source,discover,assets,file,requestCheck,followCheck,upload,showRequests,pending,mode,minimum,available,deadline,stopped,notes,...Object.values(messages)])node.disabled=busy||loading;
    ghRow.hidden=web||!github||!candidates.length;
    const candidate=activeCandidate(),eligible=!web&&!selected&&!!verification&&!!candidate&&(!!staged||/^sha256:[a-f0-9]{64}$/.test(candidate.digest||''));
    requestCheck.hidden=!eligible||!requestable.has(verificationState);followCheck.hidden=!eligible||!awaiting.has(verificationState);
    requestCheck.textContent=verificationState==='not-requested'?t('طلب الفحص','Request verification'):t('إعادة طلب الفحص','Request verification again');
    updateAssetLabels();
    apkRow.hidden=isHatch()||web||github;upload.hidden=isHatch()||web||github||!production||!stageApk||!file.files.length||!!selected||!!staged;
    history.hidden=web||!listRequests;pending.hidden=!savedRequests.length;
  }
  function policyChanged(reset=true){
    if(reset){if(mode.value!=='deadline')deadline.value='';invalidate();}
    if(['exmore','hatchtracker'].includes(app.value)){mode.value='optional';minimum.value='0';available.value=deadline.value='';deadlineRow.hidden=true;moreTiming.append(availableRow);moreTiming.hidden=true;timing.hidden=true;minimumRow.hidden=true;return;}
    timing.hidden=false;minimumRow.hidden=false;
    deadlineRow.hidden=mode.value!=='deadline'&&!deadline.value;
    if(mode.value==='scheduled'){timing.append(availableRow);moreTiming.hidden=true;}
    else{moreTiming.append(availableRow);moreTiming.hidden=false;}
    if(available.value&&mode.value!=='scheduled'){advanced.open=true;moreTiming.open=true;}
  }
  function clearSource(){verificationState='not-requested';candidates=[];assets.replaceChildren();file.value='';staged=null;pending.value='';display(null);report('');refreshSource();}
  source.onchange=clearSource;mode.onchange=()=>policyChanged();
  for(const node of [minimum,available,deadline,stopped,legacy,notes,...Object.values(messages)])node.addEventListener('input',invalidate);
  function step(number,title,description){const section=el('section',undefined,'release-step');const heading=el('div',undefined,'release-step-heading');heading.append(el('span',String(number),'release-step-number'),el('h3',title));section.append(heading);if(description)section.append(el('p',description,'release-step-description'));return section;}
  function platformChanged(){
    mode.replaceChildren();
    const modes=[['optional',t('اختياري','Optional')],['required',t('إجباري للخدمات المتصلة','Required for online services')],
      ['deadline',t('اختياري ثم إجباري','Optional until deadline')],['scheduled',t('مجدول','Scheduled')],
      ...(platform.value==='web'?[['silent',t('تحديث سريع للتطبيق','Quick app update')]]:[])];
    for(const [key,label] of (['exmore','hatchtracker'].includes(app.value)?modes.slice(0,1):modes))option(mode,key,label);
    verificationState='not-requested';candidates=[];assets.replaceChildren();file.value='';staged=null;legacy.checked=false;
    pending.replaceChildren();savedRequests=[];advanced.open=false;history.open=false;messageFields.open=false;moreTiming.open=false;
    legacyRow.hidden=isHatch()||channel.value!=='production'||platform.value!=='android';
    discover.textContent=platform.value==='web'?t('التحقق من النسخة المنشورة','Verify deployed version'):t('جلب إصدارات GitHub','Discover GitHub releases');
    refreshSource();policyChanged(false);void load();
  }
  app.onchange=()=>{const choices=distributionChoices({production,hatchtracker:isHatch(),english});channel.replaceChildren();for(const [value,label] of choices)option(channel,value,label);channel.value=choices[0][0];if(isHatch())source.value='github';distributionHint.textContent=isHatch()?t('HatchTracker يستخدم التوزيع النهائي المعتمد فقط. النشر يحتاج الفحص والتأكيد.','HatchTracker uses the approved final distribution only. Verification and confirmation required.'):production?t('النهائية للمستخدمين، والتجريبية لنطاق الاختبار فقط.','Final releases are for users; QA releases are restricted to testing.'):t('هذا النطاق يسمح بالاختبار فقط.','This environment permits testing only.');platform.replaceChildren();for(const p of apps.find(a=>a.id===app.value)?.platforms||[])option(platform,p,p==='web'?'Web':'Android');platformChanged()};
  platform.onchange=channel.onchange=platformChanged;
  const one=step(1,t('اختيار التطبيق','Choose application'));
  const scope=el('div',undefined,'release-scope');scope.append(wrap(t('التطبيق','Application'),app),wrap(t('المنصة','Platform'),platform),wrap(t('نوع الإصدار','Release type'),channel));one.append(scope,distributionHint,current,emergency);
  const two=step(2,t('اختيار الإصدار','Choose release'),t('اختر طريقة واحدة. AppCore يفحص الملف قبل النشر.','Choose one source. AppCore verifies the file before publication.'));
  two.append(sourceRow,discover,ghRow,apkRow,upload,requestCheck,followCheck,status,metadata,technical,history);
  const three=step(3,t('نوع التحديث والمميزات','Update type and release notes'));
  notes.placeholder=t('اكتب المميزات والتحسينات الجديدة (اختياري)','New features and improvements (optional)');
  three.append(wrap(t('سياسة التحديث','Update policy'),mode),deadlineRow,timing,wrap(t('ملاحظات الإصدار','Release notes'),notes));
  const minimumRow=wrap(t('الحد الأدنى للإصدار','Minimum version code'),minimum);
  advanced.append(minimumRow,moreTiming,wrap(t('إيقاف التوزيع','Stop distribution'),stopped),messageFields,legacyRow);
  const four=step(4,t('المعاينة والنشر','Review and publish'),t('راجع النطاق والسياسة. الحفظ لا ينشر التحديث. سياسات V2 لا تتحكم في إصدارات V1 القديمة.','Review scope and policy before publishing. Saving a draft does not publish.'));
  const buttons=el('div',undefined,'release-actions');buttons.append(save,publish,notify);four.append(previewMessage,preview,buttons,finalStatus);
  panel.append(one,two,three,advanced,four);
  app.onchange();
  return panel;
}
