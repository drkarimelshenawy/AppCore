import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('dashboard'),server=createServer(async(req,res)=>{
 try{const url=new URL(req.url,'http://localhost');const file=resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));if(!file.startsWith(root+sep))throw Error('path');const body=await readFile(file);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[extname(file)]||'application/octet-stream');res.end(body)}catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true});
const fixture=`
window.appcoreHealthRuns=async()=>[];
window.appcoreCheckGateway=async id=>({ok:true,appId:id});
window.appcoreHatchtrackerPilot=async op=>{if(op!=='read')throw Error('fixture read only');return {registered:true,devices:[{platform:'android',versionCode:5}],maintenance:null,bulletin:null,release:null}};
window.appcoreSimpleRelease=async op=>{if(!['read','readDraft'].includes(op))throw Error('fixture read only');return null};
window.appcoreRemoteState=async()=>({published:true,config:{maintenance:false}});window.appcoreRegisteredDevices=async()=>({sampled:2,rows:[]});window.appcoreSonaInstallations=async()=>[];window.appcoreAccountRegistryAvailable=project=>project==='hatchtracker';window.appcoreRegisteredAccounts=async project=>{if(project!=='hatchtracker')throw Error('wrong scope');return {rows:[{id:'fixture',displayName:'Fixture Account',email:'fixture@example.invalid',platform:'android',versionCode:5}],next:null}};
window.__session=()=>window.dispatchEvent(new CustomEvent('appcore-data',{detail:{connected:true,apps:[{id:'exmore',name:'ExMore',platforms:['android']},{id:'3al-tabloh',name:'ع التابلوه',platforms:['android','web']},{id:'sona3',name:'صُنّاع الحياة',platforms:['android','web'],modules:['notifications','releases','remote']},{id:'hatchtracker',name:'HatchTracker',platforms:['android'],modules:['notifications','releases','remote','content']}]}}));
document.querySelector('#login').disabled=false;
`;
try{
 for(const width of [320,360,390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:800}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/auth.js?*',r=>r.fulfill({status:200,contentType:'text/javascript',body:fixture}));
  await page.route(url=>!url.href.startsWith(base),r=>r.abort());
  await page.goto(base);await page.waitForFunction(()=>typeof window.__session==='function');await page.evaluate(()=>window.__session());
  assert.equal(await page.locator('.app-list-row').count(),4);
  const hatchIcon=page.locator('img[data-hatchtracker-icon]').first();assert.match(await hatchIcon.getAttribute('src'),/hatchtracker\.png$/);await hatchIcon.evaluate(n=>n.decode());
  assert.equal(await page.locator('.quick-section button').count(),4);
  assert.equal(await page.locator('.minimal-header').evaluate(e=>Math.round(e.getBoundingClientRect().height)),56);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'overflow '+width);
  assert.equal(await page.locator('.minimal-header').evaluate(e=>[...e.children].filter(n=>getComputedStyle(n).display!=='none').every(n=>{const r=n.getBoundingClientRect(),h=e.getBoundingClientRect();return r.left>=h.left-1&&r.right<=h.right+1&&r.top>=h.top-1&&r.bottom<=h.bottom+1})),true,'header row '+width);
  if(width<=850)assert.ok(await page.locator('#menu').evaluate(n=>n.getBoundingClientRect().width<=40));
  assert.equal(await page.locator('#login').isVisible(),false);
  await page.locator('#account-menu summary').click();assert.equal(await page.locator('#login').isVisible(),true);
  await page.locator('#search-menu summary').click();await page.waitForFunction(()=>!document.querySelector('#account-menu').open);
  await page.locator('#navigation-search').fill('الإشعارات');await page.locator('#search-results button').first().click();
  assert.equal(await page.evaluate(()=>location.hash),'#notifications');assert.equal(await page.locator('#search-menu').evaluate(n=>n.open),false);
  await page.locator('.brand').click();await page.waitForFunction(()=>location.hash==='#overview');
  await page.locator('#connection-menu summary').click();assert.equal(await page.locator('#notice').isVisible(),true);
  await page.keyboard.press('Escape');assert.equal(await page.locator('#connection-menu').evaluate(n=>n.open),false);
  await page.locator('#theme').click();assert.equal(await page.locator('body').evaluate(n=>n.classList.contains('light')),true);
  assert.match(await hatchIcon.getAttribute('src'),/hatchtracker-light\.png$/);await hatchIcon.evaluate(n=>n.decode());
  await page.locator('.app-list-row').first().click();assert.match(await page.evaluate(()=>location.hash),/^#exmore/);
  await page.locator('.app-overview').waitFor();assert.equal(await page.locator('.overview-tiles .overview-tile').count(),3);await page.locator('.app-back').click();await page.locator('.app-list-row').nth(1).click();
  const strip=page.locator('.app-section-strip');
  assert.equal(await page.locator('.nav-item').count(),8);assert.equal(await page.locator('.app-section-navigation').evaluate(e=>getComputedStyle(e).position),'sticky');
  assert.equal(await strip.count(),1);assert.equal(await page.locator('.app-more').count(),0);
  assert.equal(await strip.getByRole('tab').count(),9); // includes the existing AlTabloh management tab
  assert.equal(await strip.getByRole('tab',{name:'الإدارة',exact:true}).count(),1);
  assert.equal(await strip.getByRole('tab',{name:'المحتوى',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'إدارة التطبيق',exact:true}).count(),0);
  assert.equal(await strip.evaluate(e=>getComputedStyle(e).flexWrap),'nowrap');
  if(width<=390)assert.ok(await strip.evaluate(e=>e.scrollWidth>e.clientWidth),'strip must scroll at '+width);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'page overflow after app navigation '+width);
  await strip.getByRole('tab',{name:'التحديثات',exact:true}).click();
  await page.locator('.release-simple').waitFor();
  assert.equal(await page.locator('.release-simple select[aria-label="التطبيق"]').count(),0);
  assert.equal(await page.locator('.release-source-cards').first().locator('button').count(),2);const timeline=page.locator('.verification-timeline > .verification-stage');
  assert.equal(await timeline.count(),6,'non-production fixture has six stages; final Android adds notice stage');
  assert.deepEqual(await timeline.locator('strong').allTextContents(),['اختيار الملف','تسجيل طلب الفحص','بدء تشغيل المحرك','فحص الملف والتوقيع','معاينة التحديث','الاعتماد والنشر']);
  assert.equal(await timeline.last().getAttribute('data-state'),'pending');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'release page overflow '+width);
  assert.equal(await page.getByText('خيارات متقدمة',{exact:true}).count(),0);
  assert.equal(await page.getByText('التحديثات الأصلية V1',{exact:true}).count(),0);
  await page.locator('.app-back').click();await page.locator('.app-list-row').filter({hasText:'HatchTracker'}).click();
  await page.locator('.app-section-strip').getByRole('tab',{name:'الأجهزة والحسابات',exact:true}).click();
  await page.getByText('android · بناء 5',{exact:true}).waitFor();
  assert.equal(await page.getByText('وضع الصيانة',{exact:true}).count(),0);
  assert.equal(await page.getByText('إشعار جماعي',{exact:true}).count(),0);
  await page.locator('.devices-accounts-switch').getByRole('button',{name:'الحسابات المسجلة',exact:true}).click();
  await page.getByText('fixture@example.invalid',{exact:true}).waitFor();
  assert.equal(await page.locator('.app-section-strip').getByRole('tab',{name:'الأجهزة والحسابات',exact:true}).getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('.devices-accounts-workspace').getByText('android · بناء 5',{exact:true}).count(),0);
  await page.locator('.devices-accounts-switch').getByRole('button',{name:'الأجهزة',exact:true}).click();
  await page.getByText('android · بناء 5',{exact:true}).waitFor();
  await page.evaluate(()=>{location.hash='#accounts'});await page.locator('.devices-accounts-switch').waitFor();
  await page.getByText('fixture@example.invalid',{exact:true}).waitFor();
  await page.locator('.toolbar select').selectOption('exmore');await page.getByText('تكامل الحسابات لهذا التطبيق لم يُفعّل بعد.',{exact:true}).waitFor();
  assert.equal(await page.getByText('fixture@example.invalid',{exact:true}).count(),0);
  await page.locator('.toolbar select').selectOption('sona3');await page.locator('.devices-accounts-workspace').waitFor();
  assert.equal(await page.locator('.devices-accounts-switch').count(),0);
  assert.deepEqual(errors,[],'browser errors '+width);await page.close();console.log('PASS MINIMAL V3 '+width+'px');
 }
}finally{await browser.close();server.close()}
