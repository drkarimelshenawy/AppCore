// The only deployed licensing ingress. The database has no direct HTTP route;
// every request enters the same verified Google identity/App Check/owner gates.
import {DurableObject} from "cloudflare:workers";
import {createWorker} from "./worker.mjs";
import {sqliteLicenseStore} from "./sqlite-store.mjs";
const allowed=/^\/v1\/(?:admin\/)?apps\/(cashtracker|exmore)\/[a-z-]+$/;
const assets=new Set(["/admin/","/admin/index.html","/admin/style.css","/admin/app.mjs","/admin/config.mjs","/admin/licensing.mjs","/admin/licensing-config.mjs"]);
const unavailable=()=>Response.json({error:"storage_unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
export class CashTrackerLicenses extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.storage=ctx.storage;}
 async fetch(req){const app=allowed.exec(new URL(req.url).pathname)?.[1]; if(!app)return unavailable(); return createWorker({store:sqliteLicenseStore(this.storage,app)}).fetch(req,this.env);}
}
export default {async fetch(req,env){
 const path=new URL(req.url).pathname;
 if(path==="/admin")return Response.redirect(new URL("/admin/",req.url),308);
 if((req.method==="GET"||req.method==="HEAD")&&assets.has(path)&&env.ADMIN_ASSETS){
  const r=await env.ADMIN_ASSETS.fetch(req);
  const headers=new Headers(r.headers);
  headers.set("Cache-Control","no-store");
  headers.set("Referrer-Policy","no-referrer");
  headers.set("X-Content-Type-Options","nosniff");
  headers.set("X-Frame-Options","DENY");
  headers.set("Content-Security-Policy","default-src 'self'; script-src 'self' https://www.gstatic.com https://apis.google.com; style-src 'self' 'unsafe-inline'; connect-src 'self' https://*.googleapis.com https://appcore-2026.web.app https://appcore-2026.firebaseapp.com; frame-src https://accounts.google.com https://appcore-2026.web.app https://appcore-2026.firebaseapp.com; img-src 'self' data: https://*.googleusercontent.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  return new Response(r.body,{status:r.status,headers});
 }
 if(!allowed.test(path))return Response.json({error:"not_found"},{status:404,headers:{"Cache-Control":"no-store"}});
 if(!env.LICENSING_DATABASE)return unavailable();
 // Never choose a data partition based on caller IDs. Existing CashTracker
 // licenses and all related indices/audit rows are atomic in one object.
 try{return await env.LICENSING_DATABASE.get(env.LICENSING_DATABASE.idFromName(allowed.exec(path)[1]+"-licenses-v1")).fetch(req);}
 catch{return unavailable();}
}};
