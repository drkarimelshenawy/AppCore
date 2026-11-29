# Sona3 operational closure candidate

## Production catalog review, 2026-11-29

Read-only definitions and dependency inspection of 14 public SECURITY DEFINER functions in the Sona3 database. No data records were read. Policy counts are name references in policy expressions, not comprehensive runtime call graphs. Trigger-only functions cannot be invoked as normal RPCs. Existing signatures, grants and policies were left intact.

| Function | Access check / operation | Current dependency and material exposure |
|---|---|---|
| can_access_case_region(uuid) | Delegates to can_access_region | No direct policy reference. Same authenticated boolean region predicate. |
| can_access_region(uuid) | Active non-deleted profile at auth.uid(), privileged role or allowed region mapping | 12 direct policy definitions and delegated wrappers. Boolean region scope; no row returned. |
| can_manage_all_regions() | Active non-deleted profile at auth.uid(), privileged role or allowed_all_regions | 2 direct policy definitions and distribution predicates. Boolean scope; no write. |
| capture_record_change() | Trigger writes old/new snapshots and actor auth.uid() to change log when attached | No attached trigger in catalog snapshot. Sensitive audit content if attached, but not callable as a normal RPC. |
| enforce_audit_actor() | Trigger overrides actor fields when auth.uid() is present | Attached to audit_logs. Non-user writes rely on upstream privileges when there is no auth UID. |
| enforce_medical_attachment_update_v607() | Allows edit/manage permission, or exact soft-delete transition for delete-only permission | Attached to medical_request_attachments. Skips guard for no auth UID, so table policies/grants remain decisive. |
| is_super_admin() | Active non-deleted profile at auth.uid(), exact super_admin role | 39 direct policy definitions. Boolean self-check, no profile row returned. |
| rls_auto_enable() | DDL event trigger enables RLS for new public tables | ensure_rls event trigger. Not callable as a normal RPC. Check logs when DDL setup fails. |
| row_region_access(uuid) | Delegates to can_access_region | No direct policy reference. Same boolean scope. |
| set_detailed_research_code() | Trigger assigns first unused daily code | Attached to detailed_case_researches. Concurrent inserts can race; unrelated to bot isolation. |
| user_can_access_case(uuid) | Existing non-deleted case and caller's region scope via auth.uid() | 7 direct policy definitions and distribution-item check. Authenticated boolean case-access oracle; no payload. |
| user_can_access_distribution_item(uuid,uuid) | Caller-wide scope or allowed region or accessible case | 4 direct policy definitions. Boolean access predicate; no payload. |
| user_can_access_distribution(uuid,boolean) | Caller-wide scope, owner, or item visibility, optionally all items | 2 direct policy definitions. Boolean visibility, including owner/all scopes; no rows returned. |
| user_can_access_region(uuid) | Delegates to can_access_region | No direct policy reference. Same boolean scope. |

Seven checked relations (cases, profiles, medical requests, attachments, detailed research, distributions, distribution items) have RLS enabled and no SELECT/ALL policy for PUBLIC or anon. This does not prove every historical RPC or every data bucket is safe. Do not grant a login or give authenticator membership to the pulse role based on this catalog review.

## Alternative pulse transport

Run 001 and then 003 only after explicit approval in each environment. The bot holds a project publishable API key and independent high-entropy pulse key. It never assumes the database role. The two new RPCs are granted only to anon and check the pulse key header against a private digest. Their NOLOGIN owner has access only to the pulse table's specified columns and the key digest through explicit grants. Both wrappers use fixed SQL and locked search_path. Existing PUBLIC entries are untouched. NOLOGIN alone is not an isolation guarantee: leave the role ungranted to authenticator and all application roles.

Configure Worker variables SONA3_PULSE_TRANSPORT=key-gated and SONA3_KEEPALIVE_ARMED=false. Secrets: SONA3_PULSE_PUBLIC_KEY and SONA3_PULSE_KEY. Provision only the digest (SHA-256 of a 64-character lowercase hex string representing a CSPRNG-generated 32-byte secret) in appcore_activity.pulse_key_digest, id=1, by a trusted admin channel; do not supply the clear key to SQL. Verify the worker, edge and provider log policies redact X-AppCore-Pulse-Key before enabling. Do not send the secret or credential values in messages or GitHub. No production credential has been created.

After review, first test missing/wrong keys and allowed pulse on a disposable staging database. Verify no protected reads, one idempotent write and read-back, and scheduler receipt. Use [Cloudflare Workers](https://dash.cloudflare.com/?to=/:account/workers-and-pages) for binding and secret configuration and the [Supabase project](https://supabase.com/dashboard/project/rnliavliecgcfpocriya) for reviewing the migration. Preserve production entry points, existing cron and bindings. The rollback SQL removes only the new key-gated transport and digest; the operational row remains. Remove the provisioned digest and disarm before rolling back.

## Paired pilot and alerts

Extends the existing pairedDevices protocol for sona3. An owner creates a capability in AppCore's existing pilot panel, one per test installation and platform. On a test client, call Sona3AppCore.registerDevice({token: theOwnerIssuedToken}). Heartbeats resume on startup or reconnect after an hour and use an existence precondition. Tokens stay in scoped local storage; the owner can revoke them in the existing panel; Sona3AppCore.forgetPilotDevice() clears local pairing. No account, phone, beneficiary data or push token is transmitted. No automatic enrollment of unpaired installations. Actual pilot devices remain unverified until owner registration in a published isolated environment.

Keep-Alive now records and deduplicates warning (24 hours), critical (48 hours), blocked and verified recovery transitions in the owner dashboard. These are persisted dashboard alerts, not FCM, SMS or email deliveries.

FCM, Web Push, analytics, crash and performance ingestion, indexed Sona3 content, and signed release/update delivery require separate live integration and evidence. The existing credentials/endpoints from other projects are not reused as Sona3 identity. No APK was produced.
