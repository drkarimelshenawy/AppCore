import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),ui=read('dashboard/app.js'),auth=read('dashboard/auth.js'),release=read('dashboard/release-manager.mjs');
test('session receipts are actual gateway receipts, status read only and cleared on disconnect',()=>{
 assert.match(auth,/sessionStorage.removeItem\(key\);window.dispatchEvent\(new CustomEvent\('appcore-operation-receipt'/);
 assert.match(auth,/v.commit!==commit\)throw Error\('Session changed or invalid receipt'\);window.dispatchEvent/);
 assert.match(ui,/recentOperationReceipts.clear\(\);observedReleaseHistory.clear\(\);observedReleaseHistory=new Map\(\);pendingReads.clear\(\)/);
 assert.match(ui,/if\(key==='logs'\)main.append\(recentOperationsPanel\(\)\)/);
 assert.match(ui,/window.appcoreOperationStatus\(row.commit\)/);
});
test('device samples stay separated and only in-flight reads are deduplicated',()=>{
 assert.match(ui,/sampledVersionBreakdown\(v.rows\)/);assert.match(ui,/sampledVersionBreakdown\(state.devices\)/);assert.match(ui,/sampledVersionBreakdown\(rows\)/);
 assert.match(ui,/request.then\(clear,clear\)/);
 assert.match(ui,/if\(pendingReads.get\(key\)===request\)pendingReads.delete\(key\)/);
 assert.match(ui,/window.appcoreRegisteredAccounts\(project,after\)/);assert.match(ui,/p.addEventListener\('appcore-tool-open',initialLoad\)/);
});
test('release observation is not a historical archive and confirmation is scoped',()=>{
 assert.match(release,/observedHistory=new Map\(\)/);
 assert.match(release,/record\?\.state==='published'/);
 assert.match(release,/observePublished\(live\)/);assert.match(release,/observePublished\(result\)/);
 assert.match(release,/confirmRelease\(t\('تأكيد نشر الإصدار:/);
 assert.match(release,/expectedRevision:published\?\.revision\|\|0/);
 assert.match(ui,/confirmScoped\(a,'إرسال الإشعار إلى المستلمين المحددين؟',scopeText\(\)\)/);
});
test('bulletin and local preferences reuse existing controls',()=>{
 assert.match(ui,/formatRecordedTime\(d.updatedAt\)/);assert.match(ui,/formatRecordedTime\(current.updatedAt\)/);
 assert.match(ui,/navigate\(a.id,savedAppTab\(a\)\)/);
 assert.match(ui,/appTabKeys.has\(value\)/);
 assert.match(ui,/writeUiPreference\('tab:'\+a.id/);
});

function extract(start,end){return ui.slice(ui.indexOf(start),ui.indexOf(end,ui.indexOf(start)))}
test('concurrent reads share one promise, and the next read is fresh after success or failure',async()=>{
 const readOnce=new Function('const pendingReads=new Map();'+extract('function readOnce(','function confirmScoped(')+';return readOnce')();let reads=0,resolve;const load=()=>{reads++;return new Promise(r=>resolve=r)};const first=readOnce('a',load),second=readOnce('a',load);assert.equal(first,second);await Promise.resolve();assert.equal(reads,1);resolve('result');assert.equal(await first,'result');assert.equal(await readOnce('a',()=>++reads),2);await assert.rejects(readOnce('a',()=>Promise.reject(Error('failed'))));assert.equal(await readOnce('a',()=>++reads),3);
});
test('operation success never claims delivery; version breakdown uses platform-specific sample counts',()=>{
 const label=new Function(extract('function operationStatusLabel(','function recentOperationsPanel(')+';return operationStatusLabel')();assert.match(label({status:'completed',conclusion:'success'}),/لا يثبت التسليم/);assert.match(label({status:'read-error'}),/لا تعِد الطلب/);
 const el=(tag,text)=>({tag,text,children:[],style:{},append(...items){this.children.push(...items)}});const breakdown=new Function('el','empty',extract('function sampledVersionBreakdown(','function activeApp(')+';return sampledVersionBreakdown')(el,text=>el('p',text));const box=breakdown([{platform:'android',versionCode:7},{platform:'android',versionCode:7},{platform:'web',versionCode:7},{platform:'android',versionCode:6}]);assert.equal(box.children.length,4);assert.equal(box.children[1].children[0].text,'android · 7');assert.equal(box.children[1].children[1].text,'2 من 4');assert.equal(box.children[1].children[2].children[0].style.width,'50%');assert.equal(breakdown([]).children.length,2);
});

test('operation milestones distinguish observed run, cancellation and actual success',()=>{const stages=new Function(extract('function operationTimelineStates(','function recentOperationsPanel(')+';return operationTimelineStates')();assert.deepEqual(stages({status:'not-observed'}),['done','active','pending','pending']);assert.deepEqual(stages({status:'queued'}),['done','done','pending','pending']);assert.deepEqual(stages({status:'in_progress'}),['done','done','done','active']);assert.deepEqual(stages({status:'completed',conclusion:'success'}),['done','done','done','done']);assert.deepEqual(stages({status:'completed',conclusion:'cancelled'}),['done','done','unknown','failed']);assert.deepEqual(stages({status:'read-error'}),['done','unknown','pending','pending']);});
