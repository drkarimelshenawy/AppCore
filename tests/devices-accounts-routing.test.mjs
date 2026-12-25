import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ui=read('dashboard/app.js'),auth=read('dashboard/auth.js');
test('one global entry, same workspace and legacy account routes',()=>{
 const nav=ui.match(/const dailyNav=([^;]+);/)[1];assert.match(nav,/\['devices','الأجهزة والحسابات'\]/);assert.doesNotMatch(nav,/\['accounts',/);
 assert.match(ui,/if\(key==='accounts'\|\|key==='devices'\)\{registeredDevicesAccounts\(key\);return\}/);
 assert.match(ui,/devicesAccountsWorkspace\(a,accountRequested\?'accounts':'devices'/);
 assert.match(ui,/accountRequested=appTab==='accounts';if\(accountRequested\)appTab='devices'/);
});
test('account scope stays independent of device scope and current authorization',()=>{
 assert.match(ui,/function hasAccountScope\(a\)\{return \['exmore','3al-tabloh','hatchtracker','cashtracker'\]/);
 assert.match(ui,/a.id==='3al-tabloh'\?'altabloh':a.id/);
 assert.match(ui,/window.appcoreAccountRegistryAvailable\?\.\(accountProject\(a\)\)===true/);
 assert.match(auth,/window.appcoreAccountRegistryAvailable=project=>ready&&auth.currentUser\?\.uid===owner&&accountProjects.has\(project\)/);
 assert.match(ui,/if\(!accountRegistryReady\(a\)\)\{panel.append\(empty/);
 assert.match(ui,/window.appcoreRegisteredAccounts\(project,after\)/);
 assert.match(ui,/if\(view==='accounts'\)root.append\(registeredAccountsPanel\(a\)\);else root.append\(chooseTool\(appSection\(a,'devices'\)\)\)/);
});
