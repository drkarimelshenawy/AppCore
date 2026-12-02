# Operational polish — staged only
- Existing operation receipts emitted after gateway verification; owner session display in the current Logs page. Manual refresh of nonterminal operations, no polling or new backend. Does not reconstruct operations from before the session.
- Current published release and up to 10 distinct previously observed published releases per target in the owner session. No historical distribution archive exists in central-release.mjs; GitHub assets and APK check history remain separate. No rollback bypass.
- Version breakdown groups the existing sample by platform and build; no cross-registry totals.
- Announcements: active state, last modification and scoped edit/stop actions; existing preview, revision, scope and permission gates retained.
- In-flight read coalescing only, no persistent Firebase data cache or bypass of fresh mutation checks. Account list reads remain fresh after mutations. Registered-device tool now waits until selected; existing on-demand notification tool loading retained.
- Native scoped confirmations for main release, group/version notification and announcement operations. Existing gates unchanged.
- Last app and per-app tab saved locally; explicit URLs and existing theme preference retained.
- No Firestore rules, backend contracts, scheduling, APKs or production deployment changed. Account registry activation remains a separate secure cutover. Browser and CI verification must precede publication.
