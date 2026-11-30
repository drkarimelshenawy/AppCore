# AppCore SIMPLE handover

Development is on `feat/appcore-simple`, [PR #2](https://github.com/drkarimelshenawy/AppCore/pull/2). The official branch and live Hosting were not modified. No new app build, paid plan, production policy or real push send was performed.

The release manager connects GitHub discovery and local APK selection to reviewed APK metadata and revisioned Firestore storage. Sona3 6.2.6 (62007) was independently checked with Android tools and matched its official published checksum and certificate report. The legacy Sona3 6.2.6 pin is preserved. The continuation adds a content-addressed APK request, a trusted SDK-tool verifier through the owner operations bridge, and immutable IAM-written attestations checked by Firestore. Future GitHub assets can use the same approved Sona3 signer without a new code pin once the gateway, rules and workflow are deployed. ExMore/AlTabloh require one-time independent signer evidence in the protected trust registry. No new local APK upload or cloud verifier deployment is claimed.

The notification history survives page reload and reports the provider's job state. A lost reply prevents silent re-dispatch. A request that reached the gateway's explicit before-write busy response can be resumed with the same identifier. Historical non-notification workflows still use their existing bridge. The directory keeps legacy, administrative, installation and Web subscription identities separate and saves owner aliases in Firestore.

## Local visual review

Use a checkout of this branch on a desktop with JDK 21 and Node.js 22. Install the same test dependencies as the branch workflow. The following opens Chromium against an emulator-backed dashboard with an isolated notification runner and no production login. Resume in the Playwright inspector to stop the review.

```sh
npm install --no-save --no-package-lock firebase@11.10.0 @firebase/rules-unit-testing@4 firebase-tools@14 playwright@1.51.1
npx playwright install chromium
curl -fsSL https://github.com/drkarimelshenawy/Sona3/releases/download/v6.2.6-vc62007/Sona3-6.2.6-vc62007-signed.apk -o /tmp/sona3-signed.apk
APPCORE_VISUAL_REVIEW=1 APPCORE_SIGNED_APK=/tmp/sona3-signed.apk npx firebase emulators:exec --only firestore --project demo-appcore 'node tests/dashboard-browser.mjs'
```

[Acceptance matrix](AppCore-SIMPLE-Phase2-Acceptance.md) · [Owner guide](AppCore-SIMPLE-User-Guide-AR.md) · [v2 contract](AppCore-Universal-Integration-Standard-v2.md)

The hosted preview workflow now fails closed unless separate preview project, provider and deployer variables are configured. It never deploys to appcore-2026; it only deploys Hosting channel appcore-simple in the isolated preview project. The capability discovery panel reads up to 100 advisory declarations per platform without enabling any new privileged operation. No client repository has been changed.

Simple monitoring actions now save durable receipts in `simpleMaintenanceOperations`, use a single maintenance lock, and query the existing workflow status bridge for a matching commit. Ambiguous dispatch is not retried automatically. Closing an uncertain monitoring receipt does not cancel a running workflow. Existing advanced operations remain available; this does not claim global cross-category serialization or live execution.

Direct APK upload is implemented as an owner-only streaming Worker route to a private draft in the existing public AppCore repository (90 MiB cap), followed by a trusted Android SDK verification job that may make only the verified distribution artifact public, not publish an update policy. The runner needs a scoped AppCore repository Contents-write secret APPCORE_APK_RELEASE_TOKEN; Worker needs the existing scoped operation token and explicit APPCORE_APK_UPLOAD_ENABLED=true. These are deployment-time prerequisites, not configured by this PR. Central distribution URLs require v2 client adoption and cannot go into v1 releases. No app repository or production service was modified.

ExMore original-key signing evidence: https://github.com/drkarimelshenawy/todo-shift-android/actions/runs/45530786388 (job 138925258654) reported the ToDo Shift original certificate SHA-256 aecf41e372d7204dacf6ebb93f02414b265c8d97fd5508023287aa2fc6da6ea9. This is a one-time signer bootstrap, not a file attestation. AlTabloh remains fail-closed until compatible original signer evidence is available. The operation bridge additionally checks the latest exact request-changing commit and its workflow status before overwriting the request file. Owner-only saved verification requests can be reopened from the release UI. English daily status translations have been extended; this is not complete Advanced localization.

V2 general and exact-version broadcast paths are now prepared in the central queue, rules, provider runner and Simple UI. They remain disabled until trusted client capability records are provisioned after real consent/topic membership verification; no current client was granted broadcast access and no actual send occurred.
