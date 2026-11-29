const endpoint='https://rnliavliecgcfpocriya.supabase.co/rest/v1/rpc/appcore_sona3_pulse_';
export class PulseError extends Error {
 constructor(code,retry=false,delay=0){super(code);this.retry=retry;this.delay=delay;}
}
export function supabaseAdapter(env,fetchImpl=fetch){
 async function call(op,body){
  const gated=env.SONA3_PULSE_TRANSPORT==='key-gated';
  if(!env.SONA3_PULSE_PUBLIC_KEY||!(gated?/^[0-9a-f]{64}$/.test(env.SONA3_PULSE_KEY??''):env.SONA3_PULSE_TOKEN))
   throw new PulseError('missing_credentials');
  const auth=gated?{'X-AppCore-Pulse-Key':env.SONA3_PULSE_KEY}:{Authorization:'Bearer '+env.SONA3_PULSE_TOKEN};
  let response;
  try{
   response=await fetchImpl(endpoint+(gated?'gated_':'')+op,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),
    headers:{apikey:env.SONA3_PULSE_PUBLIC_KEY,...auth,'Content-Type':'application/json'},
    body:JSON.stringify(body)});
  }catch{throw new PulseError('transport',true);}
  if(response.status>=300&&response.status<400){
   await response.body?.cancel();
   throw new PulseError('unexpected_redirect');
  }
  if(!response.ok){
   let code='';
   try{code=(await response.json()).code;}catch{}
   if(response.status===429){
    const raw=response.headers.get('Retry-After');
    const delay=raw&&/^\d+$/.test(raw)?Number(raw)*1000:Math.max(0,Date.parse(raw||'')-Date.now())||0;
    throw new PulseError('rate_limited',true,delay);
   }
   if([401,403].includes(response.status))throw new PulseError('credentials_or_permissions');
   if(response.status===404||code==='PGRST202'||code==='42P01')throw new PulseError('missing_project_or_schema');
   if(response.status===540||(response.status===503&&code==='PROJECT_PAUSED'))throw new PulseError('provider_paused');
   throw new PulseError(response.status>=500?'provider_unavailable':'invalid_response',response.status>=500);
  }
  try{return await response.json();}catch{throw new PulseError('invalid_response');}
 }
 return {
  async read(){
   const data=await call('read',{});
   if(!Array.isArray(data)||data.length!==1)throw new PulseError('invalid_registry');
   const row=data[0];
   if(!Number.isSafeInteger(row.activity_count)||row.activity_count<0||
      !Number.isSafeInteger(row.last_run_sequence)||row.last_run_sequence<0)throw new PulseError('invalid_registry');
   return row;
  },
  async write(run,baseline){
   const changed=await call('write',{run_id:run.id,run_sequence:run.sequence,expected_count:baseline.activity_count});
   if(changed!==true&&changed!==false)throw new PulseError('invalid_write_result');
   return changed;
  }
 };
}
export async function activity(adapter,run,saveBaseline){
 let baseline=run.baseline;
 const initial=await adapter.read();
 if(!baseline){
  if(initial.last_run_sequence>=run.sequence)throw new PulseError('stale_sequence');
  baseline=initial;
  await saveBaseline(baseline);
 }
 if(initial.last_run_id!==run.id){
  if(initial.last_run_sequence>=run.sequence||initial.activity_count!==baseline.activity_count)
   throw new PulseError('stale_sequence');
  await adapter.write(run,baseline);
 }
 const verified=await adapter.read();
 if(verified.last_run_id!==run.id||verified.last_run_sequence!==run.sequence||
   verified.activity_count!==baseline.activity_count+1||!Number.isFinite(Date.parse(verified.last_activity_at))||
   (baseline.last_activity_at&&Date.parse(verified.last_activity_at)<=Date.parse(baseline.last_activity_at)))
  throw new PulseError('verification_failed',true);
 return verified.last_activity_at;
}
