# Universal integration standard v2 (proposal)

This contract is an additive target for future client work. Existing v1 `publicConfigs`, device and notification integrations continue unchanged. None of the v2 fields is evidence that a client implements it.

Every request identifies `protocolVersion: 2`, `projectId`, `platform` (`android`, `web`, or future `ios`), `applicationId`, `clientVersionCode` and a stable installation identifier scoped to that application. Public reads must validate project and platform against an allowlist. Owner mutations require server-validated Firebase authentication and a scoped role; hiding a UI control never grants authorization. Installation identifiers are opaque and must not contain personal data.

Capability discovery is a per-project, per-platform document with `capability`, `state` (`operational`, `client-update-required`, `external-setup-required`, `disabled`, `unverified`), `verifiedAt`, `source` and `protocolVersion`. Unknown capabilities default to unavailable. Return the existing v1 response until the client explicitly negotiates v2; no new remote executable code.

Operation lifecycle: `queued`, `requested`, `running`, `provider-accepted`, `delivered` (only with a client receipt), `opened` (only with a client receipt), `failed`, `unknown`. Use one immutable operation ID, owner confirmation, idempotency key and durable status. Retry only after querying the existing status. A GitHub workflow success cannot stand in for device delivery.

Updates: version, monotonic versionCode, platform, URL, SHA-256, signing certificate fingerprint (Android), size, notes, policy, availableAt, mandatoryAt and expiry. Validate all identifiers, signing continuity, HTTPS URL origin and integrity before publishing. Local data export and recovery remain accessible during maintenance and required updates. A Web client negotiates a separate refresh contract and preserves unsaved work. Analytics and diagnostics are aggregate, redacted and platform-scoped. Offline fallback uses last valid config until expiry, then safe local defaults.

Client work remains required in ExMore, AlTabloh and Sona3 before v2 notification receipts, update telemetry, Web refresh or new capability states can be marked operational.

Phase 2: see [acceptance matrix](AppCore-SIMPLE-Phase2-Acceptance.md) for current implementation and unverified paths. Policy preview and device names are local only; no new production policy is active.
