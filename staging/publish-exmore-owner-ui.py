#!/usr/bin/env python3
"""Deploy ONLY the four owner-only ExMore licensing UI assets. Preserve other live Hosting assets.
Uses already authorized Google workload identity, or owner Cloud Shell; no new API credentials.
"""
import argparse, gzip, hashlib, subprocess, sys, time, os
from pathlib import Path
from urllib.parse import urlparse
import json
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError
from urllib.parse import urlencode

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

OPENER=build_opener(NoRedirect())
def http(method,url,headers=None,data=None,timeout=60):
    req=Request(url,method=method,headers=headers or {},data=data)
    try:
        with OPENER.open(req,timeout=timeout) as r: return r.status,r.read()
    except HTTPError as e: return e.code,e.read()

SITE='sites/appcore-2026'
HOST='https://appcore-2026.web.app'
API='https://firebasehosting.googleapis.com/v1beta1/'
SOURCE='https://raw.githubusercontent.com/drkarimelshenawy/AppCore/39285294fe102a385bbbbb4d54e9e0aff224db79/dashboard/'
PRIOR='https://raw.githubusercontent.com/drkarimelshenawy/AppCore/b5b841564cb3044ae64397f1a5f7699349cdd795/dashboard/'
PATCH={'licensing.mjs': 'fe90734c0993bc90209cde91758b900ea397c619baaf0a9cac8444aad18f5fe4', 'index.html': 'a8946a328e9ac6954f25794b1b9f8b21e86388f0428bd01d88920a1997a58d7e', 'auth.js': '618485bd1943ca02dda1b7b7c9bcff9c33e0fc8586b1b58a612a6bc16c3dfa77', 'app.js': '585a0384aca352fd559a5d8ba5a13f837d3f959fc8d40c7d9cb3e0962eec2384'}
BASELINE={'index.html': '607930272253596bd415ef57fa0216c0e3eb9d9418a42ae2bb933d7b6b08c48e', 'app.js': '4a6c83df2e5923ec6364fa33866664abec4dac0bc8214a30d747e63c586de588', 'auth.js': '91d3507f0fcd0f3c67128936bd406dbc6f855ee5190fb3ed3199252e594b40b2', 'licensing.mjs': '6d4c4d2b69094cf33b70d16ab31f547043d8548dbb574130eac58f8c7e65e9ef', 'licensing.css': '1470c82cbafbed289e752a40d049188881f3138b0239181d3301e33efd9b44d1', 'licensing-config.mjs': '46b99d2d3bc30e821c1fa29de731cbe689c03d4f2445da815932503b5513d851', 'style.css': 'cd53702d904a9e41741efede47c28a2862b95992f1945032a7ed5577d4e8ed6a', 'central-release.mjs': '01b8e14affc4ab554359d60c0fd1c25f4178785b3dbfc11023b35bb57d00cc03', 'post-update-notice.mjs': '8bc11c7626eb3eb4cfc25c3e4da16d80ba51455b8ad1b6e465bb3b10fbc8822f', 'release-manager.mjs': 'e4eff968b6a525e192fb7b5cbcf0e0e2395455e8168fb5a5e4aab1e83261b894'}
def check(condition,message):
    if not condition: raise RuntimeError(message)
def sha(data): return hashlib.sha256(data).hexdigest()
def get_public(url):
    status,body=http('GET',url)
    check(200<=status<300,'Public fetch HTTP '+str(status)+' for '+url)
    return body
def verify_assets():
    # Reproducible narrow projection from exact accepted and prior source revisions.
    prior={name:get_public(PRIOR+name) for name in PATCH}
    incoming={name:get_public(SOURCE+name).decode('utf-8') for name in PATCH}
    for name,data in prior.items(): check(sha(data)==BASELINE[name], 'Pinned baseline source mismatch: '+name)
    prior={name:data.decode('utf-8') for name,data in prior.items()}
    def line(text,start): return next(x for x in text.splitlines() if x.startswith(start))
    app=prior['app.js']; a=line(app," if(key==='licensing')"); b=line(incoming['app.js']," if(key==='licensing')")
    check(app.count(a)==1,'Ambiguous licensing route')
    auth=prior['auth.js']; k='window.appcoreLicensing=async'; start=auth.index(k); newstart=incoming['auth.js'].index(k)
    check(auth[start:].strip().endswith('};') and incoming['auth.js'][newstart:].strip().endswith('};'),'Unexpected auth route')
    index=prior['index.html'].replace('app.js?v=license-auto-trial-1','app.js?v=exmore-owner-ui-1').replace('auth.js?v=post-update-notice-2','auth.js?v=exmore-owner-ui-1')
    lic=incoming['licensing.mjs'].replace("'CashTracker · حساب Google وجهاز واحد، مرة واحدة. لا تؤثر على التراخيص اليدوية أو الكاملة.'","appName+' · حساب Google وجهاز واحد، مرة واحدة. لا تؤثر على التراخيص اليدوية أو الكاملة.'")
    lic=lic.replace("'دائم بلا انتهاء؛ يظل قابلًا للإلغاء أو الإيقاف، مع صلاحية أوفلاين محدودة. النسخة الحالية من CashTracker قد تعرض تاريخًا بعيدًا حتى تحديثها القادم.'","'دائم بلا انتهاء؛ يظل قابلًا للإلغاء أو الإيقاف، مع صلاحية أوفلاين محدودة.'+(appName==='CashTracker'?' النسخة الحالية من CashTracker قد تعرض تاريخًا بعيدًا حتى تحديثها القادم.':'')")
    values={k:v.encode('utf-8') for k,v in {'app.js':app.replace(a,b),'auth.js':auth[:start]+incoming['auth.js'][newstart:],'index.html':index,'licensing.mjs':lic}.items()}
    for name, data in values.items():
        check(sha(data)==PATCH[name], 'Pinned source mismatch: '+name)
    for name,digest in BASELINE.items():
        data=get_public(HOST+'/'+name+'?baseline=code-vault-1')
        check(sha(data)==digest,'Live site has changed; STOP without publishing: '+name)
    print('VERIFIED 4 pinned licensing presentation assets and 10 live baseline files',flush=True)
    return values

