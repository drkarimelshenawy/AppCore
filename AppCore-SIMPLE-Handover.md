# AppCore SIMPLE — handover

Base: `feat/appcore-command-center` at `038c3e6145ff5492bca95fb061a6599e1f64d61a` (30 November 2026). Work is isolated on `feat/appcore-simple`. The existing production site and app repositories are untouched.

## Implemented in this branch

Six daily navigation destinations and a separate Advanced Tools route share existing Firestore owner APIs. Notifications use the existing test-topic or single-device queues and the operation bridge, show an explicit audience preview, request an owner confirmation and retain the operation receipt locally for later status checks. A successful workflow is labelled as provider execution, never as delivery. Settings use existing revisioned Remote Config drafts and publication; Sona3 remains pilot-only. App cards show one project with its supported platforms. Follow-up reuses health and guardian components. Existing technical panels remain accessible from Advanced Tools.

## Limitations and acceptance evidence

No APK parser, signature trust registry, binary distribution, scheduled/mandatory update policy engine, Web refresh client, general broadcast path, account-wide device totals or new-app onboarding verifier is implemented. Those options are described but not offered as operational controls. The existing owner-only release draft path records optional Android releases; it is not proof of APK distribution. Device lists are bounded samples. No production notification, forced update or production deployment is part of this branch. The Sona3 guardian and its existing schedule are unchanged. Firebase and Worker production code is unchanged.

Run focused validation with `node --check dashboard/app.js` and `node --test tests/final-operations.test.mjs tests/sona3-metrics.test.mjs`. Isolated Chromium fixture passed at 1440×900 and 360×800 after fixing sign-out settings rendering. Real owner sign-in, end-to-end test push, mobile device use and preview hosting still require verification. Do not merge until those checks and the remaining operational requirements are met.

Rollback: close the PR or revert the SIMPLE commit on the feature branch. The official branch and current Hosting release remain unchanged.

Phase 2: see [acceptance matrix](AppCore-SIMPLE-Phase2-Acceptance.md) for current implementation and unverified paths. Policy preview and device names are local only; no new production policy is active.
