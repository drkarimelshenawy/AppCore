"""Provision only the explicitly approved CashTracker account configuration; never write user records."""
import hashlib, json, os, pathlib, urllib.request, urllib.error, urllib.parse

PROJECT='appcore-2026'
APP='cashtracker'
APP_ID='1:316863421809:android:606949df6ce237754f2ad0'
PACKAGE='com.cashtracker.app'
UID='appcore-accounts-gateway-47f0d1bd3a'
DB=f'projects/{PROJECT}/databases/(default)/documents'
FS='https://firestore.googleapis.com/v1/'+DB
WORKER='https://appcore-poc.dr-karimelshenawy.workers.dev'
RULE_HASH='e3f08959922e211479804ea16b842e315c29293d9dc368d7b5ff7e6aac93af42'
TOKEN=os.environ['TOKEN']
DATA_TOKEN=os.environ['DATA_TOKEN']

def req(url,body=None,token=None,headers=None,method=None,expected=(200,)):
    h={'Cache-Control':'no-cache','User-Agent':'AppCore-Operational-Verification/1.0','Accept':'application/json'}
    if token:h['Authorization']='Bearer '+token
    if body is not None:h['Content-Type']='application/json'
    if headers:h.update(headers)
    r=urllib.request.Request(url,data=None if body is None else json.dumps(body).encode(),headers=h,method=method)
    try:
        with urllib.request.urlopen(r,timeout=30) as response:status,raw=response.status,response.read()
    except urllib.error.HTTPError as exc:status,raw=exc.code,exc.read()
    if status not in expected:
        raise RuntimeError(f'Unexpected HTTP {status}: {urllib.parse.urlsplit(url).path}')
    return status,json.loads(raw) if raw else None

def fsget(path):
    status,value=req(FS+'/'+path,token=DATA_TOKEN,expected=(200,404))
    return None if status==404 else value
def scalar(doc,key,kind):return (doc or {}).get('fields',{}).get(key,{}).get(kind)
def norm(s):return s.replace(b'\r\n',b'\n').strip()

# Pin live rule bytes to independently tested and deployed CashTracker rule additions.
_,release=req(f'https://firebaserules.googleapis.com/v1/projects/{PROJECT}/releases/cloud.firestore',token=TOKEN)
_,source=req('https://firebaserules.googleapis.com/v1/'+release['rulesetName'],token=TOKEN)
files=source['source']['files']
assert len(files)==1 and hashlib.sha256(norm(files[0]['content'].encode())).hexdigest()==RULE_HASH,'Unexpected live rules'
assert hashlib.sha256(norm(pathlib.Path('firestore.rules').read_bytes())).hexdigest()==RULE_HASH,'Unexpected source rules'
_,apps=req(f'https://firebase.googleapis.com/v1beta1/projects/{PROJECT}/androidApps?pageSize=100',token=TOKEN)
match=[x for x in apps.get('apps',[]) if x.get('packageName')==PACKAGE and x.get('state','ACTIVE')=='ACTIVE']
assert not apps.get('nextPageToken') and len(match)==1 and match[0]['appId']==APP_ID,'CashTracker Firebase identity mismatch'
assert scalar(fsget('apps/'+APP),'applicationId','stringValue')==PACKAGE,'CashTracker registration missing'
previous=fsget('registeredAccountApprovals/hatchtracker')
assert scalar(previous,'gatewayUid','stringValue')==UID and scalar(previous,'approved','booleanValue') is True and scalar(previous,'mode','stringValue')=='attested-gateway','Trusted existing gateway not verified'
print('PASS: live rules, exact CashTracker Firebase app and existing trusted gateway checked',flush=True)

# Read-only gateway health, authentication denial, and credentials proof.
_,health=req(WORKER+'/health');assert health['status']=='ok'
for app in ['hatchtracker','exmore','altabloh',APP]:
    path=WORKER+'/api/v1/apps/'+app+'/registered-account'
    _,bad=req(path,{'versionCode':5,'consent':True},expected=(401,));assert bad['status']=='invalid_identity'
    _,bad=req(path,{'versionCode':5,'consent':True},token='invalid',headers={'X-Firebase-AppCheck':'invalid'},expected=(401,));assert bad['status']=='invalid_app_check'
audience='https://iam.googleapis.com/projects/316863421809/locations/global/workloadIdentityPools/appcore-github/providers/github'
url=os.environ['ACTIONS_ID_TOKEN_REQUEST_URL']+'&audience='+urllib.parse.quote(audience,safe='')
_,identity=req(url,token=os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN'])
subject=identity['value']
print('::add-mask::'+subject,flush=True)
_,proof=req(WORKER+'/internal/registered-accounts-proof',{},token=subject)
assert proof=={'status':'gateway_verified','writeTested':False},'Live gateway identity not verified'
print('PASS: Worker routes fail closed and gateway credential proof verified',flush=True)

# Only these two documents can ever be added/updated. Existing incompatible approvals fail closed.
ap='registeredAccountApprovals/'+APP
st='registeredAccountSettings/'+APP
want={'approved':{'booleanValue':True},'mode':{'stringValue':'attested-gateway'},'gatewayUid':{'stringValue':UID},'androidAppId':{'stringValue':APP_ID}}
old=fsget(ap);setting=fsget(st);writes=[]
if old:assert old.get('fields')==want,'Existing approval differs; no overwrite'
else:writes.append({'update':{'name':DB+'/'+ap,'fields':want},'currentDocument':{'exists':False}})
if setting:
    assert set(setting.get('fields',{}))=={'enabled','updatedAt'} and isinstance(scalar(setting,'enabled','booleanValue'),bool),'Unexpected existing setting'
    if scalar(setting,'enabled','booleanValue') is not True:
        assert setting.get('updateTime')
        writes.append({'update':{'name':DB+'/'+st,'fields':{'enabled':{'booleanValue':True}}},'updateMask':{'fieldPaths':['enabled']},'updateTransforms':[{'fieldPath':'updatedAt','setToServerValue':'REQUEST_TIME'}],'currentDocument':{'updateTime':setting['updateTime']}})
else:
    writes.append({'update':{'name':DB+'/'+st,'fields':{'enabled':{'booleanValue':True}}},'updateTransforms':[{'fieldPath':'updatedAt','setToServerValue':'REQUEST_TIME'}],'currentDocument':{'exists':False}})
assert all(w['update']['name'] in (DB+'/'+ap,DB+'/'+st) for w in writes)
if writes:
    _,result=req(FS+':commit',{'writes':writes},token=DATA_TOKEN);assert len(result.get('writeResults',[]))==len(writes)
assert fsget(ap)['fields']==want
check=fsget(st);assert scalar(check,'enabled','booleanValue') is True and scalar(check,'updatedAt','timestampValue')
print('PASS: CashTracker exact approval and enabled setting verified; no real user accounts written',flush=True)
