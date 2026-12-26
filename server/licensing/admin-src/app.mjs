import {initializeApp} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut,setPersistence,inMemoryPersistence} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {licensingPanel} from "./licensing.mjs";
import {FIREBASE_CONFIG,OWNER_UID} from "./config.mjs";
const auth=getAuth(initializeApp(FIREBASE_CONFIG)),button=document.querySelector("#login"),status=document.querySelector("#status"),panel=document.querySelector("#panel");
await setPersistence(auth,inMemoryPersistence);
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=String(text);if(cls)node.className=cls;return node;};
const card=(title,desc)=>{const d=el("section",undefined,"card");d.append(el("h2",title),el("p",desc));return d;};
const action=(label,fn)=>{const b=el("button",label);b.type="button";b.addEventListener("click",fn);return b;};
async function request(op,data){
 const user=auth.currentUser;if(!user||user.uid!==OWNER_UID)throw Error("owner_required");
 const token=await user.getIdToken();
 const r=await fetch("/v1/admin/apps/cashtracker/"+op,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(data),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(35000)});
 const j=await r.json();if(!r.ok)throw Error(j.error||"service_unavailable");return j;
}
onAuthStateChanged(auth,user=>{
 panel.replaceChildren();
 button.textContent=user?"تسجيل الخروج":"الدخول بحساب Google";
 if(!user){status.textContent="سجل الدخول بحساب إدارة AppCore.";return;}
 if(user.uid!==OWNER_UID){status.textContent="هذا الحساب غير مصرح له بإدارة التراخيص.";return;}
 status.textContent="تم التحقق من حساب الإدارة. راجع جاهزية الخدمة قبل أي تفعيل.";
 panel.append(licensingPanel({el,card,action,connected:true,request,endpointConfigured:true}));
});
button.onclick=async()=>{button.disabled=true;try{if(auth.currentUser)await signOut(auth);else await signInWithPopup(auth,new GoogleAuthProvider());}catch(e){status.textContent="تعذر تسجيل الدخول: "+(e.code||"unknown");}finally{button.disabled=false;}};
