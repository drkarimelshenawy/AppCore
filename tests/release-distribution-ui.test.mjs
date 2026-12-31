import {test} from 'node:test';
import assert from 'node:assert/strict';
import {distributionChoices} from '../dashboard/release-distribution.mjs';
import {readFileSync} from 'node:fs';
test('exact labels, unchanged policy keys and authorization',()=>{
 assert.deepEqual(distributionChoices({production:true}),[['pilot','نسخة تجريبية'],['production','نسخة نهائية']]);
 assert.deepEqual(distributionChoices(),[['pilot','نسخة تجريبية']]);
 assert.deepEqual(distributionChoices({production:true,hatchtracker:true}),[['production','نسخة نهائية']]);
});
test('desktop and mobile use a consistent section strip with secondary routes',()=>{
 const js=readFileSync(new URL('../dashboard/app.js',import.meta.url),'utf8');
 const ws=js.slice(js.indexOf('function appWorkspace('),js.indexOf('function settingsPanel('));
 assert.match(ws,/tabs app-section-strip/);
 assert.match(ws,/b\.prepend\(icon\(ico\)\)/);
 assert.doesNotMatch(ws,/app-more|compact-tabs|fold\(current/);
 const css=readFileSync(new URL('../dashboard/style.css',import.meta.url),'utf8');
 assert.match(css,/\.tabs\.app-section-strip\{[^}]*flex-wrap:nowrap[^}]*overflow-x:auto/);assert.match(ws,/app-section-more-toggle/);assert.match(ws,/primaryKeys/);assert.match(css,/data-view\] \.tabs\.app-section-strip\{display:flex/);
});

test('fixed application, source cards, simple policy, no old management interface',()=>{
 const js=readFileSync(new URL('../dashboard/app.js',import.meta.url),'utf8'),release=readFileSync(new URL('../dashboard/release-manager.mjs',import.meta.url),'utf8');
 assert.match(js,/a\.id===scopeApp&&/);
 assert.match(js,/scopeApp,fixedApp:true,api:/);
 assert.match(release,/if\(!fixedApp\)scope\.append/);
 assert.match(release,/sourceRow\.append\(githubCard,localCard\)/);
 assert.match(release,/if\(value==='github'\)void discover\.onclick\(\)/);
 assert.match(release,/policyCards\.append\(optionalCard,requiredCard\)/);
 assert.match(release,/panel\.append\(one,two,three,four\)/);
 assert.match(release,/minimumVersion:0,availableAt:0,mandatoryAt:0,stopped:false/);
 assert.match(release,/legacy:false/);
 const nav=js.match(/const dailyNav=([^;]+);/)[1];
 assert.doesNotMatch(nav,/'content'|'hatch-pilot'/);
 const notification=js.slice(js.indexOf('function notificationWorkspace('),js.indexOf('function integrationSection('));
 assert.match(notification,/broadcastV2Panel\(a,'version'\)/);
 assert.doesNotMatch(notification,/مسودات الإشعارات القديمة|أدوات إضافية|ربط أجهزة الاختبار/);
});

test('automatic notice for new final Android release; no draft writes or optional checkbox; resend alongside stop',()=>{
 const ui=readFileSync(new URL('../dashboard/release-manager.mjs',import.meta.url),'utf8');
 assert.match(ui,/const sendNotice=canNotify\(\)&&\(!published\|\|selected.versionCode>published.versionCode\)/);
 assert.match(ui,/await sendUpdateNotice\(result\)/);
 assert.match(ui,/emergency.append\(stopNow,resumeNow,notify,removeEnforcement\)/);
 assert.match(ui,/sendUpdateNotice\(published,true\)/);
 assert.doesNotMatch(ui,/notifyOnPublish|notifyRow|حفظ المسودة|api\('prepare'/);
 assert.match(ui,/scope\.app==='exmore'&&scope\.platform==='android'&&scope\.channel==='production'&&verification/);
 assert.match(ui,/api\('readDraft',scope\)/);
});
