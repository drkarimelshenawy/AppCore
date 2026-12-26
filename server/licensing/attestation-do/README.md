# Private SQLite Durable Object verifier — isolated acceptance checkpoint

Base: e4a9ca29f036cfafb15c762588b99392794c0efb.
Do not deploy to users or enable licensing until the live acceptance gates
below pass. The existing Java verifier and Cloud Run bridge are retained as
reference/fallback source, not deployed or deleted.

## Implementation

- Private service binding contract remains POST https://attestation.internal/verify.
  Gateway routes only to four fixed SQLite DO shards. No workers.dev or preview
  URL, no configured routes. ATTESTATION_ENABLED defaults false.
- Google official v0.4 roots, pinned subject and public key (old root has
  equivalent reissued certificates). Cert path chain/name/signature checks,
  revocation for every serial, CA and key usages, path length, provisioning
  method, TEE/StrongBox matches the signed certificate, no extended chain,
  locked verified boot, generated key, exact signer/package/version,
  P-256 key properties, strict DER and bounded inputs.
- Persistent SPKI and fresh independent key, fresh challenge SHA-256 bound
  to persistent key, P1363 proof, Google OAuth scoped playintegrity, fixed
  decode endpoint, request hash/package, timestamp and device recognition;
  unrecognized sideload allowed only after cryptographic identity checks.
- Google status list cached only while fresh; fetch errors after expiry deny.
  No embedded credential, test acceptance path, arbitrary issuer, or redirect.
- This is a conservative independent port, not an execution of the Java
  library itself. It denies unsupported certificate extensions, noncanonical
  DER, ambiguous names and expired certificates (including factory/leaf
  validity that Google's Java library may allow). This avoids silently
  ignoring unsupported constraints but can reject otherwise valid legacy
  devices. Complete compatibility/equivalence is not claimed. Keep official
  Java source for further differential tests. No production switch before
  independent security review and real APK evidence.

## Isolated tests, Dec 26 2026

- Node 41/41 tests total (15 previous licensing, 5 Google transport,
  20 verifier and 1 full local lifecycle/status).
- Original Java self-test 20/20; official v0.4 differential oracle 12/12.
- Two old/new Google TEE chains and two old/new StrongBox chains accepted at
  historical test dates; invalid, revoked, expired and untrusted chains
  rejected. Fixtures are separate under test/ only (Google Apache 2.0).
- Actual local workerd SQLite DO: 12/12 checks, SELECT 1 succeeded, production
  disabled returned 503. Wrangler local hit uv_interface_addresses, so
  workerd served directly on loopback and returned the test report.
- Firebase Firestore emulator demo project 3/3 suites (actual REST and rules,
  lifecycle and status with test-only identity/attestation); no live writes.
- Wrangler deploy --dry-run only: production bundle contained no test
  fixture data; no remote deployment.

Fixture source: supplied AppCore-Free-DO-Verified-Handoff (Google public
historical fixtures 0–3); additional fixtures from
android/keyattestation v0.4 testdata/caiman/sdk36/SB_EC_RKP.pem,
tegu/sdk36/SB_EC_2026_ROOT.pem, akita/sdk34/TEE_EC_NONE.pem,
walleye/sdk27/TEE_EC_NONE.pem. License in test/fixtures/LICENSE.txt.

## Keyless deployment path and remaining live gates

The owner configured a dedicated Play Integrity service account and Workload
Identity Federation using the managed Cloudflare GCP binding; no downloaded
service-account key, Cloud Run service or billing is required for this path.
The existing private staging Worker deployed successfully with this binding.
Trust the exact existing Worker ID subject and `/federated` issuer, not its
name or any account-wide principal. Preserve the already-deployed SQLite
class `IsolatedAttestation` and migration v1. Configure `PLAY_INTEGRITY_GCP`
with explicit playintegrity OAuth scope and dedicated service account. Never
delete/recreate the trusted Worker; no public routes or preview URLs.

A gated live probe verified revocation retrieval and Google credential
exchange (before IAM grant the binding returned impersonation denied, after
the exact service-account grant it reached Google). The intentionally
synthetic integrity token received 403 PERMISSION_DENIED; this is not proof
that a real device token can be decoded or that the credential has all
application-level permissions. The public test controller was removed and
the private verifier remains disabled. Do not widen IAM or weaken policy
based on a synthetic response.

The keyless source uses only the managed binding for Google decode, strictly
bounds responses, refuses old static credentials and preserves all original
certificate/verdict checks. Readiness is private and only reports booleans
for SQLite runtime, binding and enablement; it does not request a Google
verdict. No test acceptance path or secret in the bundle. A real signed
CashTracker APK/device, fresh genuine token and actual Firebase gateway,
matching signing pair, license lifecycle and offline behavior remain release
gates. Do not enable production until all pass.

Run from repository root:
    node --test server/licensing/*.test.mjs server/licensing/attestation-do/google-apis.test.mjs server/licensing/attestation-do/test/verification.test.mjs
    java --class-path 'path/to/java-dependencies/*' server/licensing/attestation-do/test/OfficialParity.java server/licensing/attestation-do/test/fixtures
    # local workerd smoke test with installed official workerd + esbuild
    bash server/licensing/attestation-do/test/run-workerd-local.sh
