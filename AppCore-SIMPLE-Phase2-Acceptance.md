# Phase 2 acceptance — 30 November 2026

Base examined: `9bb87504bc0cc3009645f2fabef1fae8a777a53b`. This is a partial engineering change, not final central operational acceptance.

| Original axis | Evidence / remaining work |
|---|---|
| 01 Task | development branch only |
| 02 Scope | AppCore only; app repositories untouched |
| 03 Preservation | no production engines or guardian changes |
| 04 UX levels | daily UI and existing advanced panels |
| 05 Navigation | six daily sections plus Advanced |
| 06 Dashboard | existing saved health; release/user summary incomplete |
| 07 Applications | unified project cards; capability discovery remains static |
| 08 Notifications | single-target/test queues; repeat button locked once queue exists; durable server reconciliation still incomplete |
| 09 Releases | SDK-tool APK inspection and allowlisted GitHub release discovery implemented as isolated tools; upload/import UI and trusted signer provisioning remain |
| 10 Policies | tested pure evaluator; UI preview; no durable policy publication or production enforcement |
| 11 Update engine | contract only; clients and telemetry pending |
| 12 Web updates | evaluator protects unsaved work; deployment/version-marker verification pending |
| 13 Devices | directory adapters, source-scoped dedup; local owner aliases for reliable IDs; no server owner-device binding |
| 14 Remote | existing revisioned maintenance and boolean flags; other v2 fields not published |
| 15 Monitoring | existing data paths preserved; summary unification incomplete |
| 16 Guardian | existing guardian/schedule unchanged |
| 17 Content | current advanced tools preserved; simple publication workflow incomplete |
| 18 Setup | current record creation only; guided verification incomplete |
| 19 Advanced | existing panels accessible |
| 20 Automation | existing bridge; full concurrency and uncertain dispatch reconciliation incomplete |
| 21 Errors | basic friendly errors; comprehensive bilingual catalog incomplete |
| 22 Responsive | prior Chromium fixture passed desktop/mobile; full English interface incomplete |
| 23 Standard | additive draft v2; no migration breaking v1 |
| 24 Security | no keys, production changes or broader IAM grants |
| 25 Consumption | targeted tests only |
| 26 Acceptance | not all acceptance criteria passed |
| 27 Delivery | same branch and PR; preview blocked by identity condition |
| 28 Owner independence | not yet achieved across release publication and all management tasks |

## Preview blocker

Observed Google STS response: `unauthorized_client`, `The given credential is rejected by the attribute condition.` The current provider condition itself has not been read; its exact expression must not be guessed. Owner action: in Google Cloud IAM → Workload Identity Federation → pool `appcore-github` → provider `github` (project number `316863421809`), inspect the attribute condition and permit only `drkarimelshenawy/AppCore` with `refs/heads/feat/appcore-simple`, preserving all existing restrictions. Confirm the service-account binding also includes that exact permitted subject. Do not replace the condition with a wildcard. A project administrator must review this narrow grant before retrying preview. No long-lived key is needed.

## Client work

Negotiate v2 capabilities; implement required/expiry policy gating for online services only; Android download/signature verification and installation consent; safe Web activation/version marker; delivery/open receipts; registration stable IDs and scoped authentication. No app source was edited here.
