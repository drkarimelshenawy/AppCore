#!/usr/bin/env python3
"""Deploy ONLY the six AppCore licensing dashboard files, preserving all other live Hosting assets.
Runs on approved AppCore command-center workflow with the existing scoped identity.
"""
import argparse, gzip, hashlib, os, subprocess, sys, time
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
PATCH={'index.html': '99cecc9cee368b697211b7bc495744fb28edbf73d97c1b08c4b253ad2289c945', 'app.js': 'b021f1c5393d600db91c67c6422f166920bf31d8ccd3e08a1de30d39270598c3', 'auth.js': '1995ebad4d988727b43fb5b428efc570ee3dc8f21055ff058f1833adeab9fd1b', 'post-update-notice.mjs': '0a667d6976c81b5fcfa22ec594aaf34c35203327e59e64ddd6b2f09daa2d215f', 'central-release.mjs': '7b80cc19956b843019c781d80e8dd03c1dbd09b5fa3d1aa5e63c75ce8ec93bf1', 'release-manager.mjs': '916c53ad002dbaf2592892e42b3e5a68951dc5d8e4c35a23b3aed486d62317af'}
BASELINE={'index.html': 'a8946a328e9ac6954f25794b1b9f8b21e86388f0428bd01d88920a1997a58d7e', 'app.js': '585a0384aca352fd559a5d8ba5a13f837d3f959fc8d40c7d9cb3e0962eec2384', 'auth.js': '618485bd1943ca02dda1b7b7c9bcff9c33e0fc8586b1b58a612a6bc16c3dfa77', 'post-update-notice.mjs': '8bc11c7626eb3eb4cfc25c3e4da16d80ba51455b8ad1b6e465bb3b10fbc8822f', 'central-release.mjs': '01b8e14affc4ab554359d60c0fd1c25f4178785b3dbfc11023b35bb57d00cc03', 'release-manager.mjs': 'e4eff968b6a525e192fb7b5cbcf0e0e2395455e8168fb5a5e4aab1e83261b894', 'licensing.mjs': 'fe90734c0993bc90209cde91758b900ea397c619baaf0a9cac8444aad18f5fe4', 'licensing.css': '1470c82cbafbed289e752a40d049188881f3138b0239181d3301e33efd9b44d1', 'licensing-config.mjs': '46b99d2d3bc30e821c1fa29de731cbe689c03d4f2445da815932503b5513d851'}
def check(condition,message):
    if not condition: raise RuntimeError(message)
def sha(data): return hashlib.sha256(data).hexdigest()
def get_public(url):
    status,body=http('GET',url)
    check(200<=status<300,'Public fetch HTTP '+str(status)+' for '+url)
    return body
def verify_assets():
    values={name:Path("dashboard",name).read_bytes() for name in PATCH}
    for name, data in values.items():
        check(sha(data)==PATCH[name], 'Pinned source mismatch: '+name)
    for name,digest in BASELINE.items():
        data=get_public(HOST+'/'+name+'?baseline=licensing-owner-1')
        check(sha(data)==digest,'Live site has changed; STOP without publishing: '+name)
    print('VERIFIED 6 pinned files and 4 live baseline files',flush=True)
    return values

def deploy(values):
    # Credentials stay in Cloud Shell process memory. Never sent to GitHub or printed.
    token=os.environ.get('GOOGLE_ACCESS_TOKEN','').strip()
    check(bool(token),'Approved deployment identity unavailable')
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
    print('WILL KEEP',len(oldfiles),'existing files except six designated assets; rollback:',old,flush=True)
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
    release=call('POST',SITE+'/channels/live/releases',params={'versionName':new},json={'message':'ExMore exact-build notices: six reviewed dashboard files only'})
    check(release['version']['name']==new,'Unexpected release version')
    print('RELEASED',new,'ROLLBACK',old,flush=True)
    for name in PATCH:
        for retry in range(4):
            if sha(get_public(HOST+'/'+name+'?verify='+new.split('/')[-1]))==PATCH[name]: break
            time.sleep(3)
        else: raise RuntimeError('Release created, but public verification failed: '+name)
    for name in set(BASELINE)-set(PATCH):
        check(sha(get_public(HOST+'/'+name+'?verify='+new.split('/')[-1]))==BASELINE[name],'Unrelated licensing asset changed: '+name)
    print('SUCCESS: ExMore notice dashboard published; all six assets verified, unchanged manifest and Hosting configuration.',flush=True)
    print(HOST+'/#licensing',flush=True)


def verify_rules():
    token=os.environ.get('GOOGLE_ACCESS_TOKEN','').strip()
    check(bool(token),'Approved deployment identity unavailable')
    auth={'Authorization':'Bearer '+token}
    api='https://firebaserules.googleapis.com/v1/'
    def call(path):
        status,data=http('GET',api+path,auth)
        check(status==200,'Firestore rules read failed HTTP '+str(status))
        return json.loads(data)
    current=call('projects/appcore-2026/releases/cloud.firestore')
    files=call(current['rulesetName'])['source']['files']
    check(len(files)==1,'Multiple live rules files: no deployment')
    actual=files[0]['content'].replace('\r\n','\n').strip()
    intended=Path('firestore.rules').read_text().strip()
    prior=subprocess.check_output(['git','show','4ea46bb3b7929d3d47cfacba5a025a6cb50353dd:firestore.rules'],text=True).strip()
    marker='  match /exmorePostUpdateNotices/{build} {'
    end='  // Owner-only immutable archive:'
    check(intended.count(marker)==1,'Expected one ExMore-only rule block')
    block=intended[intended.index(marker):intended.index(end,intended.index(marker))]
    check(intended.replace(block,'')==prior,'Non-ExMore rules changed: stop')
    if actual==intended or (actual.count(marker)==1 and block in actual):
        print('ExMore exact rules already live; no Firestore write',flush=True)
        return
    check(actual==prior,'Unknown live Firestore rules; refusing overwrite')
    # Existing workflow credentials are used by Firebase CLI. No document operations.
    subprocess.run(['firebase','deploy','--only','firestore:rules','--project','appcore-2026','--non-interactive'],check=True)
    new=call('projects/appcore-2026/releases/cloud.firestore')
    result=call(new['rulesetName'])['source']['files']
    check(len(result)==1 and result[0]['content'].strip()==intended,'Live rule verification failed')
    print('ExMore-only additive rule verified live',flush=True)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--deploy',action='store_true',help='Publish to live AppCore Hosting')
    args=ap.parse_args()
    data=verify_assets()
    if args.deploy:
        verify_rules()
        deploy(data)
    else: print('No Firebase changes made.')
if __name__=='__main__':
    try: main()
    except Exception as ex:
        print('STOP:',str(ex),file=sys.stderr)
        sys.exit(1)
