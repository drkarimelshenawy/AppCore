#!/usr/bin/env bash
# Local-only runtime acceptance with synthetic users and genuine ES256 signing.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
WORKERD="${WORKERD:-workerd}"
ESBUILD="${ESBUILD:-esbuild}"
PORT="${PORT:-18767}"
[[ "$PORT" =~ ^[0-9]{4,5}$ ]] || exit 1
TMP="$(mktemp -d)"
pid=""
trap 'if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi; rm -rf "$TMP"' EXIT
mkdir "$TMP/sql"
"$ESBUILD" "$DIR/runtime-sqlite-test.mjs" --bundle --format=esm --platform=node --external:cloudflare:workers --outfile="$TMP/bundle.mjs"
cat >"$TMP/runtime.capnp" <<CFG
using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
 sockets = [(name="http", address="127.0.0.1:$PORT", http=(), service="local-fixture")],
 services = [(name = "local-fixture", worker = (
  compatibilityDate = "2026-12-23", compatibilityFlags = ["nodejs_compat"],
  modules = [(name="bundle.mjs", esModule=embed "bundle.mjs")],
  bindings = [(name="FIXTURE", durableObjectNamespace="SqliteFixture"),
   (name="PRODUCTION", durableObjectNamespace="CashTrackerLicenses"),
   (name="LOCAL_TEST_ONLY", text="yes"), (name="LICENSING_ENABLED", text="false")],
  durableObjectNamespaces = [(className="SqliteFixture", uniqueKey="local-licensing-fixture", enableSql=true),
   (className="CashTrackerLicenses", uniqueKey="local-licensing-production", enableSql=true)],
  durableObjectStorage = (localDisk="storage")
 )), (name="storage", disk=(path="$TMP/sql", writable=true))]
);
CFG
start(){
 "$WORKERD" serve "$TMP/runtime.capnp" >"$TMP/log" 2>&1 & pid=$!
 for i in $(seq 1 60); do
  kill -0 "$pid" 2>/dev/null || { cat "$TMP/log"; exit 1; }
  if curl --noproxy '*' --silent --max-time 1 "http://127.0.0.1:$PORT/not-found" >/dev/null; then return; fi
  sleep .2
 done
 cat "$TMP/log";exit 1
}
start
curl --noproxy '*' --fail --silent --show-error --max-time 20 "http://127.0.0.1:$PORT/local-test" >"$TMP/result.json" || { cat "$TMP/log"; exit 1; }
curl --noproxy '*' --fail --silent --show-error --max-time 20 "http://127.0.0.1:$PORT/local-test-exmore" >"$TMP/exmore.json" || { cat "$TMP/log"; exit 1; }
for app in cashtracker exmore; do
 file="$TMP/result.json"; [[ "$app" != exmore ]] || file="$TMP/exmore.json"
 cat "$file"; echo
 node -e 'const x=JSON.parse(require("fs").readFileSync(process.argv[1]));if(x.productionDisabled!==503||x.privatePathDenied!==404||!x.assetProtected||!x.sqlite||x.passed!==70||x.app!==process.argv[2])process.exit(1)' "$file" "$app"
done
kill "$pid";wait "$pid" || true;pid=""
start
curl --noproxy '*' --fail --silent --max-time 5 "http://127.0.0.1:$PORT/persist" >"$TMP/persist.json"
curl --noproxy '*' --fail --silent --show-error --max-time 5 "http://127.0.0.1:$PORT/persist-exmore" >"$TMP/exmore-persist.json"
for app in cashtracker exmore; do
 file="$TMP/persist.json"; [[ "$app" != exmore ]] || file="$TMP/exmore-persist.json"
 cat "$file"; echo
 node -e 'const x=JSON.parse(require("fs").readFileSync(process.argv[1]));if(!x.persisted||!x.isolated||x.app!==process.argv[2])process.exit(1)' "$file" "$app"
done
