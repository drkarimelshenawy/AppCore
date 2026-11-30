// Runs only in an isolated Android SDK-equipped job. No APK is executed.
import {execFileSync} from 'node:child_process';
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
export function inspectApk(path,{aapt,apksigner,expectedPackage,approvedSigner,minimumCode=0}){
 if(!aapt||!apksigner||!expectedPackage||!/^[a-f0-9]{64}$/.test(approvedSigner||''))throw Error('Approved identity and signer are required');
 const size=statSync(path).size;if(size<1||size>500*1024*1024)throw Error('APK size outside policy');
 const run=(command,args)=>execFileSync(command,args,{encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024});
 const manifest=run(aapt,['dump','badging',path]);
 const match=manifest.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']*)'/m);
 if(!match)throw Error('Invalid APK manifest');
 const verified=run(apksigner,['verify','--verbose','--print-certs',path]);
 const signers=[...verified.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([a-fA-F0-9]{64})$/gm)].map(m=>m[1].toLowerCase());
 const code=Number(match[2]);
 if(match[1]!==expectedPackage||!Number.isSafeInteger(code)||code<=minimumCode||signers.length!==1||signers[0]!==approvedSigner)throw Error('Package, version or approved signing identity mismatch');
 return {schemaVersion:2,applicationId:match[1],versionCode:code,versionName:match[3],size,sha256:createHash('sha256').update(readFileSync(path)).digest('hex'),signerSha256:signers[0],verification:'verified'};
}
if(process.argv[1]?.endsWith('/inspect-apk.mjs')&&process.argv[2]){
 try{console.log(JSON.stringify(inspectApk(process.argv[2],{aapt:process.env.APPCORE_AAPT,apksigner:process.env.APPCORE_APKSIGNER,expectedPackage:process.env.APPCORE_PACKAGE,approvedSigner:process.env.APPCORE_SIGNER_SHA256,minimumCode:Number(process.env.APPCORE_MINIMUM_CODE||0)})))}catch(e){console.error(e.message);process.exitCode=1}
}
