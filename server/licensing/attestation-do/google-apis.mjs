// Production Google transport. No synthetic verdicts or configurable upstream URLs.
// This module is not a certificate verifier; it must only be called after the
// official-policy equivalent certificate checks pass.
const REVOCATION_URL = "https://android.googleapis.com/attestation/status";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DECODE_URL = "https://playintegrity.googleapis.com/v1/com.cashtracker.app:decodeIntegrityToken";
const SCOPE = "https://www.googleapis.com/auth/playintegrity";
const encoder = new TextEncoder();
const object = x => x !== null && typeof x === "object" && !Array.isArray(x);
function require(value, code) { if (!value) throw new Error(code); }
function b64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/=+$/,"").replace(/\+/g,"-").replace(/\//g,"_");
}
function jwtPart(value) { return b64url(encoder.encode(JSON.stringify(value))); }
async function readJson(request, url, options, limit, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await request(url, {...options, redirect:"error", signal:controller.signal});
    require(response.status === 200 && response.body, "google_upstream_unavailable");
    const reader = response.body.getReader();
    let size = 0;
    const chunks = [];
    try {
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        size += value.byteLength;
        require(size <= limit, "google_upstream_too_large");
        chunks.push(value);
      }
    } finally { await reader.cancel().catch(()=>{}); }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
    const result = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
    require(object(result),"google_upstream_invalid");
    return result;
  } finally { clearTimeout(timer); }
}
export function parseRevocations(value) {
  require(object(value) && object(value.entries),"invalid_revocations");
  const out = new Set();
  for (const [serial,entry] of Object.entries(value.entries)) {
    require(/^[a-fA-F0-9]{1,128}$/.test(serial) && object(entry) &&
      typeof entry.status === "string" && entry.status.trim().length > 0,"invalid_revocations");
    // Deny every listed serial, including future/unknown status labels.
    out.add(serial.toLowerCase().replace(/^0+(?!$)/,""));
  }
  return out;
}
export function createGoogleApis(env, request = fetch, clock = Date.now) {
  // Credentials are supplied only through private Worker secrets. No metadata
  // service, Firebase token, API key, or caller-supplied credential substitutes.
  let revocations = null, revokedAt = 0, pendingRevocations = null, access = null, pendingAccess = null;
  async function revocationSet() {
    const now = clock();
    if (revocations && now >= revokedAt && now - revokedAt < 300000) return new Set(revocations);
    if (!pendingRevocations) {
      pendingRevocations = (async()=>{
        try {
          const answer = await readJson(request, REVOCATION_URL, {method:"GET"},8*1024*1024,10000);
          revocations = parseRevocations(answer);
          revokedAt = now;
          return revocations;
        } catch {
          revocations = null;
          throw new Error("revocation_unavailable");
        } finally { pendingRevocations = null; }
      })();
    }
    return new Set(await pendingRevocations);
  }
  async function authenticate() {
    const now = Math.floor(clock()/1000);
    if (access && now >= access.issued && now < access.expires - 60) return access.token;
    if (!pendingAccess) {
      pendingAccess = Promise.resolve().then(async()=>{
        try {
          const email = env.PLAY_INTEGRITY_SERVICE_ACCOUNT_EMAIL;
          const secret = env.PLAY_INTEGRITY_PRIVATE_KEY_PKCS8_B64;
          require(typeof email === "string" && /^[a-z0-9][a-z0-9-]*@[a-z0-9][a-z0-9-]*\.iam\.gserviceaccount\.com$/.test(email),"integrity_auth_unavailable");
          require(typeof secret === "string" && secret.length <= 16384 && /^[A-Za-z0-9+/]+={0,2}$/.test(secret),"integrity_auth_unavailable");
          const key = await crypto.subtle.importKey("pkcs8",Uint8Array.from(atob(secret),c=>c.charCodeAt(0)),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
          const message = jwtPart({alg:"RS256",typ:"JWT"})+"."+jwtPart({iss:email,scope:SCOPE,aud:TOKEN_URL,iat:now,exp:now+300});
          const assertion = message+"."+b64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,encoder.encode(message)));
          const data = await readJson(request,TOKEN_URL,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion})},16384,5000);
          require(typeof data.access_token==="string" && /^[\x21-\x7e]{1,8192}$/.test(data.access_token) &&
            data.token_type==="Bearer" && Number.isSafeInteger(data.expires_in) && data.expires_in>0,"integrity_auth_unavailable");
          access={token:data.access_token,issued:now,expires:now+Math.min(data.expires_in,3600)};
          return access.token;
        } catch {
          access = null;
          throw new Error("integrity_auth_unavailable");
        }
      }).finally(()=>{pendingAccess=null;});
    }
    return pendingAccess;
  }
  async function decodeIntegrity(token) {
    require(typeof token==="string" && token.trim().length>0 && token.length<=32768,"integrity_required");
    const bearer = await authenticate();
    try {
      return await readJson(request,DECODE_URL,{method:"POST",headers:{Authorization:"Bearer "+bearer,"Content-Type":"application/json"},body:JSON.stringify({integrityToken:token})},262144,15000);
    } catch {
      access=null;
      throw new Error("integrity_decode_unavailable");
    }
  }
  return {revocations:revocationSet,decodeIntegrity};
}
