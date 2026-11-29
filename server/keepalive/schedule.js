export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
const zone = new Intl.DateTimeFormat('en-GB', {timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const defaults = {mode:'interval',hours:8};
const intervals = [2,3,4,6,8,12,24];
export function normalizeSchedule(value) {
 if (value?.mode === 'interval' && intervals.includes(value.hours)) return {mode:'interval',hours:value.hours};
 if (value?.mode === 'frequency' && Number.isInteger(value.frequency) && value.frequency >= 1 && value.frequency <= 12)
  return {mode:'frequency',frequency:value.frequency};
 if (value?.mode !== 'custom' || !Array.isArray(value.times) || !value.times.length || value.times.length > 12) throw Error('invalid_schedule');
 const times=value.times.map(time => {
  if(typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('invalid_schedule');
  return time;
 }).sort();
 const mins=times.map(t=>Number(t.slice(0,2))*60+Number(t.slice(3)));
 if(mins.some((m,i)=>(mins[i+1]??(mins[0]+1440))-m<120))throw Error('invalid_schedule');
 return {mode:'custom',times};
}
export function nextSlot(schedule,after,lastSequence=0) {
 const s=normalizeSchedule(schedule);
 const floor=Math.max(after,lastSequence ? lastSequence+2*HOUR-1 : 0);
 const frequency=s.mode==='interval'?24/s.hours:s.frequency;
 const times=s.mode==='custom'?s.times:Array.from({length:frequency},(_,i)=>{
  const minute=Math.floor(i*1440/frequency);
  return String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
 });
 // Sample possible offsets over the next three days, then verify each local wall time.
 const first=Math.floor(floor/86400000)*86400000;
 const offsets=new Set();
 for(let n=-48;n<=96;n+=6){
  const utc=first+n*HOUR;
  const clock=zone.format(utc);
  const local=Number(clock.slice(0,2))*60+Number(clock.slice(3));
  offsets.add(((local-(new Date(utc).getUTCHours()*60)+720)%1440+1440)%1440-720);
 }
 let best=Infinity;
 for(let day=-1;day<=3;day++){
  for(const time of times){
   const wall=first+day*86400000+Number(time.slice(0,2))*HOUR+Number(time.slice(3))*MINUTE;
   let firstOccurrence=Infinity;
   for(const offset of offsets){
    const utc=wall-offset*MINUTE;
    if(zone.format(utc)===time)firstOccurrence=Math.min(firstOccurrence,utc);
   }
   if(firstOccurrence>floor)best=Math.min(best,firstOccurrence);
  }
 }
 if(!Number.isFinite(best))throw Error('schedule_unavailable');
 return best;
}
