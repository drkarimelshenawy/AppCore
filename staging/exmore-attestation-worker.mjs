// server/licensing/attestation-do/worker.mjs
import { DurableObject } from "cloudflare:workers";

// server/licensing/attestation-do/verify-attestation.mjs
import { Buffer as Buffer2 } from "node:buffer";
import { createHash } from "node:crypto";

// server/licensing/attestation-do/der.mjs
import { Buffer } from "node:buffer";
function requireValue(ok, code = "invalid_der") {
  if (!ok) throw Error(code);
}
var check = requireValue;
function parseDer(value) {
  const buf = Buffer.from(value);
  check(buf.length > 0 && buf.length <= 16384);
  let nodes = 0;
  function read(start, end, depth) {
    check(depth <= 32 && ++nodes <= 4096 && start < end);
    let pos = start, first = buf[pos++], tag = first & 31;
    const cls = first >> 6, constructed = !!(first & 32);
    if (tag === 31) {
      tag = 0;
      let bytes = 0, d;
      do {
        check(pos < end && ++bytes <= 4);
        d = buf[pos++];
        check(bytes !== 1 || (d & 127) !== 0);
        tag = tag * 128 + (d & 127);
      } while (d & 128);
      check(tag >= 31);
    }
    check(pos < end);
    let len = buf[pos++];
    if (len & 128) {
      const n = len & 127;
      check(n >= 1 && n <= 3 && pos + n <= end && buf[pos] !== 0);
      len = 0;
      for (let i = 0; i < n; i++) len = len * 256 + buf[pos++];
      check(len >= 128);
    }
    const stop = pos + len;
    check(stop <= end);
    const v = buf.subarray(pos, stop), raw = buf.subarray(start, stop), children = [];
    if (constructed) {
      while (pos < stop) {
        const child = read(pos, stop, depth + 1);
        children.push(child);
        pos += child.raw.length;
      }
      check(pos === stop);
    }
    if (cls === 0) {
      check(tag !== 0 && constructed === (tag === 16 || tag === 17));
      if (tag === 1) check(v.length === 1 && (v[0] === 0 || v[0] === 255));
      if (tag === 2 || tag === 10) {
        check(v.length > 0);
        if (v.length > 1) check(!(v[0] === 0 && !(v[1] & 128)) && !(v[0] === 255 && v[1] & 128));
      }
      if (tag === 3) {
        check(v.length >= 1 && v[0] <= 7 && (v.length > 1 || v[0] === 0));
        if (v[0]) check((v[v.length - 1] & (1 << v[0]) - 1) === 0);
      }
      if (tag === 5) check(v.length === 0);
      if (tag === 6) oid({ cls, tag, v, constructed });
      if (tag === 17) for (let i = 1; i < children.length; i++) check(Buffer.compare(children[i - 1].raw, children[i].raw) <= 0);
    }
    return { cls, tag, constructed, v, raw, children };
  }
  const node = read(0, buf.length, 0);
  check(node.raw.length === buf.length);
  return node;
}
function is(n, tag, cls = 0) {
  return n?.cls === cls && n.tag === tag;
}
function seq(n) {
  check(is(n, 16));
  return n.children;
}
function set(n) {
  check(is(n, 17));
  return n.children;
}
function oct(n) {
  check(is(n, 4));
  return n.v;
}
function integer(n, tag = 2) {
  check(is(n, tag) && n.v.length <= 128 && !(n.v[0] & 128));
  return BigInt("0x" + n.v.toString("hex"));
}
function bool(n) {
  check(is(n, 1));
  return n.v[0] === 255;
}
function oid(n) {
  check(is(n, 6) && n.v.length > 0 && n.v.length <= 64);
  const parts = [];
  let part = 0n, begin = true;
  for (const x of n.v) {
    check(!begin || x !== 128);
    part = (part << 7n) + BigInt(x & 127);
    begin = false;
    if (!(x & 128)) {
      parts.push(part);
      part = 0n;
      begin = true;
    }
  }
  check(begin && parts.length > 0);
  const first = parts.shift(), head = first < 40n ? 0n : first < 80n ? 1n : 2n;
  return [head, first - head * 40n, ...parts].join(".");
}
function explicit(n, tag) {
  check(is(n, tag, 2) && n.constructed && n.children.length === 1);
  return n.children[0];
}
function utf8(n) {
  return new TextDecoder("utf-8", { fatal: true }).decode(oct(n));
}
function b64url(s, max = 16384) {
  check(typeof s === "string" && s.length > 0 && s.length <= max && /^[A-Za-z0-9_-]+$/.test(s), "invalid_encoding");
  const b = Buffer.from(s, "base64url");
  check(b.length > 0 && b.toString("base64url") === s, "invalid_encoding");
  return b;
}

