// General notifications only. No arbitrary topic names or sensitive payloads.
const supported={exmore:['android'],altabloh:['android','web'],sona3:['android','web'],hatchtracker:['android'],cashtracker:['android']};
export function broadcastPlatforms(project,platform){
 const all=supported[project];if(!Object.hasOwn(supported,project)||!all||platform!=='all'&&!all.includes(platform))throw Error('Unsupported broadcast scope');
 return platform==='all'?[...all]:[platform];
}
export const CASH_NOTICE_CAPABILITY_TOPIC='appcore_v2_cashtracker_android_notice_channels';
function validPresentation(project,platform,audience,presentation){
 if(presentation===undefined)return;
 if(project!=='cashtracker'||!['android','all'].includes(platform)||!['all','version'].includes(audience)||!['internal','external','both'].includes(presentation))throw Error('Invalid notification presentation');
}
export function broadcastTarget(project,platform,audience,versionCode=0,presentation){
 const platforms=broadcastPlatforms(project,platform);
 if(!['all','version','update'].includes(audience)||audience==='update'&&platform!=='android'||!Number.isSafeInteger(versionCode)||versionCode<0||versionCode>2100000000||['version','update'].includes(audience)&&versionCode<1||audience==='all'&&versionCode!==0)throw Error('Invalid broadcast audience');
 validPresentation(project,platform,audience,presentation);
 return {collection:'simpleBroadcastJobs',capabilities:platforms.map(k=>project+'_'+k),job:{projectId:project,platform,audience,versionCode,...(presentation===undefined?{}:{presentation})},target:audience==='all'?'all-users':audience==='update'?'update-'+versionCode:'version-'+versionCode};
}
export function supportsBroadcast(record,audience){
 return record?.state==='verified'&&record.broadcastV2===true&&(audience!=='version'||record.versionTargetingV2===true);
}
export function providerTarget(project,platform,audience,versionCode,presentation){
 const b=broadcastTarget(project,platform,audience,versionCode,presentation);
 if(platform!=='android')throw Error('Web broadcasts use consented installation tokens, not topics');
 const topics=b.capabilities.map(key=>'appcore_v2_'+key+(audience==='update'?'_updates':audience==='version'?'_v'+versionCode:'_all'));
 if(presentation==='internal'||presentation==='external')return {condition:"'"+topics[0]+"' in topics && '"+CASH_NOTICE_CAPABILITY_TOPIC+"' in topics"};
 return topics.length===1?{topic:topics[0]}:{condition:topics.map(t=>"'"+t+"' in topics").join(' || ')};
}

// Only new clients opt in to the update-specific topic. Never send an APK URL.
export function updateNotice(project,versionCode){
 broadcastTarget(project,'android','update',versionCode);
 return {projectId:project,platform:'android',audience:'update',versionCode,title:'يتوفر تحديث جديد',body:'اضغط للتحقق من التحديث المتاح.'};
}
export function matchesPublishedUpdate(record,project,versionCode,now=Date.now()){
 return record?.projectId===project&&record.platform==='android'&&record.channel==='production'&&record.state==='published'&&record.versionCode===versionCode&&record.stopped===false&&Number.isSafeInteger(record.availableAt)&&record.availableAt>=0&&record.availableAt<=now;
}
export function updateNoticeMessage(target,id,v){
 return {...target,data:{type:'appcore_update_v2',appcoreNotificationId:id,projectId:v.project,platform:'android',channel:'production',versionCode:String(v.versionCode)},android:{priority:'HIGH',ttl:'86400s'}};
}
// Stable per-project/build ID: one approved notification job per published Android build.
export async function updateNoticeId(project,code,cryptoImpl=globalThis.crypto){
 broadcastTarget(project,'android','update',code);
 const digest=new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',new TextEncoder().encode('appcore-update-v2:'+project+':'+code)));
 digest[6]=(digest[6]&15)|0x50;digest[8]=(digest[8]&63)|0x80;
 const h=Array.from(digest.slice(0,16),v=>v.toString(16).padStart(2,'0')).join('');
 return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}

// An owner-confirmed resend has a fresh UUID v4; automatic publication keeps the stable build ID.
export async function validUpdateNoticeJobId(id,project,code,cryptoImpl=globalThis.crypto){
 const automatic=await updateNoticeId(project,code,cryptoImpl);
 return id===automatic||/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id||'');
}
