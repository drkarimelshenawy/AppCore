#!/usr/bin/env bash
# One-time staging runner executed only inside the existing Cloudflare Workers build.
# It never deploys the inactive version or exports the existing credential.
set -euo pipefail
[[ "${WORKERS_CI:-}" == 1 && "${WORKERS_CI_BRANCH:-}" == feat/appcore-licensing ]]
[[ "$(git rev-parse HEAD)" == b5b841564cb3044ae64397f1a5f7699349cdd795 ]]
D="$(mktemp -d)"
export D
trap 'rm -rf "$D"' EXIT
git clone -q --depth 1 --branch feat/exmore-phase1-licensing https://github.com/drkarimelshenawy/AppCore.git "$D"
[[ "$(git -C "$D" rev-parse HEAD)" == 39285294fe102a385bbbbb4d54e9e0aff224db79 ]]
(cd "$D" && npx --yes --package=esbuild@0.28.2 -- esbuild server/licensing/runtime-worker.mjs --bundle --format=esm --platform=node --external:cloudflare:workers --external:node:* --outfile=candidate.mjs)
(cd "$D" && python3 scripts/test-stage-exmore-licensing-worker.py)
python3 - <<'PY'
import os,json,subprocess
from pathlib import Path
d=Path(os.environ["D"])
token=os.environ.get("CLOUDFLARE_API_TOKEN")
if not token:
    auth=json.loads(subprocess.check_output(["npx","--no-install","wrangler","auth","token","--json"],stderr=subprocess.DEVNULL))
    if auth.get("type") not in ("api_token","oauth") or not auth.get("token"):
        raise SystemExit("Existing build authorization unavailable; no changes")
    token=auth["token"]
subprocess.check_call(["python3",str(d/"scripts/stage-exmore-licensing-worker.py"),"--stage",str(d/"candidate.mjs")],env=dict(os.environ,CLOUDFLARE_API_TOKEN=token))
PY
