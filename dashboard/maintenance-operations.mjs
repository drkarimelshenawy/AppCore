// Durable receipts for read/monitoring jobs. No notification or publication dispatch here.
const supported=['health','analytics','diagnostics','cycle'];
const terminal=['completed','cancelled','abandoned'];
const uuid=/^[a-f0-9-]{36}$/;
const sha=/^[a-f0-9]{40}$/;
export function maintenanceOperations({db,doc,getDoc,getDocs,query,collection,orderBy,limit,runTransaction,serverTimestamp,assertOwner,dispatch,status}){
 const refFor=id=>doc(db,'simpleMaintenanceOperations',id);
 const lock=doc(db,'simpleOperationLocks','maintenance');
 async function transition(id,from,patch,check){
  if(!uuid.test(id))throw Error('Invalid operation');
  return runTransaction(db,async tx=>{
   const ref=refFor(id),s=await tx.get(ref);check();
   if(!s.exists()||!from.includes(s.data().phase))return false;
   tx.update(ref,{...patch,updatedAt:serverTimestamp()});return true;
  }).catch(async error=>{const current=await getDoc(refFor(id));check();if(current.exists()&&!from.includes(current.data().phase))return false;throw error;});
 }
 async function run(id){
  const check=assertOwner();
  if(!uuid.test(id))throw Error('Invalid operation');
  const old=await getDoc(refFor(id));check();
  if(!old.exists()||!supported.includes(old.data().operation))throw Error('Invalid operation');
  if(!await transition(id,['queued'],{phase:'dispatching'},check))return id;
  try{
   const commit=await dispatch(old.data().operation,'',id);
   if(!sha.test(commit))throw Error('Unconfirmed dispatch');
   check();await transition(id,['dispatching'],{phase:'dispatched',commit},check);
  }catch(error){
   await transition(id,['dispatching'],{phase:error.safeToRetry===true?'queued':'uncertain'},check).catch(()=>{});
  }
  return id;
 }
 return {
  async submit(operation,confirm){
   const check=assertOwner();if(confirm!==true||!supported.includes(operation))throw Error('Explicit approval required');
   const id=crypto.randomUUID();
   const chosen=await runTransaction(db,async tx=>{
    const active=await tx.get(lock);
    if(active.exists()){
     const old=await tx.get(refFor(active.data().operationId));
     if(!old.exists())throw Error('Previous receipt unavailable');
     if(!terminal.includes(old.data().phase)){
      if(old.data().operation===operation)return old.id;
      throw Error('Another maintenance operation is pending');
     }
    }
    check();
    tx.set(refFor(id),{operation,phase:'queued',commit:'',conclusion:'',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
    tx.set(lock,{operationId:id});
    return id;
   });
   return run(chosen);
  },
  run,
  async refresh(id){
   const check=assertOwner();
   if(!uuid.test(id))throw Error('Invalid operation');
   const s=await getDoc(refFor(id));check();
   if(!s.exists())throw Error('Missing operation');
   const row=s.data();
   if(row.phase!=='dispatched'||!sha.test(row.commit))return row;
   const v=await status(row.commit);check();
   if(v.commit!==row.commit)throw Error('Invalid workflow receipt');
   if(v.status==='completed'&&['success','failure','cancelled','timed_out','action_required','skipped','neutral','stale','startup_failure'].includes(v.conclusion)){
    await transition(id,['dispatched'],{phase:'completed',conclusion:v.conclusion},check);
    return {...row,phase:'completed',conclusion:v.conclusion};
   }
   return {...row,workflowStatus:v.status};
  },
  async cancel(id){const check=assertOwner();if(!await transition(id,['queued'],{phase:'cancelled'},check))throw Error('Already dispatched');},
  async abandon(id,confirm){const check=assertOwner();if(confirm!==true||!await transition(id,['uncertain','dispatching'],{phase:'abandoned'},check))throw Error('Operation cannot be abandoned');},
  async list(){const check=assertOwner(),s=await getDocs(query(collection(db,'simpleMaintenanceOperations'),orderBy('createdAt','desc'),limit(20)));check();return s.docs.map(d=>({id:d.id,...d.data()}));}
 };
}