def deploy(values):
    # Credentials stay in Cloud Shell process memory. Never sent to GitHub or printed.
    token=os.environ.get('GOOGLE_ACCESS_TOKEN','').strip() or subprocess.check_output(['gcloud','auth','print-access-token','--quiet'],text=True).strip()
    check(bool(token),'Cloud Shell authorization missing')
    auth={'Authorization':'Bearer '+token}
    def call(method,path,params=None,**kwargs):
        url=API+path
        if params: url+='?'+urlencode(params)
        headers=dict(auth)
        data=None
        if 'json' in kwargs:
            data=json.dumps(kwargs['json']).encode()
            headers['Content-Type']='application/json'
        status,body=http(method,url,headers,data)
        check(200<=status<300,'Firebase Hosting API returned HTTP '+str(status)+' for '+path)
        return json.loads(body)
    def live():
        return call('GET',SITE+'/channels/live/releases',params={'pageSize':1})['releases'][0]['version']['name']
    def files(version):
        out={}; page=None
        while True:
            query={'pageSize':1000}
            if page: query['pageToken']=page
            res=call('GET',version+'/files',params=query)
            for f in res.get('files',[]):
                check(f.get('status')=='ACTIVE','Hosting file not active: '+f['path'])
                out[f['path']]=f['hash']
            page=res.get('nextPageToken')
            if not page: return out
    old=live()
    v=call('GET',old)
    oldfiles=files(old)
    check(old.startswith(SITE+'/versions/'),'Unexpected live site')
    check(v['status']=='FINALIZED','Current release is not finalized')
    check(isinstance(v['config'],dict),'Missing live config')
    check(all('/'+name in oldfiles for name in BASELINE),'Unexpected live manifest')
    # Recheck after reading the authenticated manifest, before modifying anything.
    for name,digest in BASELINE.items():
        check(sha(get_public(HOST+'/'+name+'?baseline='+old.split('/')[-1]))==digest,'Live content changed: '+name)
    wanted=oldfiles.copy(); blobs={}
    for name,data in values.items():
        compressed=gzip.compress(data,mtime=0)
        digest=sha(compressed)
        blobs[digest]=compressed
        wanted['/'+name]=digest
    changed={name for name in set(oldfiles)|set(wanted) if oldfiles.get(name)!=wanted.get(name)}
    check(changed=={'/'+name for name in PATCH},'Unexpected changes to manifest')
    print('WILL KEEP',len(oldfiles),'existing files except four designated licensing UI assets; rollback:',old,flush=True)
    new=call('POST',SITE+'/versions',json={'config':v['config']})['name']
    check(new.startswith(SITE+'/versions/'),'Unexpected created version')
    print('CREATED',new,flush=True)
    items=list(wanted.items())
    for i in range(0,len(items),1000):
        pop=call('POST',new+':populateFiles',json={'files':dict(items[i:i+1000])})
        hashes=pop.get('uploadRequiredHashes',[])
        check(set(hashes)<=set(blobs),'Unchanged Hosting blob missing; no release')
        if hashes:
            dest=pop['uploadUrl']
            p=urlparse(dest)
            check(p.scheme=='https' and p.hostname=='upload-firebasehosting.googleapis.com' and p.path=='/upload/'+new+'/files','Unexpected Firebase upload URL')
            for digest in hashes:
                status,_=http('POST',dest+'/'+digest,{**auth,'Content-Type':'application/octet-stream'},blobs[digest],timeout=90)
                check(200<=status<300,'Hosting upload failed: HTTP '+str(status))
    newv=call('PATCH',new,params={'updateMask':'status'},json={'status':'FINALIZED'})
    check(newv['status']=='FINALIZED','New version not finalized')
    check(newv['config']==v['config'],'Hosting configuration changed; no release')
    check(files(new)==wanted,'Hosting file manifest changed; no release')
    check(live()==old,'Live release changed concurrently; no release')
    release=call('POST',SITE+'/channels/live/releases',params={'versionName':new},json={'message':'ExMore owner test: four isolated licensing UI assets only'})
    check(release['version']['name']==new,'Unexpected release version')
    print('RELEASED',new,'ROLLBACK',old,flush=True)
    for name in PATCH:
        for retry in range(4):
            if sha(get_public(HOST+'/'+name+'?verify='+new.split('/')[-1]))==PATCH[name]: break
            time.sleep(3)
        else: raise RuntimeError('Release created, but public verification failed: '+name)
    for name in set(BASELINE)-set(PATCH):
        check(sha(get_public(HOST+'/'+name+'?verify='+new.split('/')[-1]))==BASELINE[name],'Unrelated live asset changed: '+name)
    print('SUCCESS: ExMore/CashTracker owner selector verified. Four UI files only; existing configuration unchanged.',flush=True)
    print(HOST+'/#licensing',flush=True)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--deploy',action='store_true',help='Publish to live AppCore Hosting')
    args=ap.parse_args()
    data=verify_assets()
    if args.deploy: deploy(data)
    else: print('No Firebase changes made.')
if __name__=='__main__':
    try: main()
    except Exception as ex:
        print('STOP:',str(ex),file=sys.stderr)
        sys.exit(1)
