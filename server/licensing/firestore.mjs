// Separate custom Firebase Auth service identity (licensingGateway=true).
// Compare-and-swap every document read; no IAM administrator or client writes.
import {fail} from './model.mjs';
const root='https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents';
const name='projects/appcore-2026/databases/(default)/documents/';
const pathPattern=/^licensing(?:Licenses|Codes|Emails|Challenges|Policies|Audit|Templates|Security)\/[A-Za-z0-9_-]{1,160}$/;
const checked=p=>{if(!pathPattern.test(p))fail('invalid_storage_path',500);return p};
export function firestoreStore({token,appCheck,fetchImpl=fetch}){
  const headers={Authorization:'Bearer '+token,'Content-Type':'application/json',...(appCheck?{'X-Firebase-AppCheck':appCheck}:{})};
  async function request(url,options={}){
    return fetchImpl(url,{...options,headers,redirect:'error',signal:AbortSignal.timeout(10000)});
  }
  return {async list(kind,app,cursor=null){
    if(!['Audit','Security','Templates','Licenses'].includes(kind)||!/^[a-z0-9-]{1,50}$/.test(app))fail('invalid_query',400);
    const collectionId='licensing'+kind;
    if(cursor!==null)checked(collectionId+'/'+cursor);
    const query={from:[{collectionId}],where:{fieldFilter:{field:{fieldPath:'scope'},op:'EQUAL',value:{stringValue:app}}},orderBy:[{field:{fieldPath:'__name__'},direction:'DESCENDING'}],limit:51,...(cursor?{startAt:{values:[{referenceValue:name+collectionId+'/'+cursor}],before:false}}:{})};
    const r=await request(root+':runQuery',{method:'POST',body:JSON.stringify({structuredQuery:query})});
    if(!r.ok)fail('storage_unavailable',503);
    const j=await r.json();if(!Array.isArray(j))fail('invalid_record',503);
    const docs=j.filter(x=>x.document).map(x=>x.document);
    const rows=docs.slice(0,50).map(x=>({id:x.name.split('/').at(-1),...JSON.parse(x.fields.data.stringValue)}));
    return {rows,next:docs.length>50?docs[49].name.split('/').at(-1):null};
  },async transaction(fn){
    for(let attempt=0;attempt<4;attempt++){
      const reads=new Map(),writes=new Map();
      const tx={
        async get(path){checked(path);if(writes.has(path))return structuredClone(writes.get(path));
          if(!reads.has(path)){
            const r=await request(root+'/'+path);
            if(r.status===404)reads.set(path,null);
            else if(!r.ok)fail('storage_unavailable',503);
            else {const j=await r.json();if(!j.updateTime||typeof j.fields?.data?.stringValue!=='string')fail('invalid_record',503);reads.set(path,j);}
          }
          const j=reads.get(path);return j?JSON.parse(j.fields.data.stringValue):null;
        },
        async put(path,value){checked(path);if(!reads.has(path))await tx.get(path);writes.set(path,structuredClone(value));}
      };
      const result=await fn(tx);
      if(!writes.size)return result; // read-only operations do not issue a write commit
      const operations=[...reads].map(([path,doc])=>{
        const currentDocument=doc?{updateTime:doc.updateTime}:{exists:false};
        return writes.has(path)?{update:{name:name+path,fields:{data:{stringValue:JSON.stringify(writes.get(path))},...(writes.get(path)?.app?{scope:{stringValue:writes.get(path).app}}:{})}},currentDocument}:{verify:name+path,currentDocument};
      });
      if(!operations.length)return result;
      const r=await request(root+':commit',{method:'POST',body:JSON.stringify({writes:operations})});
      if(r.ok)return result;
      let status;try{status=(await r.json()).error?.status}catch{}
      if(r.status===409||r.status===412||['ABORTED','FAILED_PRECONDITION','ALREADY_EXISTS'].includes(status))continue;
      fail('storage_unavailable',503);
    }
    fail('concurrent_update',409);
  }};
}
export async function gatewayToken(env,fetchImpl=fetch) {
  if(!env.LICENSING_FIREBASE_API_KEY||!env.LICENSING_GATEWAY_REFRESH_TOKEN)fail('gateway_unconfigured',503);
  const r=await fetchImpl('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(env.LICENSING_FIREBASE_API_KEY),
    {method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:env.LICENSING_GATEWAY_REFRESH_TOKEN}),redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!r.ok)fail('gateway_unavailable',503);
  const j=await r.json();
  if(typeof j.id_token!=='string'||j.project_id!=='316863421809')fail('gateway_unavailable',503);
  // Firebase checks token signature and the dedicated custom claim in Firestore rules.
  return j.id_token;
}
