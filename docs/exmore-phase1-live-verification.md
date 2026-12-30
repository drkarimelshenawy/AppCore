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