// server/licensing/attestation-do/certificate-policy.mjs
import { X509Certificate } from "node:crypto";

// server/licensing/attestation-do/google-roots.mjs
var GOOGLE_ROOTS = Object.freeze([
  "-----BEGIN CERTIFICATE-----\nMIIFHDCCAwSgAwIBAgIJAPHBcqaZ6vUdMA0GCSqGSIb3DQEBCwUAMBsxGTAXBgNV\nBAUTEGY5MjAwOWU4NTNiNmIwNDUwHhcNMjIwMzIwMTgwNzQ4WhcNNDIwMzE1MTgw\nNzQ4WjAbMRkwFwYDVQQFExBmOTIwMDllODUzYjZiMDQ1MIICIjANBgkqhkiG9w0B\nAQEFAAOCAg8AMIICCgKCAgEAr7bHgiuxpwHsK7Qui8xUFmOr75gvMsd/dTEDDJdS\nSxtf6An7xyqpRR90PL2abxM1dEqlXnf2tqw1Ne4Xwl5jlRfdnJLmN0pTy/4lj4/7\ntv0Sk3iiKkypnEUtR6WfMgH0QZfKHM1+di+y9TFRtv6y//0rb+T+W8a9nsNL/ggj\nnar86461qO0rOs2cXjp3kOG1FEJ5MVmFmBGtnrKpa73XpXyTqRxB/M0n1n/W9nGq\nC4FSYa04T6N5RIZGBN2z2MT5IKGbFlbC8UrW0DxW7AYImQQcHtGl/m00QLVWutHQ\noVJYnFPlXTcHYvASLu+RhhsbDmxMgJJ0mcDpvsC4PjvB+TxywElgS70vE0XmLD+O\nJtvsBslHZvPBKCOdT0MS+tgSOIfga+z1Z1g7+DVagf7quvmag8jfPioyKvxnK/Eg\nsTUVi2ghzq8wm27ud/mIM7AY2qEORR8Go3TVB4HzWQgpZrt3i5MIlCaY504LzSRi\nigHCzAPlHws+W0rB5N+er5/2pJKnfBSDiCiFAVtCLOZ7gLiMm0jhO2B6tUXHI/+M\nRPjy02i59lINMRRev56GKtcd9qO/0kUJWdZTdA2XoS82ixPvZtXQpUpuL12ab+9E\naDK8Z4RHJYYfCT3Q5vNAXaiWQ+8PTWm2QgBR/bkwSWc+NpUFgNPN9PvQi8WEg5Um\nAGMCAwEAAaNjMGEwHQYDVR0OBBYEFDZh4QB8iAUJUYtEbEf/GkzJ6k8SMB8GA1Ud\nIwQYMBaAFDZh4QB8iAUJUYtEbEf/GkzJ6k8SMA8GA1UdEwEB/wQFMAMBAf8wDgYD\nVR0PAQH/BAQDAgIEMA0GCSqGSIb3DQEBCwUAA4ICAQB8cMqTllHc8U+qCrOlg3H7\n174lmaCsbo/bJ0C17JEgMLb4kvrqsXZs01U3mB/qABg/1t5Pd5AORHARs1hhqGIC\nW/nKMav574f9rZN4PC2ZlufGXb7sIdJpGiO9ctRhiLuYuly10JccUZGEHpHSYM2G\ntkgYbZba6lsCPYAAP83cyDV+1aOkTf1RCp/lM0PKvmxYN10RYsK631jrleGdcdkx\noSK//mSQbgcWnmAEZrzHoF1/0gso1HZgIn0YLzVhLSA/iXCX4QT2h3J5z3znluKG\n1nv8NQdxei2DIIhASWfu804CA96cQKTTlaae2fweqXjdN1/v2nqOhngNyz1361mF\nmr4XmaKH/ItTwOe72NI9ZcwS1lVaCvsIkTDCEXdm9rCNPAY10iTunIHFXRh+7KPz\nlHGewCq/8TOohBRn0/NNfh7uRslOSZ/xKbN9tMBtw37Z8d2vvnXq/YWdsm1+JLVw\nn6yYD/yacNJBlwpddla8eaVMjsF6nBnIgQOf9zKSe06nSTqvgwUHosgOECZJZ1Eu\nzbH4yswbt02tKtKEFhx+v+OTge/06V+jGsqTWLsfrOCNLuA8H++z+pUENmpqnnHo\nvaI47gC+TNpkgYGkkBT6B/m/U01BuOBBTzhIlMEZq9qkDWuM2cA5kW5V3FJUcfHn\nw1IdYIg2Wxg7yHcQZemFQg==\n-----END CERTIFICATE-----",
  "-----BEGIN CERTIFICATE-----\nMIICIjCCAaigAwIBAgIRAISp0Cl7DrWK5/8OgN52BgUwCgYIKoZIzj0EAwMwUjEc\nMBoGA1UEAwwTS2V5IEF0dGVzdGF0aW9uIENBMTEQMA4GA1UECwwHQW5kcm9pZDET\nMBEGA1UECgwKR29vZ2xlIExMQzELMAkGA1UEBhMCVVMwHhcNMjUwNzE3MjIzMjE4\nWhcNMzUwNzE1MjIzMjE4WjBSMRwwGgYDVQQDDBNLZXkgQXR0ZXN0YXRpb24gQ0Ex\nMRAwDgYDVQQLDAdBbmRyb2lkMRMwEQYDVQQKDApHb29nbGUgTExDMQswCQYDVQQG\nEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IABCPaI3FO3z5bBQo8cuiEas4HjqCt\nG/mLFfRT0MsIssPBEEU5Cfbt6sH5yOAxqEi5QagpU1yX4HwnGb7OtBYpDTB57uH5\nEczm34A5FNijV3s0/f0UPl7zbJcTx6xwqMIRq6NCMEAwDwYDVR0TAQH/BAUwAwEB\n/zAOBgNVHQ8BAf8EBAMCAQYwHQYDVR0OBBYEFFIyuyz7RkOb3NaBqQ5lZuA0QepA\nMAoGCCqGSM49BAMDA2gAMGUCMETfjPO/HwqReR2CS7p0ZWoD/LHs6hDi422opifH\nEUaYLxwGlT9SLdjkVpz0UUOR5wIxAIoGyxGKRHVTpqpGRFiJtQEOOTp/+s1GcxeY\nuR2zh/80lQyu9vAFCj6E4AXc+osmRg==\n-----END CERTIFICATE-----"
]);

