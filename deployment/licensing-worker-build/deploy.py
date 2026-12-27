#!/usr/bin/env python3
"""Cloudflare Workers Builds only. Reuse official Build API token; never log it.

Do not call Wrangler deploy on the identity marker. The production-safe
version script checks the exact live Worker, existing bindings, runtime,
bundle, and rollback version before switching deployment.
"""
import json, os, runpy, subprocess, sys
from pathlib import Path
try:
    if os.environ.get("WORKERS_CI") != "1" or os.environ.get("WORKERS_CI_BRANCH") != "feat/appcore-licensing":
        raise RuntimeError("Production Cloudflare build on feat/appcore-licensing required; no changes.")
    account=os.environ.get("CLOUDFLARE_ACCOUNT_ID")
    if account and account!="ec32544909cda91060f2db1f027e2e61":
        raise RuntimeError("Wrong Cloudflare account; no changes.")
    deploy=runpy.run_path(str(Path(__file__).resolve().parents[2]/"scripts/publish-appcore-license-controls.py"))
    token=os.environ.get("CLOUDFLARE_API_TOKEN")
    if not token:
        # Official CLI exposes the credentials provisioned for the build.
        # Keep stdout in process memory and suppress stderr (which may be verbose).
        raw=subprocess.check_output(["npx","--no-install","wrangler","auth","token","--json"],stderr=subprocess.DEVNULL,text=True)
        auth=json.loads(raw)
        if auth.get("type") not in ("api_token","oauth") or not auth.get("token"):
            raise RuntimeError("Build API token unavailable; no changes.")
        token=auth["token"]
    deploy["deploy_worker"](token=token)
except Exception as error:
    print("STOP: "+str(error),file=sys.stderr);sys.exit(1)
