// Owner-only display projection: never return pairing IDs, FCM tokens or case data.
const validInt=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const millis=v=>{try{const n=v?.toMillis?.()??(typeof v==='string'?Date.parse(v):NaN);return Number.isFinite(n)?n:null}catch{return null}};
const validMetrics=m=>m&&validInt(m.launches,1000)&&validInt(m.errors,1000)&&validInt(m.nativeCrashes,1000)&&validInt(m.startupBucket,4);
export function summarizePilotMetrics(rows,now=Date.now()){
 if(!Array.isArray(rows)||rows.length>100)throw Error('Invalid bounded sample');
 return ['android','web'].map(platform=>{
  const paired=rows.filter(r=>r.platform===platform&&Number.isSafeInteger(r.versionCode)&&r.versionCode>0);
  const samples=paired.filter(r=>validMetrics(r.metrics)&&millis(r.metricsAt)!==null);
  const fresh=samples.filter(r=>{const age=now-millis(r.metricsAt);return age>=0&&age<=86400000});
  const sum=key=>fresh.reduce((v,r)=>v+r.metrics[key],0);
  const buckets=[0,0,0,0,0];for(const r of fresh)buckets[r.metrics.startupBucket]++;
  return {platform,paired:paired.length,reporting:samples.length,fresh:fresh.length,
   launches:fresh.length?sum('launches'):null,errors:fresh.length?sum('errors'):null,
   nativeCrashes:platform==='android'&&fresh.length?sum('nativeCrashes'):null,
   buckets,lastReport:samples.length?Math.max(...samples.map(r=>millis(r.metricsAt))):null};
 });
}
