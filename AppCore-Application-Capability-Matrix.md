# AppCore application capabilities

| App | Supported AppCore targets | Notifications | Releases and policy | Client work |
|---|---|---|---|---|
| ExMore | Android | Existing test topic; individual/device or version targeting not validated | Existing optional v1 path. Original signer verified in CI run 45530786388, job 138925258654. V2 requires a trusted dynamic verification receipt and deployment. | Adopt v2 Android policy, consent and receipt reporting. |
| ع التابلوه | Android and Web | Android test topic; one opted-in Web subscription | Existing optional v1 Android path. Official compatible Android signer evidence still required; private repository remains private. Central public AppCore distribution prepared for v2; Web marker still required. | Adopt v2 Android flow; publish Web marker, safe refresh and receipt reporting. |
| صُنّاع الحياة | Android and Web | One supported opted-in installation on Android/Web | Sona3 6.2.6 Android verified through Pilot flow; dynamic GitHub APK attestation prepared, not deployed; Web marker still required. | Adopt v2 policy and receipt reporting; publish Web marker and safe refresh. |

The app selector respects configured modules and supported platforms. Test topic is a group of devices subscribed to that test topic, separate from single-device targeting. The new UI does not offer general broadcasts or undocumented audiences. Device lists combine bounded, source-specific samples. A display name never proves device ownership or merges identities.

All platforms: central V2 topic broadcast and exact-version queue are prepared, but no trusted broadcast capability has been granted. Web topic membership needs server-side integration. No live group send is enabled.
