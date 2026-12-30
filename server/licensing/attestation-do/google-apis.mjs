// Production Google transport. No synthetic verdicts or configurable upstream URLs.
// This module is not a certificate verifier; it must only be called after the
// official-policy equivalent certificate checks pass.
const REVOCATION_URL = "https://android.googleapis.com/attestation/status";
const DECODE_URL = "https://playintegrity.googleapis.com/v1/com.cashtracker.app:decodeIntegrityToken";
const object = x => x !== null && typeof x === "object" && !Array.isArray(x);
function require(value, code) { if (!value) throw new Error(code); }
async function readJson(request, url, options, limit, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await request(url, {...options, redirect:"error", signal:controller.signal});
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel().catch(()=>{});
      throw new Error("google_upstream_unavailable");
    }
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
  // Cloudflare's managed federated binding exchanges scoped credentials outside
  // Worker memory. No key, bearer, metadata service, or alternate credential.
  let revocations = null, revokedAt = 0, pendingRevocations = null;
  async function revocationSet() {
    const now = clock();
    if (revocations && now >= revokedAt && now - revokedAt < 300000) return new Set(revocations);
    if (!pendingRevocations) {
      pendingRevocations = Promise.resolve().then(async()=>{
        try {
          const answer = await readJson(request, REVOCATION_URL, {method:"GET"},8*1024*1024,10000);
          revocations = parseRevocations(answer);
          revokedAt = now;
          return revocations;
        } catch {
          revocations = null;
          throw new Error("revocation_unavailable");
        }
      }).finally(()=>{ pendingRevocations = null; });
    }
    return new Set(await pendingRevocations);
  }
  async function decodeIntegrity(token,pkg="com.cashtracker.app") {
    require(["com.cashtracker.app","com.exmore.app"].includes(pkg),"wrong_application");
    require(typeof token==="string" && token.trim().length>0 && token.length<=32768,"integrity_required");
    const binding = env.PLAY_INTEGRITY_GCP;
    require(typeof binding?.fetch==="function","integrity_auth_unavailable");
    try {
      return await readJson((url,options)=>binding.fetch(url,options),pkg==="com.cashtracker.app"?DECODE_URL:"https://playintegrity.googleapis.com/v1/com.exmore.app:decodeIntegrityToken",
        {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({integrityToken:token})},262144,15000);
    } catch {
      // A transport rejection or permission failure is not a verified device verdict.
      throw new Error("integrity_decode_unavailable");
    }
  }
  return {revocations:revocationSet,decodeIntegrity};
}
