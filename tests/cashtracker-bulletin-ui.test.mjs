import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('CashTracker official bulletin is production-only through existing UI transaction',()=>{
 const app=fs.readFileSync('dashboard/app.js','utf8');
 const auth=fs.readFileSync('dashboard/auth.js','utf8');
 assert.match(app,/\['sona3','cashtracker'\]\.includes\(a\.id\)\|\|supported\(a\)\)add\('bulletin'/);
 assert.match(app,/a\.id==='cashtracker'\?\[\['production','المستخدمون'\]\]/);
 const bulletin=auth.slice(auth.indexOf('window.appcoreBulletin ='),auth.indexOf('window.appcoreControlAudit='));
 assert.match(bulletin,/\['exmore','3al-tabloh','sona3','cashtracker'\]\.includes\(id\)/);
 assert.match(bulletin,/id==='cashtracker'&&scope!=='production'/);
 assert.match(bulletin,/input\.confirm!==true/);
 assert.match(bulletin,/tx\.set\(ref,value\)/);
 assert.match(bulletin,/tx\.set\(doc\(collection\(db,'controlAudit'\)\)/);
});
