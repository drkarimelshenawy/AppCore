// Official identity is independent of historical Firestore routing.
export const PROJECTS=Object.freeze({
 exmore:Object.freeze({projectId:'exmore',name:'ExMore',applicationId:'com.exmore.app',legacyApplicationIds:Object.freeze(['com.todoshift.app']),platforms:Object.freeze(['android']),storageId:'exmore',androidStatus:'unverified'}),
 altabloh:Object.freeze({projectId:'altabloh',name:'ع التابلوه',applicationId:'com.altabloh.app',legacyApplicationIds:Object.freeze(['com.drkarimelshenawy.altabloh']),platforms:Object.freeze(['android','web']),storageId:'3al-tabloh',androidStatus:'verified'}),
 sona3:Object.freeze({projectId:'sona3',name:'صُنّاع الحياة',applicationId:'com.sona3.app',platforms:Object.freeze(['web','android']),storageId:'sona3',androidStatus:'verified'}),
 hatchtracker:Object.freeze({projectId:'hatchtracker',name:'HatchTracker',applicationId:'com.hatchtracker.app',platforms:Object.freeze(['android']),storageId:'hatchtracker',androidStatus:'unverified'}),
 cashtracker:Object.freeze({projectId:'cashtracker',name:'CashTracker',applicationId:'com.cashtracker.app',platforms:Object.freeze(['android']),storageId:'cashtracker',androidStatus:'unverified'}),
 appcore:Object.freeze({projectId:'appcore',name:'AppCore',applicationId:'com.appcore.admin',storageId:'appcore',androidStatus:'future'})
});
export function canonicalProjectId(id){return id==='3al-tabloh'?'altabloh':id;}
export function identityFor(id){const key=canonicalProjectId(id);return Object.hasOwn(PROJECTS,key)?PROJECTS[key]:null;}
export function storageIdFor(id){return identityFor(id)?.storageId??id;}
export function identityMetadata(id){const p=identityFor(id);return p?{projectId:p.projectId,applicationId:p.applicationId,legacyApplicationIds:p.legacyApplicationIds??[],platforms:p.platforms??[],androidStatus:p.androidStatus}: {projectId:id};}
