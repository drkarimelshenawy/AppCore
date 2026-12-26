// Private service binding only, not a publicly routed Worker.
const enc = new TextEncoder();
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const json = value => b64(enc.encode(JSON.stringify(value)));
let cached = null;
async function identity(env, request) {
  const audience=env.VERIFIER_URL, email=env.GOOGLE_INVOKER_EMAIL;
  if(!/^https:\/\/[a-z0-9-]+\.run\.app$/.test(audience||'')||!/^[-a-z0-9]+@[-a-z0-9]+\.iam\.gserviceaccount\.com$/.test(email||''))throw Error('configuration');
  const now=Math.floor(Date.now()/1000);
  if(cached?.audience===audience&&cached?.email===email&&cached.exp>now+60)return cached.token;
  const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(env.GOOGLE_INVOKER_PKCS8_B64),c=>c.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const assertion=json({alg:'RS256',typ:'JWT'})+'.'+json({iss:email,aud:'https://oauth2.googleapis.com/token',target_audience:audience,iat:now,exp:now+300});
  const signed=assertion+'.'+b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,enc.encode(assertion)));
  const result=await request('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:signed})});
  if(!result.ok)throw Error('identity_unavailable');
  const token=(await result.json()).id_token;
  if(typeof token!=='string'||token.length>16384||token.split('.').length!==3)throw Error('identity_unavailable');
  // Cache conservatively; Cloud Run independently verifies the ID token.
  cached={audience,email,token,exp:now+240};return token;
}
const error=(status)=>new Response(JSON.stringify({error:status===403?'device_untrusted':'verification_unavailable'}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export async function handle(req,env,request=fetch){
  if(req.url!=='https://attestation.internal/verify'||req.method!=='POST')return error(403);
  if(env.ATTESTATION_ENABLED!=='true'||!/^[-A-Za-z0-9_]{43,128}$/.test(env.APPCORE_INTERNAL_SECRET||''))return error(503);
  try{
    const body=await req.text();if(enc.encode(body).length>65536)return error(403);
    const token=await identity(env,request);
    const res=await request(env.VERIFIER_URL+'/verify',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token,'X-AppCore-Internal':env.APPCORE_INTERNAL_SECRET},body});
    if(!res.ok)return error(res.status===403?403:503);
    const result=await res.text();if(result.length>8192)return error(503);
    return new Response(result,{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  }catch{return error(503);}
}
export default {fetch(req,env){return handle(req,env);}};
