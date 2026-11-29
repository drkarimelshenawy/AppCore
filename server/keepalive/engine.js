import {providerFor} from './providers.js';
import {makeOwnerDelivery} from './owner-delivery.js';
import {sona3Health} from './health.js';
import {activity,PulseError} from './supabase.js';
import {defaults,nextSlot,normalizeSchedule,MINUTE,HOUR} from './schedule.js';
export const PULSE_CRON='*/5 * * * *';
const DAY=24*HOUR;
const MAX_REQUESTS=150;
const MONITOR_INTERVAL=6*HOUR;
const SCHEDULER_GAP=20*MINUTE;
const provider=providerFor('sona3/supabase');
const limit=state=>state.requestLimit??MAX_REQUESTS;
const slotKey='state';
const fresh=()=>({enabled:false,paused:false,revision:0,schedule:{...defaults},history:[],audit:[],alerts:[],budget:{},failures:0});
const utcDay=now=>new Date(now).toISOString().slice(0,10);
function dayBudget(state,now){
 const key=utcDay(now);
 for(const day of Object.keys(state.budget))if(Date.parse(day)+32*DAY<now)delete state.budget[day];
 return state.budget[key]??=( {requests:0,manual:0} );
}
function recordBudgetAlert(state,now,budget){
 const day=utcDay(now);
 if(budget.requests<Math.ceil(limit(state)*0.8)||state.budgetAlertDay===day)return;
 state.budgetAlertDay=day;
 state.alerts=[{severity:'budget_warning',reason:'daily_budget_near_limit',at:now,delivery:'pending'},...state.alerts].slice(0,100);
}
function recordAlert(state,now){
 const since=state.lastSuccess??state.enabledAt;
 const duration=since?now-since:0;
 const severity=state.blocked?'blocked':duration>=2*DAY?'critical':duration>=DAY?'warning':null;
 const reason=state.blocked??(severity?'no_verified_cycle':null);
 if((state.activeAlert?.severity??null)===severity&&(state.activeAlert?.reason??null)===reason)return false;
 if(!severity&&(!state.activeAlert||!state.lastSuccess||state.lastSuccess<state.activeAlert.at))return false;
 const event=severity?{severity,reason,at:now}:{severity:'recovered',reason:'verified_cycle',at:now};
 event.delivery='pending';
 state.activeAlert=severity?event:null;
 state.alerts=[event,...(state.alerts??[])].slice(0,100);
 return true;
}
function report(state,now){
 const since=state.lastSuccess??state.enabledAt;
 const risk=since&&state.enabled?now-since:null;
 const status=!state.enabled?'disabled':state.paused?'paused':state.blocked?'blocked':
  state.run?(state.run.leaseUntil>now?'running':'retrying'):state.failures?'degraded':'scheduled';
 return {...state,status,requestLimit:limit(state),schedulerStale:Boolean(state.enabled&&!state.paused&&state.schedulerAt&&now-state.schedulerAt>=SCHEDULER_GAP),warning:risk===null?null:risk>=2*DAY?'critical':risk>=DAY?'warning':null,
  dailyRequests:state.budget[utcDay(now)]?.requests??0,
  monthlyRequests:Object.entries(state.budget).filter(([day])=>day.startsWith(utcDay(now).slice(0,7)))
   .reduce((total,[,entry])=>total+entry.requests,0)};
}
export class KeepAlive {
 constructor(ctx,env){this.storage=ctx.storage;this.env=env;}
 async stateChange(edit){
  return this.storage.transaction(async txn=>{
   const state=await txn.get(slotKey)??fresh();
   const result=edit(state);
   if(result?.changed)await txn.put(slotKey,state);
   return result?.value;
  });
 }
 async fetch(request){
  const path=new URL(request.url).pathname;
  if(path==='/state'&&request.method==='GET')return Response.json(report(await this.storage.get(slotKey)??fresh(),Date.now()));
  if(path==='/monitor'&&request.method==='POST')return Response.json({result:await this.monitor()});
  if(path==='/monitor'&&request.method==='GET'){
   const state=await this.storage.get('monitor');
   return Response.json({history:state?.history??[]});
  }
  if(request.method!=='POST')return new Response(null,{status:405});
  try{
   if(path==='/tick'){const result=await this.scheduledTick();return Response.json({result});}
   if(path!=='/control')return new Response(null,{status:404});
   const {action,schedule,revision,actor,requestLimit}=await request.json();
   if(action==='test'||action==='verify')return await this.inspect(action,revision,actor);
   const now=Date.now();
   await this.stateChange(s=>{
    if(revision!==s.revision)throw Error('revision_conflict');
    if(action==='run'){
     if(!s.enabled||s.paused||s.blocked||s.run||s.manualRequestedAt||s.nextAt<=now||
        (s.lastSequence&&now-s.lastSequence<10*MINUTE))throw Error('unavailable');
     const budget=dayBudget(s,now);
     if(budget.manual>=3||budget.requests>=Math.ceil(limit(s)*0.8)||budget.requests+3>limit(s))throw Error('budget');
     s.manualRequestedAt=now;budget.manual++;
    }else{
     if(s.run&&['enable','resume','reset','schedule'].includes(action))throw Error('in_flight');
     if(action==='enable'){s.enabled=true;s.paused=false;s.enabledAt??=now;}
     else if(action==='disable'){s.enabled=false;delete s.manualRequestedAt;}
     else if(action==='pause'){s.paused=true;delete s.manualRequestedAt;}
     else if(action==='resume')s.paused=false;
     else if(action==='reset'){s.blocked=null;s.failures=0;}
     else if(action==='schedule')s.schedule=normalizeSchedule(schedule);
     else if(action==='budget'){
      if(!Number.isSafeInteger(requestLimit)||requestLimit<9||requestLimit>MAX_REQUESTS)throw Error('invalid_budget');
      s.requestLimit=requestLimit;
     }
     else throw Error('invalid_action');
     if(s.enabled&&!s.paused&&action!=='budget')s.nextAt=nextSlot(s.schedule,now,s.lastSequence);
    }
    s.revision++;
    s.audit=[{actor,action,at:now},...s.audit].slice(0,100);
    return {changed:true};
   });
   if(action==='run')await this.tick();
   return Response.json(report(await this.storage.get(slotKey)??fresh(),Date.now()));
  }catch(error){
   const allowed=['invalid_schedule','revision_conflict','in_flight','unavailable','budget','invalid_action','invalid_budget'];
   const code=allowed.includes(error.message)?error.message:'operation_failed';
   return Response.json({code},{status:code==='operation_failed'?503:code==='revision_conflict'?409:400});
  }
 }
 async monitor(now=Date.now(),probe=sona3Health){
  if(this.env.SONA3_MONITOR_ENABLED!=='true')return 'disabled';
  const slot=Math.floor(now/MONITOR_INTERVAL);
  const claim=await this.storage.transaction(async txn=>{
   const current=await txn.get('monitor')??{slot:-1,history:[]};
   if(slot<=current.slot)return false;
   await txn.put('monitor',{...current,slot});
   return true;
  });
  if(!claim)return 'idle';
  const services=await probe(this.env);
  return this.storage.transaction(async txn=>{
   const current=await txn.get('monitor');
   if(current.slot!==slot)return 'superseded';
   await txn.put('monitor',{...current,history:[{at:now,services},...current.history].slice(0,28)});
   return 'recorded';
  });
 }
 async scheduledTick(now=Date.now()){
  if(this.env.SONA3_KEEPALIVE_ARMED!=='true')return 'not_armed';
  const alarmAt=await this.stateChange(s=>{
   // Revise the watchdog once per 5-minute slot without touching the pulse lease.
   if(s.schedulerAt && Math.floor(s.schedulerAt/(5*MINUTE))>=Math.floor(now/(5*MINUTE)))return;
   s.schedulerAt=now;
   if(s.schedulerAlert){
    s.alerts=[{severity:'scheduler_recovered',reason:'cron_resumed',at:now,delivery:'pending'},...s.alerts].slice(0,100);
    s.schedulerAlert=false;
   }
   return {changed:true,value:s.enabled&&!s.paused?now+SCHEDULER_GAP:null};
  });
  if(alarmAt)await this.storage.setAlarm(alarmAt);
  else if(alarmAt===null)await this.storage.deleteAlarm();
  const result=await this.tick(now);
  await this.deliverOne();
  return result;
 }
 async alarm(){
  if(this.env.SONA3_KEEPALIVE_ARMED!=='true')return;
  const now=Date.now();
  const next=await this.stateChange(s=>{
   if(!s.enabled||s.paused||!s.schedulerAt)return;
   if(now-s.schedulerAt<SCHEDULER_GAP)return {value:s.schedulerAt+SCHEDULER_GAP};
   if(s.schedulerAlert)return;
   s.schedulerAlert=true;
   s.alerts=[{severity:'scheduler_stalled',reason:'cron_missing',at:now,delivery:'pending'},...s.alerts].slice(0,100);
   return {changed:true};
  });
  if(next)await this.storage.setAlarm(next);
  await this.deliverOne();
 }
 async deliverOne(send=makeOwnerDelivery(this.env)){
  if(!send)return 'not_configured';
  const claim=crypto.randomUUID();
  const event=await this.stateChange(s=>{
   const pending=[...(s.alerts??[])].reverse().find(a=>a.delivery==='pending');
   if(!pending)return;
   pending.delivery='attempted';pending.deliveryClaim=claim;
   return {changed:true,value:{...pending}};
  });
  if(!event)return 'idle';
  let result='uncertain';
  try{await send(event);result='accepted';}catch{/* No retry after an uncertain delivery. */}
  return this.stateChange(s=>{
   const latest=s.alerts.find(a=>a.deliveryClaim===claim);
   if(latest){latest.delivery=result;delete latest.deliveryClaim;}
   return {changed:Boolean(latest),value:result};
  });
 }
 async inspect(action,revision,actor){
  const now=Date.now();
  if(this.env.SONA3_KEEPALIVE_ARMED!=='true')return Response.json({code:'not_armed'},{status:503});
  const reference=await this.stateChange(s=>{
   if(revision!==s.revision)throw Error('revision_conflict');
   if(s.run || (s.lastInspection && now-s.lastInspection<5*MINUTE))throw Error('unavailable');
   const latest=s.history.find(run=>run.status==='successful');
   if(action==='verify'&&!latest)throw Error('unavailable');
   const budget=dayBudget(s,now);
   if(budget.requests>=limit(s))throw Error('budget');
   budget.requests++;recordBudgetAlert(s,now,budget);s.lastInspection=now;s.revision++;
   s.audit=[{actor,action,at:now},...s.audit].slice(0,100);
   return {changed:true,value:latest};
  });
  let inspection;
  try{
   const row=await provider.create(this.env).read();
   const verified=action==='test'||(row.last_run_id===reference.id &&
      row.last_run_sequence===reference.sequence&&row.last_activity_at===reference.verifiedAt);
   inspection={action,at:now,result:verified?'verified':'not_matched'};
  }catch(error){
   inspection={action,at:now,result:error instanceof PulseError?error.message:'operation_failed'};
  }
  const state=await this.stateChange(s=>{
   if(s.lastInspection===now)s.inspection=inspection;
   return {changed:true,value:s};
  });
  return Response.json(report(state,Date.now()));
 }
 async tick(now=Date.now(),makeAdapter=provider.create){
  if(this.env.SONA3_KEEPALIVE_ARMED!=='true')return 'not_armed';
  const claim=crypto.randomUUID();
  const id=crypto.randomUUID();
  const run=await this.stateChange(s=>{
   if(!s.enabled||s.paused)return;
   const changed=recordAlert(s,now);
   if(s.blocked)return {changed};
   if(s.lastInspection&&now-s.lastInspection<15000)return {changed};
   if(s.run&&(s.run.leaseUntil>now||s.run.retryAt>now))return {changed};
   if(s.run?.attempts>=3){
    this.finish(s,now,'failed','attempts_exhausted');
    return {changed:true};
   }
   if(!s.run&&!s.manualRequestedAt&&!(s.nextAt<=now))return {changed};
   const budget=dayBudget(s,now);
   if(budget.requests+3>limit(s))return {changed:true};
   if(!s.run){
    const sequence=Math.max(now,(s.lastSequence??0)+1);
    s.run={id,sequence,scheduledAt:s.manualRequestedAt??s.nextAt,startedAt:now,
     trigger:s.manualRequestedAt?'manual':'scheduled',attempts:0,reservedRequests:0,retryAt:now};
    s.lastSequence=sequence;delete s.manualRequestedAt;
   }
   budget.requests+=3;
   s.run.attempts++;s.run.reservedRequests+=3;
   s.run.claim=claim;s.run.leaseUntil=now+MINUTE;
   return {changed:true,value:{...s.run}};
  });
  if(!run)return 'idle';
  let actualRequests=0;
  const adapter=makeAdapter(this.env);
  const tracked={
   read(){actualRequests++;return adapter.read();},
   write(...args){actualRequests++;return adapter.write(...args);}
  };
  const stillOwned=s=>s.run?.id===run.id&&s.run.claim===claim&&s.run.leaseUntil>Date.now();
  let verified,error;
  try{
   verified=await activity(tracked,run,baseline=>this.stateChange(s=>{
    if(!stillOwned(s))throw new PulseError('lease_expired',true);
    s.run.baseline=baseline;
    return {changed:true};
   }));
  }catch(failure){error=failure instanceof PulseError?failure:new PulseError('operation_failed');}
  return this.stateChange(s=>{
   if(!stillOwned(s))return {value:'lease_expired'};
   const budget=s.budget[utcDay(now)];
   budget.requests-=3-actualRequests;
   recordBudgetAlert(s,now,budget);
   s.run.requests=(s.run.requests??0)+actualRequests;
   const at=Date.now();
   if(!error){this.finish(s,at,'successful',null,verified);recordAlert(s,at);return {changed:true,value:'successful'};}
   const delay=Math.max(s.run.attempts===1?5*MINUTE:30*MINUTE,error.delay||0);
   if(error.retry&&s.run.attempts<3&&delay<=HOUR){
    s.run.retryAt=at+delay;s.run.leaseUntil=0;s.run.error=error.message;
    return {changed:true,value:'retrying'};
   }
   this.finish(s,at,'failed',error.message);
   if(!error.retry||s.failures>=3)s.blocked=error.message;
   recordAlert(s,at);
   return {changed:true,value:'failed'};
  });
 }
 finish(s,now,status,code,verified=null){
  const {id,sequence,scheduledAt,startedAt,trigger,attempts,requests,reservedRequests}=s.run;
  s.history=[{id,sequence,scheduledAt,startedAt,completedAt:now,durationMs:now-startedAt,
   trigger,attempts,requests:requests??reservedRequests,status,code,verifiedAt:verified},...s.history].slice(0,100);
  delete s.run;
  s.nextAt=nextSlot(s.schedule,now,s.lastSequence);
  if(status==='successful'){s.lastSuccess=now;s.failures=0;}else{s.lastFailure=now;s.failures++;}
 }
}
