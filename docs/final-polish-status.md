# Final polish — implementation checkpoint

- Removed duplicate app tools; direct navigation; visual remote controls; original raw config editor moved to Advanced.
- Remote control reads active published config, retains draft revision and unknown flags, keeps the production acceptance gate for Sona3. Current protocol expires after 23 hours; no silent extension or minimum-version field added. Minimum version belongs to update policy.
- Public announcement authorization/rules extended to Sona3; explicit publish/revoke confirmation and revision validation retained. Sona3 source has a new client banner, but deployed clients need a release and on-device validation.
- Basic content and catalog forms, catalog selection, direct alert acknowledgement and readable guardian schedule added. Notification transport unchanged. Existing release manager unchanged.
- Remaining: full real-device and external-service verification, full specialized catalog fields, Gmail integration requirements/credentials, unified telemetry and other client releases. No claim of full operational completion.
