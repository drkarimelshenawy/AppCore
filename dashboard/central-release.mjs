import {normalizePostUpdateNotice,postUpdateRecord,postUpdateCollection} from './post-update-notice.mjs?v=exmore-103-1';
import {normalizePresentation} from './release-presentation.mjs';
import {canonicalProjectId} from './identity.mjs';
import {validatePolicy} from './update-policy-v2.mjs';
import {releaseSources, verifyWebMarker} from './release-sources.mjs';
import {approvedApks} from './verified-apks.mjs';
import {apkKey,candidateFromRecord,isCentralAsset} from './apk-trust.mjs';

export function releaseKey(app, platform, channel) {
  const project = canonicalProjectId(app);
  if (!Object.hasOwn(releaseSources,project) || !['android','web'].includes(platform) ||
      !['pilot','production'].includes(channel) || platform === 'web' && !releaseSources[project].web || project==='hatchtracker' && channel!=='production' || project==='cashtracker' && channel!=='production') throw Error('Unsupported release target');
  return [project,platform,channel].join('_');
}

export function centralReleaseStore({db, doc, getDoc, runTransaction, serverTimestamp, assertOwner, publicOrigin, webVerifier = verifyWebMarker, archivePublications=false, readArchive}) {
  return async (action, input) => {
    const check = assertOwner();
    const {app, platform, channel} = input;
    const key = releaseKey(app, platform, channel);
    const ref = doc(db,'simpleReleases',key);
    const draftRef = doc(db,'simpleReleaseDrafts',key);
    if(action==='history'){if(!archivePublications||typeof readArchive!=='function')throw Error('Publication archive not enabled');const rows=await readArchive(key);check();return rows;}
    if (action === 'read' || action === 'readDraft') {
      const snapshot = await getDoc(action === 'readDraft' ? draftRef : ref);
      check();
      return snapshot.exists() ? snapshot.data() : null;
    }
    // Emergency stop or removal of enforcement must work even when the artifact host is down.
    if(['stop','remove-enforcement'].includes(action)){
      if(input.confirm!==true||channel==='production'&&!publicOrigin())throw Error('Publication not permitted here');
      return runTransaction(db,async tx=>{
        const snapshot=await tx.get(ref);check();
        if(!snapshot.exists())throw Error('No published V2 release');
        const prior=snapshot.data();
        if(prior.revision!==input.expectedRevision)throw Error('Revision conflict');
        const record={...prior,revision:prior.revision+1,mode:action==='remove-enforcement'?'optional':prior.mode,
          minimumVersion:action==='remove-enforcement'?0:prior.minimumVersion,mandatoryAt:action==='remove-enforcement'?0:prior.mandatoryAt,
          availableAt:action==='remove-enforcement'&&prior.projectId==='exmore'?0:prior.availableAt,
          stopped:action==='stop'?true:prior.stopped,updatedAt:serverTimestamp()};
        tx.set(ref,record);return record;
      });
    }
    const policy = validatePolicy(input.policy,platform);
    const presentation=normalizePresentation(input.presentation);
    if (input.confirm !== true || !['prepare','publish'].includes(action) || channel === 'production' && !publicOrigin()) throw Error('Publication not permitted here');
    const projectId = canonicalProjectId(app);
    const postUpdate=normalizePostUpdateNotice(input.postUpdateNotice,projectId,platform,channel);
    if (['exmore','hatchtracker','cashtracker'].includes(projectId) && (policy.mode!=='optional'||policy.minimumVersion||policy.availableAt||policy.mandatoryAt)) throw Error('SIMPLE accepts immediate optional policies only');
    if(['hatchtracker','cashtracker'].includes(projectId)&&input.legacy===true)throw Error('Legacy distribution is not supported for HatchTracker');
    if (policy.minimumVersion > input.versionCode) throw Error('Minimum version exceeds release');
    let candidate;
    if (platform === 'android') {
      candidate = approvedApks.find(a => a.projectId === projectId && a.url === input.url && a.versionCode === input.versionCode);
      if (!candidate && input.sha256) {
        const snap=await getDoc(doc(db,'simpleApkAttestations',apkKey(projectId,input.sha256)));
        if(snap.exists()) {
          const verified=candidateFromRecord(projectId,input.sha256,snap.data());
          if(verified.url===input.url&&verified.versionCode===input.versionCode)candidate=verified;
        }
      }
    } else {
      candidate = await webVerifier(projectId);
      if (candidate.versionCode !== input.versionCode) throw Error('Web version changed; verify again');
    }
    if (!candidate) throw Error('Verified release is required');
    return runTransaction(db,async tx => {
      const target = action === 'prepare' ? draftRef : ref;
      const current = await tx.get(target);
      const previous = current.exists() ? current.data() : null;
      const revision = previous?.revision || 0;
      const legacyKey = projectId === 'altabloh' ? '3al-tabloh' : projectId;
      const legacyRef = doc(db,'publishedReleases',legacyKey);
      const writesLegacy = action === 'publish' && channel === 'production' && platform === 'android' && input.legacy === true;
      const legacy = writesLegacy ? await tx.get(legacyRef) : null;
      const archive=archivePublications&&action==='publish';
      const priorArchive=archive&&previous?doc(db,'simpleReleaseArchive',key,'revisions',String(previous.revision)):null;
      const priorArchived=priorArchive?await tx.get(priorArchive):null;
      check();
      if (revision !== input.expectedRevision) throw Error('Revision conflict');
      if (previous && candidate.versionCode < previous.versionCode) throw Error('Version rollback rejected');
      if (previous && platform==='android' && candidate.versionCode===previous.versionCode && candidate.sha256!==previous.sha256) throw Error('Same build cannot identify different APK bytes');
      if (writesLegacy && (isCentralAsset(projectId,candidate.url,candidate.sha256) || policy.mode !== 'optional' || policy.stopped || policy.minimumVersion || policy.availableAt || policy.mandatoryAt ||
          legacy.exists() && legacy.data().code >= candidate.versionCode)) throw Error('Legacy channel accepts newer optional releases only');
      const record = {
        schemaVersion:2, projectId, channel, platform, revision:revision+1,
        state:action === 'publish' ? 'published' : 'prepared',
        versionCode:candidate.versionCode, versionName:candidate.versionName, url:candidate.url,
        sha256:candidate.sha256 || '', signerSha256:candidate.signerSha256 || '', size:candidate.size || 0,
        mode:policy.mode, minimumVersion:policy.minimumVersion, availableAt:policy.availableAt || 0,
        mandatoryAt:policy.mandatoryAt || 0, stopped:policy.stopped, notes:String(input.notes || '').slice(0,2000),
        ...presentation,updatedAt:serverTimestamp()
      };
      // Drafts cannot hide or replace an already distributed release.
      tx.set(target,record);
      // Save metadata atomically with the exact verified APK. A draft or emergency action never sends a post-update notice.
      if(action==='publish'&&postUpdate)tx.set(doc(db,postUpdateCollection(record.projectId),String(record.versionCode)),postUpdateRecord(record,postUpdate,serverTimestamp()));
      if(archive){if(priorArchive&&!priorArchived.exists())tx.set(priorArchive,previous);tx.set(doc(db,'simpleReleaseArchive',key,'revisions',String(record.revision)),record);}
      if (writesLegacy) tx.set(legacyRef,{
        appId:legacyKey, code:record.versionCode, version:record.versionName, url:record.url,
        notes:record.notes, mandatory:false, ...(projectId === 'sona3' ? {sha256:record.sha256} : {}),
        publishedAt:serverTimestamp()
      });
      return record;
    });
  };
}