// server/licensing/attestation-do/certificate-policy.mjs
var ATTEST = "1.3.6.1.4.1.11129.2.1.17";
var PROVISION = "1.3.6.1.4.1.11129.2.1.30";
var BC = "2.5.29.19";
var KU = "2.5.29.15";
var SKI = "2.5.29.14";
var AKI = "2.5.29.35";
var AIA = "1.3.6.1.5.5.7.1.1";
var CRL = "2.5.29.31";
var ALGORITHMS = /* @__PURE__ */ new Set(["1.2.840.113549.1.1.11", "1.2.840.113549.1.1.12", "1.2.840.113549.1.1.13", "1.2.840.10045.4.3.2", "1.2.840.10045.4.3.3", "1.2.840.10045.4.3.4"]);
var roots = GOOGLE_ROOTS.map((p) => new X509Certificate(p));
function dn(n) {
  const entries = /* @__PURE__ */ new Map();
  for (const rdn of seq(n)) for (const item of set(rdn)) {
    const [id, value, ...extra] = seq(item);
    requireValue(!extra.length && value && !value.constructed);
    const name = oid(id);
    let str2;
    if (is(value, 12)) str2 = new TextDecoder("utf-8", { fatal: true }).decode(value.v);
    else if (is(value, 19) || is(value, 22)) {
      requireValue(value.v.every((x) => x < 128));
      str2 = value.v.toString("ascii");
    } else throw Error("unsupported_name_encoding");
    const values = entries.get(name) || [];
    values.push(str2);
    entries.set(name, values);
  }
  return entries;
}
function parseCert(raw) {
  const cert = new X509Certificate(raw);
  requireValue(cert.raw.equals(raw), "invalid_certificate");
  const [tbs, sigalg, sig, ...extra] = seq(parseDer(raw));
  requireValue(!extra.length && is(sig, 3) && sig.v[0] === 0);
  const fields = seq(tbs);
  let i = 0;
  if (is(fields[0], 0, 2)) {
    requireValue(integer(explicit(fields[i++], 0)) === 2n);
  }
  const serial = integer(fields[i++]);
  requireValue(serial > 0n, "invalid_serial");
  const alg = fields[i++];
  requireValue(alg.raw.equals(sigalg.raw));
  const parts = seq(alg), algorithm = oid(parts[0]);
  requireValue(ALGORITHMS.has(algorithm));
  if (algorithm.startsWith("1.2.840.113549.")) requireValue(parts.length === 1 || parts.length === 2 && is(parts[1], 5));
  else requireValue(parts.length === 1);
  const issuer = fields[i++], validity = fields[i++], subject = fields[i++], spki = fields[i++];
  requireValue(seq(validity).length === 2 && seq(spki).length === 2);
  const exts = /* @__PURE__ */ new Map();
  if (i < fields.length) {
    requireValue(i === fields.length - 1 && is(fields[i], 3, 2), "unsupported_certificate_fields");
    for (const e of seq(explicit(fields[i], 3))) {
      const v = seq(e);
      requireValue(v.length === 2 || v.length === 3);
      const id = oid(v[0]);
      requireValue(!exts.has(id), "duplicate_extension");
      let critical = false;
      if (v.length === 3) {
        critical = bool(v[1]);
        requireValue(critical);
      }
      const value = oct(v[v.length - 1]);
      requireValue([BC, KU, SKI, AKI, ATTEST, PROVISION, AIA, CRL].includes(id), "unsupported_extension");
      if ([ATTEST, PROVISION, SKI, AKI, AIA, CRL].includes(id)) requireValue(!critical, "unknown_critical_extension");
      exts.set(id, value);
    }
  }
  let ca = false, pathLen = null;
  if (exts.has(BC)) {
    const a = seq(parseDer(exts.get(BC)));
    let ix = 0;
    if (is(a[0], 1)) {
      ca = bool(a[ix++]);
      requireValue(ca);
    }
    if (ix < a.length) {
      pathLen = integer(a[ix++]);
      requireValue(ca && pathLen <= 8n);
    }
    requireValue(ix === a.length);
  }
  let usage = null;
  if (exts.has(KU)) {
    const n = parseDer(exts.get(KU));
    requireValue(is(n, 3) && n.v.length >= 2 && n.v.length <= 3);
    usage = n.v[1];
  }
  for (const id of [AIA, CRL]) if (exts.has(id)) requireValue(seq(parseDer(exts.get(id))).length > 0);
  if (exts.has(SKI)) requireValue(oct(parseDer(exts.get(SKI))).length > 0);
  if (exts.has(AKI)) {
    const a = seq(parseDer(exts.get(AKI)));
    let last = -1;
    for (const n of a) {
      requireValue(n.cls === 2 && n.tag > last && n.tag <= 2);
      last = n.tag;
      if (n.tag === 0) requireValue(!n.constructed && n.v.length > 0);
      else throw Error("unsupported_authority_identifier");
    }
  }
  return { cert, serial: serial.toString(16), issuer: issuer.raw, subject: subject.raw, subjectDN: dn(subject), spki: spki.raw, exts, ca, pathLen, usage };
}
function getDN(c, id) {
  const vals = c.subjectDN.get(id) || [];
  requireValue(vals.length <= 1, "ambiguous_subject");
  return vals[0];
}
function provisioning(chain) {
  const intermediate = chain[chain.length - 2];
  if (getDN(intermediate, "2.5.4.5") !== void 0) return { type: "factory", claim: chain.slice(1, -1).some((c) => [...c.subjectDN.values()].flat().some((s) => s.toLowerCase().includes("strongbox"))) ? 2 : null };
  if (getDN(intermediate, "2.5.4.3") === "Droid CA2" && getDN(intermediate, "2.5.4.10") === "Google LLC") {
    const o = getDN(chain[1], "2.5.4.10");
    return { type: "remote", claim: o === "TEE" ? 1 : o === "StrongBox" ? 2 : 0 };
  }
  return { type: "unknown", claim: null };
}
var sets = /* @__PURE__ */ new Set([1, 4, 5, 6, 203]);
var ints = /* @__PURE__ */ new Set([2, 3, 10, 11, 200, 400, 401, 402, 405, 504, 505, 701, 702, 705, 706, 718, 719]);
var nulls = /* @__PURE__ */ new Set([503, 506, 507, 508, 509, 703]);
var strings = /* @__PURE__ */ new Set([710, 711, 712, 713, 714, 715, 716, 717, 723]);
function parseAuth(node) {
  const out = /* @__PURE__ */ new Map();
  let last = -1;
  for (const n of seq(node)) {
    requireValue(n.cls === 2 && n.tag > last, "invalid_authorization_order");
    last = n.tag;
    const tag = n.tag, v = explicit(n, tag);
    if (sets.has(tag)) {
      const a = set(v);
      requireValue(a.length <= 32);
      for (const x of a) integer(x);
    } else if (ints.has(tag)) integer(v);
    else if (nulls.has(tag)) requireValue(is(v, 5));
    else if (strings.has(tag)) utf8(v);
    else if (tag === 704) parseRoot(v);
    else if (tag === 709) parseApp(v);
    else if (tag === 724) oct(v);
    else throw Error("unsupported_authorization_tag");
    out.set(tag, v);
  }
  return out;
}
function parseRoot(node) {
  const a = seq(node);
  requireValue(a.length === 3 || a.length === 4);
  requireValue(oct(a[0]).length > 0);
  const locked = bool(a[1]), boot = integer(a[2], 10);
  requireValue(boot <= 3n);
  if (a.length === 4) requireValue(oct(a[3]).length > 0);
  return { locked, boot };
}
function parseApp(n) {
  const a = seq(parseDer(oct(n)));
  requireValue(a.length === 2);
  const pkgs = set(a[0]), signers = set(a[1]);
  requireValue(pkgs.length === 1 && signers.length === 1, "application_identity");
  const p = seq(pkgs[0]);
  requireValue(p.length === 2);
  const pkg = utf8(p[0]), version = integer(p[1]), signer = oct(signers[0]);
  requireValue(signer.length === 32);
  return { pkg, version, signer };
}
function validateAttestation(leaf, expected, claim) {
  const a = seq(parseDer(leaf.exts.get(ATTEST)));
  requireValue(a.length === 8);
  integer(a[0]);
  integer(a[2]);
  const att = integer(a[1], 10), key = integer(a[3], 10);
  requireValue((key === 1n || key === 2n) && key === att, "hardware_required");
  requireValue(key === 1n && (claim === null || claim === 1) || key === 2n && claim === 2, "security_level_mismatch");
  const challenge = oct(a[4]);
  oct(a[5]);
  requireValue(expected.challenge ? challenge.equals(expected.challenge) : challenge.length === 32, "challenge_mismatch");
  const soft = parseAuth(a[6]), hardware = parseAuth(a[7]);
  requireValue(integer(hardware.get(702)) === 0n, "key_origin");
  const root = parseRoot(hardware.get(704));
  requireValue(root.locked && root.boot === 0n, "boot_untrusted");
  const app = parseApp(soft.get(709));
  requireValue(app.pkg === expected.pkg && app.version >= (expected.minVersion ?? 1n) && (!expected.fresh || app.version === BigInt(expected.version)) && app.signer.equals(expected.signer), "application_identity");
  const spki = seq(parseDer(leaf.spki)), alg = seq(spki[0]);
  requireValue(alg.length === 2 && oid(alg[0]) === "1.2.840.10045.2.1" && oid(alg[1]) === "1.2.840.10045.3.1.7" && is(spki[1], 3) && spki[1].v.length === 66 && spki[1].v[0] === 0 && spki[1].v[1] === 4, "invalid_device_key");
  requireValue(integer(hardware.get(2)) === 3n && integer(hardware.get(3)) === 256n && integer(hardware.get(10)) === 1n && set(hardware.get(1)).some((x) => integer(x) === 2n) && set(hardware.get(5)).some((x) => integer(x) === 4n), "key_properties");
  return leaf.spki;
}
function verifyCertificateChain(encoded, revoked, expected, now) {
  requireValue(Array.isArray(encoded) && encoded.length >= 3 && encoded.length <= 5 && revoked instanceof Set && Number.isFinite(now), "invalid_chain");
  const chain = encoded.map((s) => parseCert(b64url(s)));
  requireValue(new Set(chain.map((c) => c.cert.raw.toString("base64"))).size === chain.length, "duplicate_certificate");
  const root = chain.at(-1);
  requireValue(roots.some((x) => x.subject === root.cert.subject && x.publicKey.export({ type: "spki", format: "der" }).equals(root.spki)) && root.issuer.equals(root.subject) && root.ca && root.cert.verify(root.cert.publicKey), "untrusted_root");
  const p = provisioning(chain);
  requireValue(chain.length === (p.type === "remote" ? 5 : p.type === "factory" ? 4 : chain.length === 4 ? 4 : 3), "invalid_chain_shape");
  for (let i = 0; i < chain.length; i++) {
    const c = chain[i];
    requireValue(!revoked.has(c.serial), "revoked_certificate");
    requireValue(now >= Date.parse(c.cert.validFrom) && now <= Date.parse(c.cert.validTo), "certificate_time");
    if (i === 0) {
      requireValue(c.exts.has(ATTEST) && !c.ca && c.usage !== null && (c.usage & 128) !== 0, "invalid_leaf");
    } else {
      requireValue(!c.exts.has(ATTEST) && c.ca && c.usage !== null && (c.usage & 4) !== 0, "invalid_ca");
      if (c.pathLen !== null) requireValue(BigInt(i - 1) <= c.pathLen, "path_length");
    }
    if (i < chain.length - 1) {
      const parent = chain[i + 1];
      requireValue(c.issuer.equals(parent.subject) && c.cert.checkIssued(parent.cert) && c.cert.verify(parent.cert.publicKey), "signature_or_issuer");
    }
    if (c.exts.has(PROVISION)) requireValue(i === 1 && p.type === "remote", "unexpected_provisioning_extension");
  }
  return validateAttestation(chain[0], expected, p.claim);
}

