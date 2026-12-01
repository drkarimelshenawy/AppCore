import test from 'node:test';
import assert from 'node:assert/strict';
import {targetFor,publicConfig} from '../dashboard/integration-v1.mjs';
import {readPublicConfig} from '../server/public-config.js';
test('HatchTracker maintenance only, no production gateway',async()=>{
 const target=targetFor('hatchtracker','android'),now=Date.now();
 const config={schemaVersion:1,...target,revision:1,expiresAt:now+60000,maintenance:true,flags:{}};
 assert.deepEqual(publicConfig(config,target,now),config);
 assert.throws(()=>publicConfig({...config,flags:{extra:true}},target,now));
 assert.throws(()=>targetFor('hatchtracker','web'));
 let called=false;const response=await readPublicConfig('hatchtracker','android',async()=>{called=true;throw Error('unexpected')},'production');
 assert.equal(response.status,404);assert.equal(called,false);
});
