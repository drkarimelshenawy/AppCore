// The only deployed licensing ingress. The database has no direct HTTP route;
// every request enters the same verified Google identity/App Check/owner gates.
import {DurableObject} from "cloudflare:workers";
import {createWorker} from "./worker.mjs";
import {sqliteLicenseStore} from "./sqlite-store.mjs";
const allowed=/^\/v1\/(?:admin\/)?apps\/cashtracker\/[a-z-]+$/;
const unavailable=()=>Response.json({error:"storage_unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
export class CashTrackerLicenses extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.core=createWorker({store:sqliteLicenseStore(ctx.storage)});}
 async fetch(req){return this.core.fetch(req,this.env);}
}
export default {async fetch(req,env){
 const path=new URL(req.url).pathname;
 if(!allowed.test(path))return Response.json({error:"not_found"},{status:404,headers:{"Cache-Control":"no-store"}});
 if(!env.LICENSING_DATABASE)return unavailable();
 // Never choose a data partition based on caller IDs. Existing CashTracker
 // licenses and all related indices/audit rows are atomic in one object.
 try{return await env.LICENSING_DATABASE.get(env.LICENSING_DATABASE.idFromName("cashtracker-licenses-v1")).fetch(req);}
 catch{return unavailable();}
}};
