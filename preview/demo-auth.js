// This module is used ONLY by the public isolated visual demo. Never import it in production.
import {centralAsset} from './apk-trust.mjs';
import {approvedApks} from './verified-apks.mjs';
const modules=['releases','notifications','analytics','crashes','remote','alerts','web','content','database'];
let apps=[{id:'exmore',name:'ExMore',projectId:'exmore',platforms:['android'],connected:true,modules:modules.filter(m=>!['web','content','database'].includes(m))},{id:'3al-tabloh',name:'ع التابلوه',projectId:'altabloh',platforms:['android','web'],connected:true,modules:[...modules]},{id:'sona3',name:'صُنّاع الحياة',projectId:'sona3',platforms:['android','web'],connected:true,modules:[...modules]}];
const project=id=>id==='3al-tabloh'?'altabloh':id;
const packageIds={exmore:'com.exmore.app',altabloh:'com.altabloh.app',sona3:'com.sona3.app'};
const stamp={toDate:()=>new Date(),toMillis:()=>Date.now()};
const state=new Map();
const read=(k,defaultValue)=>{try{const v=sessionStorage.getItem('appcore-demo:'+k);return v?JSON.parse(v):defaultValue}catch{return state.get(k)??defaultValue}};
const write=(k,v)=>{state.set(k,v);try{sessionStorage.setItem('appcore-demo:'+k,JSON.stringify(v))}catch{}return v};
const sample={exmore:{versionName:'4.4.2',versionCode:81},altabloh:{versionName:'1.0.5.0',versionCode:1000500},sona3:{versionName:'6.2.6',versionCode:62007}};
const candidate=(id,sha='d'.repeat(64),size=20480000)=>{const p=project(id);return {...sample[p],projectId:p,applicationId:packageIds[p],sha256:sha,signerSha256:'f'.repeat(64),size,url:centralAsset(p,sha).url,verification:'verified'}};
const demoRecords=[candidate('exmore'),candidate('altabloh'),approvedApks[0]];
const originalFetch=window.fetch.bind(window);
window.fetch=async(input,options)=>{
 const u=new URL(typeof input==='string'?input:input.url,location.href);
 if(u.origin===location.origin){if(options?.method&&options.method!=='GET')return Response.json({demo:true},{status:403});return originalFetch(input,options)}
 if(u.hostname==='api.github.com'&&u.pathname.includes('/releases')){
  const p=u.pathname.includes('todo-shift-android')?'exmore':u.pathname.includes('3al-Tabloh')?'altabloh':'sona3';
  const r=demoRecords.find(x=>x.projectId===p),repo=p==='exmore'?'todo-shift-android':p==='altabloh'?'3al-Tabloh':'Sona3',tag=r.tag||'demo-v'+r.versionCode,name=r.tag?r.url.split('/').at(-1):'demo.apk';
  return Response.json([{tag_name:tag,assets:[{name,state:'uploaded',browser_download_url:'https://github.com/drkarimelshenawy/'+repo+'/releases/download/'+tag+'/'+name,size:r.size,digest:'sha256:'+r.sha256}]}]);
 }
 if(u.pathname==='/version.json'&&['sona3.pages.dev','al-tabloh.web.app'].includes(u.hostname)){
  const p=u.hostname==='sona3.pages.dev'?'sona3':'altabloh';return Response.json({schemaVersion:2,projectId:p,platform:'web',...sample[p]});
 }
 if(u.hostname.includes('workers.dev')&&u.pathname.endsWith('/config')){
  const [p,platform]=u.pathname.split('/').slice(-3,-1);return Response.json({schemaVersion:1,projectId:p,platform,revision:1,expiresAt:Date.now()+3600000,maintenance:false,flags:{demo:true}});
 }
 return Response.json({code:'demo_network_blocked'},{status:403});
};
const confirmNative=window.confirm.bind(window);window.confirm=message=>confirmNative('معاينة معزولة — محاكاة فقط.\n'+message);
function session(connected=true){
 window.dispatchEvent(new CustomEvent('appcore-data',{detail:{connected,apps:connected?apps:[]}}));
 const c=document.querySelector('#connection');if(c)c.textContent=connected?'معاينة معزولة':'المعاينة مغلقة';
 const b=document.querySelector('#login');if(b){b.disabled=false;b.textContent=connected?'إغلاق المعاينة':'فتح المعاينة';b.onclick=()=>session(!connected)}
 document.querySelector('#notice').textContent='بيانات تجريبية فقط. لا اتصال ببياناتك أو خدمات الإنتاج.';
}
window.appcoreHealthRuns=async()=>[{createdAt:stamp,failed:0,results:[{name:'Gateway (demo)',ok:true,latencyMs:136},{name:'Web (demo)',ok:true,latencyMs:85}]}];
window.appcoreSimpleOverview=async id=>Object.fromEntries((project(id)==='exmore'?['android']:['android','web']).map(p=>[p,{version:sample[project(id)]?.versionName,code:sample[project(id)]?.versionCode,stopped:false}]));
window.appcoreSimpleRelease=async(command,input)=>{
 const key='release:'+project(input.app)+':'+input.platform+':'+input.channel,slot=command==='readDraft'||command==='prepare'?key+':draft':key;
 if(['read','readDraft'].includes(command))return read(slot,null);
 const row={...input.policy,...input.presentation,versionName:sample[project(input.app)]?.versionName||'1.0',versionCode:input.versionCode,url:input.url,sha256:input.sha256,notes:input.notes,revision:(read(slot,null)?.revision||0)+1,state:command==='publish'?'published':'prepared'};
 return write(slot,row);
};
window.appcoreApkVerification=async(action,id,c)=>{const record=read('verified:'+project(id)+':'+(c.sha256||String(c.digest||'').replace('sha256:','')),null);if(record)return {record,status:'verified'};if(action==='read')return {status:'not-requested'};const sha=c.sha256||String(c.digest||'').replace('sha256:',''),r={...candidate(id,sha,c.size),url:c.url};write('verified:'+project(id)+':'+sha,r);return {record:r,status:'verified'}};
window.appcoreStageApk=async(id,file)=>{const r=candidate(id,'e'.repeat(64),file.size);const rec={...r,releaseId:1,assetId:1};write('requests:'+project(id),[rec]);return rec}; // no bytes uploaded or read by this function
window.appcoreApkRequests=async id=>read('requests:'+project(id),[]);
window.appcoreConfigDraft=async(id,platform,value)=>{const k='config:'+id+':'+platform;const old=read(k,{revision:1,config:{maintenance:false,flags:{news:true,updates:true,notifications:true}}});return value?write(k,{revision:old.revision+1,config:value}):old};
window.appcorePublishConfig=async()=>({revision:2});
window.appcoreBroadcastCapabilities=async id=>Object.fromEntries((project(id)==='exmore'?['android']:['android','web']).map(k=>[k,{all:true,version:true}]));
window.appcoreSimpleNotifications={list:async()=>read('notifications',[]),submit:async input=>{const id=crypto.randomUUID(),rows=read('notifications',[]);write('notifications',[{id,projectId:project(input.app),platform:input.platform,target:input.target||input.audience,phase:'dispatched',providerStatus:'accepted_by_fcm'},...rows]);return id},run:async()=>{},cancel:async id=>write('notifications',read('notifications',[]).map(r=>r.id===id?{...r,providerStatus:'cancelled'}:r))};
window.appcoreSimpleMaintenance={list:async()=>read('maintenance',[]),submit:async operation=>{const id=crypto.randomUUID();write('maintenance',[{id,operation,phase:'completed',conclusion:'success'},...read('maintenance',[])]);return id},refresh:async()=>{},cancel:async()=>{},run:async()=>{},abandon:async()=>{}};
window.appcoreExmorePushDevices=async()=>[{id:'demo-android',platform:'android',versionCode:84,lastSeen:stamp}];
window.appcoreRegisteredDevices=async id=>({active24h:1,sampled:1,rows:[{id:'demo-android',platform:'android',versionCode:sample[project(id)]?.versionCode,lastSeen:stamp}]});
window.appcoreSonaInstallations=async()=>[{id:'demo-sona-android',platform:'android',versionCode:62007,lastSeen:stamp},{id:'demo-sona-web',platform:'web',versionCode:62007,lastSeen:stamp}];
window.appcoreWebPush=async()=>[{id:'demo-web',updatedAt:stamp}];
window.appcoreSimpleLegacyDevices=async()=>({paired:[],registrations:[]});
window.appcoreSimpleAliases=async(id,key,name)=>{const k='aliases:'+id,aliases=read(k,{});return key?write(k,{...aliases,[key]:name}):aliases};
window.appcoreSimpleCapabilities=async(id,platform)=>({sampled:1,features:[{key:'required-update-v2',declared:0},{key:'registration-v2',declared:1},{key:'notification-receipts-v2',declared:0},...(platform==='web'?[{key:'safe-web-activation-v2',declared:1}]:[])]});
const analytics=[{day:'2026-11-29',id:'2026-11-29',activeUsers:3,sessions:4,eventCount:8}];
window.appcoreSona3DailyAnalytics=async()=>({android:analytics,web:analytics});
window.appcoreCall=async name=>name==='getAnalyticsSummary'?{status:'available',rows:analytics,web:{status:'available',rows:analytics}}:{items:[],entries:[],alerts:[],issues:[],flags:{}};
window.appcoreKeepAlive=async()=>({status:'demo',enabled:true,paused:false,lastSuccess:Date.now(),nextAt:Date.now()+28800000,dailyRequests:3,requestLimit:6,monthlyRequests:20,schedule:{mode:'interval',hours:8},history:[],alerts:[],revision:1});
window.appcoreBulletin=async(id,mode,v)=>{const k='bulletin:'+id+':'+(v?.scope||'pilot');return mode==='read'?read(k,{revision:0,active:false}):write(k,{...v,revision:1,active:mode==='publish'})};
window.appcoreCheckGateway=async()=>({demo:true});window.appcoreCreateApp=async(id,name,setup)=>{apps=[...apps,{id,name,requestedPlatforms:setup.platforms,modules:[],connected:false}];session()};
window.appcoreSaveModules=async()=>{};window.appcoreOperationStatus=async commit=>({commit,status:'completed',conclusion:'success'});window.appcoreDispatchOperation=async()=> 'a'.repeat(40);
window.appcoreExternalStatus=async()=>({github:{status:'not-configured'},sentry:{status:'not-configured'}});
for(const key of ['Drafts','Devices','OperationalQueue','PairPilot','ControlAudit','CatalogPublish','OmegaRenew','PilotReleaseFixture','Sona3ProviderStatus','SonaPush','SonaInstallationPush','TitanSummary','DiagnosticSnapshot'])window['appcore'+key]=async()=>[];
document.addEventListener('click',e=>{const a=e.target.closest?.('a[href]');if(a&&new URL(a.href,location.href).origin!==location.origin){e.preventDefault();alert('هذه معاينة فقط. الروابط الخارجية غير متاحة هنا.')}});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>session());else session();
