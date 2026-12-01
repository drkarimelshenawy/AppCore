import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
test('incompatible rules block consolidated production deployment',()=>{
 const result=spawnSync(process.execPath,['scripts/guard-account-cutover.mjs'],{encoding:'utf8'});
 assert.equal(result.status,1);assert.match(result.stderr,/cutover is not approved/);
 const workflow=readFileSync('.github/workflows/appcore-consolidated.yml','utf8');
 assert.ok(workflow.indexOf('node scripts/guard-account-cutover.mjs')<workflow.indexOf('google-github-actions/auth'));
 assert.ok(workflow.indexOf('node scripts/guard-account-cutover.mjs')<workflow.indexOf('Deploy Firestore rules'));
});
