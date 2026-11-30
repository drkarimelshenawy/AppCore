// Standalone demo: no bindings, no credentials, no production API writes.
// The deployment tool substitutes the exact GitHub commit and demo auth text.
const REVISION='__PINNED_COMMIT__';
const DEMO_AUTH=/*__DEMO_AUTH__*/null;
const files=new Set(["index.html","app.js","style.css","brand.svg","app-logos/exmore.png","app-logos/3al-tabloh.png","apk-trust.mjs","broadcast-contract.mjs","capability-summary.mjs","central-operations.mjs","central-release.mjs","config-contract.mjs","device-directory.mjs","gateway-client.mjs","health-contract.mjs","identity.mjs","integration-v1.mjs","maintenance-operations.mjs","public-health.mjs","release-manager.mjs","release-presentation.mjs","release-sources.mjs","sona3-metrics.mjs","update-policy-v2.mjs","verified-apks.mjs"]);
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'"};
export default {async fetch(request){
 const url=new URL(request.url),path=url.pathname==='/'?'index.html':url.pathname.slice(1);
 const reply=(body,status=200,type='text/plain; charset=utf-8')=>new Response(body,{status,headers:{...headers,'Content-Type':type,'X-AppCore-Demo-Commit':REVISION}});
 if(request.method!=='GET'&&request.method!=='HEAD')return reply('Demo only — no writes',405);
 if(path==='auth.js')return reply(DEMO_AUTH,200,'text/javascript; charset=utf-8');
 if(path==='demo-status.json')return reply(JSON.stringify({mode:'isolated-demo',commit:REVISION,productionConnected:false}),200,'application/json');
 if(!files.has(path))return reply('Not found',404);
 const remote='https://raw.githubusercontent.com/drkarimelshenawy/AppCore/'+REVISION+'/dashboard/'+path;
 const r=await fetch(remote,{redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)return reply('Preview asset unavailable',502);
 if(path.endsWith('.png'))return reply(r.body,200,'image/png');
 if(path.endsWith('.svg'))return reply(r.body,200,'image/svg+xml');
 let body=await r.text();
 if(path==='index.html')body=body.replace('<body>','<body><div style="position:sticky;top:0;z-index:9999;background:#6a3e00;color:white;text-align:center;padding:8px;font-weight:bold">⚠ معاينة معزولة — بيانات تجريبية فقط، لا إرسال أو نشر حقيقي | ISOLATED DEMO</div>').replace('بيانات فعلية · صلاحيات الإدارة','بيانات تجريبية فقط').replace('الدخول بحساب Google','فتح المعاينة');
 if(path==='app.js')body=body.replace("production:['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com'].includes(location.origin)","production:true");
 if(path==='release-manager.mjs')body=body.replace("t('إنتاج','Production')","t('محاكاة الإنتاج','Production simulation')");
 return reply(body,200,path.endsWith('.html')?'text/html; charset=utf-8':path.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8');
}};
