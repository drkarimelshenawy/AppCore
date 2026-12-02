"""Explicit owner-authorized central account cutover. Never write user records or emit notifications."""
import json, os, pathlib, re, subprocess, sys, time, urllib.request, urllib.error, urllib.parse
PROJECT='appcore-2026'
NUMBER='316863421809'
BASE='cba1490759bd2f56f3c4a4586f0c83a4d006ee69'
UID='appcore-accounts-gateway-47f0d1bd3a'
DB=f'projects/{PROJECT}/databases/(default)/documents'
FS='https://firestore.googleapis.com/v1/'+DB
WORKER='https://appcore-poc.dr-karimelshenawy.workers.dev'
TOKEN=os.environ['TOKEN']
DATA_TOKEN=os.environ['DATA_TOKEN']
PLAN=pathlib.Path(os.environ['RUNNER_TEMP'])/'account-cutover-plan.json'
APPS={'exmore':'com.exmore.app','altabloh':'com.altabloh.app','hatchtracker':'com.hatchtracker.app'}
PIN={'exmore':'1:316863421809:android:65ce4eb0f7ea7bd34f2ad0','altabloh':'1:316863421809:android:fd62e50bbf0f6da44f2ad0'}
WEB='1:316863421809:web:a202bfa2f3c2d36d4f2ad0'
def req(url, body=None, auth=True, method=None, headers=None, expected=(200,)):
    h={'Cache-Control':'no-cache','User-Agent':'AppCore-Operational-Verification/1.0','Accept':'application/json'}
    if auth: h['Authorization']='Bearer '+TOKEN
    if body is not None: h['Content-Type']='application/json'
    if headers: h.update(headers)
    r=urllib.request.Request(url, data=None if body is None else json.dumps(body).encode(), headers=h, method=method)
    try:
        with urllib.request.urlopen(r,timeout=30) as res: status,raw=res.status,res.read()
    except urllib.error.HTTPError as e: status,raw=e.code,e.read()
    if status not in expected:
        # Only disclose bounded classifications, never credentials, user records or raw error payloads.
        try:
            obj=json.loads(raw)
            value=obj.get('status') if isinstance(obj,dict) else None
            detail=value if isinstance(value,str) and re.fullmatch(r'[a-z_]{1,60}',value) else 'json-error'
            if isinstance(obj,dict) and isinstance(obj.get('error'),dict):
                error_status=obj['error'].get('status','')
                if re.fullmatch(r'[A-Z_]{1,60}',str(error_status)):detail=error_status
        except (ValueError,TypeError):
            content=raw[:4096].lower()
            detail='cloudflare-edge' if b'cloudflare' in content or b'error 1010' in content else 'non-json-response'
        raise RuntimeError(f'Unexpected HTTP {status} ({detail}): {urllib.parse.urlsplit(url).path}')
    return status,raw
def get(url, missing=False):
    status,raw=req(url,expected=(200,404) if missing else (200,))
    return None if status==404 else json.loads(raw)
def post(url,body):return json.loads(req(url,body)[1])
def norm(v):return v.replace(b'\r\n',b'\n').strip()
def live_rules():
    r=get('https://firebaserules.googleapis.com/v1/projects/'+PROJECT+'/releases/cloud.firestore')
    files=get('https://firebaserules.googleapis.com/v1/'+r['rulesetName'])['source']['files']
    assert len(files)==1,'Unexpected live rule structure'
    return norm(files[0]['content'].encode())
def rule_preflight():
    old=norm(subprocess.check_output(['git','show',BASE+':firestore.rules']))
    new=norm(pathlib.Path('firestore.rules').read_bytes())
    marker=b'  // Google identities are separate from anonymous installation records.'
    end=b'  // HatchTracker isolated essential pilot; preserve all existing application rules.'
    a,b=old.split(marker,1);c,d=new.split(marker,1)
    assert a==c and b.split(end,1)[1]==d.split(end,1)[1],'Unrelated rule changes detected'
    assert b'function accountGatewayIdentity(' in new and b'function selfGoogle()' not in d.split(end,1)[0],'Gateway-only rule not found'
    assert live_rules() in (old,new),'Live rules do not match reviewed baseline or candidate'
    print('PASS: only account-rule block changed; live rules match reviewed source')
