// Isolated visual preview: bundled assets, no credentials, no upstream fetch.
import {REVISION,ASSETS} from './assets.mjs';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'"};
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',svg:'image/svg+xml',png:'image/png'};
export default {async fetch(request){
 const url=new URL(request.url),path=url.pathname==='/'?'index.html':url.pathname.slice(1);
 const reply=(body,status=200,type='text/plain; charset=utf-8')=>new Response(request.method==='HEAD'?null:body,{status,headers:{...headers,'Content-Type':type,'X-AppCore-Demo-Commit':REVISION}});
 if(request.method!=='GET'&&request.method!=='HEAD')return reply('Demo only — no writes',405);
 if(path==='demo-status.json')return reply(JSON.stringify({mode:'isolated-demo',commit:REVISION,productionConnected:false,storage:'bundled'}),200,'application/json');
 if(!Object.hasOwn(ASSETS,path))return reply('Not found',404);
 const type=types[path.split('.').at(-1)]||'application/octet-stream';
 const bytes=Uint8Array.from(atob(ASSETS[path]),c=>c.charCodeAt(0));
 if(path.endsWith('.png')||path.endsWith('.svg'))return reply(bytes,200,type);
 let body=new TextDecoder().decode(bytes);
 if(path==='index.html')body=body.replace('<body>','<body><div style="position:sticky;top:0;z-index:9999;background:#6a3e00;color:white;text-align:center;padding:8px;font-weight:bold">معاينة معزولة — بيانات تجريبية فقط، لا إرسال أو نشر حقيقي | ISOLATED DEMO</div>').replace('بيانات فعلية · صلاحيات الإدارة','بيانات تجريبية فقط').replace('الدخول بحساب Google','فتح المعاينة');
 if(path==='app.js')body=body.replace("production:['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com'].includes(location.origin)","production:true");
 if(path==='release-manager.mjs')body=body.replace("t('إنتاج','Production')","t('محاكاة الإنتاج','Production simulation')");
 return reply(body,200,type);
}};
