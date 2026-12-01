import test from 'node:test';
import assert from 'node:assert/strict';
import {identityFor} from '../dashboard/identity.mjs';
import {targetFor,publicConfig} from '../dashboard/integration-v1.mjs';
import {releaseSources} from '../dashboard/release-sources.mjs';
import {validAsset,apkKey} from '../dashboard/apk-trust.mjs';
import {validateRequest} from '../scripts/releases/verify-request.mjs';
import {centralReleaseStore,releaseKey} from '../dashboard/central-release.mjs';
test('HatchTracker Android identity and exact public config',()=>{
 const i=identityFor('hatchtracker');assert.equal(i.applicationId,'com.hatchtracker.app');assert.equal(i.androidStatus,'unverified');
 const target=targetFor('hatchtracker','android');assert.throws(()=>targetFor('hatchtracker','web'));
 assert.equal(publicConfig({schemaVersion:1,projectId:'hatchtracker',platform:'android',revision:1,expiresAt:2000,maintenance:true,flags:{}},target,1000).maintenance,true);
});
test('HatchTracker assets require exact release origin and independent signer trust',()=>{
 const sha='a'.repeat(64),url='https://github.com/drkarimelshenawy/HatchTracker/releases/download/v1/HatchTracker.apk';
 assert.equal(releaseSources.hatchtracker.package,'com.hatchtracker.app');
 assert.equal(validAsset('hatchtracker',url,1024,sha),true);
 assert.equal(validAsset('hatchtracker',url.replace('HatchTracker','Sona3'),1024,sha),false);
 const row={projectId:'hatchtracker',sha256:sha,url,size:1024,status:'queued'};
 assert.throws(()=>validateRequest(apkKey('hatchtracker',sha),row,null));
 assert.throws(()=>validateRequest(apkKey('hatchtracker',sha),row,{applicationId:'com.sona3.app',signerSha256:sha}));
 assert.equal(validateRequest(apkKey('hatchtracker',sha),row,{applicationId:'com.hatchtracker.app',signerSha256:sha}).applicationId,'com.hatchtracker.app');
 assert.throws(()=>releaseKey('hatchtracker','web','pilot'));
});
