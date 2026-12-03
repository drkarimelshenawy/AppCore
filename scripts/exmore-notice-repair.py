"""Owner-authorized one-time module repair for ExMore build 89. Never publishes or sends."""
import hashlib, json, os, time, urllib.request, urllib.error, uuid

DB = 'projects/appcore-2026/databases/(default)/documents'
BASE = 'https://firestore.googleapis.com/v1/' + DB
REQUIRED = ('notifications', 'releases')

def request(path, body=None, optional=False):
    req = urllib.request.Request(BASE + path,
        data=None if body is None else json.dumps(body).encode(),
        headers={'Authorization': 'Bearer ' + os.environ['DATA_TOKEN'],
                 'Content-Type': 'application/json', 'Cache-Control': 'no-cache'})
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            return json.load(response)
    except urllib.error.HTTPError as e:
        if optional and e.code == 404:
            return None
        raise RuntimeError(f'Firestore HTTP {e.code}: {path}') from None

def field(doc, key, kind):
    return doc.get('fields', {}).get(key, {}).get(kind)

def modules(doc):
    raw = doc.get('fields', {}).get('modules')
    if raw is None:
        return []
    assert 'arrayValue' in raw, 'Unexpected module configuration'
    values = raw['arrayValue'].get('values', [])
    assert all(set(v) == {'stringValue'} and isinstance(v['stringValue'], str) for v in values)
    return [v['stringValue'] for v in values]

def check_release():
    release = request('/simpleReleases/exmore_android_production')
    for key, expected in {'projectId':'exmore','platform':'android','channel':'production','state':'published','versionName':'4.4.10'}.items():
        assert field(release,key,'stringValue') == expected, 'Current release differs; refusing targeted repair'
    assert int(field(release,'versionCode','integerValue')) == 89
    assert field(release,'stopped','booleanValue') is False
    assert 0 <= int(field(release,'availableAt','integerValue')) <= int(time.time()*1000)
    return release

def main():
    release = check_release()
    app = request('/apps/exmore')
    before = modules(app)
    missing = [m for m in REQUIRED if m not in before]
    print('Missing required ExMore modules before repair:', ', '.join(missing) or 'none')
    if missing:
        request(':commit', {'writes':[{'update':{'name':DB+'/apps/exmore','fields':{'modules':{'arrayValue':{'values':[{'stringValue':m} for m in before+missing]}}}},
            'updateMask':{'fieldPaths':['modules']},
            'updateTransforms':[{'fieldPath':'updatedAt','setToServerValue':'REQUEST_TIME'}],
            'currentDocument':{'updateTime':app['updateTime']}}]})
    after = modules(request('/apps/exmore'))
    assert all(m in after for m in before+list(REQUIRED)), 'Module verification failed'
    assert check_release()['updateTime'] == release['updateTime'], 'Release changed concurrently'
    raw = bytearray(hashlib.sha256(b'appcore-update-v2:exmore:89').digest()[:16])
    raw[6] = (raw[6] & 15) | 0x50
    raw[8] = (raw[8] & 63) | 0x80
    notice = request('/simpleBroadcastJobs/'+str(uuid.UUID(bytes=bytes(raw))), optional=True)
    print('Verified notification and release modules enabled; release 89 unchanged.')
    if notice is None:
        print('Automatic notice job: not recorded')
    else:
        assert field(notice,'projectId','stringValue') == 'exmore' and int(field(notice,'versionCode','integerValue')) == 89
        print('Automatic notice job status:', field(notice,'status','stringValue'))
    print('No notification dispatched by this repair.')

if __name__ == '__main__':
    main()
