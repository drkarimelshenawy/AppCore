import {broadcastTarget,supportsBroadcast} from './broadcast-contract.mjs';
import {canonicalProjectId} from './identity.mjs';
export function notificationTarget(app, platform, target) {
  const project = canonicalProjectId(app);
  if (platform === 'android' && ['exmore','altabloh'].includes(project) && target === 'test') return {collection:'operationsNotifications', job:{appId:project,audience:'test'}};
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(target || '')) throw Error('Invalid device');
  if (project === 'altabloh' && platform === 'web') return {collection:'webPushJobs', device:['webPushSubscriptions',target], job:{uid:target}};
  if (project === 'exmore' && platform === 'android') return {collection:'webPushJobs',device:['exmorePushSubscriptions',target],job:{appId:project,installation:target}};
  if (project === 'sona3' && ['web','android'].includes(platform)) return {collection:'webPushJobs', device:['sona3Installations',target], job:{appId:project,installation:target}};
  throw Error('Unsupported audience');
}

export function centralNotifications({db,doc,getDoc,getDocs,query,collection,orderBy,limit,runTransaction,serverTimestamp,assertOwner,dispatch}) {
  const terminal = new Set(['accepted_by_fcm','unknown_or_failed','cancelled']);
  const jobs = ['operationsNotifications','webPushJobs','simpleBroadcastJobs'];
  const refFor = id => doc(db,'simpleOperations',id);
  const lock = doc(db,'simpleOperationLocks','notification');
  function jobRef(entry,id) {
    if (!jobs.includes(entry?.jobCollection)) throw Error('Invalid notification receipt');
    return doc(db,entry.jobCollection,id);
  }
  async function run(id) {
    const check = assertOwner();
    const entry = await runTransaction(db,async tx => {
      const ref = refFor(id);
      const snap = await tx.get(ref);
      check();
      if (!snap.exists()) throw Error('Missing operation');
      const row = snap.data();
      if (row.phase !== 'queued') return null;
      const job = await tx.get(jobRef(row,id));
      check();
      if (job.data()?.status !== 'queued') return null;
      tx.update(ref,{phase:'dispatching',updatedAt:serverTimestamp()});
      return row;
    }).catch(async error => {
      // A competing claim may win before Firestore evaluates the state rule.
      const current = await getDoc(refFor(id));
      check();
      if (current.exists() && current.data().phase !== 'queued') return null;
      throw error;
    });
    if (!entry) return id;
    try {
      const commit = await dispatch(entry.jobCollection === 'simpleBroadcastJobs' ? 'broadcast' : entry.jobCollection === 'webPushJobs' ? 'webnotify' : 'notify',id,id);
      check();
      await runTransaction(db,async tx => {
        const ref = refFor(id), current = await tx.get(ref);
        check();
        if (current.data()?.phase === 'dispatching') tx.update(ref,{phase:'dispatched',commit,updatedAt:serverTimestamp()});
      });
    } catch (error) {
      // Keep the receipt even if the remote side committed before the reply was lost.
      // The backend job claim and provider state are independent of this UI receipt.
      await runTransaction(db,async tx => {
        const ref = refFor(id), current = await tx.get(ref);
        check();
        if (current.data()?.phase === 'dispatching') tx.update(ref,{phase:error.safeToRetry===true?'queued':'uncertain',updatedAt:serverTimestamp()});
      }).catch(() => {});
    }
    return id;
  }
  return {
    async submit(input) {
      const check = assertOwner();
      const {app,platform} = input;
      const title = typeof input.title === 'string' ? input.title.trim() : '';
      const body = typeof input.body === 'string' ? input.body.trim() : '';
      if (input.confirm !== true || !title || title.length > 80 || !body || body.length > 400) throw Error('Invalid notification');
      const projectId=canonicalProjectId(app),group=input.audience==='all'||input.audience==='version';
      const destination=group?broadcastTarget(projectId,platform,input.audience,input.versionCode||0):notificationTarget(app,platform,input.target);
      const target=group?destination.target:input.target;
      const id = crypto.randomUUID();
      const queued = await runTransaction(db,async tx => {
        const active = await tx.get(lock);
        const application = await tx.get(doc(db,'apps',app));
        const device = destination.device ? await tx.get(doc(db,...destination.device)) : null;
        const registration=!group&&projectId==='exmore'&&target!=='test'?await tx.get(doc(db,'registeredDevices','exmore','items',target)):null;
        const capabilities=group?await Promise.all(destination.capabilities.map(key=>tx.get(doc(db,'simpleTrustedCapabilities',key)))):[];
        if (active.exists()) {
          const previousId = active.data().operationId;
          const prior = (await tx.get(refFor(previousId))).data();
          const previousJob = (await tx.get(jobRef(prior,previousId))).data();
          if (!terminal.has(previousJob?.status)) {
            if (prior.projectId === projectId && prior.platform === platform && prior.target === target && previousJob?.title === title && previousJob?.body === body) return previousId;
            throw Error('Another notification is pending');
          }
        }
        check();
        if (!application.exists() || !(application.data().modules ?? ['notifications']).includes('notifications') ||
            device && !device.exists() || registration && (!registration.exists() || registration.data().platform!=='android' || !(registration.data().versionCode>=84)) ||
            !group&&projectId === 'sona3' && (device.data().platform !== platform || !(device.data().versionCode >= 62007)) || group&&capabilities.some(c=>!c.exists()||!supportsBroadcast(c.data(),input.audience))) throw Error('Target not available');
        tx.set(doc(db,destination.collection,id),{...destination.job,title,body,status:'queued',createdAt:serverTimestamp()});
        tx.set(refFor(id),{projectId,platform,target,jobCollection:destination.collection,phase:'queued',commit:'',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
        tx.set(lock,{operationId:id});
        return id;
      });
      return run(queued);
    },
    run,
    async cancel(id) {
      const check = assertOwner();
      await runTransaction(db,async tx => {
        const entry = (await tx.get(refFor(id))).data();
        const ref = jobRef(entry,id), job = await tx.get(ref);
        check();
        if (job.data()?.status !== 'queued') throw Error('Already claimed');
        tx.update(ref,{status:'cancelled'});
      });
    },
    async list() {
      const check = assertOwner();
      const snapshot = await getDocs(query(collection(db,'simpleOperations'),orderBy('createdAt','desc'),limit(20)));
      const result = await Promise.all(snapshot.docs.map(async d => {
        const entry = d.data(), job = await getDoc(jobRef(entry,d.id));
        return {id:d.id,...entry,providerStatus:job.data()?.status || 'unavailable'};
      }));
      check();
      return result;
    }
  };
}
