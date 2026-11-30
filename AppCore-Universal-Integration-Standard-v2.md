# AppCore Universal Integration Standard v2

Keep using v1 for public config, legacy releases, registrations and notifications until each app explicitly adopts v2. The v2 release path is Firestore `simpleReleases/{projectId}_{platform}_production`. An exact public get reads a published production record. Listing, Pilot and drafts are owner-only. Clients use the `exmore`, `altabloh` or `sona3` project identity. Platforms currently supported here are Android for ExMore and Android/Web for AlTabloh and Sona3.

A published release contains `schemaVersion: 2`, `projectId`, `platform`, `channel`, `revision`, `state: "published"`, `versionCode`, `versionName`, `url`, `size`, `sha256`, `signerSha256`, `notes`, `updatedAt`, and the following policy fields.

| Field | Meaning |
|---|---|
| `mode` | `optional`, `required`, `deadline`, `scheduled`, or Web-only `silent`. |
| `availableAt` | Unix milliseconds. Zero means immediately available. A scheduled policy requires a date. |
| `mandatoryAt` | Unix milliseconds. For `deadline`, it must follow availability. Set optional mode, zero minimum and clear the deadline to remove enforcement. |
| `minimumVersion` | Integer code. Zero disables the minimum. A supported client below an active minimum can gate online services only. |
| `stopped` | True suppresses the release, independent of other fields. |

A client accepts only a record for its exact project, platform and channel. It offers an update only to an older build. Unknown/unavailable policy and connectivity failures must preserve local access. `sdk/web/release-policy-v2.mjs` evaluates safe activation using client capability flags `required-update-v2`, `safe-web-activation-v2` and the live unsaved-work guard. A capability is declared by the client only after implementing the behavior. No v2 release may gate existing local data, export or restore.

Android verifies the APK package, digest and approved signing identity before opening the platform installer. Web compares a fixed HTTPS `/version.json` marker with the published target and uses “تحديث سريع للتطبيق” for the safe activation. See [update engine](AppCore-Smart-Update-Engine-v2.md) for marker and client details.

The owner notification receipt is durable and private. It separates queue state, dispatch, FCM acceptance and uncertain execution. FCM acceptance does not supply a delivery/open receipt. Applications must add their own scoped delivery/open acknowledgements before AppCore can report them.

## Capability declarations
The optional advisory `simpleCapabilityReports/{projectId}_{platform}/items/{anonymousUid}` document contains schemaVersion=2, projectId, platform, versionCode, capabilities (allowlisted), and server timestamp reportedAt. Use a linked, consented installation already recorded by a supported legacy registration path. SDK helper: `sdk/web/capabilities-v2.mjs`. Android must implement the same document shape. A report is not a verified binary, entitlement, or authorization. The console displays a bounded sample separately from verified legacy capabilities. Reports are private to the owner and rate-limited per installation. Do not announce capabilities that are not implemented. No new permissions or bulk notifications become enabled from client declarations.

### Central APK distribution
V2 Android clients may accept an independently verified artifact at the exact content-addressed URL `https://github.com/drkarimelshenawy/AppCore/releases/download/appcore-{projectId}-{sha256}/signed.apk`, as well as the project's approved GitHub release origin. The project, digest, package, signer and version checks remain mandatory. Central URLs are not published to v1 clients. Owner upload stages a private draft; explicit confirmation authorizes making the asset public only after independent SDK verification. Release policy publication is a separate action.

### Update presentation
Optional bounded fields on v2 release records: titleAr/titleEn (100 chars each), messageAr/messageEn (500 each), notesEn (2000). Existing notes is Arabic/default release notes. Older records remain valid. Clients use localized defaults when empty and render all values as text, never executable markup. The Web SDK returns title/message/localized notes and the raw presentation fields.

### General notifications V2
General broadcast and exact-version targeting use derived opt-in FCM topics: appcore_v2_{projectId}_{platform}_all and appcore_v2_{projectId}_{platform}_v{versionCode}. Android/Web clients must support consent, unsubscribe and version membership changes; Web requires a trusted subscription service, not a fabricated client topic API. A trusted server-only capability record simpleTrustedCapabilities/{projectId}_{platform} must independently verify broadcastV2 and versionTargetingV2 before a broadcast can be queued. All-platform requests require every selected platform verified. No private payloads, arbitrary topic names, estimated audience counts or delivery claims. No actual capability grants or live broadcasts were performed in this branch. Scheduling and older-version range targeting remain distinct future work.
