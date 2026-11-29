import fs from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const url=(await fs.readFile(process.env.RUNNER_TEMP+'/sona3-pilot-url.txt','utf8')).trim();
if(!/^https:\/\/appcore-2026--sona3-web-pilot-[a-z0-9]+\.web\.app$/.test(url))throw Error('Unexpected preview');
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext();
 const page=await context.newPage();
 await page.goto(url+'/developer-center/pilot-refresh.html',{waitUntil:'domcontentloaded'});
 const receipt=await page.evaluate(async()=>{
  const reg=await navigator.serviceWorker.register('/shared/push/worker.js',{type:'classic',scope:'/shared/push/',updateViaCache:'none'});
  const deadline=Date.now()+20000;
  while(Date.now()<deadline){
   if(reg.active?.state==='activated'){
    const result=await new Promise(resolve=>{
     const channel=new MessageChannel();
     const timer=setTimeout(()=>{channel.port1.close();resolve(null);},1000);
     channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
     reg.active.postMessage({type:'sona3-push-health'},[channel.port2]);
    });
    if(result?.type==='sona3-push-ready')return result;
   }
   await new Promise(r=>setTimeout(r,200));
  }
  throw Error('Worker did not initialize');
 });
 if(receipt.implementation!=='classic-compat-11.10.0')throw Error('Wrong worker implementation');
 console.log('PASS Chromium: live classic Firebase worker activated and initialized:',receipt.implementation);
 console.log('No user login, case access, FCM token creation or message delivery performed.');
 await context.close();
}finally{await browser.close();}
