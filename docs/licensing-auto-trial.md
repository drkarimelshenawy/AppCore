# Automatic free trial (CashTracker 1.1.0 candidate)
This is a source-only integration candidate, not a production deployment. Default off;
existing version 1.0.11 (build 12) and manual activation/renewal/status paths remain
unchanged. The next Android build explicitly sends `autoTrial:true` with a
normal attested `activate` request, no code, build >=13. The existing email
entitlement takes precedence. Signed claim `autoTrial:true` is present only
on automatic trial tier leases and is presentation metadata, never an access bypass.
An already granted trial is retrieved by its original UID/email/device key and
doesn't restart entitlement dates. Normal code activation and paid upgrades remain
available independently. No financial or customer data is accessed.

- Owner-only `trial-policy-read` and `trial-policy` use existing authentication.
  Duration 1 minute–365 days, default 7 days, one verified Google account and
  attested device key. Existing offline rules apply: at most 72 hours and never
  past the entitlement expiry.
- `stopMode:new-only` blocks new claims, existing trials retain their original
  deadline; `stopMode:all` requires explicit confirmation and advances a
  monotonic generation cutoff atomically. It blocks renewals and status returns
  confirmed revoked without scanning/rewriting unrelated license records.
  Current signed offline leases stop when a verified status arrives or at
  their bounded expiry if offline. Re-enabling does not revive old trials.
  Full upgraded licenses and manually issued trial/full licenses are excluded.
- An immutable journal of hashed UID, normalized email and verified public-key
  digest prevents repeat trials, survives deletion and concurrent requests.
  No raw email or UID is stored in the journal. It does not identify physical
  hardware after a complete key reset/reinstall with a different Google
  account; do not claim hardware-level abuse protection beyond verified keys.
- An automatically issued trial cannot replace its device or account while
  still trial-tier. An upgraded full entitlement may use normal owner actions.
- No production migration, no new secrets, no new Firestore permissions, no
  switching on the option by default. The current production SQLite Durable
  Object supports the additional immutable record category. The legacy
  Firestore adapter deliberately cannot issue trial records; it is not the
  deployed licensing ingress.
