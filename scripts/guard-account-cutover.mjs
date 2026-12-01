import {readFileSync} from 'node:fs';
const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
// No override while the installed HatchTracker client uses the legacy direct-write contract.
// Removing this gate requires a reviewed, coordinated client migration and privacy/security acceptance.
if(rules.includes('match /registeredAccountDeletionMarkers/{appId}/items/{uid}')||rules.includes('function accountGatewayIdentity(')){
 console.error('STOP: registered-account cutover is not approved. Do not deploy these Firestore rules to production.');
 process.exitCode=1;
}
