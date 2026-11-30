import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const url='https://appcore-simple-demo.dr-karimelshenawy.workers.dev/';
const status=await (await fetch(url+'demo-status.json')).json();
assert.equal(status.mode,'isolated-demo');assert.equal(status.productionConnected,false);assert.equal(status.storage,'bundled');
const browser=await chromium.launch();
try{
 for(const width of [360,1440]){
  const page=await browser.newPage({viewport:{width,height:900}});const errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   if(new URL(route.request().url()).origin===new URL(url).origin)return route.continue();
   external.push(route.request().url());return route.abort();
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.getByText('معاينة معزولة',{exact:true}).waitFor();
  assert.equal(await page.locator('#nav button').count(),7);
  for(const key of ['apps','notifications','updates','followup','settings','advanced','overview']){
   if(width<=850)await page.locator('#menu').click();
   await page.locator('#nav button[data-key="'+key+'"]').click();
   await page.waitForFunction(k=>location.hash==='#'+k,key);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow '+key+' '+width);
   if(key==='updates'){
    await page.getByRole('heading',{name:'مركز الإصدارات'}).waitFor();
    await page.getByRole('combobox',{name:'التطبيق',exact:true}).selectOption('sona3');
    await page.getByRole('button',{name:'جلب إصدارات GitHub'}).click();
    await page.getByRole('combobox',{name:'الإصدار من GitHub'}).selectOption('0');
    await page.getByText('تم التحقق من الملف والتوقيع',{exact:false}).waitFor();
    await page.getByRole('button',{name:'حفظ المسودة'}).click();
    await page.getByText('حُفظت المسودة.').waitFor();
   }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS hosted demo '+width+'px: navigation, release fixture, no remote client calls or JS exceptions');
  await page.close();
 }
}finally{await browser.close()}
