import {postUpdateSupported,normalizePostUpdateNotice} from './post-update-notice.mjs?v=exmore-103-1';
import {distributionChoices} from './release-distribution.mjs';
import {verificationStages,createVerificationFollower} from './apk-operation-state.mjs?v=operation-timeline-4';
import {canonicalProjectId} from './identity.mjs';
import {localizedPresentation,presentationLimits} from './release-presentation.mjs';
import {isCentralAsset} from './apk-trust.mjs';
import {approvedApks} from './verified-apks.mjs';
import {discoverReleases,inspectSelectedApk,matchAttestation,verifyWebMarker} from './release-sources.mjs';

export function releaseManager({el,card,action,select,apps,scopeApp,fixedApp=false,api,production,onNotify,updateNotify,readNotice,enableNotice,english = false,verification,stageApk,listRequests,observedHistory=new Map()}) {
  const t = (ar,en) => english ? en : ar;
  const panel = card(t('إدارة التحديثات','Update manager'),t('الإصدارات والتوزيع','Releases and distribution'));
  const app = select(apps.map(a => [a.id,a.name || a.id]),t('التطبيق','Application'));
  if (apps.some(a => a.id === scopeApp)) app.value = scopeApp;
  const platform = select([],t('المنصة','Platform'));
  const channel = select(distributionChoices({production,english}),t('نوع الإصدار','Release type'));
  panel.classList.add('release-simple');
  const source=select([['github',t('إصدار من GitHub','GitHub release')],['file',t('ملف APK من الجهاز','APK from device')]],t('مصدر التحديث','Update source'));
  const assets = select([],t('الإصدار من GitHub','GitHub release'));
  const assetSearch=el('input');assetSearch.type='search';assetSearch.placeholder=t('بحث في الإصدارات المتاحة','Search available releases');assetSearch.setAttribute('aria-label',t('بحث في الإصدارات المتاحة','Search available releases'));
  let archiveAssets=false;
  const assetArchive=action(t('عرض أرشيف الإصدارات','Show older releases'),()=>{archiveAssets=!archiveAssets;renderAssetOptions();});
  const assetCount=el('small',undefined,'release-list-count');
  const file = el('input'); file.type='file'; file.accept='.apk'; file.setAttribute('aria-label',t('اختيار APK','Choose APK'));
  const mode = select([],t('سياسة التحديث','Update policy'));
  const minimum = el('input');minimum.type='number';minimum.min='0';minimum.step='1';minimum.value='0';
  const available = el('input');available.type='datetime-local';
  const deadline = el('input');deadline.type='datetime-local';
  const stopped = el('input');stopped.type='checkbox';
  const legacy = el('input');legacy.type='checkbox';
  const notes = el('textarea');notes.maxLength=2000;
  const postUpdateEnabled=el('input');postUpdateEnabled.type='checkbox';
  const postUpdateBody=el('textarea');postUpdateBody.maxLength=2000;
  postUpdateBody.placeholder=t('اكتب الجديد الذي سيظهر بعد تثبيت الإصدار','Write what appears after the installed update');
  const postUpdatePanel=el('div',undefined,'post-update-notice-option');postUpdatePanel.hidden=true;
  const supportsPostUpdate=()=>production&&postUpdateSupported(canonicalProjectId(app.value),platform.value,channel.value);
  const canAttachPostUpdate=()=>supportsPostUpdate()&&!!selected&&(!published||selected.versionCode>published.versionCode);
  function postUpdateValue(){
    return canAttachPostUpdate()?normalizePostUpdateNotice({enabled:postUpdateEnabled.checked,body:postUpdateBody.value},canonicalProjectId(app.value),platform.value,channel.value):null;
  }
  function refreshPostUpdate(){
    postUpdatePanel.hidden=!supportsPostUpdate();
    postUpdateEnabled.disabled=!canAttachPostUpdate()||busy||loading;
    postUpdateBody.hidden=!postUpdateEnabled.checked;
    postUpdateBody.disabled=postUpdateEnabled.disabled||!postUpdateEnabled.checked;
  }
  const messages=Object.fromEntries(Object.entries(presentationLimits).map(([key,max])=>{
    const node=el(key.includes('title')?'input':'textarea');node.maxLength=max;return [key,node];
  }));
  const messageFields=el('details');messageFields.append(el('summary',t('رسالة التحديث (اختياري)','Update message (optional)')));
  const preview=el('div',undefined,'simple-preview');preview.hidden=true;
  const status = el('p');status.setAttribute('role','status');
  const finalStatus=el('p');finalStatus.setAttribute('role','status');
  let reviewed=false,loading=false,writing=false;
  const current = el('div',undefined,'published-release-version'), metadata = el('p'), technical=el('details'), technicalText=el('p');
  const previous=el('details',undefined,'release-observed-history'),previousRows=el('div'),archiveRows=el('div');
  let archiveReadGeneration=0;
  const archiveLoad=action(t('تحميل سجل التوزيع المحفوظ','Load saved publication history'),async()=>{if(archiveLoad.disabled)return;const ticket=++archiveReadGeneration,scope=target();archiveLoad.disabled=true;archiveRows.replaceChildren(el('p',t('جارٍ تحميل السجل…','Loading history…')));try{const rows=await api('history',scope);if(ticket!==archiveReadGeneration||!previous.isConnected)return;if(!Array.isArray(rows)||rows.length>30)throw Error('Invalid archive');archiveRows.replaceChildren();if(!rows.length)archiveRows.append(el('p',t('لا توجد مراجعات نشر مؤرشفة بعد.','No archived publication revisions yet.')));for(const row of rows){const date=row.updatedAt?.toDate?.()?.toLocaleString?.()||'';archiveRows.append(el('p',row.versionName+' ('+row.versionCode+') · '+t('مراجعة ','Revision ')+row.revision+' · '+date+' · '+(row.stopped?t('متوقف وقت التسجيل','Stopped when recorded'):t('غير متوقف وقت التسجيل','Not stopped when recorded'))))}}catch{if(ticket===archiveReadGeneration)archiveRows.replaceChildren(el('p',t('تعذر قراءة السجل المحفوظ.','Saved history unavailable.')))}finally{if(ticket===archiveReadGeneration)archiveLoad.disabled=false}});
  previous.append(el('summary',t('سجل الإصدارات الموزعة','Publication history')),el('small',t('السجل المحفوظ يوثق النشر منذ تفعيله؛ ليس إثباتًا لوصول التحديث للأجهزة. آخر 30 مراجعة.','Saved history records publication since activation; it does not prove delivery. Latest 30 revisions.')),archiveLoad,archiveRows,el('small',t('مراجعات الجلسة الحالية:','Current session observations:')),previousRows);
  function observePublished(record){
    const key=[app.value,platform.value,channel.value].join(':');const list=observedHistory.get(key)||[];
    if(record?.state==='published'&&Number.isSafeInteger(record.versionCode)&&record.versionCode>0){
      const snapshot={versionName:record.versionName,versionCode:record.versionCode,stopped:record.stopped===true,mode:record.mode,revision:record.revision};
      observedHistory.set(key,[snapshot,...list.filter(x=>x.versionCode!==snapshot.versionCode)].slice(0,10));
    }
    previousRows.replaceChildren();const saved=observedHistory.get(key)||[];
    if(!saved.length)previousRows.append(el('p',t('لا توجد مراجعات محفوظة في هذه الجلسة.','No observations in this session.')));
    for(const row of saved)previousRows.append(el('p',row.versionName+' ('+row.versionCode+') · '+(record&&row.versionCode===record.versionCode?t('الإصدار المنشور الحالي','Current published release'):t('شوهد منشورًا سابقًا','Previously observed as published'))+' · '+(row.stopped?t('التوزيع متوقف وقت القراءة','Distribution stopped when observed'):t('التوزيع غير متوقف وقت القراءة','Distribution not stopped when observed'))));
  }
  function confirmRelease(prompt,record){return confirm([app.selectedOptions[0]?.textContent,platform.selectedOptions[0]?.textContent,channel.selectedOptions[0]?.textContent,record?record.versionName+' ('+record.versionCode+')':''].filter(Boolean).join(' · ')+'\n\n'+prompt);}
  technical.append(el('summary',t('تفاصيل فنية (اختياري)','Technical details (optional)')),technicalText);technical.hidden=true;
  let noticeEvidence=null,noticeKey='',noticeJobId='';
  const noticeScope=()=>[app.value,platform.value,channel.value,published?.versionCode].join(':');
  const noticeStatus=el('p',undefined,'published-notice-status');noticeStatus.setAttribute('role','status');noticeStatus.hidden=true;
  const notify=action(t('إعادة إرسال إشعار التحديث','Resend update notice'),()=>run(async()=>{
    if(!published||published.stopped||!canNotify()||!confirmRelease(t('إعادة إرسال إشعار الإصدار '+published.versionName+' للأجهزة الداعمة التي لم تعرضه؟','Resend notice for '+published.versionName+' to supported devices that have not shown it?'),published))return;
    noticeStatus.hidden=false;
    noticeStatus.textContent=await sendUpdateNotice(published,true);
  }));
  notify.classList.add('published-release-resend');
  const refreshNoticeButton=action(t('تحديث حالة الإشعار','Refresh notice status'),()=>run(refreshNotice));
  const enableNoticeButton=action(t('تفعيل إشعارات التحديث','Enable update notices'),()=>run(async()=>{
    if(!enableNotice||!published||!canNotify()||!confirmRelease(t('تفعيل وحدتي التحديثات والإشعارات لهذا التطبيق فقط؟ لن يُرسل إشعار تلقائيًا من هذا الإجراء.','Enable only the required release and notification modules? This does not send a notice.'),published))return;
    await enableNotice(canonicalProjectId(app.value));await refreshNotice();
  }));
  refreshNoticeButton.hidden=enableNoticeButton.hidden=true;
  function noticeMessage(value){
    if(value?.missing?.length)return t('إشعارات التحديث غير مفعلة في إعدادات التطبيق. فعّلها ثم أعد إرسال الإشعار دون إعادة النشر.','Update notices are disabled in app settings. Enable them, then resend without republishing.');
    const messages={
      'not-requested':t('لم يُسجل طلب إشعار لهذا الإصدار.','No notice request recorded for this release.'),
      queued:t('طلب الإشعار محفوظ — بانتظار التشغيل.','Notice queued — waiting for dispatch.'),
      requested:t('تم طلب إرسال الإشعار؛ لم يتأكد قبول FCM بعد.','Dispatch requested; FCM acceptance not confirmed.'),
      sending:t('إرسال الإشعار قيد التنفيذ.','Notice sending.'),
      accepted_by_fcm:t('قبله FCM — وصوله للأجهزة غير مؤكد.','Accepted by FCM — device delivery unconfirmed.'),
      unknown_or_failed:t('تعذر تأكيد إرسال الإشعار.','Notice failed or unconfirmed.'),
      unconfirmed:t('لم يتأكد تشغيل الإشعار.','Dispatch unconfirmed.'),
      cancelled:t('أُلغي طلب الإشعار.','Notice cancelled.'),
      no_eligible_recipients:t('لا توجد أجهزة مؤهلة للإشعار.','No eligible recipients.'),
      disabled:t('إشعارات التحديث غير مفعلة في إعدادات التطبيق.','Update notifications are disabled in app settings.'),
      unavailable:t('تعذر قراءة حالة الإشعار؛ لا يعني ذلك أنه أُرسل.','Notice status unavailable; sending is not confirmed.')
    };return messages[value?.status]||t('حالة الإشعار غير مؤكدة.','Notice status unconfirmed.');
  }
  async function refreshNotice(){
    if(!readNotice||!canNotify()||!published)return;
    const key=noticeScope(),id=noticeKey===key?noticeJobId:'';
    try{const result=await readNotice(canonicalProjectId(app.value),published.versionCode,id);if(key!==noticeScope())return;noticeEvidence=result;noticeKey=key;noticeJobId=result.id||'';}
    catch{if(key!==noticeScope())return;noticeEvidence={status:'unavailable'};noticeKey=key;}
    noticeStatus.hidden=false;noticeStatus.textContent=noticeMessage(noticeEvidence);stages();
  }
  function canNotify(){return !!updateNotify&&production&&platform.value==='android'&&channel.value==='production'}
  async function sendUpdateNotice(record,resend=false){
    try{
      const result=await updateNotify(canonicalProjectId(app.value),record.versionCode,resend);
      noticeEvidence=result;noticeKey=noticeScope();noticeJobId=result.id||'';
      return noticeMessage(result);
    }catch(e){
      noticeKey=noticeScope();noticeJobId='';noticeEvidence={status:e.message==='Update notifications disabled'?'disabled':'unavailable'};
      return noticeMessage(noticeEvidence);
    }
  }
  notify.hidden=true;
  const emergency=el('div',undefined,'published-release-actions'),stopNow=action(t('إيقاف التوزيع','Stop distribution'),()=>emergencyAction('stop')),resumeNow=action(t('استئناف التوزيع','Resume distribution'),()=>emergencyAction('resume')),removeEnforcement=action(t('إلغاء الإلزام','Remove required update'),()=>emergencyAction('remove-enforcement'));
  emergency.append(stopNow,resumeNow,notify,removeEnforcement);emergency.hidden=true;
  async function emergencyAction(command){
    if(!published||!confirmRelease(command==='resume'?t('استئناف توزيع الإصدار المنشور بعد التحقق من صلاحيته؟','Resume the verified published release?'):command==='stop'?t('إيقاف توزيع الإصدار المنشور؟','Stop distribution of the published release?'):t('إلغاء إلزام التحديث المنشور؟','Remove the required-update policy?'),published))return;
    await run(async()=>{
      const prior=published;
      if(command==='resume'){
        if(!prior.stopped)return;
        const policy={mode:prior.mode,minimumVersion:prior.minimumVersion||0,availableAt:prior.availableAt||0,mandatoryAt:prior.mandatoryAt||0,stopped:false};
        published=await api('publish',{...target(),policy,url:prior.url,versionCode:prior.versionCode,sha256:prior.sha256,presentation:Object.fromEntries(Object.keys(presentationLimits).map(k=>[k,prior[k]||''])),expectedRevision:prior.revision,notes:prior.notes||'',confirm:true,legacy:false});
      }else published=await api(command,{...target(),confirm:true,expectedRevision:prior.revision});
      observePublished(published);invalidate();renderPublished(published);report(t('تم حفظ سياسة الإصدار المنشور.','Published policy saved.'));
    });
    void load();
  }
  const wrap = (label,node) => {const row=el('label',label);row.append(node);return row};
  let staged=null, verificationState='not-requested';
  let selected, candidates=[], published=null, generation=0, busy=false, preparedExmore=null;
  const isHatch=()=>['hatchtracker','cashtracker'].includes(app.value);
  const target = () => ({app:app.value,platform:platform.value,channel:isHatch()?'production':channel.value});
  let dynamic=[];
  const pins = () => [...approvedApks,...dynamic].filter(a=>a.projectId===canonicalProjectId(app.value));
  const option = (s,value,label) => {const node=el('option',label);node.value=value;s.append(node)};
  const stageStrip=el('div',undefined,'release-stage-strip verification-timeline');stageStrip.setAttribute('aria-live','polite');
  const latest=el('p',undefined,'release-latest');latest.hidden=true;
  assets.dir='ltr';assets.classList.add('release-apk-select');
  const selectedAssetName=el('p',undefined,'selected-apk-name');selectedAssetName.dir='ltr';selectedAssetName.hidden=true;
  function stages(){
    stageStrip.replaceChildren();const web=platform.value==='web',verified=!!selected;
    const alreadyPublished=verified&&published?.state==='published'&&published.versionCode===selected.versionCode&&published.url===selected.url&&published.sha256===selected.sha256;
    const states=web?[verified?'done':'pending',reviewed?'done':'pending']:verificationStages(verificationState,!!activeCandidate()||!!file.files[0],verified,reviewed,verificationEvidence);
    const previewed=states.pop()==='done'||alreadyPublished;
    states.push(previewed?'done':'pending',alreadyPublished?'published':previewed?'active':'pending');
    const labels=web?[t('التحقق من إصدار Web','Verify Web version'),t('معاينة التحديث','Preview update'),t('الاعتماد والنشر','Approve and publish')]:[t('اختيار الملف','Choose file'),t('تسجيل طلب الفحص','Verification request saved'),t('بدء تشغيل المحرك','Verification runner started'),t('فحص الملف والتوقيع','Verify APK and signature'),t('معاينة التحديث','Preview update'),t('الاعتماد والنشر','Approve and publish')];
    const notice=alreadyPublished&&noticeKey===noticeScope()?noticeEvidence:null;
    if(canNotify()){
      labels.push(t('إشعار التحديث','Update notification'));
      states.push(!alreadyPublished?'pending':notice?.missing?.length||['disabled','unknown_or_failed','cancelled','no_eligible_recipients'].includes(notice?.status)?'failed':notice?.status==='accepted_by_fcm'?'done':['queued','requested','sending'].includes(notice?.status)?'active':notice?.status==='not-requested'?'pending':'unknown');
    }
    refreshNoticeButton.hidden=!readNotice||!canNotify()||!published;
    enableNoticeButton.hidden=!enableNotice||!canNotify()||!published||!(noticeEvidence?.missing?.length||noticeEvidence?.status==='disabled');
    refreshNoticeButton.disabled=enableNoticeButton.disabled=busy||loading;
    for(const [i,label] of labels.entries()){const state=states[i],row=el('span',undefined,'verification-stage');row.dataset.state=state;
      const mark=el('b',({done:'✓',prior:'✓',published:'✓',failed:'!',active:'◷',unknown:'?',pending:'○'})[state],'verification-stage-mark');mark.setAttribute('aria-hidden','true');
      const content=el('span',undefined,'verification-stage-label');const statusLabel=canNotify()&&i===labels.length-1&&alreadyPublished?noticeMessage(notice):state==='active'&&i===(web?2:5)?t('بانتظار الاعتماد','Awaiting approval'):({done:t('تم','Done'),prior:t('فحص سابق مكتمل','Previously verified'),published:t('تم الاعتماد والنشر','Approved and published'),failed:t('لم ينجح','Failed'),active:t('قيد التنفيذ / الانتظار','Running / waiting'),unknown:t('غير مؤكد','Unconfirmed'),pending:t('لم يبدأ','Not started')})[state];
      if(state==='prior')row.title=t('شهادة الفحص معتمدة؛ تفاصيل التشغيل التاريخية غير متاحة.','Trusted attestation exists; historical execution details are unavailable.');
      content.append(el('strong',label),el('small',statusLabel));row.append(mark,content);stageStrip.append(row)}
  }
  const report = message => { (writing?finalStatus:status).textContent=message; };
  function invalidate(){reviewed=false;preview.hidden=true;finalStatus.textContent='';publish.disabled=true;}
  const exmoreProduction=()=>canonicalProjectId(app.value)==='exmore'&&platform.value==='android'&&channel.value==='production';
  const rollbackBlocked=()=>exmoreProduction()&&!!selected&&!!published&&selected.versionCode<published.versionCode;
  const rollbackMessage=()=>t('هذا الملف أقدم من الإصدار المنشور ('+published.versionCode+'). اختر رقم بناء أحدث.','This APK is older than the published build ('+published.versionCode+'). Choose a newer build.');
  function updateButtons(){refreshPostUpdate();publish.disabled=busy||loading||!selected||!reviewed||rollbackBlocked();previewMessage.disabled=busy||loading||!selected||rollbackBlocked();stages();syncWizard();}
  function display(value) {
    if(value)verificationState='verified';
    if(selected!==value){if(selected?.versionCode!==value?.versionCode){postUpdateEnabled.checked=false;postUpdateBody.value=''}invalidate();}
    selected=value;
    updateAssetLabels();
    const chosen=activeCandidate()?.name||(value?.url?value.url.split('/').at(-1):'');
    selectedAssetName.textContent=chosen;selectedAssetName.hidden=!chosen;
    metadata.textContent=value ? value.versionName+' ('+value.versionCode+')'+(value.size ? ' · '+(value.size/1048576).toFixed(2)+' MB · '+t('تم التحقق من الملف والتوقيع','APK and signature verified') : ' · '+t('تم التحقق من الإصدار','Version verified')) : '';
    technical.hidden=!value;technical.open=false;
    technicalText.textContent=value?(value.applicationId||'')+' · '+(value.sha256||'')+' · '+(value.signerSha256||'')+' · '+value.url:'';
    const central=!!(value&&isCentralAsset(canonicalProjectId(app.value),value.url,value.sha256));legacy.disabled=busy||loading||central;if(central)legacy.checked=false;
    updateButtons();
    refreshSource();
    autoHint.hidden=!canNotify();notify.hidden=!canNotify()||!published||published.stopped;notify.disabled=busy||loading||notify.hidden;
    publishedControls.hidden=!published;emergency.hidden=!published;stopNow.hidden=!!published?.stopped;resumeNow.hidden=!published?.stopped;stopNow.disabled=busy||loading||!published||published.stopped;resumeNow.disabled=busy||loading||!published||!published.stopped;removeEnforcement.hidden=!published||!(published.minimumVersion||['required','deadline'].includes(published.mode));removeEnforcement.disabled=busy||loading||removeEnforcement.hidden;
  }
  const describe = record => record ? record.versionName+' ('+record.versionCode+') · '+(record.stopped?t('التوزيع متوقف','Distribution stopped'):record.mode==='required'?t('إجباري للخدمات المتصلة','Required for online services'):record.mode==='optional'?t('اختياري','Optional'):t('سياسة سابقة','Previous policy')) : t('لا يوجد إصدار منشور من هذا النوع.','No published release of this type.');
  function renderPublished(record){
    current.replaceChildren();
    if(!record){current.append(el('span',describe(null),'published-release-empty'));return;}
    const number=el('div',undefined,'published-version-number'),version=el('strong',String(record.versionName));version.dir='ltr';
    const build=el('small',t('بناء ','Build ')+record.versionCode);
    number.append(version,build);
    const state=el('span',record.stopped?t('متوقف','Stopped'):record.mode==='required'?t('إجباري','Required'):record.mode==='optional'?t('اختياري','Optional'):t('سياسة سابقة','Previous policy'),'published-version-state');
    state.dataset.stopped=String(record.stopped===true);
    current.append(number,state);
  }
  async function load() {
    const request=++generation, scope=target();archiveReadGeneration++;archiveLoad.disabled=false;archiveRows.replaceChildren();
    loading=true;invalidate();published=null;preparedExmore=null;noticeEvidence=null;noticeKey=noticeJobId='';display(null);noticeStatus.hidden=true;noticeStatus.textContent='';current.replaceChildren(el('small',t('جارٍ التحميل…','Loading…')));previousRows.replaceChildren();previous.open=false;report(t('جارٍ تحميل بيانات الإصدار...','Loading release details...'));
    mode.value='optional';minimum.value='0';available.value=deadline.value=notes.value='';postUpdateEnabled.checked=false;postUpdateBody.value='';stopped.checked=false;policyChanged(false);
    for(const node of Object.values(messages))node.value='';preview.hidden=true;
    if (!scope.app || !scope.platform){loading=false;updateButtons();return;}
    try {
      const live=await api('read',scope);
      if (request!==generation) return;
      published=live;observePublished(live);report('');
      renderPublished(live);
      let saved=live;
      if(scope.app==='exmore'&&scope.platform==='android'&&scope.channel==='production'&&verification){
        const draft=await api('readDraft',scope);
        if(request!==generation)return;
        if(draft?.state==='prepared'&&draft.projectId==='exmore'&&draft.platform==='android'&&draft.channel==='production'&&Number.isSafeInteger(draft.versionCode)&&draft.versionCode>(live?.versionCode||0)){
          const {record}=await verification('read',scope.app,draft);
          if(request!==generation)return;
          if(record?.projectId==='exmore'&&record.versionCode===draft.versionCode&&record.versionName===draft.versionName&&record.url===draft.url&&record.sha256===draft.sha256&&record.size===draft.size&&record.signerSha256===draft.signerSha256){
            preparedExmore=record;saved=draft;
            if(!dynamic.some(a=>a.projectId===record.projectId&&a.sha256===record.sha256))dynamic.push(record);
          }
        }
      }
      const simpleExmore=['exmore','hatchtracker','cashtracker'].includes(scope.app);
      mode.value=!simpleExmore&&saved?.mode==='required'?'required':'optional';
      minimum.value='0';available.value=deadline.value='';stopped.checked=false;notes.value=saved?.notes||'';
      for(const node of Object.values(messages))node.value='';
      if(saved&&(saved.minimumVersion||saved.availableAt||saved.mandatoryAt||!['optional','required'].includes(saved.mode)))report(t('الإصدار المنشور يحتفظ بسياسته السابقة حتى اعتماد تحديث جديد.','The published release retains its previous policy until a new approval.'));
      policyChanged(false);
      if (scope.platform==='android' && saved) {
        let value=pins().find(a=>a.url===saved.url && a.versionCode===saved.versionCode);
        if(!value&&saved.sha256&&verification){const result=await verification('read',scope.app,saved);value=result.record;}
        if(request===generation)display(value);
      }
      if(request===generation&&preparedExmore)report(t('تم اختيار المسودة الموثقة تلقائيًا — بناء '+preparedExmore.versionCode+'؛ لم تُنشر بعد.','Verified draft selected — build '+preparedExmore.versionCode+'; not published.'));
      if(request===generation&&published&&canNotify()&&readNotice)await refreshNotice();
    } catch {if(request===generation)report(t('تعذر قراءة نوع الإصدار. تحقق من الاتصال والصلاحيات.','Could not read this release type. Check authentication and access rules.'))}
    finally{if(request===generation){loading=false;display(selected);}}
  }
  async function run(fn) {
    if(busy||loading)return;
    busy=true;
    for(const node of [app,platform,channel,source,assets,file,discover,requestCheck,followCheck,upload,showRequests,pending,mode,minimum,available,deadline,stopped,legacy,notes,postUpdateEnabled,postUpdateBody,...Object.values(messages),previewMessage,publish,notify,stopNow,resumeNow,removeEnforcement])node.disabled=true;
    try{await fn()}catch(error){report(error.message==='Revision conflict'?t('عُدّل السجل في جلسة أخرى. أعد تحميل بيانات الإصدار.','Another session changed this record. Reload the release.'):t('تعذر إكمال الإجراء: ','Action failed: ')+error.message)}
    finally{
      busy=false;
      for(const node of [app,platform,channel,source,assets,file,discover,requestCheck,followCheck,upload,showRequests,pending,mode,minimum,available,deadline,stopped,legacy,notes,postUpdateEnabled,postUpdateBody,...Object.values(messages)])node.disabled=false;
      display(selected);
    }
  }
  const discover = action(t('جلب إصدارات GitHub','Discover GitHub releases'),()=>run(async()=>{
    if(platform.value==='web'){
      display(await verifyWebMarker(canonicalProjectId(app.value)));
      report(t('تم التحقق من إصدار Web على الموقع.','Web version verified on its deployed host.'));
      return;
    }
    staged=null;resetFollower();verificationEvidence={};verificationState='not-requested';verificationCanRequest=true;verificationReceipt.hidden=true;verificationReceipt.replaceChildren();display(null);try{candidates=(await discoverReleases(canonicalProjectId(app.value))).slice();}catch(error){if(!exmoreProduction()||!preparedExmore)throw error;candidates=[];}
    if(exmoreProduction()&&preparedExmore){const d=preparedExmore,parts=d.url.split('/');const prepared={url:d.url,name:parts.at(-1),tag:parts.at(-2),digest:'sha256:'+d.sha256,size:d.size};candidates=[prepared,...candidates.filter(c=>c.url!==d.url||c.digest!==prepared.digest)];}
    candidates.sort(compareCandidates);archiveAssets=false;assetSearch.value='';
    latest.hidden=!candidates.length;latest.textContent=candidates.length?(exmoreProduction()&&preparedExmore?t('المسودة المعتمدة للفحص: ','Verified prepared draft: '):t('أحدث ملف حسب رقم الإصدار الظاهر: ','Newest file by displayed version: '))+candidates[0].name:'';
    renderAssetOptions('');
    if(exmoreProduction()&&preparedExmore){const idx=candidates.findIndex(c=>!!matchAttestation(c,[preparedExmore]));if(idx>=0){renderAssetOptions(String(idx));display(preparedExmore);report(t('المسودة الموثقة جاهزة للمراجعة — بناء '+preparedExmore.versionCode,'Verified draft ready for review — build '+preparedExmore.versionCode));return;}}
    report(candidates.length?t('اختر الإصدار المطلوب ثم اطلب الفحص.','Choose a release. It will be verified before publication.'):t('لم يعثر GitHub على ملفات APK عامة.','GitHub returned no public APK assets.'));
  }));
  const awaiting=new Set(['queued','queued-or-processed','requested','unconfirmed','dispatch-pending','dispatch-delayed','workflow-queued','workflow-running','status-unavailable','attestation-pending','receipt-missing']);
  const requestable=new Set(['not-requested','retryable','busy','trust-required','workflow-failed']);
  let verificationCanRequest=true;
  const verificationReceipt=el('div',undefined,'verification-receipt');verificationReceipt.hidden=true;
  const autoFollowHint=el('p',undefined,'verification-auto-hint');autoFollowHint.hidden=true;
  let watchedCandidate=null,watchedScope='',automaticPaused=false,verificationEvidence={},pendingFollowRead=null;
  const scopeKey=()=>[app.value,platform.value,channel.value].join(':');
  const visible=()=>typeof document!=='undefined'&&panel.isConnected&&document.visibilityState==='visible'&&!panel.closest('[hidden]');
  const mayFollow=()=>visible()&&platform.value==='android'&&!!watchedCandidate&&activeCandidate()===watchedCandidate&&scopeKey()===watchedScope&&awaiting.has(verificationState)&&!selected;
  function readFollow(project,candidate){if(pendingFollowRead?.candidate===candidate&&pendingFollowRead.project===project)return pendingFollowRead.promise;const entry={project,candidate,promise:Promise.resolve().then(()=>verification('read',project,candidate))};pendingFollowRead=entry;const clear=()=>{if(pendingFollowRead===entry)pendingFollowRead=null};entry.promise.then(clear,clear);return entry.promise}
  const follower=createVerificationFollower({eligible:()=>mayFollow(),read:async()=>{if(busy||loading)return null;const candidate=watchedCandidate,scope=watchedScope,project=app.value;const value=await readFollow(project,candidate);return mayFollow()&&candidate===watchedCandidate&&scope===watchedScope&&!busy&&!loading?value:null},onResult:value=>{if(value)showVerification(value)},onPause:reason=>{automaticPaused=true;autoFollowHint.hidden=false;autoFollowHint.textContent=reason==='inactive'?t('توقفت المتابعة عند مغادرة الصفحة أو إخفائها. يمكنك متابعة الطلب الحالي.','Follow-up paused when page was hidden or left. Check the existing request.'):reason==='limit'?t('انتهت مدة المتابعة التلقائية. استخدم متابعة الفحص لاستكمال القراءة دون طلب جديد.','Automatic follow-up limit reached. Check the existing request manually.'):t('تعذرت المتابعة التلقائية. استخدم متابعة الفحص دون إعادة الطلب.','Automatic follow-up failed. Check the existing request manually.')}});
  function resetFollower(){follower.stop();watchedCandidate=null;watchedScope='';automaticPaused=false;autoFollowHint.hidden=true;}
  function syncFollower(){const candidate=activeCandidate(),scope=scopeKey();if(candidate!==watchedCandidate||scope!==watchedScope){resetFollower();watchedCandidate=candidate;watchedScope=scope}if(!awaiting.has(verificationState)||selected||!candidate){resetFollower();return}if(!visible())return;if(!automaticPaused){autoFollowHint.hidden=false;autoFollowHint.textContent=t('متابعة تلقائية محدودة أثناء فتح الصفحة — قراءة فقط.','Limited automatic follow-up while this page is open — read only.');follower.start()}}
  function activeCandidate(){return staged||(source.value==='github'&&assets.value!==''?candidates[Number(assets.value)]:null)}
  // Sorting and filtering are presentation-only: never infer APK identity or trust from filenames.
  function displayVersion(c){const verified=matchAttestation(c,pins());const visible=verified?.versionName||c.tag+' '+c.name;const groups=String(visible).match(/[0-9]+(?:\.[0-9]+)+/g)||[];return groups[0]||'';}
  function compareCandidates(a,b){if(exmoreProduction()){const x=matchAttestation(a,pins()),y=matchAttestation(b,pins());if(x&&y&&x.versionCode!==y.versionCode)return y.versionCode-x.versionCode;if(!!x!==!!y)return x?-1:1;}const v1=displayVersion(a),v2=displayVersion(b);if(v1&&v2){const order=v2.localeCompare(v1,'en',{numeric:true});if(order)return order;}else if(v1!==v2)return v1?-1:1;const x=matchAttestation(a,pins()),y=matchAttestation(b,pins());return x&&y?y.versionCode-x.versionCode:0;}
  function renderAssetOptions(keep=assets.value){
    const query=assetSearch.value.trim().toLocaleLowerCase();const matches=candidates.map((c,i)=>({c,i})).filter(({c})=>!query||[c.name,c.tag,displayVersion(c)].join(' ').toLocaleLowerCase().includes(query));
    const shown=(archiveAssets||query?matches:matches.slice(0,5)).slice();const prior=candidates[Number(keep)];if(keep!==''&&prior&&!shown.some(({i})=>String(i)===keep))shown.push({c:prior,i:Number(keep)});
    assets.replaceChildren();option(assets,'',t('اختر إصدارًا','Select a release'));
    for(const {c,i} of shown)option(assets,String(i),c.name);
    assets.value=keep!==''&&prior?keep:'';
    assetArchive.textContent=archiveAssets?t('عرض أحدث 5 إصدارات','Show latest 5 releases'):t('عرض أرشيف الإصدارات','Show older releases');
    assetArchive.hidden=candidates.length<=5;assetArchive.disabled=busy||loading;assetSearch.disabled=busy||loading;
    assetCount.textContent=t('عرض ','Showing ')+shown.length+t(' من ',' of ')+candidates.length;
    updateAssetLabels();
  }
  assetSearch.addEventListener('input',()=>renderAssetOptions());
  function updateAssetLabels(){
    for(const o of assets.options){if(o.value==='')continue;const i=Number(o.value),c=candidates[i];if(!c)continue;const verified=matchAttestation(c,pins());const active=source.value==='github'&&assets.value===String(i)&&!staged;
      o.textContent=c.name+(exmoreProduction()&&verified?' ('+verified.versionCode+')':'')+' — '+(verified?t('تم الفحص ✓','Verified ✓'):active&&awaiting.has(verificationState)?t('بانتظار نتيجة الفحص','Awaiting check'):t('لم يُعتمد بعد','Not verified'));}
  }
  function showVerification(result){
    if(result.requestSaved||['queued','queued-or-processed','dispatch-pending','dispatch-delayed','workflow-queued','workflow-running','workflow-failed','attestation-pending','receipt-missing','status-unavailable','retryable','trust-required','rejected','busy'].includes(result.status))verificationEvidence.requestSaved=true;
    if(result.runnerStarted||['workflow-running','workflow-failed','attestation-pending'].includes(result.status))verificationEvidence.runnerStarted=true;
    verificationState=result.record?'verified':result.status||'unconfirmed';verificationCanRequest=result.canRequest!==false;
    verificationReceipt.replaceChildren();verificationReceipt.hidden=true;
    if(!result.record&&(Number.isFinite(result.elapsed)||result.runUrl||result.conclusion||result.reason)){verificationReceipt.hidden=false;const parts=[];if(Number.isFinite(result.elapsed))parts.push(t('المدة منذ الطلب: ','Time since request: ')+Math.floor(result.elapsed/60)+':'+String(result.elapsed%60).padStart(2,'0'));if(result.conclusion)parts.push(t('نتيجة التشغيل: ','Run conclusion: ')+(({failure:t('فشل','Failure'),cancelled:t('أُلغي','Cancelled'),timed_out:t('انتهت المهلة','Timed out'),success:t('نجح التشغيل','Run succeeded'),startup_failure:t('فشل البدء','Startup failure')})[result.conclusion]||result.conclusion));if(result.reason)parts.push(t('السبب المتاح: ','Available reason: ')+result.reason);verificationReceipt.append(el('small',parts.join(' · ')));if(typeof result.runUrl==='string'&&/^https:\/\/github\.com\/drkarimelshenawy\/AppCore\/actions\/runs\/[0-9]+$/.test(result.runUrl)){const link=el('a',t('عرض تفاصيل التشغيل','View run details'));link.href=result.runUrl;link.target='_blank';link.rel='noopener noreferrer';verificationReceipt.append(link)}}
    if(result.record){resetFollower();if(!dynamic.some(x=>x.projectId===result.record.projectId&&x.sha256===result.record.sha256))dynamic.push(result.record);display(result.record);report(rollbackBlocked()?rollbackMessage():t('تم فحص التوقيع والملف بنجاح.','Signature and APK verified.'));return;}
    const descriptions={
      'not-requested':t('لم يُطلب الفحص بعد.','Verification not requested.'),
      'queued':t('طلب الفحص محفوظ — بانتظار النتيجة.','Verification queued — awaiting result.'),
      'queued-or-processed':t('الطلب محفوظ — تابع النتيجة.','Request saved — check result.'),
      'requested':t('تم طلب الفحص — لم يتأكد بدء التشغيل بعد.','Verification requested — runner start not confirmed.'),
      'busy':t('الخادم مشغول، أعد طلب الفحص لاحقًا.','Runner busy; request verification later.'),
      'unconfirmed':t('لم يتأكد بدء الفحص؛ تابع النتيجة أولًا.','Dispatch unconfirmed; check result first.'),
      'dispatch-pending':t('تم تسجيل الطلب ولم يظهر تشغيله بعد.','Request saved; workflow not observed yet.'),
      'dispatch-delayed':t('تأخر تأكيد التشغيل؛ تابع الفحص دون إعادة الطلب.','Dispatch confirmation delayed; check again without resubmitting.'),
      'workflow-queued':t('ظهر تشغيل GitHub وهو في قائمة الانتظار.','GitHub run observed and queued.'),
      'workflow-running':t('جارٍ فحص الملف والتوقيع.','APK and signature verification running.'),
      'workflow-failed':t('انتهى تشغيل الفحص دون نجاح؛ راجع تفاصيل التشغيل قبل إعادة المحاولة.','Verification run failed; review run details before retry.'),
      'status-unavailable':t('تعذر قراءة حالة التشغيل؛ لا تُعد الطلب.','Run status unavailable; do not resubmit.'),
      'attestation-pending':t('نجح التشغيل لكن شهادة الفحص لم تظهر بعد؛ تابع القراءة دون إعادة الطلب.','Run succeeded but attestation is not visible; check again without resubmitting.'),
      'receipt-missing':t('يوجد طلب سابق محفوظ بلا إيصال تشغيل في هذه الجلسة؛ تابع النتيجة، ولا تُنشئ طلبًا مكررًا.','Existing request has no receipt in this session; check again without resubmitting.'),
      'trust-required':t('شهادة توقيع التطبيق تحتاج اعتمادًا رسميًا قبل إعادة الفحص.','Official signer approval required before retry.'),
      'retryable':t('تعذر تنزيل الملف؛ يمكنك إعادة طلب الفحص.','Download failed; request verification again.'),
      'rejected':t('رُفض الملف: الهوية أو التوقيع أو البصمة غير متوافقة.','Rejected: identity, signature or digest mismatch.')};
    report(descriptions[verificationState]||t('نتيجة الفحص غير مؤكدة.','Verification result uncertain.'));display(null);syncFollower();
  }
  const requestCheck=action(t('طلب الفحص','Request verification'),()=>run(async()=>{
    const candidate=activeCandidate();if(!candidate||!verification||!requestable.has(verificationState)||!verificationCanRequest)return;
    if(!confirm(t('طلب فحص الملف دون نشر سياسة تحديث؟','Request APK verification without publishing an update policy?')))return;
    verificationEvidence={};verificationState='requested';stages();report(t('جارٍ طلب الفحص…','Requesting verification…'));refreshSource();
    try{showVerification(await verification('request',app.value,{...candidate,confirm:true}));}catch(error){verificationState='unconfirmed';refreshSource();throw error;}
  }));
  const followCheck=action(t('متابعة الفحص','Check verification result'),()=>run(async()=>{
    const candidate=activeCandidate();if(!candidate||!verification||!awaiting.has(verificationState))return;
    follower.stop();automaticPaused=false;report(t('جارٍ متابعة نتيجة الفحص…','Checking verification result…'));
    showVerification(await readFollow(app.value,candidate));
  }));
  requestCheck.dataset.action='request-verification';
  followCheck.dataset.action='follow-verification';
  assets.onchange=()=>run(async()=>{
    staged=null;resetFollower();verificationEvidence={};verificationState='not-requested';verificationCanRequest=true;verificationReceipt.hidden=true;verificationReceipt.replaceChildren();report('');display(null);
    if(assets.value==='')return;
    const candidate=candidates[Number(assets.value)],match=matchAttestation(candidate,pins());
    if(match){showVerification({record:match});return;}
    if(!verification||!/^sha256:[a-f0-9]{64}$/.test(candidate.digest||'')){verificationState='unsupported';report(t('لا توجد بصمة موثوقة لهذا الملف. اختر ملفًا آخر أو ارفعه من جهازك.','No trusted digest. Choose another asset or upload from your device.'));return;}
    try{showVerification(await verification('read',app.value,candidate));}catch(error){verificationState='unconfirmed';throw error;}
  });
  const upload=action(t('رفع ملف APK','Upload APK'),()=>run(async()=>{
    if(isHatch()||!stageApk||!verification||!file.files[0])return;
    if(!confirm(t('رفع الملف كمسودة خاصة ثم إتاحة ملف التوزيع العام فقط إذا نجح الفحص؟ لن يُنشر تحديث للمستخدمين الآن.','Stage the APK privately and make only the distribution file public after verification? This does not publish an update policy.')))return;
    staged=await stageApk(app.value,file.files[0],true);resetFollower();verificationEvidence={};verificationState='not-requested';verificationCanRequest=true;verificationReceipt.hidden=true;verificationReceipt.replaceChildren();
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
    staged=pending.value===''?null:savedRequests[Number(pending.value)];assets.value='';resetFollower();verificationEvidence={};verificationState='not-requested';verificationCanRequest=true;verificationReceipt.hidden=true;verificationReceipt.replaceChildren();display(null);
    if(!staged||!verification)return;
    try{showVerification(await verification('read',app.value,staged));}catch(error){verificationState='unconfirmed';throw error;}
  });
  file.onchange=()=>run(async()=>{
    resetFollower();verificationEvidence={};verificationState='not-requested';verificationCanRequest=true;verificationReceipt.hidden=true;verificationReceipt.replaceChildren();display(null);staged=null;
    try{display(await inspectSelectedApk(file.files[0],pins()));report(t('الملف مطابق للإصدار الموقّع المعتمد.','File matches the verified signed release.'));}
    catch(error){if(!file.files[0]||!stageApk||!production)throw error;report(t('ملف جديد: ارفع APK ثم اطلب الفحص.','New file: use Upload and verify APK.'));}
  });
  async function write(){
    if(!selected||!reviewed||busy||loading||rollbackBlocked())return;
    writing=true;finalStatus.textContent='';
    try{await run(async()=>{
      if(!selected||rollbackBlocked())return;
      if(mode.value==='deadline'&&!deadline.value){report(t('حدد موعد بدء الإلزام أولًا.','Choose the required-from date first.'));return;}
      if(mode.value==='scheduled'&&!available.value){report(t('حدد موعد النشر أولًا.','Choose the publication date first.'));return;}
      const policy={mode:mode.value,minimumVersion:0,availableAt:0,mandatoryAt:0,stopped:false};
      const sendNotice=canNotify()&&(!published||selected.versionCode>published.versionCode);
      if(!confirmRelease(t('تأكيد نشر الإصدار: '+channel.selectedOptions[0].textContent+(sendNotice?' وإرسال إشعار التحديث':'')+'؟','Publish this release'+(sendNotice?' and request update notification':'')+'?'),selected)) return;
      const postUpdate=postUpdateValue();
      const result=await api('publish',{...target(),policy,url:selected.url,versionCode:selected.versionCode,...(postUpdate?{postUpdateNotice:postUpdate}:{}),
        sha256:selected.sha256,presentation:Object.fromEntries(Object.entries(messages).map(([k,v])=>[k,v.value])),expectedRevision:published?.revision||0,notes:notes.value,confirm:true,legacy:false});
      published=result;observePublished(result);invalidate();renderPublished(result);
      stages();
      if(sendNotice){noticeStatus.hidden=false;noticeStatus.textContent=await sendUpdateNotice(result);}
      report(t('تم نشر الإصدار.','Release published.')+(sendNotice?' '+noticeStatus.textContent:''));
      stages();
    });}finally{writing=false;}
  }
  for(const [key,label] of Object.entries({titleAr:'عنوان التحديث بالعربية / Arabic title',titleEn:'English title',messageAr:'رسالة التحديث بالعربية / Arabic message',messageEn:'English message',notesEn:'English release notes'}))messageFields.append(wrap(label,messages[key]));
  const previewMessage=action(t('معاينة التحديث','Preview update'),()=>{
    if(!selected||rollbackBlocked())return;
    if(mode.value==='deadline'&&!deadline.value){finalStatus.textContent=t('حدد موعد بدء الإلزام أولًا.','Choose the required-from date first.');return;}
    if(mode.value==='scheduled'&&!available.value){finalStatus.textContent=t('حدد موعد النشر أولًا.','Choose the publication date first.');return;}
    const content=localizedPresentation({...Object.fromEntries(Object.entries(messages).map(([k,v])=>[k,v.value])),notes:notes.value},english?'en':'ar');
    preview.replaceChildren(el('p',app.selectedOptions[0]?.textContent+' · '+platform.selectedOptions[0]?.textContent+' · '+channel.selectedOptions[0]?.textContent),el('p',t('نوع التحديث: ','Policy: ')+mode.selectedOptions[0]?.textContent),...(deadline.value?[el('p',t('موعد الإلزام: ','Required from: ')+deadline.value.replace('T',' '))]:[]),...(available.value?[el('p',t('موعد الإتاحة: ','Available from: ')+available.value.replace('T',' '))]:[]),...(minimum.value!=='0'?[el('p',t('الحد الأدنى: ','Minimum version: ')+minimum.value)]:[]),...(stopped.checked?[el('p',t('تنبيه: التوزيع متوقف','Warning: distribution stopped'))]:[]),...(legacy.checked?[el('p',t('يشمل التطبيق الحالي (تحديث اختياري)','Includes current Android client (optional)'))]:[]),el('strong',content.title),el('p',selected?selected.versionName+(exmoreProduction()?' ('+selected.versionCode+')':'')+(selected.size?' · '+(selected.size/1048576).toFixed(2)+' MB':''):t('لم يُحدد إصدار','No release selected')),el('p',content.message),el('p',content.notes),el('p',platform.value==='web'?t('تحديث سريع للتطبيق','Quick app update'):t('تحديث الآن','Update now')));
    try{
      const postUpdate=postUpdateValue();
      if(postUpdate?.enabled)preview.append(el('strong',t('الجديد في هذا التحديث — بعد التثبيت','What is new — after installation')),el('p',postUpdate.body),...(postUpdate.developerIntro?[el('small',t('مقدمة شعار المطور مفعلة','Developer intro enabled'))]:[]));
    }catch(e){finalStatus.textContent=t('اكتب محتوى إشعار ما بعد التحديث قبل المعاينة.','Enter post-update notice content before preview.');return;}
    preview.hidden=false;reviewed=true;updateButtons();
  });
  const publish=action(t('اعتماد ونشر الإصدار','Approve and publish'),()=>write(),true);
  const apkRow=wrap(t('اختيار ملف APK من الجهاز','Signed APK from a verified release'),file);
  const ghRow=wrap(t('ملفات GitHub','GitHub assets'),assets);const assetFilter=el('div',undefined,'release-asset-filter');assetFilter.hidden=true;assetFilter.append(assetSearch,assetArchive,assetCount);
  const legacyRow=wrap(t('نشر اختياري أيضًا للنسخ القديمة V1 (سجل مستقل)','Also publish optional update to legacy Android clients (independent V1 record)'),legacy);
  const sourceRow=el('div',undefined,'release-source-cards');
  function sourceCard(value,label,description,svg){
    const b=action('',()=>{if(busy||loading||b.disabled)return;if(source.value!==value){source.value=value;clearSource();}if(value==='github')void discover.onclick();});
    b.className='release-choice-card';b.setAttribute('aria-label',label);b.setAttribute('aria-pressed','false');
    const ico=el('span',undefined,'release-choice-icon');ico.innerHTML=svg;b.append(ico,el('strong',label),el('small',description));return b;
  }
  const githubCard=sourceCard('github','GitHub',t('جلب الإصدارات','Fetch releases'),'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.64-1.25-1.64-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 1.72 2.63 1.22 3.27.93.1-.73.39-1.22.71-1.5-2.5-.28-5.13-1.25-5.13-5.56 0-1.23.44-2.24 1.16-3.02-.12-.28-.5-1.43.11-2.98 0 0 .95-.3 3.09 1.15a10.8 10.8 0 0 1 5.63 0c2.14-1.45 3.08-1.15 3.08-1.15.62 1.55.23 2.7.12 2.98.72.78 1.15 1.79 1.15 3.02 0 4.32-2.64 5.27-5.15 5.55.4.35.77 1.03.77 2.08v3.1c0 .3.2.65.77.54A11.25 11.25 0 0 0 12 .75Z"/></svg>');
  const localCard=sourceCard('file',t('محلي','Local'),t('اختيار ملف APK','Choose APK'),'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 3H5v18h14V8zM14 3v5h5M12 17v-6m-3 3 3-3 3 3"/></svg>');
  const sourceHint=el('small',undefined,'release-source-hint');
  sourceRow.append(githubCard,localCard);
  const policyCards=el('div',undefined,'release-source-cards'),optionalCard=action(t('اختياري','Optional'),()=>choosePolicy('optional')),requiredCard=action(t('إجباري','Required'),()=>choosePolicy('required')),policyHint=el('small');
  optionalCard.className=requiredCard.className='release-choice-card';policyCards.append(optionalCard,requiredCard);
  function choosePolicy(value){if(busy||loading||!Array.from(mode.options).some(o=>o.value===value))return;mode.value=value;policyChanged();}

  const deadlineRow=wrap(t('موعد بدء الإلزام','Required from'),deadline);
  const availableRow=wrap(t('موعد الإتاحة','Available from'),available);
  const advanced=el('details',undefined,'release-advanced');advanced.append(el('summary',t('خيارات متقدمة','Advanced options')));
  const history=el('details',undefined,'release-advanced');history.append(el('summary',t('طلبات الفحص السابقة','Previous verification requests')),showRequests,pending);
  const moreTiming=el('details');moreTiming.append(el('summary',t('جدولة النشر (اختياري)','Publication schedule (optional)')));
  const timing=el('div');
  function refreshSource(){
    const web=platform.value==='web',github=source.value==='github';
    if(isHatch())source.value='github';
    sourceRow.hidden=web;githubCard.disabled=busy||loading;localCard.disabled=busy||loading||isHatch()||!production;githubCard.setAttribute('aria-pressed',String(github));localCard.setAttribute('aria-pressed',String(!github));sourceHint.hidden=web||(!isHatch()&&production);sourceHint.textContent=isHatch()?t((apps.find(a=>a.id===app.value)?.name||app.value)+' يعتمد ملفات GitHub الرسمية فقط حاليًا.',(apps.find(a=>a.id===app.value)?.name||app.value)+' currently uses verified official GitHub releases only.'):t('رفع ملفات جديدة متاح من لوحة الإنتاج فقط.','New uploads require the production dashboard.');discover.hidden=!web&&!github;discover.textContent=web?t('التحقق من النسخة المنشورة','Verify deployed version'):candidates.length?t('تحديث قائمة GitHub','Refresh GitHub releases'):t('جلب إصدارات GitHub','Fetch GitHub releases');
    for(const node of [source,discover,assets,file,requestCheck,followCheck,upload,showRequests,pending,mode,minimum,available,deadline,stopped,notes,...Object.values(messages)])node.disabled=busy||loading;
    ghRow.hidden=web||!github||!candidates.length;assetFilter.hidden=ghRow.hidden;assetSearch.disabled=assetArchive.disabled=busy||loading;
    const candidate=activeCandidate(),eligible=!web&&!selected&&!!verification&&!!candidate&&(!!staged||/^sha256:[a-f0-9]{64}$/.test(candidate.digest||''));
    requestCheck.hidden=!eligible||!requestable.has(verificationState)||!verificationCanRequest;followCheck.hidden=!eligible||!awaiting.has(verificationState);
    requestCheck.textContent=verificationState==='not-requested'?t('طلب الفحص','Request verification'):t('إعادة طلب الفحص','Request verification again');
    updateAssetLabels();
    apkRow.hidden=isHatch()||web||github;upload.hidden=isHatch()||web||github||!production||!stageApk||!file.files.length||!!selected||!!staged;
    history.hidden=web||github||!listRequests;pending.hidden=!savedRequests.length;optionalCard.disabled=busy||loading;requiredCard.disabled=busy||loading||['exmore','hatchtracker','cashtracker'].includes(app.value);optionalCard.setAttribute('aria-pressed',String(mode.value==='optional'));requiredCard.setAttribute('aria-pressed',String(mode.value==='required'));
  }
  function policyChanged(reset=true){
    if(reset)invalidate();
    if(['exmore','hatchtracker','cashtracker'].includes(app.value))mode.value='optional';
    minimum.value='0';available.value=deadline.value='';stopped.checked=false;
    optionalCard.setAttribute('aria-pressed',String(mode.value==='optional'));requiredCard.setAttribute('aria-pressed',String(mode.value==='required'));
    policyHint.textContent=['exmore','hatchtracker','cashtracker'].includes(app.value)?t('الإجباري غير مدعوم في النسخة الحالية لهذا التطبيق.','Required updates are not supported by this client.'):t('الإجباري للخدمات المتصلة فقط؛ لا يعطّل البيانات المحلية.','Required for connected services only; local data remains accessible.');
  }
  function clearSource(){latest.hidden=true;latest.textContent='';resetFollower();verificationEvidence={};verificationState='not-requested';verificationCanRequest=true;verificationReceipt.hidden=true;verificationReceipt.replaceChildren();candidates=[];archiveAssets=false;assetSearch.value='';assets.replaceChildren();file.value='';staged=null;pending.value='';display(null);report('');refreshSource();}
  source.onchange=clearSource;mode.onchange=()=>policyChanged();
  for(const node of [minimum,available,deadline,stopped,legacy,notes,postUpdateEnabled,postUpdateBody,...Object.values(messages)])node.addEventListener('input',()=>{invalidate();refreshPostUpdate();stages();});
  function step(number,title,description){const section=el('section',undefined,'release-step');const heading=el('div',undefined,'release-step-heading');heading.append(el('span',String(number),'release-step-number'),el('h3',title));section.append(heading);if(description)section.append(el('p',description,'release-step-description'));return section;}
  function platformChanged(){
    activeStep=0;historyMode=false;syncWizard();
    latest.hidden=true;latest.textContent='';
    mode.replaceChildren();
    const modes=[['optional',t('اختياري','Optional')],['required',t('إجباري للخدمات المتصلة','Required for online services')]];
    for(const [key,label] of (['exmore','hatchtracker','cashtracker'].includes(app.value)?modes.slice(0,1):modes))option(mode,key,label);
    resetFollower();verificationEvidence={};verificationState='not-requested';verificationCanRequest=true;verificationReceipt.hidden=true;verificationReceipt.replaceChildren();candidates=[];archiveAssets=false;assetSearch.value='';assets.replaceChildren();file.value='';staged=null;legacy.checked=false;
    pending.replaceChildren();savedRequests=[];advanced.open=false;history.open=false;messageFields.open=false;moreTiming.open=false;
    legacyRow.hidden=isHatch()||channel.value!=='production'||platform.value!=='android';
    discover.textContent=platform.value==='web'?t('التحقق من النسخة المنشورة','Verify deployed version'):t('جلب إصدارات GitHub','Discover GitHub releases');
    refreshSource();policyChanged(false);void load();
  }
  app.onchange=()=>{channel.replaceChildren();for(const [value,label] of distributionChoices({production,hatchtracker:isHatch(),english}))option(channel,value,label);if(isHatch())source.value='github';platform.replaceChildren();for(const p of apps.find(a=>a.id===app.value)?.platforms||[])option(platform,p,p==='web'?'Web':'Android');platformChanged()};
  platform.onchange=channel.onchange=platformChanged;
  const one=step(1,t('نوع الإصدار والمنصة','Release type and platform'));
  const scope=el('div',undefined,'release-scope');if(!fixedApp)scope.append(wrap(t('التطبيق','Application'),app));scope.append(wrap(t('المنصة','Platform'),platform),wrap(t('نوع الإصدار','Release type'),channel));one.append(scope);
  const publishedCard=el('section',undefined,'published-release-card');publishedCard.append(el('small',t('الإصدار المنشور','Published release'),'published-label'),current,noticeStatus);
  const publishedControls=el('details',undefined,'published-release-menu');publishedControls.append(el('summary',t('إجراءات الإصدار المنشور','Published release actions')),emergency,refreshNoticeButton,enableNoticeButton);publishedCard.append(publishedControls);
  const two=step(2,t('اختيار مصدر الإصدار','Release source'),t('اختر المصدر؛ لن يُنشر تحديث قبل فحصه واعتماده.','Choose a source; verification and approval are required.'));
  const evidenceFold=el('details',undefined,'release-evidence-fold');evidenceFold.append(el('summary',t('تفاصيل مسار الفحص','Verification timeline')),stageStrip,verificationReceipt,autoFollowHint,technical);
  two.append(sourceRow,sourceHint,discover,latest,assetFilter,ghRow,selectedAssetName,apkRow,upload,requestCheck,followCheck,status,metadata,evidenceFold,history);
  const three=step(3,t('سياسة التحديث وما الجديد','Update policy and what is new'));
  notes.placeholder=t('اكتب المميزات والتحسينات الجديدة (اختياري)','New features and improvements (optional)');
  postUpdatePanel.append(wrap(t('إرفاق إشعار ما بعد التحديث','Attach post-update notice'),postUpdateEnabled),postUpdateBody,el('small',t('يظهر مرة واحدة بعد تثبيت هذا الإصدار والوصول للرئيسية، مسبوقًا بحركة شعار المطور.','Shown once after installing this build and opening Home, preceded by the animated developer logo.')));
  three.append(policyCards,policyHint,wrap(t('ما الجديد في هذا التحديث؟ (اختياري)','What is new? (optional)'),notes),postUpdatePanel);
  const minimumRow=wrap(t('الحد الأدنى للإصدار','Minimum version code'),minimum);
  advanced.append(minimumRow,moreTiming,wrap(t('إيقاف التوزيع','Stop distribution'),stopped),messageFields,legacyRow);
  const four=step(4,t('المعاينة والاعتماد','Review and approve'),t('راجع التحديث قبل اعتماده.','Review before approval.'));
  const buttons=el('div',undefined,'release-actions');buttons.append(publish);const autoHint=el('p',t('يُطلب إرسال إشعار التحديث تلقائيًا عند نشر نسخة Android نهائية جديدة.','An update notice is requested automatically when a new final Android release is published.'));autoHint.className='release-auto-notice';four.append(previewMessage,preview,autoHint,buttons,finalStatus);
  let activeStep=0,historyMode=false;
  const historyView=el('section',undefined,'release-history-view');historyView.hidden=true;
  previous.open=true;historyView.append(el('h3',t('أرشيف الإصدارات الموزعة','Publication archive')),previous);
  const sectionSwitch=el('div',undefined,'operation-view-switch release-view-switch');
  const newRelease=action(t('تحديث جديد','New update'),()=>{historyMode=false;syncWizard()});
  const openArchive=action(t('سجل الإصدارات','Release history'),()=>{historyMode=true;previous.open=true;syncWizard();});
  sectionSwitch.append(newRelease,openArchive);
  const stepList=[one,two,three,four],stepLabels=[t('النوع','Type'),t('المصدر','Source'),t('السياسة','Policy'),t('الاعتماد','Review')];
  const wizardNav=el('div',undefined,'release-wizard-nav');wizardNav.setAttribute('aria-label',t('خطوات التحديث','Release steps'));
  const stepButtons=stepLabels.map((label,i)=>{const b=action('',()=>setWizardStep(i));b.append(el('b',String(i+1)),el('span',label));wizardNav.append(b);return b});
  const wizardActions=el('div',undefined,'release-wizard-actions');
  const backStep=action(t('السابق','Back'),()=>setWizardStep(activeStep-1));
  const nextStep=action(t('التالي','Next'),()=>setWizardStep(activeStep+1),true);wizardActions.append(backStep,nextStep);
  function setWizardStep(n){if(busy||loading||n<0||n>3||n>1&&!selected)return;activeStep=n;syncWizard();if(typeof wizardNav.scrollIntoView==='function')wizardNav.scrollIntoView({block:'nearest',behavior:'instant'});}
  function syncWizard(){
    if(activeStep>1&&!selected)activeStep=1;
    stepList.forEach((section,i)=>section.hidden=historyMode||i!==activeStep);
    wizardNav.hidden=wizardActions.hidden=historyMode;historyView.hidden=!historyMode;
    newRelease.setAttribute('aria-pressed',String(!historyMode));openArchive.setAttribute('aria-pressed',String(historyMode));
    stepButtons.forEach((b,i)=>{b.setAttribute('aria-current',i===activeStep?'step':'false');b.dataset.complete=String(i<activeStep);b.disabled=busy||loading||i>1&&!selected;});
    backStep.disabled=busy||loading||activeStep===0;nextStep.hidden=activeStep===3;nextStep.disabled=busy||loading||activeStep===1&&!selected;
  }
  panel.append(publishedCard,sectionSwitch,wizardNav);
  panel.append(one,two,three,four);
  panel.append(wizardActions,historyView);
  syncWizard();app.onchange();
  return panel;
}
