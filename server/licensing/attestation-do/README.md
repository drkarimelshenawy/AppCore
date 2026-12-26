# Durable Object verifier migration checkpoint — not deployable

Base: ba6dc6779a31ac6f8a937ceac148f288e9c4d098.
The supplied AppCore-Free-DO-Verified-Handoff records 352/352 fixture
checks on Free DOs. It explicitly does not establish real device or
production certificate-policy parity. No fixture data is imported here.

This checkpoint implements the fixed Google revocation and Play Integrity
OAuth/decode transport. The tests inject a fake HTTP transport and generate
an ephemeral RSA test key. Production must configure a dedicated Google
identity in the linked Cloud project; if keyless federation cannot be
implemented, provisioning a narrowly scoped service-account key requires
owner approval and Worker Secrets only. The module accepts no configurable
upstream URL. It does not itself validate a certificate or OAuth verdict.

Do NOT bind this module directly as ATTESTATION_VERIFIER, deploy it standalone,
or enable licensing. Existing bridge, Java verifier and Worker remain
unchanged. Remaining gates:
- Port full official Android Key Attestation Verifier v0.4 constraints,
  path and ASN.1 policy to SQLite DO; compare against Java and hostile inputs.
- Verify both hardware chains, exact app identity, fresh binding/signature,
  actual Google verdict, timestamp/request hash, and revocation.
- New private Worker with workers_dev=false, preview_urls=false, service
  binding contract unchanged and new_sqlite_classes migration.
- Provision authorized decode identity and signing/Firebase secrets, verify
  Google Cloud access. Cloud browser received 403 on the service accounts
  page. No billing required or enabled by this checkpoint.
- Isolated live issuance, management, revocation and fail-closed checks.
- Real Android APK/device attestation as a separate final gate.

Run: node --test server/licensing/attestation-do/google-apis.test.mjs
