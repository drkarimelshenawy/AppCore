#!/usr/bin/env python3
"""Deploy ONLY the six AppCore licensing dashboard files, preserving all other live Hosting assets.
Run in the owner's authenticated Google Cloud Shell. No service-account key, billing, or CI.
"""
import argparse, gzip, hashlib, subprocess, sys, time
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
SOURCE='https://raw.githubusercontent.com/drkarimelshenawy/AppCore/f4a557b7a99f8e367e7e65ccabd424f95cea3b67/dashboard/'
PATCH={
'index.html':'525200f2f94508c29e845d37b84a592ade21b83df9ab229917b760720b354d65',
'app.js':'1d533415a884d25c7c17c0eec26e931e4d0996191721f3dece4fc79383e4a791',
'auth.js':'91d3507f0fcd0f3c67128936bd406dbc6f855ee5190fb3ed3199252e594b40b2',
'licensing.mjs':'3d87ff7a41fac85eb96760a5775984f3bc4379fe817d68bcce5da8606b4e0eda',
'licensing-config.mjs':'46b99d2d3bc30e821c1fa29de731cbe689c03d4f2445da815932503b5513d851',
'licensing.css':'44cc73c464d298fc03d89f758aa794fd85cdefef2955e2ca490a65448534fb87',
}
BASELINE={
'index.html':'39571c85487f7ab3ec70bd16a8b09eca1d74b972aa261aba9239542e965badfd',
'app.js':'7964fe900f07911b55a164d3d208fe5e8e3ba931ca8ffeb2cfb4a6eab6fdcd32',
'auth.js':'c941df2f50004a7936420b710c5532ba129903fcabd871f5b07e0ea56e096f0a',
'style.css':'cd53702d904a9e41741efede47c28a2862b95992f1945032a7ed5577d4e8ed6a',
}
def check(condition,message):
    if not condition: raise RuntimeError(message)
def sha(data): return hashlib.sha256(data).hexdigest()
def get_public(url):
    status,body=http('GET',url)
    check(200<=status<300,'Public fetch HTTP '+str(status)+' for '+url)
    return body
def verify_assets():
    values={name:get_public(SOURCE+name) for name in PATCH}
    for name, data in values.items():
        check(sha(data)==PATCH[name], 'Pinned source mismatch: '+name)
    for name,digest in BASELINE.items():
        data=get_public(HOST+'/'+name+'?baseline=licensing-owner-1')
        check(sha(data)==digest,'Live site has changed; STOP without publishing: '+name)
    print('VERIFIED 6 pinned files and 4 live baseline files',flush=True)
    return values

def deploy(values):
    # Credentials stay in Cloud Shell process memory. Never sent to GitHub or printed.
    token=subprocess.check_output(['gcloud','auth','print-access-token','--quiet'],text=True).strip()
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
    release=call('POST',SITE+'/channels/live/releases',params={'versionName':new},json={'message':'AppCore owner-only licensing tab: six dashboard files only'})
    check(release['version']['name']==new,'Unexpected release version')
    print('RELEASED',new,'ROLLBACK',old,flush=True)
    for name in PATCH:
        for retry in range(4):
            if sha(get_public(HOST+'/'+name+'?verify='+new.split('/')[-1]))==PATCH[name]: break
            time.sleep(3)
        else: raise RuntimeError('Release created, but public verification failed: '+name)
    check(sha(get_public(HOST+'/style.css?verify='+new.split('/')[-1]))==BASELINE['style.css'],'Unrelated CSS changed')
    print('SUCCESS: AppCore licensing published. All six public files verified. Existing configuration unchanged.',flush=True)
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
