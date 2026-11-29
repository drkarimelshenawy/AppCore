// Advisory client declarations; never an authorization or delivery proof.
export const CLIENT_CAPABILITIES=Object.freeze(['required-update-v2','safe-web-activation-v2','notification-receipts-v2','registration-v2','remote-config-v2']);
export const CAPABILITY_TARGETS=Object.freeze(['exmore_android','altabloh_android','altabloh_web','sona3_android','sona3_web']);
export function capabilityReport(projectId,platform,versionCode,capabilities){
 const key=projectId+'_'+platform;
 if(!CAPABILITY_TARGETS.includes(key)||!Number.isSafeInteger(versionCode)||versionCode<1||versionCode>2100000000||!Array.isArray(capabilities)||capabilities.some(c=>!CLIENT_CAPABILITIES.includes(c))||new Set(capabilities).size!==capabilities.length||platform==='android'&&capabilities.includes('safe-web-activation-v2'))throw Error('Invalid capability declaration');
 return {schemaVersion:2,projectId,platform,versionCode,capabilities:[...capabilities].sort()};
}
export async function reportCapabilities({db,doc,setDoc,serverTimestamp,uid,projectId,platform,versionCode,capabilities}){
 if(typeof uid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(uid))throw Error('Anonymous installation authentication required');
 const report=capabilityReport(projectId,platform,versionCode,capabilities);
 await setDoc(doc(db,'simpleCapabilityReports',projectId+'_'+platform,'items',uid),{...report,reportedAt:serverTimestamp()});
}
