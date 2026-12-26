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

## Remaining live gates

Google Cloud service accounts page returned HTTP 403; Firebase confirms
current principal is Owner and plan Spark. Firebase's embedded official
Cloud Shell also shows Site Unavailable. Do not use Firebase Admin SDK keys
or broad project roles as a substitute. Owner must enable/verify Play
Integrity API on appcore-2026 (316863421809), provision a dedicated service
account in the linked project with the minimum permissions for decode
only, and authorize secure credential configuration. Workload identity
federation preferred if available; the current JWT transport supports a
dedicated key stored only as Worker Secrets with explicit owner approval.
No billing, no credential material in Git or logs. Verify real authenticated
Google decode, live revocation status, dedicated Firebase gateway identity,
signing key and owner UID on an isolated service. Use a real current,
signed CashTracker APK/device to prove attestation. Do not edit CashTracker
in this backend phase. Then issue/activate/renew/revoke and verify rejection
with real device evidence; only after acceptance enable a user-facing service.

Run from repository root:
    node --test server/licensing/*.test.mjs server/licensing/attestation-do/google-apis.test.mjs server/licensing/attestation-do/test/verification.test.mjs
    java --class-path 'path/to/java-dependencies/*' server/licensing/attestation-do/test/OfficialParity.java server/licensing/attestation-do/test/fixtures
    # local workerd smoke test with installed official workerd + esbuild
    bash server/licensing/attestation-do/test/run-workerd-local.sh
