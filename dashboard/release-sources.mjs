export const releaseSources = Object.freeze({
  exmore: {repo:'todo-shift-android', package:'com.exmore.app'},
  altabloh: {repo:'3al-Tabloh', package:'com.altabloh.app', web:'https://al-tabloh.web.app'},
  sona3: {repo:'Sona3', package:'com.sona3.app', web:'https://sona3.pages.dev'},
  hatchtracker: {repo:'HatchTracker', package:'com.hatchtracker.app'},
  cashtracker: {repo:'CashTracker', package:'com.cashtracker.app'}
});

export async function discoverReleases(project, fetcher = fetch) {
  if(project!=='altabloh')return discoverSourceReleases(project,fetcher);
  let direct=[],error;
  try{direct=await discoverSourceReleases(project,fetcher)}catch(e){error=e}
  let central=[];
  try{
    const r=await fetcher('https://api.github.com/repos/drkarimelshenawy/AppCore/releases?per_page=100',{redirect:'error',signal:AbortSignal.timeout(10000),headers:{Accept:'application/vnd.github+json'}});
    if(!r.ok)throw Error('GitHub distribution HTTP '+r.status);
    const rows=await r.json();if(!Array.isArray(rows))throw Error('Invalid distribution list');
    central=rows.flatMap(row=>{
      const match=/^appcore-altabloh-([a-f0-9]{64})$/.exec(row.tag_name||'');
      if(!match||row.draft||row.prerelease||!Number.isSafeInteger(row.id)||row.id<1||!Array.isArray(row.assets)||row.assets.length!==1)return [];
      const a=row.assets[0],url='https://github.com/drkarimelshenawy/AppCore/releases/download/'+row.tag_name+'/signed.apk';
      if(a.name!=='signed.apk'||a.state!=='uploaded'||a.browser_download_url!==url||a.digest!=='sha256:'+match[1]||!Number.isSafeInteger(a.id)||a.id<1||!Number.isSafeInteger(a.size)||a.size<1||a.size>90*1024*1024)return [];
      const label=typeof row.name==='string'&&/^3al-Tabloh [0-9.]+ \([0-9]+\)$/.test(row.name)?row.name:'3al-Tabloh — '+match[1].slice(0,12);
      return [{url,name:label,tag:row.tag_name,digest:a.digest,size:a.size,releaseId:row.id,assetId:a.id}];
    });
  }catch(e){if(!direct.length)throw e;}
  if(!central.length&&!direct.length&&error&&error.message!=='GitHub HTTP 404')throw error;
  return [...central,...direct];
}

async function discoverSourceReleases(project, fetcher = fetch) {
  const source = releaseSources[project];
  if (!source) throw Error('Unsupported project');
  const response = await fetcher('https://api.github.com/repos/drkarimelshenawy/' + source.repo + '/releases?per_page=20', {
    redirect:'error', signal:AbortSignal.timeout(10000), headers:{Accept:'application/vnd.github+json'}
  });
  if (!response.ok) throw Error('GitHub HTTP ' + response.status);
  const releases = await response.json();
  if (!Array.isArray(releases)) throw Error('Invalid GitHub release list');
  return releases.filter(r => !r.draft && !r.prerelease).flatMap(r => (r.assets || []).flatMap(asset => {
    if (asset.state !== 'uploaded' || !/^[a-zA-Z0-9._-]+\.apk$/.test(asset.name) || !/^[a-zA-Z0-9._-]+$/.test(r.tag_name)) return [];
    const url = 'https://github.com/drkarimelshenawy/' + source.repo + '/releases/download/' + r.tag_name + '/' + asset.name;
    if (asset.browser_download_url !== url) return [];
    return [{url, name:asset.name, tag:r.tag_name, digest:asset.digest, size:asset.size}];
  }));
}

export function matchAttestation(candidate, attestations) {
  return attestations.find(a => a.url === candidate.url && a.size === candidate.size && 'sha256:' + a.sha256 === candidate.digest);
}

export async function inspectSelectedApk(file, records, cryptoImpl = globalThis.crypto) {
  if (!file || !/\.apk$/i.test(file.name) || file.size < 1 || file.size > 100 * 1024 * 1024) throw Error('Invalid APK size or extension');
  const candidates = records.filter(v => v.size === file.size);
  if (!candidates.length) throw Error('APK does not match a verified release');
  const bytes = await cryptoImpl.subtle.digest('SHA-256', await file.arrayBuffer());
  const digest = Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('');
  const release = candidates.find(v => v.sha256 === digest);
  if (!release) throw Error('APK does not match a verified release');
  return release;
}

export async function verifyWebMarker(project, fetcher = fetch) {
  const host = releaseSources[project]?.web;
  if (!host) throw Error('Web not supported');
  const url = host + '/version.json';
  const response = await fetcher(url, {cache:'no-store', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(10000)});
  if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('Content-Type') || '')) throw Error('Web version marker unavailable');
  const raw = await response.text();
  if (raw.length > 4096) throw Error('Invalid Web version marker');
  const v = JSON.parse(raw);
  if (v.schemaVersion !== 2 || v.projectId !== project || v.platform !== 'web' ||
      !Number.isSafeInteger(v.versionCode) || v.versionCode < 1 || v.versionCode > 2100000000 ||
      !/^[a-zA-Z0-9._+-]{1,50}$/.test(v.versionName)) throw Error('Invalid Web version marker');
  return {versionCode:v.versionCode, versionName:v.versionName, url};
}
