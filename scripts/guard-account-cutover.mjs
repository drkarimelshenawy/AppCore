import {readFileSync} from 'node:fs';
const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
// Owner confirmed legacy HatchTracker builds are owner-only and accepts retiring direct-write reporting.
// Removing this gate still requires reviewed security/privacy acceptance and signed-client verification.
if(rules.includes('match /registeredAccountDeletionMarkers/{appId}/items/{uid}')||rules.includes('function accountGatewayIdentity(')){
 console.error('STOP: registered-account cutover is not approved. Do not deploy these Firestore rules to production.');
 process.exitCode=1;
}
