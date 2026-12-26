// Build only reviewed, static, owner-facing panel files; no credentials.
import {readFile,writeFile,mkdir,copyFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {join,resolve} from "node:path";
const root=fileURLToPath(new URL("..",import.meta.url));
const out=resolve(process.argv[2]||join(root,"server/licensing/admin-assets"));
const dest=join(out,"admin");await mkdir(dest,{recursive:true});
const source=join(root,"server/licensing/admin-src");
for(const f of ["index.html","style.css","app.mjs"])await copyFile(join(source,f),join(dest,f));
await copyFile(join(root,"dashboard/licensing.mjs"),join(dest,"licensing.mjs"));
await writeFile(join(dest,"licensing-config.mjs"),"export const LICENSE_API=location.origin;\n");
const auth=await readFile(join(root,"dashboard/auth.js"),"utf8");
const config=/initializeApp\((\{[^\n]+?\})\);/.exec(auth)?.[1],uid=/const owner = "([A-Za-z0-9_-]+)";/.exec(auth)?.[1];
if(!config||!uid)throw Error("AppCore public Firebase configuration not found");
const checked=JSON.parse(config.replace(/([{,])([a-zA-Z][A-Za-z0-9]*):/g,'$1"$2":'));
if(checked.projectId!=="appcore-2026"||checked.messagingSenderId!=="316863421809"||!checked.apiKey)throw Error("Wrong Firebase project");
await writeFile(join(dest,"config.mjs"),"export const FIREBASE_CONFIG="+JSON.stringify(checked)+";\nexport const OWNER_UID="+JSON.stringify(uid)+";\n");
console.log("Built owner dashboard from existing public AppCore Firebase config, no secret material.");
