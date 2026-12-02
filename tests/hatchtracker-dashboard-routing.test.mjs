import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ui=read('dashboard/app.js');
test('all applications route to V2 only from scoped and global updates',()=>{
 assert.ok(ui.includes("else if(appTab==='releases')main.append(v2ReleasePanel(a.id));"));
 assert.ok(ui.includes("if(key==='updates')main.append(v2ReleasePanel(target.id));"));
 assert.doesNotMatch(ui,/التحديثات الأصلية V1/);
 assert.ok(read('dashboard/central-release.mjs').includes("project==='hatchtracker' && channel!=='production'"));
});
test('HatchTracker has independent maintenance, bulletin and device panels',()=>{
 assert.match(ui,/hatchtrackerSection\('maintenance'\)/);
 assert.match(ui,/hatchtrackerSection\('devices'\)/);
 assert.match(ui,/hatchtrackerSection\('bulletin'\)/);
 assert.ok(ui.includes("()=>exmoreIndividualPanel('hatchtracker')"));
 assert.ok(ui.includes("window.appcoreHatchtrackerPilot('read')"));
 assert.doesNotMatch(ui,/function hatchtrackerPilot\(/);
});
test('official logo bytes and provenance match',()=>{
 const logo=readFileSync(new URL('../dashboard/app-logos/hatchtracker.png',import.meta.url));
 assert.equal(logo.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(createHash('sha256').update(logo).digest('hex'),'4b2194d1e6036f7d6160de8414da8fc3414a610e4817b4b0b43cd82fdb98667c');
 assert.equal(JSON.parse(read('docs/app-logo-lock.json')).hatchtracker.blob,'38530c2b05aeb8efaf1ee5beee0cead552487fc6');
});

test('light-mode icon is original and changes with theme',()=>{
 const light=readFileSync(new URL('../dashboard/app-logos/hatchtracker-light.png',import.meta.url));
 assert.equal(createHash('sha256').update(light).digest('hex'),'e3f4aa8003a00e6a3a85da4973d898bef2311eebf716200794e7026bc633a137');
 assert.equal(JSON.parse(read('docs/app-logo-lock.json'))['hatchtracker-light'].blob,'71bc4331b2895195874ef9226c6a896ffcad0bf2');
 assert.match(ui,/function hatchtrackerIconSource\(\)/);
 assert.match(ui,/classList\.toggle\('light'\);refreshThemeIcons\(\)/);
});
