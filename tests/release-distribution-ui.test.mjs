import {test} from 'node:test';
import assert from 'node:assert/strict';
import {distributionChoices} from '../dashboard/release-distribution.mjs';
import {readFileSync} from 'node:fs';
test('final distribution default only for authorized targets',()=>{assert.deepEqual(distributionChoices({production:true}).map(x=>x[0]),['production','pilot']);assert.deepEqual(distributionChoices({production:true,hatchtracker:true}).map(x=>x[0]),['production']);assert.deepEqual(distributionChoices().map(x=>x[0]),['pilot']);assert.match(distributionChoices({production:true})[0][1],/نهائية/);});
test('application tab strip and HatchTracker official asset',()=>{const js=readFileSync(new URL('../dashboard/app.js',import.meta.url),'utf8');assert.match(js,/tabs app-section-strip/);assert.match(js,/b\.prepend\(icon\(ico\)\)/);const lock=JSON.parse(readFileSync(new URL('../docs/app-logo-lock.json',import.meta.url),'utf8'));assert.equal(lock.hatchtracker.blob,'38530c2b05aeb8efaf1ee5beee0cead552487fc6');assert.equal(readFileSync(new URL('../dashboard/app-logos/hatchtracker.png',import.meta.url)).subarray(0,8).toString('hex'),'89504e470d0a1a0a');});
