# Sona3 and AppCore integration evidence

AppCore baseline 8131dd2. Sona3 baseline 73cd12be. Reuses the Sona3 identity and prior pilot configuration tests. The integration branch runs verification only and does not deploy shared Firestore rules. Hosting, Supabase schema and live Worker remain subject to the activation gates below.

| Area | Evidence and remaining requirements |
|---|---|
| Identity and dashboard | Implemented. Owner can create exactly one pilot app record at apps/sona3 with Web and Android. The registration button ignores existing records. No live registration receipt. |
| Device registry | Implemented owner-only manual test devices for both platforms under existing registry and schema. No proven device-issued credential flow, FCM or automatic registration. |
| Public Config | Platform isolation tested with existing v1 fixture. Pilot publishes using owner transaction, with audit entry. AppCore production rules do not publish Sona3 settings. Live endpoints require deployment and real test records. |
| Sona3 client | Shared Web/Android startup and reconnect config refresh. Expected target, TTL, monotonic revision, conflicting revision rejection, cached fallback. Supported advisory flag service_notice and non-blocking maintenance notice. Pilot read is separate and never applied on boot. No enforced maintenance, mandatory update or permission remapping. |
| Notifications and content | Pending. Existing AppCore services are project-specific and require provider registration, owning Firebase installation and test device/subscription. No message delivered. |
| Analytics, errors, performance | Pending. No Sona3 provider credentials or ingestion contract verified. No user, case or medical fields sent. |
| Releases and updates | Pending. The public release contract lacks verified Sona3 APK digest, signer identity and permanent URL. No release published. Existing signing workflow not changed. |
| Services health | Existing AppCore monitoring not changed. Supabase live permissions inventory and Worker cron inventory completed. Implemented owner-triggered fixed probes for Pages, image Worker root, Supabase Auth and both pilot config targets. Extra service history, delivered alerts and usage adapters are pending. |
| Keep-Alive engine | Implemented fixed target cycle, Cairo scheduling, durable transaction claim, max 3 attempts, persistent retry timestamps and conservative request reservation. Isolated SQL and simulated Worker tests pass. No live database mutation or successful scheduled execution. |
| Dashboard controls | Implemented owner enable, disable, pause, resume, queued/immediate run, reset, edit, status and last 100 runs. Read-only connection and last-run verification are rate limited. Delivered owner alerts and provider metrics pending. |
| Signing | Existing SONA3_KEYSTORE_B64, SONA3_KEYSTORE_PASSWORD, SONA3_KEY_ALIAS, SONA3_KEY_PASSWORD, SONA3_CERT_SHA256 and SONA3_ENABLE_SIGNED_BUILD. No signed build. |
| Device acceptance | Pending authorized tests for network config, cache expiry, forceable flags only after policy review, and remaining Android behavior. |

## Permission matrix

| Principal | Reads | Writes |
|---|---|---|
| Dedicated appcore_sona3_pulse role | Four telemetry fields and fixed key on isolated singleton via SECURITY INVOKER RPC | Only five operational columns, one compare-and-update row |
| anon, authenticated, service_role | No execution grant on the two new RPCs | No execution grant on the two new RPCs |
| Owner | Applies reviewed migration; runs independent catalog privilege audit | Provisions or revokes dedicated credentials only after audit |
| AppCore owner | Reads engine state/history using origin-restricted, owner-authorized API | Edits schedule or runs within limits; action and authenticated UID recorded |
| Sona3 Web and Android | Public v1 config only | No access to pulse credentials or database engine |

Production catalog read on 2026-11-29 found 14 SECURITY DEFINER functions in public with EXECUTE granted to PUBLIC. Because the proposed role requires USAGE on public and PUBLIC grants extend to every role, this blocks granting it to authenticator or issuing a token. The effect of the functions was not exercised. The isolated privilege audit fails on any unexpected executable function or accessible relation. Do not revoke or modify application privileges as part of activating this migration.

## Provider policy and consumption

| Provider | Classification | Basis |
|---|---|---|
| Supabase Free | Active prevention candidate, authorization blocked | Too little real database activity over a week can pause a Free project. Real requests count. No provider-guaranteed request threshold. Recover with the provider's supported restoration flow; never unpause automatically. |
| Cloudflare | Monitoring only for Pages/Workers/R2; Worker hosts scheduler | Existing appcore-poc cron read from Cloudflare API is */30 UTC. Add */5 while retaining */30. No keep-alive writes to Cloudflare services. |
| Firebase / GitHub | Monitoring only for this engine | No artificial usage. Reuse Firebase owner auth and ordinary branch checks, not Actions for database cycles. |
| Other providers | Policy unverified | Require a separate adapter and policy review before registering. |

Sources: https://supabase.com/docs/guides/platform/free-project-pausing, https://supabase.com/kb/faqs/platform/free-project-pausing, https://supabase.com/pricing, https://developers.cloudflare.com/workers/configuration/cron-triggers/, https://developers.cloudflare.com/workers/platform/limits/, https://developers.cloudflare.com/durable-objects/platform/limits/.

Per project, normal steady-state estimate: 3 cycles/day, 9 Data API calls/day, 270 per 30 days, 180 reads and 90 atomic updates. Retries after uncertain success may only read. Hard local cap 150 reserved Data API calls/UTC day for this registered target, up to 3 manual requests/day, with 100 detailed runs and 100 audit entries. Crash recovery conservatively counts reservations. Static scoped token requires no login per call; token provisioning and rotation are separate. Five-minute cron adds up to 288 Worker invocations/day and 288 durable object calls/day when armed. Idle ticks do not call Supabase. Global limits across future projects and provider-measured bytes are not enforced by this adapter. Elapsed spacing around DST may skip a nominal slot to avoid a spacing violation.

## Activation and rollback

1. Review migration and access audit separately. Do not apply to Sona3 production until separately approved. Resolve the effective role isolation blocker without broadening general rights. Only after a clean re-audit and negative permission tests may an owner grant the dedicated role to authenticator and provision a scoped, expiring JWT.
2. On the existing appcore-poc Worker, export the active version and settings. Review deployment/keepalive-worker-additions.json as a merge fragment. Preserve all existing bindings, compatibility flags, secrets and cron. Keep SONA3_KEEPALIVE_ARMED=false. Use a SQLite Durable Object binding. Never recreate the Sona3 database or deploy a second production Worker.
3. Verify existing AppCore gateway, health and legacy project routes in a preview version before rollout. Owner-only pilot setup is independent of the pulse: review Firestore rule diffs and test emulator denial checks before deploying any shared rules. Register Sona3 in the dashboard, publish separate short-lived pilot configs, and verify both with the pilot endpoint before considering production.
4. After separate database approval and verified least privilege, provision SONA3_PULSE_TOKEN and SONA3_PULSE_PUBLIC_KEY in Worker secrets. Bind APPCORE_KEEPALIVE. With the approved staging credentials, arm only the staging environment and verify a manual cycle; then confirm the stored schedule and a scheduled run receipt.
5. To stop external activity, set SONA3_KEEPALIVE_ARMED=false, pause the engine, and remove only the new five-minute trigger if needed. Restore prior Worker code and Firestore rules from the reviewed versions. Do not remove the pre-existing cron. Preserve operation history. Revoke the dedicated credential with the owner. Database rollback, if authorized, affects only the two new functions, dedicated schema and role; never use CASCADE.

Manual acceptance and unresolved external gates: approved pilot owner session/deployment, configured test device and provider enrollment, restricted DB credential and schema approval, first real scheduled execution, and signed device acceptance later.
