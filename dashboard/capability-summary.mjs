// Capability reports are self-declared signals, not permission to perform a privileged action.
const features=['required-update-v2','safe-web-activation-v2','notification-receipts-v2','registration-v2','remote-config-v2'];
export function summarizeCapabilityReports(rows,platform){
 const relevant=features.filter(c=>platform==='web'||c!=='safe-web-activation-v2');
 const valid=rows.filter(r=>r.schemaVersion===2&&r.platform===platform&&Number.isSafeInteger(r.versionCode)&&r.versionCode>0&&Array.isArray(r.capabilities));
 return {sampled:valid.length,features:relevant.map(key=>({key,declared:valid.filter(r=>r.capabilities.includes(key)).length,state:'client-unverified'}))};
}
