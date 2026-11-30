// Preserve source identity. Never merge by version, time or a display name.
export function directoryRows(app,source,rows){
 if(!/^[a-z0-9-]{2,50}$/.test(app)||!['registered','installation','subscription','paired','administrative'].includes(source)||!Array.isArray(rows))throw Error('Invalid registry');
 return rows.map((r,index)=>({key:app+':'+source+':'+(r.id||'sample-'+index),app,source,platform:['android','web'].includes(r.platform)?r.platform:'unknown',version:Number.isSafeInteger(r.versionCode)?r.versionCode:null,lastSeen:r.lastSeen??r.updatedAt??null,identityVerified:typeof r.id==='string'&&!!r.id}));
}
export function mergeDirectory(rows){return [...new Map(rows.map(r=>[r.key,r])).values()]}
export function validAlias(value){if(typeof value!=='string'||!value.trim()||value.length>60||/[\u0000-\u001f<>]/.test(value))throw Error('Invalid device name');return value.trim()}
