import fs from 'node:fs/promises';
const src='https://appcore-2026--sona3-web-pilot-op4frpb3.web.app/config/appcore-push.mjs';
const response=await fetch(src,{redirect:'error',signal:AbortSignal.timeout(15000)});
if(!response.ok)throw Error('Approved Sona3 public pilot config unavailable');
const text=await response.text();
// Parse only the JSON literal. Never evaluate source from a remote page.
const raw=text.match(/export default Object\.freeze\((\{[^\n]*\})\);/);
if(!raw)throw Error('Unexpected public config format');
const c=JSON.parse(raw[1]);
if(c.projectId!=='appcore-2026'||c.appId!=='1:316863421809:web:d8b866e0aae3068f4f2ad0'||c.messagingSenderId!=='316863421809'||!/^AIza[A-Za-z0-9_-]{35}$/.test(c.apiKey??''))throw Error('Public config identity mismatch');
const {projectId,appId,messagingSenderId,apiKey}=c;
const value={projectId,appId,messagingSenderId,apiKey,measurementId:'G-8J28H5S9ZS'};
const dir=process.argv[2];await fs.mkdir(dir+'/site',{recursive:true});
for(const name of ['index.html','diagnostics.css','diagnostics.mjs'])await fs.copyFile('diagnostics/sona3-web/'+name,dir+'/site/'+name);
await fs.writeFile(dir+'/site/firebase-public.mjs','export default Object.freeze('+JSON.stringify(value)+');\n');
const policy="default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'none'; script-src 'self' https://www.gstatic.com https://www.googletagmanager.com; style-src 'self'; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://firebaseinstallations.googleapis.com https://firebase.googleapis.com https://firebaselogging-pa.googleapis.com https://firebaseremoteconfig.googleapis.com https://www.googleapis.com; img-src 'self' https://*.google-analytics.com https://*.googletagmanager.com; upgrade-insecure-requests";
await fs.writeFile(dir+'/firebase.json',JSON.stringify({hosting:{site:'appcore-2026',public:'site',headers:[{source:'**',headers:[{key:'Content-Security-Policy',value:policy},{key:'Referrer-Policy',value:'no-referrer'},{key:'X-Content-Type-Options',value:'nosniff'},{key:'Cache-Control',value:'no-store'},{key:'X-Robots-Tag',value:'noindex, nofollow'}]}]}},null,2));
console.log('Prepared isolated Sona3 diagnostic-only origin; no case app or private credentials copied.');
