#!/usr/bin/env bash
# Local runtime only; no Wrangler deployment or credentials.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
WORKERD="${WORKERD:-workerd}"
ESBUILD="${ESBUILD:-esbuild}"
PORT="${PORT:-18766}"
[[ "$PORT" =~ ^[0-9]{4,5}$ ]] || exit 1
TMP="$(mktemp -d)"
pid=""
trap 'if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi; rm -rf "$TMP"' EXIT
mkdir "$TMP/sql"
"$ESBUILD" "$DIR/runtime-worker.mjs" --bundle --format=esm --platform=node --external:cloudflare:workers --loader:.pem=text --outfile="$TMP/bundle.mjs"
cat >"$TMP/runtime.capnp" <<CFG
using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
 sockets = [(name="http", address="127.0.0.1:$PORT", http=(), service="local-fixture")],
 services = [(name = "local-fixture", worker = (
  compatibilityDate = "2026-12-23", compatibilityFlags = ["nodejs_compat"],
  modules = [(name="bundle.mjs", esModule=embed "bundle.mjs")],
  bindings = [(name="FIXTURES", durableObjectNamespace="LocalFixtureVerifier"),
   (name="PRODUCTION", durableObjectNamespace="IsolatedAttestation"),
   (name="LOCAL_TEST_ONLY", text="yes"), (name="ATTESTATION_ENABLED", text="false")],
  durableObjectNamespaces = [(className="LocalFixtureVerifier", uniqueKey="local-appcore-fixtures", enableSql=true),
   (className="IsolatedAttestation", uniqueKey="local-appcore-production", enableSql=true)],
  durableObjectStorage = (localDisk="storage")
 )), (name="storage", disk=(path="$TMP/sql", writable=true))]
);
CFG
"$WORKERD" serve "$TMP/runtime.capnp" >"$TMP/log" 2>&1 & pid=$!
for i in $(seq 1 50); do
  kill -0 "$pid" 2>/dev/null || { cat "$TMP/log"; exit 1; }
  if curl --noproxy '*' --fail --silent --max-time 3 "http://127.0.0.1:$PORT/local-test" >"$TMP/result.json"; then break; fi
  sleep .2
done
if [[ ! -s "$TMP/result.json" ]]; then cat "$TMP/log"; exit 1; fi
cat "$TMP/result.json"
node -e 'const x=JSON.parse(require("fs").readFileSync(process.argv[1]));if(x.productionDisabled!==503||x.wrongRoute!==403||x.readiness.runtime!==true||x.readiness.configured!==false||x.readiness.enabled!==false||x.total!==12||x.passed!==12)process.exit(1)' "$TMP/result.json"