def smoke():
    _,raw=req(WORKER+'/health',auth=False)
    assert json.loads(raw).get('status')=='ok'
    for app in APPS:
        path=WORKER+'/api/v1/apps/'+app+'/registered-account'
        _,raw=req(path,{'versionCode':1,'consent':True},auth=False,expected=(401,))
        assert json.loads(raw).get('status')=='invalid_identity'
        _,raw=req(path,{'versionCode':1,'consent':True},auth=False,headers={'Authorization':'Bearer invalid','X-Firebase-AppCheck':'invalid'},expected=(401,))
        assert json.loads(raw).get('status')=='invalid_app_check'
        req(path,{'versionCode':1,'consent':True},auth=False,headers={'Origin':'https://invalid.example'},expected=(403,))
    req(WORKER+'/api/v1/apps/altabloh/registered-account',auth=False,method='OPTIONS',headers={'Origin':'https://al-tabloh.web.app'},expected=(204,))
    req(WORKER+'/api/v1/apps/sona3/registered-account',{'versionCode':1,'consent':True},auth=False,expected=(404,))
    _,raw=req(WORKER+'/health',auth=False)
    assert json.loads(raw).get('status')=='ok'
    print('PASS: deployed account gateway enabled; unauthenticated, invalid attestation, foreign origin and excluded app denied')
def fsget(path):
    status,raw=req(FS+'/'+path,headers={'Authorization':'Bearer '+DATA_TOKEN},expected=(200,404))
    return None if status==404 else json.loads(raw)
def fscommit(writes):
    return json.loads(req(FS+':commit',{'writes':writes},headers={'Authorization':'Bearer '+DATA_TOKEN})[1])
