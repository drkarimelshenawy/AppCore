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
  await page.waitForFunction(()=>document.querySelector('#connection')?.textContent==='معاينة معزولة');
  assert.equal(await page.locator('#nav button').count(),7);
  for(const key of ['apps','notifications','updates','followup','settings','advanced','overview']){
   if(width<=850)await page.locator('#menu').click();
   await page.locator('#nav button[data-key="'+key+'"]').click();
   await page.waitForFunction(k=>location.hash==='#'+k,key);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow '+key+' '+width);
   if(key==='notifications'){
    await page.getByRole('combobox',{name:'نوع الإشعار'}).selectOption('general');
    assert.equal(await page.getByPlaceholder('عنوان الإشعار').isVisible(),false);
    await page.getByRole('combobox',{name:'نوع الإشعار'}).selectOption('direct');
    assert.equal(await page.getByPlaceholder('عنوان الإشعار').isVisible(),true);
   }
   if(key==='settings'){
    await page.getByRole('button',{name:'التحكم عن بُعد',exact:true}).click();
    await page.getByLabel('وضع الصيانة').waitFor();
    assert.equal(await page.getByRole('button',{name:'نشر الإعدادات'}).isDisabled(),true);
    await page.getByRole('button',{name:'معاينة التغييرات'}).click();
    assert.equal(await page.getByRole('button',{name:'نشر الإعدادات'}).isEnabled(),true);
    await page.getByLabel('وضع الصيانة').check();
    assert.equal(await page.getByRole('button',{name:'نشر الإعدادات'}).isDisabled(),true);
    await page.getByRole('button',{name:'الأجهزة وأجهزتي',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'تحميل الإعدادات'}).count(),0);
    await page.getByRole('button',{name:'عرض الأجهزة'}).click();
    await page.getByText('جهاز غير مسمى',{exact:true}).first().waitFor();
    await page.getByRole('combobox',{name:'عرض',exact:true}).selectOption('named');
    await page.getByText('لا توجد أجهزة مطابقة للتصفية.').waitFor();
    await page.getByRole('button',{name:'المحتوى',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'نشر الإعلان'}).isDisabled(),true);
    await page.getByPlaceholder('عنوان الإعلان').fill('تجربة');
    await page.getByPlaceholder('محتوى الإعلان').fill('معاينة فقط');
    await page.getByRole('button',{name:'معاينة الإعلان'}).click();
    assert.equal(await page.getByRole('button',{name:'نشر الإعلان'}).isEnabled(),true);
   }
   if(key==='updates'){
    await page.getByRole('heading',{name:'مركز الإصدارات'}).waitFor();
    await page.getByRole('combobox',{name:'التطبيق',exact:true}).selectOption('sona3');
    assert.equal(await page.locator('.release-step').count(),4);
    assert.equal(await page.getByLabel('اختيار APK').isVisible(),false);
    await page.getByRole('button',{name:'جلب إصدارات GitHub'}).click();
    await page.getByRole('combobox',{name:'الإصدار من GitHub'}).selectOption('0');
    await page.getByText('تم التحقق من الملف والتوقيع',{exact:false}).waitFor();
    await page.getByRole('button',{name:'حفظ المسودة'}).click();
    await page.getByText('حُفظت المسودة.').waitFor();
    assert.equal(await page.getByRole('button',{name:'اعتماد ونشر الإصدار'}).isDisabled(),true);
    await page.getByRole('button',{name:'معاينة رسالة التحديث'}).click();
    assert.equal(await page.getByRole('button',{name:'اعتماد ونشر الإصدار'}).isEnabled(),true);
    await page.getByRole('combobox',{name:'سياسة التحديث'}).selectOption('deadline');
    assert.equal(await page.getByRole('button',{name:'اعتماد ونشر الإصدار'}).isDisabled(),true);
    assert.equal(await page.getByLabel('موعد بدء الإلزام').isVisible(),true);
    await page.getByRole('combobox',{name:'المنصة',exact:true}).selectOption('web');
    assert.equal(await page.getByRole('combobox',{name:'مصدر التحديث'}).isVisible(),false);
    await page.getByRole('button',{name:'التحقق من النسخة المنشورة'}).click();
    await page.getByText('تم التحقق من إصدار Web على الموقع.').waitFor();
   }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS hosted demo '+width+'px: navigation, release fixture, no remote client calls or JS exceptions');
  await page.close();
 }
}finally{await browser.close()}
