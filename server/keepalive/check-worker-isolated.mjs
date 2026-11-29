import assert from 'node:assert/strict';
import {pathToFileURL,fileURLToPath} from 'node:url';
const {Miniflare}=await import(pathToFileURL(process.env.MINIFLARE_MODULE).href);
const root=fileURLToPath(new URL('./',import.meta.url));
const fixture=`
import {KeepAlive as Engine} from './engine.js';
export class KeepAlive extends Engine {
 async fetch(req){
  const path=new URL(req.url).pathname;
  if(path==='/fixture-due'){
   const s=await this.storage.get('state');
   s.nextAt=Date.now()-1;
   await this.storage.put('state',s);
   return Response.json(true);
  }
  if(path!=='/exercise')return super.fetch(req);
  const provider=()=>({
   read:async()=>await this.storage.get('fixture')??{activity_count:0,last_run_sequence:0,last_activity_at:null},
   write:async run=>this.storage.put('fixture',{activity_count:1,last_run_sequence:run.sequence,last_run_id:run.id,last_activity_at:new Date().toISOString()})
  });
  return Response.json(await Promise.all([this.tick(Date.now(),provider),this.tick(Date.now(),provider)]));
 }
}
export default {fetch(request,env){return env.PULSE.get(env.PULSE.idFromName('sona3/supabase')).fetch(request);}};
`;
const mf=new Miniflare({
 modules:[{type:'ESModule',path:root+'fixture.js',contents:fixture},
  ...['engine','schedule','supabase','providers','owner-delivery','health'].map(name=>({type:'ESModule',path:root+name+'.js'})),
  {type:'ESModule',path:root+'../public-config.js'},
  ...['integration-v1','identity'].map(name=>({type:'ESModule',path:root+'../../dashboard/'+name+'.mjs'}))],
 modulesRoot:root+'../..',
 compatibilityDate:'2026-06-01',bindings:{SONA3_KEEPALIVE_ARMED:'true'},
 durableObjects:{PULSE:{className:'KeepAlive',useSQLite:true}}
});
try{
 const url='http://worker.local';
 const get=async path=>(await mf.dispatchFetch(url+path)).json();
 assert.equal((await get('/state')).status,'disabled');
 const control=async (action,revision)=>(await mf.dispatchFetch(url+'/control',{method:'POST',body:JSON.stringify({action,revision,actor:'fixture-owner'})})).json();
 const enabled=await control('enable',0);
 assert.equal(enabled.status,'scheduled');
 assert.ok(enabled.nextAt>Date.now());
 assert.deepEqual(await get('/exercise'),['idle','idle']);
 assert.equal((await control('pause',1)).status,'paused');
 assert.equal((await control('resume',2)).status,'scheduled');
 assert.equal(await get('/fixture-due'),true);
 assert.deepEqual((await get('/exercise')).sort(),['idle','successful']);
 const completed=await get('/state');
 assert.equal(completed.history.length,1);
 assert.equal(completed.history[0].requests,3);
 assert.ok(completed.nextAt>Date.now());
 assert.equal((await control('disable',3)).status,'disabled');
 console.log('PASS isolated workerd SQLite Durable Object state, concurrent claim, verified pulse, and idle schedule');
}finally{await mf.dispose();}
