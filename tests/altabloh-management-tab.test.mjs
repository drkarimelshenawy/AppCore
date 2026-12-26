import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync('dashboard/app.js','utf8');
function mock(label){
 return {label, children:[], dataset:{}, classList:{add(){}},attrs:{},append(...xs){this.children.push(...xs)},prepend(){},addEventListener(){},setAttribute(k,v){this.attrs[k]=v}};
}
const strip=(id,current='summary')=>{
 const main=mock(), visits=[], elements=[];
 const ctx=vm.createContext({main,appTab:current,scopeApp:'',writeUiPreference(){},permitted:()=>true,
 queueMicrotask(){},el:(tag,label,cls)=>{const n=mock(label);if(cls==='tabs app-section-strip')elements.push(n);return n;},
 action:(label,fn)=>({...mock(label),click:fn}),heading:()=>mock(),appAvatar(){},icon(){},
 navigate:(...args)=>visits.push(args),integrationSection:()=>[],fold:()=>mock(),chooseTool:()=>mock()});
 const take=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
 vm.runInContext(take('const tabs=','function appSection(')+take('function appWorkspace(','function navigate(')+ '\n',ctx);
 vm.runInContext('appWorkspace({id:'+JSON.stringify(id)+'})',ctx);
 return {tabs:elements[0].children,visits};
};
const {tabs,visits}=strip('3al-tabloh');
const position=tabs.findIndex(t=>t.label==='الإدارة');
assert.equal(tabs[position-1].label,'التحكم');
tabs[position].click();
assert.deepEqual(visits,[['3al-tabloh','management']]);
assert.equal(strip('3al-tabloh','management').tabs.find(t=>t.label==='الإدارة').attrs['aria-selected'],'true');
for(const id of ['exmore','hatchtracker','sona3'])assert.ok(!strip(id).tabs.some(t=>t.label==='الإدارة'));