// server/licensing/attestation-do/google-apis.mjs
var REVOCATION_URL = "https://android.googleapis.com/attestation/status";
var DECODE_URL = "https://playintegrity.googleapis.com/v1/com.cashtracker.app:decodeIntegrityToken";
var object = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
function require2(value, code) {
  if (!value) throw new Error(code);
}
async function readJson(request, url, options, limit, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await request(url, { ...options, redirect: "error", signal: controller.signal });
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel().catch(() => {
      });
      throw new Error("google_upstream_unavailable");
    }
    const reader = response.body.getReader();
    let size = 0;
    const chunks = [];
    try {
      for (; ; ) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        require2(size <= limit, "google_upstream_too_large");
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => {
      });
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const result = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    require2(object(result), "google_upstream_invalid");
    return result;
  } finally {
    clearTimeout(timer);
  }
}
function parseRevocations(value) {
  require2(object(value) && object(value.entries), "invalid_revocations");
  const out = /* @__PURE__ */ new Set();
  for (const [serial, entry] of Object.entries(value.entries)) {
    require2(/^[a-fA-F0-9]{1,128}$/.test(serial) && object(entry) && typeof entry.status === "string" && entry.status.trim().length > 0, "invalid_revocations");
    out.add(serial.toLowerCase().replace(/^0+(?!$)/, ""));
  }
  return out;
}
function createGoogleApis(env, request = fetch, clock = Date.now) {
  let revocations = null, revokedAt = 0, pendingRevocations = null;
  async function revocationSet() {
    const now = clock();
    if (revocations && now >= revokedAt && now - revokedAt < 3e5) return new Set(revocations);
    if (!pendingRevocations) {
      pendingRevocations = Promise.resolve().then(async () => {
        try {
          const answer = await readJson(request, REVOCATION_URL, { method: "GET" }, 8 * 1024 * 1024, 1e4);
          revocations = parseRevocations(answer);
          revokedAt = now;
          return revocations;
        } catch {
          revocations = null;
          throw new Error("revocation_unavailable");
        }
      }).finally(() => {
        pendingRevocations = null;
      });
    }
    return new Set(await pendingRevocations);
  }
  async function decodeIntegrity(token, pkg = "com.cashtracker.app") {
    require2(["com.cashtracker.app", "com.exmore.app"].includes(pkg), "wrong_application");
    require2(typeof token === "string" && token.trim().length > 0 && token.length <= 32768, "integrity_required");
    const binding = env.PLAY_INTEGRITY_GCP;
    require2(typeof binding?.fetch === "function", "integrity_auth_unavailable");
    try {
      return await readJson(
        (url, options) => binding.fetch(url, options),
        pkg === "com.cashtracker.app" ? DECODE_URL : "https://playintegrity.googleapis.com/v1/com.exmore.app:decodeIntegrityToken",
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ integrityToken: token }) },
        262144,
        15e3
      );
    } catch {
      throw new Error("integrity_decode_unavailable");
    }
  }
  return { revocations: revocationSet, decodeIntegrity };
}

