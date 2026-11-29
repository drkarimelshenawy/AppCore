const identity=Object.freeze({
 exmore:Object.freeze({icon:'exmore_notification_small',color:'#D7A744',prefix:'exmore'}),
 altabloh:Object.freeze({icon:'tabloh_notification_small',color:'#F49A28',prefix:'tabloh'})
});
function notificationBrand(appId,category='alerts',format='rest'){
 const id=appId==='3al-tabloh'?'altabloh':appId;
 if(!Object.hasOwn(identity,id)||!['alerts','updates'].includes(category)||!['rest','admin'].includes(format))throw Error('Invalid notification identity');
 const app=identity[id],route=id==='altabloh'?(category==='updates'?'#/settings/about':'#/settings/notifications'):null;
 const channel=app.prefix+'-'+category+'-v1';
 return {android:{notification:{icon:app.icon,color:app.color,[format==='rest'?'channel_id':'channelId']:channel}},data:{appId:id,category,brandingVersion:'1',...(route?{route}:{})}};
}
function webNotificationBrand(){
 const link='https://al-tabloh.web.app/#/settings/notifications';
 return {headers:{TTL:'300'},notification:{icon:'https://al-tabloh.web.app/assets/notification-icon-192.png',badge:'https://al-tabloh.web.app/assets/notification-icon-192.png'},fcm_options:{link}};
}
export {notificationBrand,webNotificationBrand};
