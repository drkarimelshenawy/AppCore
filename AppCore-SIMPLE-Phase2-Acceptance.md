# AppCore SIMPLE acceptance matrix

Phase 3 continues PR #2 from `8c38e86d1a56e3e36eaabf9c0b3355d7ce89cf26`. “Emulator verified” means the real dashboard or application adapter wrote and read data under the branch's Firestore rules in `demo-appcore`. It does not assert a rollout or a live delivery.

| Original axis | Implementation and evidence |
|---|---|
| 01 Task | Release and notification controls use persistent services in the development branch. |
| 02 Scope | AppCore repository only. |
| 03 Preservation | Legacy release, config, device and Guardian contracts remain available. |
| 04 UX levels | Daily controls and existing Advanced tools. |
| 05 Navigation | Six daily destinations and an Advanced entry. |
| 06 Dashboard | Published release and latest active-user sample per platform on demand. Empty samples have no inferred totals. |
| 07 Applications | Unified app pages. Capabilities are constrained by known integration and enabled modules. Advisory client capability declarations and bounded discovery UI added; independently verified client capability evidence and client adoption remain outstanding. |
| 08 Notifications | Durable setup and receipt, supported test topics and selected installations only. Emulator verifies the same job survives an uncertain dispatch and reload. A live authorized device send was not performed. |
| 09 Releases | AppCore discovers GitHub APKs and matches a selected file to verified APK metadata. Actual Sona3 6.2.6 signature and package checked. Chromium and Firestore verify selection, draft, Pilot publication and reload. The dynamic verifier now prepares an attestation for future assets signed by a trusted identity; real runner deployment and other app signer provisioning are pending. Local upload stages a private draft in AppCore and invokes trusted verification before making the distribution artifact available; cloud deployment and scoped release credentials are still required. |
| 10 Policies | Revisioned draft/publish/stop in Firestore, optional, required, deadline, scheduled and Web silent modes. Emulator verifies store, conflict rejection and distribution stop. App enforcement requires v2. |
| 11 Update engine | Web SDK v2 reader evaluates policy, device version and capability. Android client implementation and update telemetry are pending. |
| 12 Web updates | Fixed deployed origin and strict JSON marker verified before both save and publish. Current Sona3/AlTabloh hosts returned HTML. Web policy activated in fixture only. |
| 13 Devices | Read-only unified registry with source identity and persistent owner aliases. Legacy registrations remain readable. Cross-client consent and self-registration vary by app. |
| 14 Remote | Existing visual maintenance and boolean flags with revision checks. The v1 response has not changed. |
| 15 Monitoring | Latest users by platform, published release and saved health panels. Device totals and cross-platform user counts unavailable. |
| 16 Guardian | Current service and schedule retained. |
| 17 Content | Existing bulletin/catalog workflows surfaced in Settings. Production capability remains limited to existing integrations; Sona3 bulletin is Pilot. |
| 18 Setup | Application registration and an explicit connection check in My applications. New app provider configuration remains in Advanced. |
| 19 Advanced | Existing screens retained. |
| 20 Automation | Firestore transaction creates job and receipt, single active notification lock, idempotent claim, durable cancel/resume and conservative unknown handling. The Simple monitoring page now uses durable receipts and a maintenance transaction lock for health, analytics, diagnostics and cycle; it still calls the existing bridge. Cross-category orchestration, direct publication operations and live runner validation remain pending. |
| 21 Errors | Friendly treatment for pending requests, conflicts and auth/connectivity issues. Advanced errors retain technical detail. |
| 22 Responsive | Chromium at 360×800 and 1440×900. English navigation and release controls present; some daily status and Advanced text still use Arabic. |
| 23 Standard | v2 release schema and SDK reader are additive to v1. |
| 24 Security | Owner writes, public exact reads of published production v2 documents only, bound artifacts and monotonic revisions. No production deployment or IAM change. |
| 25 Consumption | Focused emulator and Chromium run. |
| 26 Acceptance | Release and notification UI-to-emulator acceptance verified. Live providers, authorized device receipt and host markers are outstanding. |
| 27 Delivery | PR #2 and same branch, local review available. Hosted Preview blocked by cloud identity. |
| 28 Owner independence | Verified Pilot release path is usable without manual release commands in UI. Untested live providers, newly signed builds and client capabilities constrain full independence. |

## Preview access

The previous Firebase deployment failed at token exchange with `unauthorized_client` and “The given credential is rejected by the attribute condition.” We could not read the provider's effective condition. The isolated acceptance workflow runs emulator/Chromium tests. A separate hosted preview workflow is prepared for an explicitly authorized run using an isolated preview project and identity.

For a hosted preview, the owner action is to open [Workload Identity Federation](https://console.cloud.google.com/iam-admin/workload-identity-pools?project=appcore-2026), expand pool `appcore-github` and read the attribute condition and mapping on provider `github`. Supply those expressions for a precise change review. Use a preview-only deployment identity/project with the exact AppCore repository ID `1470407024`, ref `refs/heads/feat/appcore-simple` and preview workflow. Do not widen the existing production deployment grant.

See [handover](AppCore-SIMPLE-Handover.md) for the isolated visual review and [integration standard](AppCore-Universal-Integration-Standard-v2.md) for client changes.
