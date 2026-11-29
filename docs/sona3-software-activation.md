# Sona3 pilot activation

This guide applies to AppCore `feat/sona3-phase02-pilot` and Sona3
`feat/unified-foundation-20261129`. Changes on these branches do not deploy on
push. Record the exact commits in the activation ticket.

## Scope and evidence

| Capability | Software and evidence required at activation |
| --- | --- |
| Registry and lifecycle | Owner creates or verifies `apps/sona3` with both platform identities; pair one installation per platform. A paired client renews its heartbeat automatically and the owner can revoke it. Registration remains invitation-based. Record both heartbeats and a revoked installation. |
| Remote control | Publish separate expiring pilot config documents; verify each platform and stale/invalid revisions. Production paths intentionally retain previous policy. |
| Push | Existing queue and FCM workflow accept one paired installation, with fixed test content. Confirm delivery independently after acceptance by FCM. |
| Analytics, errors, crashes, performance | Opt-in pilot counts and one startup latency bucket via the existing paired-device record. Inspect the platform, sample timestamp and counters. No stacks, URLs, names or bodies; no separate Sentry/GA export from Sona3. |
| Content | Owner pilot bulletin, rendered as plain text in opt-in tools. Verify publish, revoke and offline behavior. |
| Releases | Android fixture and optional real release metadata. Verify fixture locally; compare package, version, SHA-256 and installed signers for a genuine signed APK. Web offers the existing per-build PWA update path. |
| Health and alerts | Report observed status or unavailable separately; Keep-Alive needs a verified pulse in both scheduler state and provider record. External delivery is optional and logged separately from cycle status. |

## Activation sequence

1. Preserve the deployed Firestore rules and the active AppCore Worker version,
   cron list, bindings and variables. Save both Git SHAs and the existing Sona3
   Android certificate fingerprint. Use synthetic data and an isolated Firebase
   environment for rule changes before any shared rules deployment. A Firebase
   Hosting preview channel shares the same live backend unless reconfigured.
2. At [Google Cloud Workload Identity](https://console.cloud.google.com/iam-admin/workload-identity-pools?project=appcore-2026),
   verify repository/ref conditions and the existing operations identity. Only
   use the approved release or pilot context. Use the existing
   [AppCore Actions workflow](https://github.com/drkarimelshenawy/AppCore/actions/workflows/appcore-operations.yml).
3. At [Firebase General](https://console.firebase.google.com/project/appcore-2026/settings/general),
   verify the approved Web and Android pilot app registrations and their public
   client identifiers. At [Cloud Messaging](https://console.firebase.google.com/project/appcore-2026/settings/cloudmessaging),
   verify FCM and the Web Push certificate. Supply the public Web config fields
   expected by Sona3 `config/appcore-push.mjs`, and supply Android Gradle project
   properties `SONA3_FIREBASE_ANDROID_APP_ID` and `SONA3_FIREBASE_API_KEY` to the
   pilot build. Never supply a service-account credential to the client.
4. After rule verification and approval, register or verify the existing Sona3
   record in [AppCore](https://appcore-2026.web.app/) and enable modules
   `remote`, `notifications`, and `releases`. Use a preview channel named
   `sona3-pilot` for dashboard inspection. If using the Worker admin API from
   that channel, set `SONA3_PREVIEW_ORIGIN` to its exact URL after issuance.
   Publish Web and Android pilot configs separately, pair only controlled
   installations, and use an inactive or short-lived bulletin first.
5. Pair via the Sona3 developer Pilot controls. Enable notifications explicitly
   and grant system permission. Enable metric collection separately. In the
   AppCore pilot panel, queue a test for the paired installation and dispatch
   `sonanotify` using the returned job ID. The queue expires rapidly. Record
   acceptance and actual delivery (foreground/background) separately. Revoke
   tokens and owner pairing records after the acceptance test where appropriate.
6. At [Supabase](https://supabase.com/dashboard/project/rnliavliecgcfpocriya),
   follow the separately approved isolated migration and credential steps in
   [the existing integration runbook](sona3-operational-closure.md). Keep
   existing SECURITY DEFINER grants unchanged. Verify the isolated identity's
   denials before enabling access. In
   [Cloudflare Workers](https://dash.cloudflare.com/?to=/:account/workers-and-pages),
   update `appcore-poc` from the prior version with
   [the additive configuration](../deployment/keepalive-worker-additions.json).
   Preserve existing schedules/bindings. Keep `SONA3_KEEPALIVE_ARMED=false`
   until authorization, the isolated table and access checks are verified. For
   scheduled uptime samples use the separate `SONA3_MONITOR_ENABLED` switch.
   It records up to 28 six-hour snapshots of approved service probes. For
   external alerts use optional verified-recipient `SONA3_OWNER_ALERTS` and
   `SONA3_ALERT_FROM` / `SONA3_ALERT_TO`; verify provider eligibility first.
7. When activation is approved, enable the engine once. Confirm request budget
   (default 150 reservations/day), each read/write/read-back and matching run
   ID, sequence and counter. Record `nextAt` and wait for the next scheduled
   cycle to complete and verify. Default cadence is 00:00, 08:00 and 16:00
   Africa/Cairo. The five-minute scheduler tick makes no provider request when
   idle. Watchdog alerts start after the first recorded scheduler tick. A
   single Worker or provider outage can also prevent external alert delivery.
8. Review [Sona3 Actions secrets](https://github.com/drkarimelshenawy/Sona3/settings/secrets/actions)
   and [variables](https://github.com/drkarimelshenawy/Sona3/settings/variables/actions).
   The approved signing inputs remain `SONA3_KEYSTORE_B64`,
   `SONA3_KEYSTORE_PASSWORD`, `SONA3_KEY_ALIAS`, `SONA3_KEY_PASSWORD`,
   `SONA3_CERT_SHA256`, and `SONA3_ENABLE_SIGNED_BUILD`. Build after approval.
   Compare signer and package on the installed pilot before presenting an
   update. Never delete an installed copy to work around a signer mismatch.
   Only publish optional release metadata after confirming the permanent
   artifact URL, code and SHA-256. The Android pilot verifies before exposing
   the file through a system chooser; installation is a separate system action.

## Rollback

Disarm the engine and restore the last known Worker version and prior schedules
as needed. Preserve unrelated cron triggers, bindings and historical records.
Disable pilot controls by publishing a new higher revision with safe values.
Revoke the temporary bulletin, pairing records and pilot subscriptions. Restore
the preceding Firestore rules revision if permission checks regress. If a real
release needs withdrawal, block the artifact and withdraw the release record
through an authorized administrative recovery under audit. Avoid decreasing
the installed version code. Follow the independent migration rollback only
after the database gate is approved and an owner confirms it is necessary.

## Phone and browser acceptance

- Pair one installation per platform; check refresh/reopen, offline/online,
  revocation, platform isolation and absence of user identifiers in requests.
- Exercise maintenance on/off, one allowlisted flag, invalid and expired
  revisions, and rollback by publishing a higher revision.
- Verify notifications with permission denied, then allowed; test foreground,
  background, repeated delivery and token revocation on a controlled device.
- Verify pilot counters against synthetic actions and confirm the dashboard
  distinguishes no report from a valid zero. Never force a production crash.
- Check legitimate and incorrect package/signer/version/hash update fixtures;
  verify a network disconnect leaves the current app and data intact.
- Verify session restoration, attachments and shell/back behavior on Android;
  verify the browser update workflow does not discard edits.
