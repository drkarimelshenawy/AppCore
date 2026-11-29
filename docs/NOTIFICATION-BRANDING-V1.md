# AppCore notification identity v1
Canonical app IDs: altabloh (Firestore alias 3al-tabloh), exmore.
Android small icons: tabloh_notification_small / exmore_notification_small.
Accent: #F49A28 / #D7A744. Channels: tabloh-alerts-v1, tabloh-updates-v1; exmore-alerts-v1, exmore-updates-v1.
The test-topic and explicitly registered single-token paths remain test-only, owner-authorized and audited. No retry, audience, consent or credential changes. Payload route is fixed, not arbitrary user input. AlTabloh web uses the official icon and notification settings deep link.
App builds must include matching resources before deploying the sender. Android controls final layout, sound and channel settings. ExMore local reminder/debt routes retain current navigation; FCM alerts open the normal application. No message sent, no deployment triggered.
