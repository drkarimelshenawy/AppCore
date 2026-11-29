// Optional single-recipient, verified-destination Cloudflare Email binding.
const subjects={
 warning:'No verified Sona3 cycle in 24 hours',
 critical:'No verified Sona3 cycle in 48 hours',
 blocked:'Sona3 provider requires attention',
 recovered:'Sona3 activity verified again',
 budget_warning:'Sona3 is near its daily request limit',
 scheduler_stalled:'Sona3 scheduler has stopped checking in',
 scheduler_recovered:'Sona3 scheduler checks resumed'
};
const mailbox=/^[a-zA-Z0-9.+_-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export function makeOwnerDelivery(env){
 if(!env.SONA3_OWNER_ALERTS||!mailbox.test(env.SONA3_ALERT_FROM??'')||!mailbox.test(env.SONA3_ALERT_TO??''))return null;
 return async event=>{
  const subject=subjects[event.severity];
  if(!subject)throw Error('unknown_alert');
  // No database contents, exception message, provider response, credentials or user identifier.
  await env.SONA3_OWNER_ALERTS.send({to:env.SONA3_ALERT_TO,from:env.SONA3_ALERT_FROM,
   subject:'[AppCore] '+subject,text:subject+'. UTC: '+new Date(event.at).toISOString()+'. Check AppCore for status.'});
 };
}
