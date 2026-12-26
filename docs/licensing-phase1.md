# AppCore Licensing — Phase 1 (development only)

Base: feat/appcore-command-center / 0b7096a3b15c17269aca060186e0fd0f7c0c0e8e.
CashTracker pilot reference: feat/permanent-deletion / 3f551654d5bf5d6a0ac03f2ebd2955cde832c513.
No production deployment or app update is part of Phase 1.

## Implemented
- Separate Worker (server/licensing/worker.mjs) with strict admin Google identity verification, CashTracker App Check app-ID verification, code/Gmail issuance, first-use UID/device key binding, duration and separate activation deadline, issue/activation start, bounded offline lease, ES256 signatures, replay-resistant challenges, minimum version, suspend/resume/revoke/extend/upgrade, admin resets, templates by identifier, immutable successful-operation audit records.
- Firestore compare-and-swap atomic transaction adapter and dedicated custom Firebase Auth claim licensingGateway=true. No client/owner direct writes; no existing account gateway privilege.
- Device reset retires old device key immediately for renewals and reserves its slot until the last issued lease expires. Gmail reset requires an explicit new email and waits for all previous leases while retaining existing device bindings. Admin authorization is required for all resets, even replaceable profiles.
- Only CashTracker is allowlisted for first pilot. No commands touch user files. 
- Dashboard navigation and administrative form; endpoint intentionally disabled until service is provisioned. No fake issuances. Code returned once, only its high-entropy SHA-256 index stored.
- Local test command: node --test server/licensing/model.test.mjs.

## Contract and prerequisites
The separate Worker is not deploy-ready. LICENSING_ENABLED=false and dashboard LICENSE_API=null. Configure security with explicit deployment approval:
1. Provision a dedicated Firebase custom-token identity with licensingGateway=true; exchange for a secret refresh token. Do not use the existing registered-accounts gateway or an IAM admin key. Deploy and emulator-test the appended Firestore rules while preserving existing rules. Check whether Firestore App Check enforcement requires a separate approved backend attestation path for admin requests; do not relax existing protections by default.
2. Set LICENSING_FIREBASE_API_KEY, LICENSING_GATEWAY_REFRESH_TOKEN, LICENSING_OWNER_UID, LICENSING_SIGNING_KID, and LICENSING_SIGNING_PKCS8 (P-256 PKCS#8 base64url); keep private keys out of GitHub. Rotate with overlapping public key IDs/lease windows. Plan encrypted recovery and challenge TTL cleanup.
3. Implement and independently test ATTESTATION_VERIFIER Cloudflare service binding. It must verify Google Android hardware attestation certificate chain, current roots/revocations, exact package + approved signer digest + version, locked boot/verified state, TEE/StrongBox, a server challenge bound to the persistent public key, genuine Play Integrity device verdict and proof that the requesting app controls that key. For renewals, require fresh integrity evidence linked to the same persistent key, not an old certificate alone. Return {verified:true,challenge,deviceId,appId,version,hardwareBacked:true,deviceLocked:true,verifiedBoot:true,deviceIntegrity:true}. The Worker independently checks deviceId=SHA256(SPKI DER), challenge and raw P-256 IEEE-P1363 signature. No client-provided attestation Boolean is trusted. Missing verifier always returns 503.
4. Review distributed rate limits (authenticated challenge abuse, issuance, requests), durable rejected-event security log, paginated activation/audit history and template listing. Configure TTL of used/expired challenge documents. Real Firebase CAS/concurrency and rules testing required. The current test uses an in-memory transaction substitute, not production Firebase.
5. Set policy minimumVersion before enabling. Confirm endpoint ownership; dashboard only allows the proposed appcore-licensing.dr-karimelshenawy.workers.dev endpoint. 
6. Android SDK still required: secure persistent Keystore key, fresh attestation, challenge signatures, verified Google UID binding, pinned lease public keys, strict ES256 raw-to-DER signature conversion, server-anchored elapsedRealtime and boot count, noBackupFilesDir, offline fail-closed, distributed maintenance gates and in-flight safe business transaction completion. Do not release an APK until tested end-to-end. No SDK changes in this phase.
7. Disable outdated online service paths only after protected client rollout. Old offline APKs cannot be retroactively disabled. APK private repository migration and protected download URLs are later work.

## API
POST /v1/admin/apps/cashtracker/{issue,read,policy,suspend,resume,revoke,extend,upgrade,reset-device,reset-gmail,template-save,template-read}.
POST /v1/apps/cashtracker/{challenge,activate,renew}. Authorization: verified Firebase Google ID token; client routes additionally require X-Firebase-AppCheck. Challenge takes version; activation/renew submits challengeId, publicKey (base64url SPKI), signature (base64url P1363), attestation object, and code (activation) or licenseId (renew). Gmail activation uses no code. Code redeem deadline applies to code activation; renew uses licenseId, identity and device approval. All persisted times in ms; lease expiry bounded by total license expiry and offline limit. Never trust local wall clock.
