import {supabaseAdapter} from './supabase.js';

const providers = new Map([
 ['sona3/supabase', Object.freeze({project:'sona3',provider:'supabase',create:supabaseAdapter})]
]);
export function providerFor(key){
 const provider=providers.get(key);
 if(!provider)throw Error('unsupported_provider');
 return provider;
}
