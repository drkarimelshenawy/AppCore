import test from 'node:test';
import assert from 'node:assert/strict';
import {KeepAlive} from './keepalive/engine.js';
import {defaults,nextSlot,normalizeSchedule,HOUR} from './keepalive/schedule.js';
import {activity,supabaseAdapter,PulseError} from './keepalive/supabase.js';
import {keepAliveAdmin} from './keepalive/gateway.js';

test('Cairo daily times survive DST and minimum spacing is enforced',()=>{
 const winter=Date.parse('2026-01-10T07:00:00Z');
 const summer=Date.parse('2026-07-10T06:00:00Z');
 assert.equal(nextSlot(defaults,winter),winter+7*HOUR);
 assert.equal(nextSlot(defaults,summer),summer+7*HOUR);
 assert.equal(nextSlot({mode:'frequency',frequency:3},winter),winter+7*HOUR);
 assert.throws(()=>normalizeSchedule({mode:'custom',times:['23:00','00:00']}));
 assert.throws(()=>normalizeSchedule({mode:'frequency',frequency:13}));
 const last=Date.parse('2026-04-23T21:00:00Z');
 assert.ok(nextSlot({mode:'interval',hours:2},last,last)>=last+2*HOUR);
});

test('uncertain write is resumed without incrementing again',async()=>{
 let state={activity_count:0,last_run_sequence:0,last_activity_at:null};
 let writes=0;
 const run={id:crypto.randomUUID(),sequence:42};
 const adapter={read:async()=>({...state}),write:async r=>{
  writes++;state={activity_count:1,last_run_sequence:r.sequence,last_run_id:r.id,last_activity_at:new Date().toISOString()};
  throw new PulseError('transport',true);
 }};
 await assert.rejects(activity(adapter,run,b=>{run.baseline=b;}),/transport/);
 await activity(adapter,run,()=>assert.fail('baseline must already be durable'));
 assert.equal(writes,1);
 await assert.rejects(activity(adapter,{id:crypto.randomUUID(),sequence:41},()=>{}),/stale_sequence/);
});

test('lease prevents concurrent attempts and account budget blocks before requests',async()=>{
 const now=Date.now();
 const db=new Map([['state',{enabled:true,paused:false,nextAt:now-1,revision:1,schedule:defaults,history:[],audit:[],budget:{},failures:0}]]);
 const storage={get:async key=>structuredClone(db.get(key)),put:async(key,value)=>db.set(key,structuredClone(value))};
 let previous=Promise.resolve();
 storage.transaction=fn=>{const task=previous.then(()=>fn(storage));previous=task.catch(()=>{});return task;};
 const engine=new KeepAlive({storage},{SONA3_KEEPALIVE_ARMED:'true'});
 let record={activity_count:0,last_run_sequence:0,last_activity_at:null},writes=0;
 const provider=()=>({read:async()=>({...record}),write:async run=>{
  writes++;record={activity_count:1,last_run_sequence:run.sequence,last_run_id:run.id,last_activity_at:new Date().toISOString()};
 }});
 assert.deepEqual((await Promise.all([engine.tick(now,provider),engine.tick(now,provider)])).sort(),['idle','successful']);
 assert.equal(writes,1);
 const state=db.get('state');
 assert.equal(state.history[0].requests,3);
 state.nextAt=now-1;
 state.budget[new Date(now).toISOString().slice(0,10)].requests=150;
 assert.equal(await engine.tick(now,()=>assert.fail('budget must block provider')), 'idle');
});

test('provider uses fixed Sona3 RPC, rejects credentials errors and parses Retry-After',async()=>{
 const env={SONA3_PULSE_TOKEN:'fake',SONA3_PULSE_PUBLIC_KEY:'fake'};
 const adapter=supabaseAdapter(env,async(url,options)=>{
  assert.equal(url,'https://rnliavliecgcfpocriya.supabase.co/rest/v1/rpc/appcore_sona3_pulse_read');
  assert.equal(options.redirect,'manual');
  return new Response('{}',{status:429,headers:{'Retry-After':'120'}});
 });
 await assert.rejects(adapter.read(),error=>error.retry&&error.delay===120000);
 await assert.rejects(supabaseAdapter(env,async()=>new Response('{}',{status:403})).read(),error=>!error.retry);
});

test('provider rejects redirects without forwarding credentials',async()=>{
 const env={SONA3_PULSE_TRANSPORT:'key-gated',SONA3_PULSE_KEY:'a'.repeat(64),SONA3_PULSE_PUBLIC_KEY:'fixture'};
 let calls=0;
 const adapter=supabaseAdapter(env,async(url,options)=>{
  calls++;
  assert.equal(options.redirect,'manual');
  return new Response(null,{status:307,headers:{Location:'https://example.invalid/'}});
 });
 await assert.rejects(adapter.read(),error=>error.message==='unexpected_redirect'&&!error.retry);
 assert.equal(calls,1);
});

test('keep-alive owner gateway denies untrusted origin and unauthenticated callers',async()=>{
 const endpoint='https://example.com/api/admin/keepalive/sona3';
 const authorize=async()=>new Response(null,{status:401});
 assert.equal((await keepAliveAdmin(new Request(endpoint,{headers:{Origin:'https://example.com'}}),{},authorize)).status,403);
 assert.equal((await keepAliveAdmin(new Request(endpoint,{headers:{Origin:'https://appcore-2026.web.app'}}),{},authorize)).status,401);
});

