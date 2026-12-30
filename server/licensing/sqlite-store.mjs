// Private storage for licensing only. One SQLite Durable Object per supported app.
// No Firebase Admin token, external storage URL, or customer-record path.
import {fail,autoTrialRevoked} from './model.mjs';
const groups=new Set(['Licenses','Codes','Emails','Challenges','Policies','Audit','Templates','Security','Secrets','Trialclaims']);
const immutable=new Set(['Codes','Audit','Security','Secrets','Trialclaims']);
const listed=new Set(['Licenses','Audit','Templates','Security']);
const idPattern=/^[A-Za-z0-9_-]{1,160}$/;
const maxRecordBytes=750000, maxKeys=64;
const enc=new TextEncoder();
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function checked(path){
 const m=/^licensing([A-Z][a-z]+)\/([A-Za-z0-9_-]{1,160})$/.exec(typeof path==='string'?path:'');
 if(!m||!groups.has(m[1]))fail('invalid_storage_path',500);
 return {kind:m[1],id:m[2],path};
}
function serialized(value,app){
 if(!obj(value))fail('invalid_record',503);
 const json=JSON.stringify(value);
 if(enc.encode(json).length>maxRecordBytes||Object.hasOwn(value,'app')&&value.app!==app)fail('invalid_record',503);
 return {json,scope:value.app??null};
}
function parse(row){
 if(!row)return null;
 let value;try{value=JSON.parse(row.value);}catch{fail('invalid_record',503);}
 if(!obj(value)||!Number.isSafeInteger(row.version)||row.version<1)fail('invalid_record',503);
 return {value,version:row.version};
}
export function sqliteLicenseStore(storage,scopeApp='cashtracker'){
 if(!['cashtracker','exmore'].includes(scopeApp))fail('invalid_scope',500);
 const sql=storage.sql;
 sql.exec("CREATE TABLE IF NOT EXISTS licensing_records (path TEXT PRIMARY KEY, kind TEXT NOT NULL, id TEXT NOT NULL, scope TEXT, value TEXT NOT NULL, version INTEGER NOT NULL CHECK(version > 0))");
 sql.exec("CREATE INDEX IF NOT EXISTS licensing_scope_kind_id ON licensing_records(kind,scope,id DESC)");
 function read(path){checked(path);return parse([...sql.exec("SELECT value,version FROM licensing_records WHERE path=?",path)][0]);}
 function commit(reads,writes){
  return storage.transactionSync(()=>{
   for(const [path,record] of reads){
    const current=read(path);
    if((current?.version??0)!==(record?.version??0))return false;
   }
   for(const [path,value] of writes){
    const {kind,id}=checked(path),record=reads.get(path);
    const {json,scope}=serialized(value,scopeApp);
    // Only allow irreversible redaction of a stored secret after owner
    // revocation/deletion. No replacement ciphertext, no resurrection.
    const licensePath='licensingLicenses/'+id;
    const tombstone=writes.get(licensePath),priorLicense=reads.get(licensePath)?.value;
    const safeTombstone=tombstone?.deleted===true&&tombstone.status==='revoked'&&tombstone.app===priorLicense?.app&&tombstone.id===id&&(priorLicense?.status==='revoked'||priorLicense&&autoTrialRevoked(priorLicense,reads.get('licensingPolicies/'+priorLicense.app)?.value))&&Object.keys(tombstone).sort().join(',')==='app,deleted,id,status';
    const secretRedaction=kind==='Secrets'&&safeTombstone&&record&&record.value.deleted!==true&&value.deleted===true&&value.app===record.value.app&&value.licenseId===record.value.licenseId&&Object.keys(value).sort().join(',')==='app,deleted,licenseId';
    if(kind==='Licenses'&&value.deleted===true&&!safeTombstone)fail('invalid_delete',409);
    if(record&&immutable.has(kind)&&!secretRedaction)fail('immutable_record',409);
    if(kind==='Licenses'&&record?.value.deleted===true)fail('immutable_record',409);
    const visibleScope=kind==='Licenses'&&value.deleted===true?null:scope;
    if(!record)sql.exec("INSERT INTO licensing_records(path,kind,id,scope,value,version) VALUES (?,?,?,?,?,1)",path,kind,id,visibleScope,json);
    else sql.exec("UPDATE licensing_records SET value=?,scope=?,version=? WHERE path=?",json,visibleScope,record.version+1,path);
   }
   return true;
  });
 }
 return {
  async list(kind,app,cursor=null){
   if(!listed.has(kind)||app!==scopeApp||cursor!==null&&!idPattern.test(cursor))fail('invalid_query',400);
   const rows=[...(cursor===null?
    sql.exec("SELECT id,value,version FROM licensing_records WHERE kind=? AND scope=? ORDER BY id DESC LIMIT 51",kind,app):
    sql.exec("SELECT id,value,version FROM licensing_records WHERE kind=? AND scope=? AND id<? ORDER BY id DESC LIMIT 51",kind,app,cursor))];
   return {rows:rows.slice(0,50).map(r=>({...parse(r).value,id:r.id})),next:rows.length>50?rows[49].id:null};
  },
  // A read-only status lookup retrieves both records at a single storage snapshot.
  async snapshot(paths){
   if(!Array.isArray(paths)||paths.length<1||paths.length>maxKeys)fail('invalid_storage_path',500);
   return storage.transactionSync(()=>paths.map(path=>structuredClone(read(path)?.value??null)));
  },
  async transaction(fn){
   for(let i=0;i<4;i++){
    const reads=new Map(),writes=new Map();
    const tx={
     async get(path){
      checked(path);
      if(writes.has(path))return structuredClone(writes.get(path));
      if(!reads.has(path)){if(reads.size>=maxKeys)fail('transaction_too_large',503);reads.set(path,read(path));}
      return structuredClone(reads.get(path)?.value??null);
     },
     async put(path,value){
      checked(path);serialized(value,scopeApp);
      if(!reads.has(path))await tx.get(path);
      writes.set(path,structuredClone(value));
     }
    };
    const result=await fn(tx);
    // Validate reads even without writes; concurrent revocation or policy changes
    // cannot produce an inconsistent status snapshot. Mutations commit atomically.
    if(commit(reads,writes))return result;
   }
   fail('concurrent_update',409);
  }
 };
}
