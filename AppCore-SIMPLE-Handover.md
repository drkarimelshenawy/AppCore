# AppCore SIMPLE handover

Development is on `feat/appcore-simple`, [PR #2](https://github.com/drkarimelshenawy/AppCore/pull/2). The official branch and live Hosting were not modified. No new app build, paid plan, production policy or real push send was performed.

The release manager connects GitHub discovery and local APK selection to reviewed APK metadata and revisioned Firestore storage. Sona3 6.2.6 (62007) was independently checked with Android tools and matched its official published checksum and certificate report. The approved SHA-256 and signer are stored in the code and checked by the new Firestore rules. AppCore requires new reviewed metadata for subsequent APKs and a published GitHub artifact before it can distribute them. ExMore/AlTabloh Android signer and supported release evidence are still needed.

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
