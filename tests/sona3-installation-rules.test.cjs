const {test,before,after}=require('node:test');
const {readFileSync}=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,serverTimestamp}=require('firebase/firestore');
let env;
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-appcore',firestore:{rules:readFileSync('firestore.rules','utf8')}});});
after(async()=>env?.cleanup());
test('installation precedes permission; token can be added without duplicate identity',async()=>{
 const client=env.authenticatedContext('installation',{firebase:{sign_in_provider:'anonymous'}}).firestore();
 const record=doc(client,'sona3Installations','installation');
 const fields={platform:'web',versionCode:62000,lastSeen:serverTimestamp()};
 await assertSucceeds(setDoc(record,fields));
 await assertSucceeds(setDoc(record,{...fields,pushToken:'a'.repeat(40)}));
 await assertFails(setDoc(record,{...fields,platform:'android',pushToken:'b'.repeat(40)}));
 await assertFails(setDoc(doc(client,'sona3Installations','someone-else'),fields));
 await assertFails(setDoc(record,{...fields,email:'private@example.invalid'}));
});
