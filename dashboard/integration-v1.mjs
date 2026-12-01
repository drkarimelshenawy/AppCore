import {identityFor,canonicalProjectId} from './identity.mjs';
export const API_VERSION=1;
export function targetFor(projectId,platform){
 const p=identityFor(projectId);
 if(!p||p.androidStatus==='future'||!p.platforms?.includes(platform))throw Error('Unsupported target');
 return {projectId:canonicalProjectId(projectId),platform};
}
function validateConfig(input,target){
 if(!input||Object.keys(input).sort().join(',')!=='expiresAt,flags,maintenance,projectId,revision,schemaVersion,platform'.split(',').sort().join(','))throw Error('Invalid configuration fields');
 if(input.schemaVersion!==API_VERSION||input.projectId!==target.projectId||input.platform!==target.platform||!Number.isSafeInteger(input.revision)||input.revision<1||!Number.isSafeInteger(input.expiresAt)||input.expiresAt<0||typeof input.maintenance!=='boolean'||!input.flags||typeof input.flags!=='object'||Array.isArray(input.flags)||Object.keys(input.flags).length>50)throw Error('Invalid configuration');
 for(const [key,value] of Object.entries(input.flags))if(!/^[a-z][a-z0-9_]{0,39}$/.test(key)||typeof value!=='boolean'||['constructor','prototype'].includes(key))throw Error('Invalid flag');
 return {...input,flags:{...input.flags}};
}
// Test/pilot and legacy wire envelopes retain their bounded TTL.
export function publicConfig(input,target,now=Date.now()){
 const value=validateConfig(input,target);if(value.expiresAt<=now||value.expiresAt>now+86400000)throw Error('Invalid configuration expiry');return value;
}
// Production administrative decisions are durable. Historical positive timestamps are migration metadata.
export function persistentConfig(input,target){return {...validateConfig(input,target),expiresAt:0};}
// No writes, scheduled renewal or artificial revision increment for legacy clients.
export function productionWireConfig(input,target,persistent=false,now=Date.now()){
 const value=persistentConfig(input,target);return persistent?value:{...value,expiresAt:now+23*3600000};
}
export function localDefaults(){return {maintenance:false,flags:{},revision:0};}
