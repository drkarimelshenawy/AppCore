#!/usr/bin/env python3
"""ExMore phase-one licensing Worker: inspect or upload INACTIVE version only.
Uses the existing Worker account and scoped API credential. No deployment,
bindings mutation, dashboard release, or secret rotation. Never logs tokens.
"""
import argparse
import base64
import hashlib
import json
import os
import re
from pathlib import Path
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError

ACCOUNT = 'ec32544909cda91060f2db1f027e2e61'
WORKER = 'bae5cafdad0a40fca8daf35f9878161b'
API = f'https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/workers/'
VERSIONS = f'workers/{WORKER}/versions'
DEPLOYMENTS = 'scripts/appcore-licensing/deployments'
CANDIDATE_SHA = 'd6d57dd69a6cfca4e682e95681065f49f941525758349f00eef8b48f0b22b082'
BASELINE_SHA = '41941b0a43abf4cc303433909a026d39284da849d0768aee7243e2e534e62d24'
EXPECTED = {
    'ADMIN_ASSETS':'assets','LICENSING_ENABLED':'plain_text',
    'LICENSING_FIREBASE_API_KEY':'plain_text','LICENSING_OWNER_TEST_ENABLED':'plain_text',
    'LICENSING_OWNER_UID':'plain_text','LICENSING_SIGNING_KID':'plain_text',
    'LICENSING_SIGNING_PKCS8':'secret_text','LICENSING_SIGNING_SPKI':'plain_text',
    'LICENSING_STATUS_ENABLED':'plain_text','ATTESTATION_VERIFIER':'service',
    'LICENSING_DATABASE':'durable_object_namespace','LICENSING_RATE_LIMITER':'ratelimit',
    'LICENSING_CODE_VAULT_KEY':'secret_text',
}
SETTINGS = ('compatibility_date','compatibility_flags','limits','usage_model','placement',
            'assets','containers','durable_objects')

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None

def check(ok, message):
    if not ok: raise RuntimeError(message)

def sha(data): return hashlib.sha256(data).hexdigest()

def bindings(version):
    rows = version.get('bindings')
    check(isinstance(rows,list),'Bindings unavailable')
    result = {row['name']:row for row in rows}
    check(len(result)==len(rows),'Duplicate binding')
    return result

def safe_binding(row):
    if row['type']=='secret_text': return {'name':row['name'],'type':row['type']}
    return row

def active(call):
    result = call('GET',DEPLOYMENTS)
    deployments = result.get('deployments') if isinstance(result,dict) else result
    check(isinstance(deployments,list) and deployments,'No active deployment')
    versions = deployments[0].get('versions')
    check(isinstance(versions,list) and len(versions)==1 and versions[0]['percentage']==100,
          'Not a single 100% active version')
    v = versions[0]['version_id']
    check(re.fullmatch(r'[0-9a-f-]{36}',v),'Invalid version identifier')
    return v

def code_module(version):
    modules=version.get('modules')
    check(isinstance(modules,list) and version.get('main_module')=='index.mjs','Unexpected module layout')
    entries=[m for m in modules if m.get('name')=='index.mjs']
    check(len(entries)==1,'Missing or duplicate code module')
    check(all(m.get('name') in ('index.mjs','_headers','_redirects') for m in modules),'Unexpected module')
    return base64.b64decode(entries[0]['content_base64'],validate=True)

def validate_baseline(version):
    bs=bindings(version)
    check({k:v['type'] for k,v in bs.items()}==EXPECTED,'Unexpected binding types/names')
    check(bs['LICENSING_ENABLED'].get('text')=='true' and bs['LICENSING_STATUS_ENABLED'].get('text')=='true',
          'Existing CashTracker service flags differ')
    check(bs['LICENSING_DATABASE'].get('class_name')=='CashTrackerLicenses','Database namespace class changed')
    check(version.get('compatibility_date') and not version.get('containers'),'Unexpected runtime')
    return bs

def directives(version):
    return [m for m in version['modules'] if m['name'] in ('_headers','_redirects')]

def validate_candidate(old,new,bundle):
    prev=validate_baseline(old)
    cur=bindings(new)
    check(set(prev)==set(cur),'Candidate binding set changed')
    for k in prev: check(safe_binding(prev[k])==safe_binding(cur[k]),'Candidate changed binding '+k)
    for k in SETTINGS: check(old.get(k)==new.get(k),'Candidate changed runtime setting '+k)
    check(code_module(new)==bundle and directives(old)==directives(new),'Candidate module mismatch')
    check(not (new.get('durable_objects') or {}).get('errors'),'DO reconciliation errors')

def inspect(call):
    old_id=active(call)
    old=call('GET',VERSIONS+'/'+old_id+'?include=modules')
    validate_baseline(old)
    latest=call('GET',VERSIONS+'/latest')
    return old_id,old,latest['id']

def stage(call,bundle):
    check(sha(bundle)==CANDIDATE_SHA,'Candidate bundle checksum mismatch')
    old_id,old,latest=inspect(call)
    check(latest==old_id,'Inactive newer version exists; stopping before upload')
    check(sha(code_module(old))==BASELINE_SHA,'Live code differs from pinned baseline; stopping')
    check(active(call)==old_id,'Concurrent deployment; stopping')
    payload={
        'main_module':'index.mjs',
        'modules':[{'name':'index.mjs','content_type':'application/javascript+module',
                    'content_base64':base64.b64encode(bundle).decode()},*directives(old)],
        'annotations':{'workers/message':'ExMore phase 1 — INACTIVE candidate only'},
    }
    # This is the sole write in this tool. No POST deployments endpoint exists.
    new_id=call('PATCH',VERSIONS+'/latest?deploy=false',payload)['id']
    check(re.fullmatch(r'[0-9a-f-]{36}',new_id) and new_id!=old_id,'Invalid candidate ID')
    new=call('GET',VERSIONS+'/'+new_id+'?include=modules')
    validate_candidate(old,new,bundle)
    check(active(call)==old_id,'Unexpected active deployment change; STOP')
    return old_id,new_id

def api_call(token):
    opener=build_opener(NoRedirect())
    def call(method,route,payload=None):
        check(method in ('GET','PATCH'),'Unexpected HTTP method')
        check(method!='PATCH' or route==VERSIONS+'/latest?deploy=false','Only inactive uploads allowed')
        req=Request(API+route,method=method,data=json.dumps(payload).encode() if payload else None,
                    headers={'Authorization':'Bearer '+token,'Content-Type':'application/merge-patch+json'})
        try:
            with opener.open(req,timeout=60) as res: result=json.loads(res.read())
        except HTTPError as exc:
            raise RuntimeError(f'HTTP {exc.code} for {method} {route}') from None
        check(result.get('success') is True,'Cloudflare refused operation')
        return result['result']
    return call

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stage',type=Path,help='Exact pinned bundle to upload without deployment')
    args=parser.parse_args()
    token=os.environ.get('CLOUDFLARE_API_TOKEN','').strip()
    check(bool(token),'Existing scoped Cloudflare API credential unavailable; no changes')
    call=api_call(token)
    if args.stage:
        old,new=stage(call,args.stage.read_bytes())
        print('Verified inactive version:',new,'unchanged active:',old)
    else:
        old_id,old,latest=inspect(call)
        print('Active:',old_id,'latest:',latest,'code SHA256:',sha(code_module(old)),
              'binding names:',','.join(sorted(bindings(old))))
if __name__=='__main__':
    try: main()
    except Exception as exc: raise SystemExit('STOP: '+str(exc)) from None