test('service probe distinguishes reachability from a functional check and makes no database calls',async()=>{
 const {sona3Health}=await import('./keepalive/health.js');
 const endpoints=[];
 const reports=await sona3Health({},async url=>{
  endpoints.push(String(url));
  return new Response(null,{status:String(url).includes('images-worker-test')?404:200});
 });
 assert.equal(reports.find(v=>v.service==='image-worker-root').status,'reachable');
 assert.equal(reports.find(v=>v.service==='supabase-auth').status,'unknown');
 assert.equal(reports.find(v=>v.service==='pilot-config-web').status,'failed');
 assert.ok(endpoints.every(url=>!url.includes('/rest/v1/')));
});

test('gated transport sends only the specific pulse key and does not assume a database role',async()=>{
 const key='c'.repeat(64);
 const env={SONA3_PULSE_TRANSPORT:'key-gated',SONA3_PULSE_KEY:key,SONA3_PULSE_PUBLIC_KEY:'public-fixture'};
 const adapter=supabaseAdapter(env,async(url,options)=>{
  assert.match(url,/appcore_sona3_pulse_gated_read$/);
  assert.equal(new Headers(options.headers).has('Authorization'),false);
  assert.equal(new Headers(options.headers).get('X-AppCore-Pulse-Key'),key);
  return Response.json([{activity_count:0,last_run_sequence:0}]);
 });
 assert.equal((await adapter.read()).activity_count,0);
});

test('preventive alerts deduplicate until their severity changes or a pulse is verified',async()=>{
 const now=Date.now();
 let state={enabled:true,paused:false,nextAt:now+5000,enabledAt:now-25*HOUR,
  revision:1,schedule:defaults,history:[],audit:[],budget:{},failures:0};
 const storage={
  get:async()=>structuredClone(state),put:async(key,value)=>{state=structuredClone(value);},
  transaction:async fn=>fn(storage)
 };
 const engine=new KeepAlive({storage},{SONA3_KEEPALIVE_ARMED:'true'});
 assert.equal(await engine.tick(now),'idle');
 assert.equal(await engine.tick(now),'idle');
 assert.deepEqual(state.alerts.map(a=>a.severity),['warning']);
 state.enabledAt=now-49*HOUR;
 assert.equal(await engine.tick(now),'idle');
 assert.deepEqual(state.alerts.map(a=>a.severity),['critical','warning']);
 state.nextAt=now-1;
 let row={activity_count:0,last_activity_at:null,last_run_sequence:0};
 assert.equal(await engine.tick(now,()=>({
  read:async()=>row,write:async run=>{row={activity_count:1,last_activity_at:new Date().toISOString(),
   last_run_sequence:run.sequence,last_run_id:run.id};}
 })), 'successful');
 assert.deepEqual(state.alerts.map(a=>a.severity),['recovered','critical','warning']);
});

test('stalled scheduler sends one sanitized owner alert and never repeats an uncertain send',async()=>{
 const now=Date.now();
 let state={enabled:true,paused:false,nextAt:now+HOUR,schedulerAt:now-HOUR,
  revision:1,schedule:defaults,history:[],audit:[],budget:{},alerts:[],failures:0};
 let sent=0,alarmTime;
 const storage={get:async()=>structuredClone(state),put:async(key,value)=>{state=structuredClone(value);},
  setAlarm:async at=>{alarmTime=at;}};
 let previous=Promise.resolve();
 storage.transaction=fn=>{const task=previous.then(()=>fn(storage));previous=task.catch(()=>{});return task;};
 const engine=new KeepAlive({storage},{
  SONA3_KEEPALIVE_ARMED:'true',SONA3_ALERT_FROM:'appcore@example.test',SONA3_ALERT_TO:'owner@example.test',
  SONA3_OWNER_ALERTS:{send:async message=>{
   sent++;assert.equal(message.to,'owner@example.test');
   assert.match(message.subject,/scheduler has stopped/);
   assert.deepEqual(Object.keys(message).sort(),['from','subject','text','to']);throw Error('uncertain fixture');
  }}
 });
 await engine.alarm();await engine.alarm();
 assert.equal(sent,1);
 assert.equal(state.alerts[0].delivery,'uncertain');
 await engine.scheduledTick(now);
 assert.ok(alarmTime>now);
 assert.equal(state.alerts[0].severity,'scheduler_recovered');
});

test('uptime has its own opt-in, durable de-duplication and bounded history',async()=>{
 const db=new Map();
 const storage={get:async key=>structuredClone(db.get(key)),put:async(key,value)=>db.set(key,structuredClone(value))};
 let previous=Promise.resolve();
 storage.transaction=fn=>{const task=previous.then(()=>fn(storage));previous=task.catch(()=>{});return task;};
 const engine=new KeepAlive({storage},{SONA3_MONITOR_ENABLED:'true'});
 const now=Date.now(),sample=async()=>[{service:'fixture',status:'healthy'}];
 assert.deepEqual((await Promise.all([engine.monitor(now,sample),engine.monitor(now,sample)])).sort(),['idle','recorded']);
 assert.equal(await new KeepAlive({storage},{}).monitor(now+6*HOUR,()=>assert.fail('disabled monitor')),'disabled');
 for(let index=1;index<31;index++)await engine.monitor(now+6*HOUR*index,sample);
 assert.equal(db.get('monitor').history.length,28);
 assert.equal(db.has('state'),false);
});
