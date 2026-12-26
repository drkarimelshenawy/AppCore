# Authenticated, read-only licensing status (not enabled yet)

POST /v1/apps/cashtracker/status requires existing Firebase user bearer,
matching Firebase App Check token, existing ES256 signed lease, and device
proof. Rate limiter is shared with activation/renewal. No new device
attestation or Google Play Integrity decode; two bounded license/policy
reads, no writes, no renewed token. Configure LICENSING_SIGNING_SPKI matching
LICENSING_SIGNING_KID. LICENSING_ENABLED and LICENSING_STATUS_ENABLED must
both be explicitly true after isolated acceptance.

JSON fields: lease, publicKey (base64url SPKI), signature (base64url P1363
ECDSA SHA-256), nonce (random 24-byte base64url), timestamp (Unix ms).
Sign UTF-8 string:
appcore-licensing-status-v1:APP:UID:LICENSE_ID:SHA256_HEX_LEASE:NONCE:TIMESTAMP

Server verifies lease signature, app/account/device/version claims, fresh
timestamp +/-120 seconds, device signature, and current state. Replay of an
identical authentic request within the window is read-only. Response 200:
{confirmed:true,status,nonce,serverTime,leaseExpiresAt}. leaseExpiresAt is
the ORIGINAL signed lease expiration, not a replacement expiration.
No new lease, and status does not alter the license revision, binding,
device lastSeen or leaseUntil.

Client (later CashTracker phase): correlate nonce and use authenticated TLS.
Only a confirmed response from this endpoint is authoritative. 'revoked'
requires closing protected functions; 'suspended', 'expired',
'account_changed', 'device_retired', 'update_required' or 'renewal_required'
require the respective existing license flow. Never extend the local lease
from a status check. A confirmed 'active' does not change local expiration.
Timeout, 429, 401/403, 5xx, malformed/unmatched response = UNKNOWN, not
confirmed revocation; keep only the existing valid offline lease and retry
with backoff. When offline lease expires, block protected functions as
already agreed. Suggested status cadence: when returning to foreground and
every 5–10 minutes while online; back off on failure, jitter per device.
No CashTracker changes made in this phase.


The signing pair must match: signing refuses to issue any lease unless the configured ES256 public SPKI verifies the new signature. Readiness checks this same invariant. Only the matching public kid/SPKI is pinned into the Android client.
