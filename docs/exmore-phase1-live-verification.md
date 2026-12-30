# ExMore phase-one live verification — 2026-12-30
Source checkpoint: AppCore 8332c4ec9259258bda6dce44e6b4b72178e61f67; ExMore c940bc75d175d291ba6a439176614749b04a5445. No production APK release or phase-two changes.

## Observed in authenticated consoles
- Firebase project appcore-2026, Spark plan. ExMore com.exmore.app registration, Firebase app ID, and the original release SHA-1 / SHA-256 match the checked-in Android configuration and pinned signer. Google sign-in provider is enabled.
- ExMore App Check is registered with Play Integrity and includes the original release SHA-256, uses a one-hour token TTL and Device integrity minimum, and does not require the Play Store recognition or account licensing labels. No project-wide App Check enforcement changes were made.
- Existing Cloudflare appcore-licensing Worker has the current encrypted signing key, code vault, SQLite Durable Object, rate limiter and internal attestation service bindings. The attestation Worker has ATTESTATION_ENABLED=true and a managed Google Cloud federated credential PLAY_INTEGRITY_GCP for the existing dedicated service account with the Play Integrity OAuth scope. No credentials were copied or rotated. The live Worker lacks ExMore-specific flags; phase-one Worker source has them default-off. Neither Worker was redeployed.
- Google Cloud API overview was denied HTTP 403 in the browser; an actual ExMore Play Integrity verdict has not yet been obtained. Firebase registration is not proof of a successful backend token decode.

## Actual change
Published only the exmorePostUpdateNotices match block already present in the phase-one source to the existing Firestore ruleset. The new full rule text was read back and verified identical to the intended live rule text. Removing the added block reproduces the earlier ruleset exactly. No document, release, policy, or other application rule was changed.

Read-only live REST probes after publishing:
- exmorePostUpdateNotices/101: HTTP 404 NOT_FOUND (valid exact-build public lookup, no notice exists).
- exmorePostUpdateNotices/invalid-test: HTTP 403 PERMISSION_DENIED.
- cashtrackerPostUpdateNotices/999999999: HTTP 404 NOT_FOUND (existing lookup behavior unchanged).
- Before publishing, ExMore build 101 lookup was HTTP 403.

## QA build
ExMore artifact-only workflow on development branch commit ba077e0025df7c34629c8e3a1d434d436f31e68f, Actions run 52747574052. Original keystore fingerprint check succeeded, then Kotlin compilation failed on three nullable Google email references. Fixed them with fail-closed nonempty email checks (ExMore d8a68160c6f338a882634b680cd6d9eb5c09ea28 and a4eb492850e0d187a70ca6e825acc7174ef0c667). Retest build commit 344f796a43c4f85ed9ea3d4da95e1a4c23f83df2, run 52748516962. No release-write or AppCore deployment step. See the second run for its final result.

## Local acceptance
- 64 Node tests passed; 5 browser-DOM dashboard tests passed after installing the missing local jsdom dependency.
- Real Cloudflare workerd SQLite runtime: 70 checks per application (140 total), including signed leases, renew/revoke, automatic trial with app-specific minimum build (101 for ExMore), status proof, ownership, wrong-scope record rejection, and both independent objects' persistence after restart. Test users and upstream attestation responses are synthetic; no live license issued.
- Both Worker entrypoints were bundled using esbuild, externalizing Cloudflare/Node runtime modules, then syntax checked; no live deployment.

- Firestore Emulator v1.19.8: both exact-build publication suites passed (2/2), including guest read, non-owner write denial, owner atomic publication, mismatched app/build rejection, collection listing denial, and post-publication mutation denial. No live records created. Test commit 44afba03109cccc5a42194bef3c71d25b53f02cb.

## Remaining gates
Test the compiled original-key APK and genuine Google integrity verdict on a supported physical Android device; build and validate the updated Worker and dashboard before owner-only acceptance; leave production license activation off until approved. Preserve existing CashTracker service and credentials.

## Follow-up: Android regression and inactive Worker staging
The second Android run (52748516962) ran 656 tests, with 636 passing and 20 failing.
The downloaded JUnit report showed 19 feature-test failures because the new production
license gate denied unlicensed legacy UI/widget fixtures; the remaining challenge
assertion used the old CashTracker app identifier. ExMore commit
d5bb0a8c26cc29a32560b00afaa11b38261c5aa0 models authorized fixture sessions in the unit
test source set only, using a freshly signed synthetic lease checked by the real parser,
signature verifier, and license policy. The production source and original assertions are
preserved. Two new tests exercise the unshadowed unlicensed boundary and data preservation.
The full artifact-only original-key workflow is run 52774627219; see its final results.
No actual device attestation or Firebase login is simulated as live evidence.

The two production Worker entrypoints rebuilt from 7ab319b270be1f7306796935c8fad7f1f0e758db
with identical SHA-256 as previously recorded. The licensing bundle is
d6d57dd69a6cfca4e682e95681065f49f941525758349f00eef8b48f0b22b082; verifier bundle
6f1b452dcd5ba53b38289fc03b1c391bf7aa116c756f5c88cdd815f92b804b57.
56 local licensing and verifier tests passed again. Cloudflare dashboard confirms Preview
branch builds are disabled, active verifier is 56550ada; production branch remains
feat/appcore-licensing. No configuration changed.

Added scripts/stage-exmore-licensing-worker.py and its eight passing mock-management-API
tests. The script can inspect or upload an INACTIVE candidate only with an existing scoped
credential; it verifies existing binding names/types, the known prior bundle hash, exact
candidate hash, original settings, and single active deployment. The only allowed write
is the existing Worker's versions/latest?deploy=false; there is no traffic deployment code.
Default inspection stopped before any network call: existing scoped Cloudflare API
credential unavailable in this execution environment. An inactive version MUST NOT be
activated while verifier compatibility and physical-device acceptance remain outstanding.
No new API token or Google credential was created, no Preview build setting was modified,
and no Cloudflare or Hosting deployment was performed.

Repeat real local workerd runtime checks from the exact AppCore checkpoint: 70/70 CashTracker, 70/70 ExMore, both persisted/isolated after restart; verifier 12/12. A read-only request to each live status path returned HTTP 403 with Cloudflare error 1010 from the execution environment; no live status or activation result was obtained and no bypass attempted.
