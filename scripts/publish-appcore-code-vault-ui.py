#!/usr/bin/env python3
"""Deploy ONLY the three updated AppCore licensing presentation assets, preserving all other live Hosting assets.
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
SOURCE='https://raw.githubusercontent.com/drkarimelshenawy/AppCore/62c5a0f0c7d2bf426470235998f382e500bea5dd/dashboard/'
PATCH={
  'index.html':'ec838faaa03e5b6d16ae722972509a0bc5eec60c301623906de9a99e35cc93e3',
  'app.js':'4c14f996b7072e6349847cd8ffffb967bc1d862718b2df9507f0816d82e9f97a',
  'licensing.mjs':'3f3cb96fbcec0fd8963add5e1a4faaaffc7cbed144e5f5c625deb2bbc18a3af7'
}
BASELINE={
  'index.html':'1122214754e4515df96b4b4f8c1d4f1b71f3d917d715200e8428e37fcbf11ae6',
  'app.js':'2c040df2f0d27ccf37b04a47d43ce096a4b45798e40b9d9a6f65ff6c9edacf59',
  'licensing.mjs':'bcafe935f8dbfa7b0b92fff8120c4e234abd1ea44c971e75af0d3959c54ed953',
  'licensing.css':'1470c82cbafbed289e752a40d049188881f3138b0239181d3301e33efd9b44d1',
  'auth.js':'91d3507f0fcd0f3c67128936bd406dbc6f855ee5190fb3ed3199252e594b40b2',
  'licensing-config.mjs':'46b99d2d3bc30e821c1fa29de731cbe689c03d4f2445da815932503b5513d851',
  'style.css':'cd53702d904a9e41741efede47c28a2862b95992f1945032a7ed5577d4e8ed6a'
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
        data=get_public(HOST+'/'+name+'?baseline=code-vault-1')
        check(sha(data)==digest,'Live site has changed; STOP without publishing: '+name)
    print('VERIFIED 3 pinned presentation assets and 7 live baseline files',flush=True)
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
    print('WILL KEEP',len(oldfiles),'existing files except three designated presentation assets; rollback:',old,flush=True)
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
    release=call('POST',SITE+'/channels/live/releases',params={'versionName':new},json={'message':'AppCore encrypted code vault: three presentation assets only'})
    check(release['version']['name']==new,'Unexpected release version')
    print('RELEASED',new,'ROLLBACK',old,flush=True)
    for name in PATCH:
        for retry in range(4):
            if sha(get_public(HOST+'/'+name+'?verify='+new.split('/')[-1]))==PATCH[name]: break
            time.sleep(3)
        else: raise RuntimeError('Release created, but public verification failed: '+name)
    for name in set(BASELINE)-set(PATCH):
        check(sha(get_public(HOST+'/'+name+'?verify='+new.split('/')[-1]))==BASELINE[name],'Unrelated live asset changed: '+name)
    print('SUCCESS: AppCore encrypted vault interface updated. Three public presentation files verified. Existing configuration unchanged.',flush=True)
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
