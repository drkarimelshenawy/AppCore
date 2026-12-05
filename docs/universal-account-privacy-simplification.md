# Universal account integration and privacy simplification
Source contract for the next application releases (2026-12-05). This is not a deployment, enrollment, new permission grant, or a change to app support status.

## One sign-in, optional sharing
- Do not expose any administrative product name, registration dashboard, second sign-in or separate registration button/dialog.
- Show the contextual notice, public privacy link and a clear, accessible choice in the same screen as Google sign-in. The unchecked/default choice does not share. The Google sign-in action works either way. Apply only to the in-flight sign-in for which the user made the choice, including when switching accounts; cancel/discard the pending choice on cancellation or failure. Do not enroll existing users from a restored session, cached profile or old permission.
- Only after successful, fresh Google sign-in and affirmative choice, use the credential from that flow to establish/rehydrate the **same verified Google identity** in the existing, isolated Firebase account auth session. No account picker, new OAuth permissions, or second interactive authentication for account sharing. Do not read or submit the installation identity as a substitute. If the existing sign-in cannot produce the required proof, skip the report.
- Keep sharing off the sign-in, backup and restore critical path. A closed consent state, offline gateway, attestation failure or account switch cannot turn into a successful report or disable the user's ordinary features. Do not queue an old credential or a rejected choice for replay.

**AR, where backup and sync exist:** اربط حساب Google لتسهيل النسخ الاحتياطي والمزامنة. يُستخدم بريدك الإلكتروني للتعريف بحسابك وتقديم الدعم الفني.

**EN, where backup and sync exist:** Link your Google account to make backup and sync easier. Your email address is used to identify your account and provide technical support.

Suggested optional inline control: «مشاركة اسمك وبريدك من Google لإدارة حسابك وتقديم الدعم (اختياري)» / “Share your Google name and email for account management and support (optional).” Put the full field list and the operator contact in the policy. Translate and describe only the functions actually available on that platform.

## Existing attested gateway
No new endpoint or storage model. Continue to meet the current contract: POST versionCode and a real affirmative consent boolean to the project's registered-account endpoint using a verified Firebase Google ID token and App Check under the existing allowlist. The gateway derives verified identity and platform and writes server timestamps. Direct client Firestore account writes remain prohibited. Don't change rollout flags, disable attestation, use debug credentials in releases, or inject data directly. A token, cookie, raw email, or Drive credential cannot replace either proof. Do not log credentials or user content.
The account directory may store verified Google name/email, technical account identifier, application, platform/version and first/last registration dates. Keep device/notification metadata separate. The registry never receives Gmail, contacts, Drive files, backups or app content. Explain any separate services and hosting honestly in the individual app policies. See [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy).

## Platform applicability and future applications
- ExMore, 3al-Tabloh and HatchTracker: keep their existing project approvals and respect existing per-platform attestation. Google/Drive policy language must reflect real permissions and behavior, not merely feature names.
- Sona3: existing organization-account sign-in and server-side records are not a Google/Drive flow. Current Sona3 central registered-account enrollment is excluded. Do not add public Google signup, open team accounts or start sharing existing records. If a verified Google provider, identity/role mapping, attestation and a specifically approved gateway integration are later added, then apply this contract to that flow.
- Future apps: start with the default-off, scoped same-login control and accurate Arabic/English notices. A new app/platform needs verified identity configuration, exact app attestation, supported origins where relevant, and explicit gateway approval; nothing is implicitly enabled.

## Acceptance for the coordinated release
Test Arabic/English, opted-in and opted-out, existing saved sessions, cancellation, account switch, offline and App Check failures, and unchanged local operations/backup/notification functions. On signed Android and hosted test Web, use a designated test account and verify one expected administrative record, unchanged firstSeen on subsequent opted-in login, and no record or update for an opted-out account. Use the original signing identity and do not activate distribution as part of this change. Local source tests alone are not proof of production registration or attestation.
