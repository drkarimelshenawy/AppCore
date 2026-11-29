import test from 'node:test';
import assert from 'node:assert/strict';
import {notificationBrand,webNotificationBrand} from './notification-branding.mjs';
test('app identities stay separate, REST and Admin SDK channel spelling is correct',()=>{
 const a=notificationBrand('altabloh'),e=notificationBrand('exmore','updates','admin');
 assert.equal(a.android.notification.icon,'tabloh_notification_small');
 assert.equal(a.android.notification.channel_id,'tabloh-alerts-v1');
 assert.equal(a.data.route,'#/settings/notifications');
 assert.equal(e.android.notification.icon,'exmore_notification_small');
 assert.equal(e.android.notification.channelId,'exmore-updates-v1');
 assert.equal(e.data.route,undefined);
 for(const id of ['__proto__','constructor','unknown'])assert.throws(()=>notificationBrand(id));
 assert.throws(()=>notificationBrand('altabloh','invalid'));
 assert.equal(webNotificationBrand().fcm_options.link,'https://al-tabloh.web.app/#/settings/notifications');
});
