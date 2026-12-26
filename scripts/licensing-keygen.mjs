// Generate lease signing keys once, on an approved private operator machine.
// Usage: node scripts/licensing-keygen.mjs /absolute/private/directory
// Never print the private key, never run against a Git checkout or a shared folder.
import {generateKeyPairSync,randomBytes} from 'node:crypto';
import {mkdir,writeFile,realpath} from 'node:fs/promises';
import {isAbsolute,resolve,parse,join} from 'node:path';
import {existsSync} from 'node:fs';
const arg=process.argv[2];
if(!arg||!isAbsolute(arg))throw Error('absolute private directory required');
const dir=resolve(arg);
for(let p=dir;;p=parse(p).dir){if(existsSync(join(p,'.git')))throw Error('Do not store credentials inside a repository');if(p===parse(p).dir)break;}
await mkdir(dir,{mode:0o700}); // fail if already exists; never overwrite key material
if(await realpath(dir)!==dir)throw Error('unexpected path');
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const kid='lease-'+randomBytes(9).toString('base64url');
const secret=privateKey.export({format:'der',type:'pkcs8'}).toString('base64url');
const spki=publicKey.export({format:'der',type:'spki'}).toString('base64url');
await writeFile(join(dir,'worker-secret.txt'),secret,{mode:0o600,flag:'wx'});
await writeFile(join(dir,'public-key.json'),JSON.stringify({kid,spki,alg:'ES256'},null,2)+'\n',{mode:0o644,flag:'wx'});
console.log('Generated one key pair; secret stored locally with mode 0600. Public metadata in public-key.json.');
