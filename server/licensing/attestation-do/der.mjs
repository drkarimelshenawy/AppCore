// Bounded, strict DER reader. Rejects BER, ambiguous encodings, duplicate
// structural fields and trailing bytes. Never uses caller-provided trust.
import {Buffer} from "node:buffer";
export function requireValue(ok,code="invalid_der"){if(!ok)throw Error(code);}
const check=requireValue;
export function parseDer(value){
 const buf=Buffer.from(value);check(buf.length>0 && buf.length<=16384);
 let nodes=0;
 function read(start,end,depth){
  check(depth<=32 && ++nodes<=4096 && start<end);
  let pos=start,first=buf[pos++],tag=first&31;
  const cls=first>>6,constructed=!!(first&32);
  if(tag===31){tag=0;let bytes=0,d;do{check(pos<end&&++bytes<=4);d=buf[pos++];check(bytes!==1||(d&127)!==0);tag=tag*128+(d&127);}while(d&128);check(tag>=31);}
  check(pos<end);let len=buf[pos++];
  if(len&128){const n=len&127;check(n>=1&&n<=3&&pos+n<=end&&buf[pos]!==0);len=0;for(let i=0;i<n;i++)len=len*256+buf[pos++];check(len>=128);}
  const stop=pos+len;check(stop<=end);
  const v=buf.subarray(pos,stop), raw=buf.subarray(start,stop), children=[];
  if(constructed){while(pos<stop){const child=read(pos,stop,depth+1);children.push(child);pos+=child.raw.length;}check(pos===stop);}
  if(cls===0){
   check(tag!==0 && (constructed===(tag===16||tag===17)));
   if(tag===1)check(v.length===1&&(v[0]===0||v[0]===255));
   if(tag===2||tag===10){check(v.length>0);if(v.length>1)check(!(v[0]===0&&!(v[1]&128))&&!(v[0]===255&&(v[1]&128)));}
   if(tag===3){check(v.length>=1&&v[0]<=7&&(v.length>1||v[0]===0));if(v[0])check((v[v.length-1]&((1<<v[0])-1))===0);}
   if(tag===5)check(v.length===0);
   if(tag===6)oid({cls,tag,v,constructed});
   if(tag===17)for(let i=1;i<children.length;i++)check(Buffer.compare(children[i-1].raw,children[i].raw)<=0);
  }
  return {cls,tag,constructed,v,raw,children};
 }
 const node=read(0,buf.length,0);check(node.raw.length===buf.length);return node;
}
export function is(n,tag,cls=0){return n?.cls===cls&&n.tag===tag;}
export function seq(n){check(is(n,16));return n.children;}
export function set(n){check(is(n,17));return n.children;}
export function oct(n){check(is(n,4));return n.v;}
export function integer(n,tag=2){check(is(n,tag)&&n.v.length<=128&&!(n.v[0]&128));return BigInt("0x"+n.v.toString("hex"));}
export function bool(n){check(is(n,1));return n.v[0]===255;}
export function oid(n){
 check(is(n,6)&&n.v.length>0&&n.v.length<=64);
 const parts=[];let part=0n,begin=true;
 for(const x of n.v){check(!begin||x!==128);part=(part<<7n)+BigInt(x&127);begin=false;if(!(x&128)){parts.push(part);part=0n;begin=true;}}
 check(begin&&parts.length>0);const first=parts.shift(),head=first<40n?0n:first<80n?1n:2n;return [head,first-head*40n,...parts].join(".");
}
export function explicit(n,tag){check(is(n,tag,2)&&n.constructed&&n.children.length===1);return n.children[0];}
export function utf8(n){return new TextDecoder("utf-8",{fatal:true}).decode(oct(n));}
export function b64url(s,max=16384){check(typeof s==="string"&&s.length>0&&s.length<=max&&/^[A-Za-z0-9_-]+$/.test(s),"invalid_encoding");const b=Buffer.from(s,"base64url");check(b.length>0&&b.toString("base64url")===s,"invalid_encoding");return b;}
