import {test} from 'node:test';import assert from 'node:assert/strict';import {readPublicConfig} from './public-config.js';
test('pilot config fetches isolated path',async()=>{const urls=[];const fetchImpl=async url=>{urls.push(url);return Response.json({fields:{schemaVersion:{integerValue:'1'},projectId:{stringValue:'exmore'},platform:{stringValue:'android'},revision:{integerValue:'1'},expiresAt:{integerValue:String(Date.now()+3600000)},maintenance:{booleanValue:true},flags:{mapValue:{fields:{disable_bulletins:{booleanValue:true}}}}}})};assert.equal((await readPublicConfig('exmore','android',fetchImpl,'pilot')).status,200);assert.equal((await readPublicConfig('exmore','android',fetchImpl)).status,200);assert.match(urls[0],/\/pilotConfigs\/exmore_android$/);assert.match(urls[1],/\/publicConfigs\/exmore_android$/);});

test('Sona3 pilot configuration is isolated for both platforms', async () => {
 for (const platform of ['web', 'android']) {
  const response = await readPublicConfig('sona3', platform, async url => {
   assert.ok(url.endsWith('/pilotConfigs/sona3_' + platform));
   return Response.json({fields: {
    schemaVersion: {integerValue: '1'}, projectId: {stringValue: 'sona3'},
    platform: {stringValue: platform}, revision: {integerValue: '1'},
    expiresAt: {integerValue: String(Date.now() + 60000)},
    maintenance: {booleanValue: true}, flags: {mapValue: {fields: {pilot: {booleanValue: true}}}}
   }});
  }, 'pilot');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).platform, platform);
 }
});
