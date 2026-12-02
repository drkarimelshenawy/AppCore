import {test} from 'node:test';
import assert from 'node:assert/strict';
import {distributionChoices} from '../dashboard/release-distribution.mjs';
import {readFileSync} from 'node:fs';
test('exact labels, unchanged policy keys and authorization',()=>{
 assert.deepEqual(distributionChoices({production:true}),[['pilot','نسخة تجريبية'],['production','نسخة نهائية']]);
 assert.deepEqual(distributionChoices(),[['pilot','نسخة تجريبية']]);
 assert.deepEqual(distributionChoices({production:true,hatchtracker:true}),[['production','نسخة نهائية']]);
});
test('one scrollable application section strip and no More menu',()=>{
 const js=readFileSync(new URL('../dashboard/app.js',import.meta.url),'utf8');
 const ws=js.slice(js.indexOf('function appWorkspace('),js.indexOf('function settingsPanel('));
 assert.match(ws,/tabs app-section-strip/);
 assert.match(ws,/b\.prepend\(icon\(ico\)\)/);
 assert.doesNotMatch(ws,/app-more|compact-tabs|fold\(current/);
 const css=readFileSync(new URL('../dashboard/style.css',import.meta.url),'utf8');
 assert.match(css,/\.tabs\.app-section-strip\{[^}]*flex-wrap:nowrap[^}]*overflow-x:auto/);
});