// server/licensing/attestation-do/verify-attestation.mjs
var PACKAGE = "com.cashtracker.app";
var APP_ID = "1:316863421809:android:606949df6ce237754f2ad0";
var SIGNER = Buffer2.from("ac23771d589349972ed73c37fe3793c5c22b57484d5d1dfbf3c18ab963827349", "hex");
var profiles = { cashtracker: { pkg: PACKAGE, id: APP_ID, signer: SIGNER }, exmore: { pkg: "com.exmore.app", id: "1:316863421809:android:65ce4eb0f7ea7bd34f2ad0", signer: Buffer2.from("aecf41e372d7204dacf6ebb93f02414b265c8d97fd5508023287aa2fc6da6ea9", "hex") } };
var hash = (b) => createHash("sha256").update(b).digest();
var obj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
var str = (x, k) => {
  requireValue(obj(x) && typeof x[k] === "string", "invalid_identity");
  return x[k];
};
function number(x) {
  requireValue(typeof x === "string" && /^[0-9]{1,19}$/.test(x) || typeof x === "number", "invalid_number");
  const n = Number(x);
  requireValue(Number.isSafeInteger(n) && n >= 0, "invalid_number");
  return n;
}
function verifyVerdict(answer, expectedHash, version, now, profile = profiles.cashtracker) {
  const t = answer?.tokenPayloadExternal, req = t?.requestDetails, app = t?.appIntegrity, labels = t?.deviceIntegrity?.deviceRecognitionVerdict;
  requireValue(obj(t) && obj(req) && req.requestPackageName === profile.pkg && req.requestHash === expectedHash, "integrity_request_mismatch");
  const ts = number(req.timestampMillis);
  requireValue(ts >= now - 12e4 && ts <= now + 5e3, "integrity_stale");
  requireValue(Array.isArray(labels) && labels.includes("MEETS_DEVICE_INTEGRITY") && !labels.includes("MEETS_VIRTUAL_INTEGRITY"), "device_untrusted");
  requireValue(obj(app) && ["PLAY_RECOGNIZED", "UNRECOGNIZED_VERSION"].includes(app.appRecognitionVerdict), "app_integrity_unevaluated");
  if (app.appRecognitionVerdict === "PLAY_RECOGNIZED") {
    requireValue(app.packageName === profile.pkg && number(app.versionCode) === version, "play_app_mismatch");
    requireValue(Array.isArray(app.certificateSha256Digest) && app.certificateSha256Digest.length === 1 && b64url(app.certificateSha256Digest[0], 128).equals(profile.signer), "play_signer_mismatch");
  }
}
async function verifyFreshProof(spki, signature, message) {
  requireValue(signature instanceof Uint8Array && signature.length === 64, "invalid_key_proof");
  const key = await crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  requireValue(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, signature, message), "invalid_key_proof");
}
function parseRequest(d) {
  requireValue(obj(d) && Object.hasOwn(profiles, d.app) && d.appId === profiles[d.app].id, "wrong_app");
  const profile = profiles[d.app];
  const uid = str(d, "uid"), challenge = str(d, "challenge"), version = number(d.version);
  requireValue(/^[A-Za-z0-9_-]{1,128}$/.test(uid) && version >= 1 && version <= 21e8, "invalid_identity");
  const prefix = "appcore-licensing-v1:" + d.app + ":" + uid + ":" + version + ":";
  requireValue(challenge.startsWith(prefix) && /^[A-Za-z0-9_-]{32}$/.test(challenge.slice(prefix.length)), "invalid_challenge");
  const spki = b64url(str(d, "publicKey"), 2048), deviceId = hash(spki).toString("hex");
  const evidence = d.attestation;
  requireValue(obj(evidence), "attestation_required");
  const token = str(evidence, "integrityToken");
  requireValue(token.trim().length > 0 && token.length <= 32768, "integrity_required");
  const freshSignature = b64url(str(evidence, "freshSignature"), 256);
  requireValue(freshSignature.length === 64, "invalid_key_proof");
  return { profile, challenge, version, spki, deviceId, evidence, token, freshSignature };
}
function makeAttestationHandler(env) {
  const google = createGoogleApis(env);
  const reply = (data, status) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
  return async function verifyRequest(req) {
    if (req.method !== "POST" || req.url !== "https://attestation.internal/verify") return reply({ error: "device_untrusted" }, 403);
    if (env.ATTESTATION_ENABLED !== "true" || typeof env.PLAY_INTEGRITY_GCP?.fetch !== "function") return reply({ error: "verification_unavailable" }, 503);
    let d;
    try {
      if (!(req.headers.get("Content-Type") || "").startsWith("application/json")) throw Error("invalid_content_type");
      const reader = req.body?.getReader();
      requireValue(reader, "invalid_body");
      let len = 0;
      const chunks = [];
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          len += value.byteLength;
          requireValue(len <= 65536, "body_too_large");
          chunks.push(Buffer2.from(value));
        }
      } finally {
        await reader.cancel().catch(() => {
        });
      }
      d = parseRequest(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer2.concat(chunks))));
    } catch {
      return reply({ error: "device_untrusted" }, 403);
    }
    let revoked;
    try {
      revoked = await google.revocations();
    } catch {
      return reply({ error: "verification_unavailable" }, 503);
    }
    const bound = Buffer2.from(d.challenge + ":" + d.deviceId, "utf8");
    try {
      const expected = { pkg: d.profile.pkg, signer: d.profile.signer, version: d.version };
      const persistent = verifyCertificateChain(d.evidence.persistentChain, revoked, { ...expected, fresh: false }, Date.now());
      requireValue(persistent.equals(d.spki), "persistent_key_mismatch");
      const fresh = verifyCertificateChain(d.evidence.freshChain, revoked, { ...expected, fresh: true, challenge: hash(bound) }, Date.now());
      requireValue(!fresh.equals(d.spki), "fresh_key_required");
      await verifyFreshProof(fresh, d.freshSignature, bound);
    } catch {
      return reply({ error: "device_untrusted" }, 403);
    }
    let verdict;
    try {
      verdict = await google.decodeIntegrity(d.token, d.profile.pkg);
    } catch {
      return reply({ error: "verification_unavailable" }, 503);
    }
    try {
      verifyVerdict(verdict, hash(bound).toString("base64url"), d.version, Date.now(), d.profile);
    } catch {
      return reply({ error: "device_untrusted" }, 403);
    }
    return reply({ verified: true, challenge: d.challenge, deviceId: d.deviceId, appId: d.profile.id, version: d.version, hardwareBacked: true, deviceLocked: true, verifiedBoot: true, deviceIntegrity: true }, 200);
  };
}

