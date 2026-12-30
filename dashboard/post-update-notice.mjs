// A public, version-specific release note; no sender/recipient records or personal data.
export const POST_UPDATE_COLLECTION='cashtrackerPostUpdateNotices';
export function postUpdateCollection(project){if(project==='cashtracker')return POST_UPDATE_COLLECTION;if(project==='exmore')return 'exmorePostUpdateNotices';throw Error('Unsupported app');}
export const POST_UPDATE_MAX=2000;
export function postUpdateSupported(project,platform,channel){
  return ['cashtracker','exmore'].includes(project)&&platform==='android'&&channel==='production';
}
export function normalizePostUpdateNotice(value,project,platform,channel){
  if(value===undefined||value===null)return null;
  if(!postUpdateSupported(project,platform,channel))throw Error('Post-update notice is not supported for this client');
  if(typeof value!=='object'||typeof value.enabled!=='boolean'||typeof value.body!=='string')throw Error('Invalid post-update notice');
  const body=value.enabled?value.body.trim():'';
  if(value.enabled&&(!body||body.length>POST_UPDATE_MAX))throw Error('Post-update notice requires 1–2000 characters');
  if(value.developerIntro!==undefined && typeof value.developerIntro!=='boolean')throw Error('Invalid developer intro option');
  return {enabled:value.enabled,body,developerIntro:value.enabled};
}
export function postUpdateRecord(release,notice,updatedAt){
  if(!postUpdateSupported(release.projectId,release.platform,release.channel)||release.state!=='published'||!Number.isSafeInteger(release.versionCode)||release.versionCode<=0||release.versionCode>2100000000||!notice)throw Error('Invalid post-update release');
  return {schemaVersion:1,projectId:release.projectId,platform:'android',channel:'production',versionCode:release.versionCode,versionName:release.versionName,releaseRevision:release.revision,enabled:notice.enabled,body:notice.body,developerIntro:notice.developerIntro===true,updatedAt};
}
