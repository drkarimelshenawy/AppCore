import {publicManagementFromStorage} from '../dashboard/altabloh-management.mjs';
const url='https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents/alTablohManagement/production';
const headers={'Cache-Control':'no-store','Access-Control-Allow-Origin':'*','X-Content-Type-Options':'nosniff'};
const integer=r=>{if(typeof r?.integerValue!=='string'||!/^\d+$/.test(r.integerValue))throw Error('invalid-integer');return Number(r.integerValue)};
const str=r=>{if(typeof r?.stringValue!=='string')throw Error('invalid-string');return r.stringValue};
const map=r=>{if(!r?.mapValue?.fields)throw Error('invalid-map');return r.mapValue.fields};
function decode(fields){
 const categories=map(fields.features),features=Object.fromEntries(Object.entries(categories).map(([k,v])=>[k,str(v)]));
 const f=fields.fuel;
 const fuel=f?.nullValue===null||f?.nullValue==='NULL_VALUE'?null:map(f);
 if(fuel&&typeof fuel.publishedAt?.timestampValue!=='string')throw Error('invalid-publish-time');
 return {schemaVersion:integer(fields.schemaVersion),revision:integer(fields.revision),features,fuel:fuel?{
  revision:integer(fuel.revision),publishedAt:fuel.publishedAt.timestampValue,notificationId:str(fuel.notificationId),prices:Object.fromEntries(Object.entries(map(fuel.prices)).map(([k,v])=>[k,integer(v)]))
 }:null};
}
export async function readAlTablohManagement(request,fetchImpl=(...a)=>globalThis.fetch(...a)){
 if(request.method!=='GET')return new Response(null,{status:405,headers:{...headers,Allow:'GET'}});
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),5000);
 try{
  const r=await fetchImpl(url,{redirect:'manual',signal:controller.signal});
  if(r.status===404)return Response.json(publicManagementFromStorage(null),{headers});
  if(!r.ok)return new Response(null,{status:503,headers});
  const raw=await r.text();if(raw.length>12000)throw Error('invalid-size');
  const data=JSON.parse(raw);if(data.name!=='projects/appcore-2026/databases/(default)/documents/alTablohManagement/production')throw Error('invalid-path');
  const config=publicManagementFromStorage(decode(data.fields),Date.parse);
  return Response.json(config,{headers});
 }catch{return new Response(null,{status:503,headers})}finally{clearTimeout(timer)}
}
