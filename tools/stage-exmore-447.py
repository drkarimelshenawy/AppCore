"""Prepare an attested ExMore candidate; never mutate active releases, licenses or notices."""
import datetime, hashlib, json, os, pathlib, subprocess, urllib.error, urllib.parse, urllib.request
base='https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents/'
root=pathlib.Path(os.environ['RUNNER_TEMP'])/'exmore-candidate'
apk=root/'ExMore-4.4.7-vc103.apk'
source='cceda9148a1c9686631b32ed4d5582430d08c7ce'
url='https://github.com/drkarimelshenawy/todo-shift-android/releases/download/v4.4.7-vc103-candidate/'+apk.name
signer='aecf41e372d7204dacf6ebb93f02414b265c8d97fd5508023287aa2fc6da6ea9'
assert (root/'SOURCE-COMMIT.txt').read_text().strip()==source
assert (root/'TESTED-APP-SOURCE.txt').read_text().strip()=='9dc11e56bdfb62c8fbd96f9fe581e2cdb30cd3ec'
sha=hashlib.sha256(apk.read_bytes()).hexdigest()
size=apk.stat().st_size
assert (root/'SHA256SUMS').read_text().split()==[sha,apk.name]
for vc in [100,102]:
    result=json.loads((root/f'UPGRADE-vc{vc}.json').read_text())
    assert result['status']=='PASS' and result['baselineVersionCode']==vc and result['candidateVersionCode']==103 and result['syntheticMarkerRetained'] is True and result['syntheticDatabaseRecordsRetained'] is True
    assert result['oldLaunch']['foregroundStableSeconds']>=10 and result['newLaunch']['foregroundStableSeconds']>=10
    assert result['old']['uid']==result['new']['uid'] and result['old']['dataDir']==result['new']['dataDir']
stats=json.loads((root/'JUNIT-SUMMARY.json').read_text())
assert stats['tests']>=707 and stats['failures']==stats['errors']==stats['skipped']==0
def req(path,body=None,pre=None,optional=False):
    q=base+path+('?' + urllib.parse.urlencode(pre) if pre else '')
    req=urllib.request.Request(q,headers={'Authorization':'Bearer '+os.environ['GOOGLE_ACCESS_TOKEN'],'Content-Type':'application/json'},data=None if body is None else json.dumps(body).encode(),method='GET' if body is None else 'PATCH')
    try:
        with urllib.request.urlopen(req,timeout=30) as x: return json.load(x)
    except urllib.error.HTTPError as e:
        if optional and e.code==404:return None
        raise RuntimeError(f'Firestore {path}: HTTP {e.code}') from None
def fields(obj):
    return {k:{'booleanValue':v} if isinstance(v,bool) else {'integerValue':str(v)} if isinstance(v,int) else {'stringValue':v} for k,v in obj.items()}
def dec(d):
    return {k:(int(v['integerValue']) if 'integerValue' in v else next(iter(v.values()))) for k,v in d['fields'].items()} if d else {}
key='exmore_'+sha
livepath='simpleReleases/exmore_android_production'
draftpath='simpleReleaseDrafts/exmore_android_production'
noticepath='exmorePostUpdateNotices/103'
legacy='publishedReleases/exmore'
before=req(livepath,optional=True)
live=dec(before)
assert not live or (live['projectId']=='exmore' and live['versionCode']<103), 'Active release version changed or invalid'
assert req(noticepath,optional=True) is None, 'Release notice already exists; stop'
legacy_before=req(legacy,optional=True)
attpath='simpleApkAttestations/'+key
requestpath='simpleApkRequests/'+key
expected={'projectId':'exmore','applicationId':'com.exmore.app','versionName':'4.4.7','versionCode':103,'sha256':sha,'size':size,'signerSha256':signer,'verification':'verified','url':url}
if req(attpath,optional=True) is None:
    oldrequest=req(requestpath,optional=True)
    if not oldrequest:
        request={'projectId':'exmore','url':url,'size':size,'sha256':sha,'status':'queued'}
        payload=fields(request);payload['createdAt']={'timestampValue':datetime.datetime.now(datetime.timezone.utc).isoformat()}
        req(requestpath,{'fields':payload},{'currentDocument.exists':'false'})
    else:
        row=dec(oldrequest)
        assert all(row[k]==v for k,v in {'projectId':'exmore','url':url,'size':size,'sha256':sha}.items())
    subprocess.run(['node','scripts/releases/verify-request.mjs',key],check=True)
att=dec(req(attpath))
assert all(att[k]==v for k,v in expected.items()), 'APK attestation mismatch'
old=req(draftpath,optional=True)
prev=dec(old)
assert not prev or (prev.get('projectId')=='exmore' and prev.get('versionCode',0)<=103 and (prev.get('versionCode')!=103 or prev.get('sha256')==sha)), 'Conflicting draft; stop'
record={'schemaVersion':2,'projectId':'exmore','channel':'production','platform':'android','revision':prev.get('revision',0)+1,'state':'prepared','versionCode':103,'versionName':'4.4.7','url':url,'sha256':sha,'signerSha256':signer,'size':size,'mode':'optional','minimumVersion':0,'availableAt':0,'mandatoryAt':0,'stopped':False,'notes':'تحسينات التنقل والتقويم والتنويهات والثيمات والترخيص. مسودة فقط؛ في انتظار تجربة المالك.','titleAr':'','titleEn':'','messageAr':'','messageEn':'','notesEn':''}
assert req(livepath,optional=True)==before and req(legacy,optional=True)==legacy_before and req(noticepath,optional=True) is None
payload=fields(record); payload['updatedAt']={'timestampValue':datetime.datetime.now(datetime.timezone.utc).isoformat()}
req(draftpath,{'fields':payload},{'currentDocument.updateTime':old['updateTime']} if old else {'currentDocument.exists':'false'})
after=dec(req(draftpath))
assert all(after[k]==v for k,v in record.items())
assert req(livepath,optional=True)==before and req(legacy,optional=True)==legacy_before and req(noticepath,optional=True) is None
print('PASS: ExMore 4.4.7 vc103 attested and prepared. Active and legacy release records unchanged; no post-update notice. APK SHA256:',sha,'bytes:',size)