// server/licensing/attestation-do/worker.mjs
var respond = (body, status) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
var unavailable = () => respond({ error: "verification_unavailable" }, 503);
var rejected = () => respond({ error: "device_untrusted" }, 403);
var READY = "https://attestation.internal/readiness";
var VERIFY = "https://attestation.internal/verify";
var IsolatedAttestation = class extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.handle = makeAttestationHandler(env);
  }
  async fetch(req) {
    if (req.method === "POST" && req.url === READY) {
      try {
        const runtime = [...this.ctx.storage.sql.exec("SELECT 1 AS available")][0].available === 1;
        return respond({ runtime, configured: typeof this.env.PLAY_INTEGRITY_GCP?.fetch === "function", enabled: this.env.ATTESTATION_ENABLED === "true" }, 200);
      } catch {
        return unavailable();
      }
    }
    return this.handle(req);
  }
};
var worker_default = { async fetch(req, env) {
  if (req.method !== "POST" || ![VERIFY, READY].includes(req.url)) return rejected();
  if (!env.VERIFIER || req.url === VERIFY && env.ATTESTATION_ENABLED !== "true") return unavailable();
  try {
    const bucket = crypto.getRandomValues(new Uint8Array(1))[0] % 4;
    return await env.VERIFIER.get(env.VERIFIER.idFromName("appcore-verifier-" + bucket)).fetch(req);
  } catch {
    return unavailable();
  }
} };
export {
  IsolatedAttestation,
  worker_default as default
};