def val(doc,key,kind):return (doc or {}).get('fields',{}).get(key,{}).get(kind)
def discover():
    # Trusted management API: pin source-known identifiers and require a unique matching registered Android package.
    f='https://firebase.googleapis.com/v1beta1/projects/'+PROJECT
    android=get(f+'/androidApps?pageSize=100');web=get(f+'/webApps?pageSize=100')
    assert not android.get('nextPageToken') and not web.get('nextPageToken'),'Unexpected app list pagination'
    result={}
    for app,pkg in APPS.items():
        rows=[r for r in android.get('apps',[]) if r.get('packageName')==pkg and r.get('state','ACTIVE')=='ACTIVE']
        assert len(rows)==1, 'Missing or ambiguous Firebase Android app: '+app
        aid=rows[0]['appId']
        assert re.fullmatch(r'1:316863421809:android:[a-f0-9]+',aid) and (app not in PIN or PIN[app]==aid),'App identity mismatch: '+app
        result[app]={'androidAppId':aid}
    assert any(x.get('appId')==WEB and x.get('state','ACTIVE')=='ACTIVE' for x in web.get('apps',[])),'Approved Web Firebase app missing'
    result['altabloh']['webAppId']=WEB
    print('PASS: Firebase app identifiers verified')
    # Verify the actual secret-backed Firebase credential inside the Worker using the existing WIF gate.
    audience='https://iam.googleapis.com/projects/316863421809/locations/global/workloadIdentityPools/appcore-github/providers/github'
    oidc_url=os.environ['ACTIONS_ID_TOKEN_REQUEST_URL']+'&audience='+urllib.parse.quote(audience,safe='')
    _,raw=req(oidc_url,auth=False,headers={'Authorization':'Bearer '+os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']})
    subject=json.loads(raw)['value']
    print('::add-mask::'+subject,flush=True)
    _,raw=req(WORKER+'/internal/registered-accounts-proof',{},auth=False,headers={'Authorization':'Bearer '+subject},expected=(200,))
    assert json.loads(raw)=={'status':'gateway_verified','writeTested':False},'Gateway proof not confirmed'
    print('PASS: actual Cloudflare gateway Firebase credential and dedicated identity verified')
    return result
def fields_for(app,ids):
    values={'mode':'attested-gateway','gatewayUid':UID,**ids[app]}
    return {'approved':{'booleanValue':True},**{k:{'stringValue':v} for k,v in values.items()}}
def build_plan(ids):
    # The established operations identity already handles Firestore writes. Verify actual
    # reads and conditional commit rather than inferring access from a project-level IAM probe.
    writes=[]
    for app in APPS:
        ap='registeredAccountApprovals/'+app;st='registeredAccountSettings/'+app
        prior=fsget(ap);setting=fsget(st);want=fields_for(app,ids)
        if prior:
            assert prior.get('fields')==want,'Existing approval differs; no overwrite: '+app
        else:
            writes.append({'update':{'name':DB+'/'+ap,'fields':want},'currentDocument':{'exists':False}})
        if setting:
            assert set(setting.get('fields',{}))=={'enabled','updatedAt'} and val(setting,'enabled','booleanValue') in (True,False),'Unexpected existing account setting: '+app
            # Owner explicitly authorized activation of the three supported apps.
            if val(setting,'enabled','booleanValue') is not True:
                assert setting.get('updateTime'),'Missing setting revision'
                writes.append({'update':{'name':DB+'/'+st,'fields':{'enabled':{'booleanValue':True}}},'updateMask':{'fieldPaths':['enabled']},'updateTransforms':[{'fieldPath':'updatedAt','setToServerValue':'REQUEST_TIME'}],'currentDocument':{'updateTime':setting['updateTime']}})
        else:
            writes.append({'update':{'name':DB+'/'+st,'fields':{'enabled':{'booleanValue':True}}},'updateTransforms':[{'fieldPath':'updatedAt','setToServerValue':'REQUEST_TIME'}],'currentDocument':{'exists':False}})
    excluded=fsget('registeredAccountSettings/sona3')
    assert val(excluded,'enabled','booleanValue') is not True,'Excluded Sona3 setting unexpectedly enabled'
    return writes
def verify_settings(ids):
    for app in APPS:
        assert fsget('registeredAccountApprovals/'+app).get('fields')==fields_for(app,ids),'Approval mismatch: '+app
        assert val(fsget('registeredAccountSettings/'+app),'enabled','booleanValue') is True,'Not enabled: '+app
    assert val(fsget('registeredAccountSettings/sona3'),'enabled','booleanValue') is not True
    print('PASS: all three intended account settings and approvals match; Sona3 excluded')
def verify_hosting():
    for name in ('index.html','app.js','auth.js','style.css','release-manager.mjs','apk-operation-state.mjs','central-release.mjs','broadcast-store.mjs'):
        want=pathlib.Path('dashboard',name).read_bytes()
        for attempt in range(8):
            try:
                _,raw=req('https://appcore-2026.web.app/'+name+'?account-cutover='+str(attempt),auth=False)
                if raw==want:break
            except RuntimeError:pass
            time.sleep(3)
        else:raise RuntimeError('Published asset mismatch: '+name)
    print('PASS: production dashboard matches exact integrated source')
def main():
    command=sys.argv[1]
    if command=='preflight':
        errors=[]
        for label,check in [('rules',rule_preflight),('worker',smoke)]:
            try:check()
            except Exception as e:errors.append(label);print('FAIL:',label,str(e),flush=True)
        try:
            ids=discover();writes=build_plan(ids)
        except Exception as e:errors.append('firebase');print('FAIL: firebase',str(e),flush=True)
        if errors:raise RuntimeError('Preflight blocked: '+', '.join(errors))
        PLAN.write_text(json.dumps({'ids':ids,'writes':writes}))
        print('PASS: preflight; proposed writes limited to exact approved settings and missing approval documents')
    elif command=='prepare-settings':
        rule_preflight()
        plan=json.loads(PLAN.read_text())
        assert build_plan(plan['ids'])==plan['writes'],'Live preflight changed; refusing write'
        # Commit only the reviewed config docs before cutting off the previous account rules.
        # Old rules do not use these documents, so a failed commit cannot break legacy registration.
        if plan['writes']:fscommit(plan['writes'])
        verify_settings(plan['ids'])
        print('PASS: actual operations identity conditionally provisioned account settings; no user records written')
    elif command=='activate':
        assert live_rules()==norm(pathlib.Path('firestore.rules').read_bytes()),'Rules deployment not verified'
        verify_settings(json.loads(PLAN.read_text())['ids'])
    elif command=='verify':
        assert live_rules()==norm(pathlib.Path('firestore.rules').read_bytes())
        verify_settings(json.loads(PLAN.read_text())['ids']);verify_hosting();smoke()
        for app,platform in [('exmore','android'),('altabloh','android'),('altabloh','web'),('sona3','android'),('sona3','web'),('hatchtracker','android')]:
            status,_=req(WORKER+'/api/v1/apps/'+app+'/'+platform+'/config?persistent=1',auth=False,expected=(200,404))
            print('Config endpoint',app,platform,status)
        print('Central rollout verified; actual Google/App Check registration and device push delivery require device evidence.')
    else:raise RuntimeError('Invalid command')
if __name__=='__main__':main()
