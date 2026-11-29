// Standalone synthetic test. Never import these SDKs in the real case application.
const consent=document.querySelector('#consent'), run=document.querySelector('#run'), stop=document.querySelector('#stop'), status=document.querySelector('#status');
let attempted=false,revoked=false,analytics,performance,ga,app,perf;
const allowedOrigin=/^appcore-2026--sona3-firebase-diagnostics-[a-z0-9]+\.web\.app$/.test(location.hostname);
const isolated=allowedOrigin&&location.pathname==='/'&&!location.search&&!location.hash&&!document.referrer;
const deny={ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied'};
const refresh=()=>{run.disabled=!isolated||!consent.checked||attempted;};
consent.onchange=refresh;
if(!isolated){status.textContent='رفض الاختبار: يجب فتح الجذر مباشرة على نطاق التشخيص المعزول، بدون referrer أو query أو hash.';consent.disabled=true;}
function revoke(){
 revoked=true;consent.checked=false;run.disabled=true;
 try{if(analytics){ga.setAnalyticsCollectionEnabled(analytics,false);ga.setConsent(deny);}}catch{}
 try{if(performance){performance.dataCollectionEnabled=false;performance.instrumentationEnabled=false;}}catch{}
 status.textContent='تم طلب إيقاف القياس. أي إرسال سبق قبوله لا يمكن استرجاعه.';
}
stop.onclick=revoke;
consent.addEventListener('change',()=>{if(!consent.checked&&attempted)revoke();});
run.onclick=async()=>{
 if(!isolated||!consent.checked||attempted)return;
 attempted=true;run.disabled=true;stop.disabled=false;status.textContent='تهيئة اختبار منفصل…';
 try{
  const config=(await import('./firebase-public.mjs')).default;
  if(config.appId!=='1:316863421809:web:d8b866e0aae3068f4f2ad0'||config.projectId!=='appcore-2026'||config.measurementId!=='G-8J28H5S9ZS')throw Error('identity');
  const f=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js');
  ga=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-analytics.js');
  perf=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-performance.js');
  if(revoked||!consent.checked)return;
  if(!await ga.isSupported()||revoked||!consent.checked)throw Error('unsupported');
  // Force advertising consent denied. No page_view from initialization; automatic URL
  // metadata, if any, belongs only to this clean synthetic origin.
  ga.setConsent({...deny,analytics_storage:'granted'});
  app=f.initializeApp(config);
  analytics=ga.initializeAnalytics(app,{config:{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:location.origin+'/',page_referrer:'',page_title:'Sona3 isolated diagnostic'}});
  performance=perf.initializePerformance(app,{instrumentationEnabled:false,dataCollectionEnabled:true});
  performance.instrumentationEnabled=false;
  if(revoked||!consent.checked){revoke();return;}
  ga.logEvent(analytics,'sona3_pilot_diagnostic',{test_only:1});
  const t=perf.trace(performance,'sona3_pilot_probe');
  t.start();t.incrementMetric('checks',1);t.stop();
  status.textContent='تم طلب إرسال حدث GA4 وقياس Performance اصطناعيين. هذا ليس تأكيد استلام Google؛ راجع النتائج في AppCore/Firebase.';
 }catch{revoke();status.textContent='تعذر تهيئة الاختبار أو انتهت الموافقة. لم يتم تأكيد الاستلام.';}
};
refresh();
