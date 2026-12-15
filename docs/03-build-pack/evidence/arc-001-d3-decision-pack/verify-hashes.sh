#!/usr/bin/env bash
# ARC-001 D-3 decision pack: regenerate and hash, for the owner's own macOS vs Linux comparison (not CI).
# Usage: bash verify-hashes.sh <repo-root> <trial-dir>
#   <trial-dir>: a pnpm project made from arc-001-b0-round2/trial-package.json, trial-pnpm-workspace.yaml and
#   trial-pnpm-lock.yaml (pnpm install --frozen-lockfile). Writes into <trial-dir>/verify/ only.
# stdout: lines starting with "#" describe the host (expected to differ); every other line is "<sha256>  <file>"
# and must be identical on every host.
set -euo pipefail
trap 'echo "verify-hashes.sh: failed at line $LINENO (logs in ${W:-the verify folder})" >&2' ERR
REPO=$(cd "$1" && pwd); TRIAL=$(cd "$2" && pwd)
EV="$REPO/docs/03-build-pack/evidence"; C="$REPO/docs/03-build-pack/contracts"; BIN="$TRIAL/node_modules/.bin"
W="$TRIAL/verify"; mkdir -p "$W"
cd "$TRIAL"
v() { node -p "require('$TRIAL/node_modules/.pnpm/node_modules/$1/package.json').version" 2>/dev/null || node -p "require('$TRIAL/node_modules/$1/package.json').version"; }
HOST=$(node -p 'process.platform+"/"+process.arch'); NODE_V=$(node --version); PNPM_V=$(pnpm --version)
TOOLS=""
for t in orval openapi-typescript zod ajv ajv-formats typescript yaml @redocly/cli; do TV=$(v "$t"); TOOLS="$TOOLS $t $TV"; done
echo "# host $HOST node $NODE_V pnpm $PNPM_V"
echo "# tools${TOOLS}"
node "$EV/arc-001-b0/inventory.mjs" --input "$C/openapi.yaml" --out "$W/inventory" > "$W/inventory.log" 2>&1
B0_INPUT="$C/openapi.yaml" B0_OUT="$W/orval" "$BIN/orval" --config "$EV/arc-001-b0-round2/orval.config.candidate.mjs" > "$W/orval.log" 2>&1
"$BIN/openapi-typescript" "$C/openapi.yaml" --redocly "$C/redocly.generate.yaml" -o "$W/openapi-typescript.ts" > "$W/ots.log" 2>&1
node -e '
const { createHash } = require("node:crypto"); const fs = require("node:fs");
for (const [label, f] of process.argv.slice(1).map((x) => x.split("="))) console.log(createHash("sha256").update(fs.readFileSync(f)).digest("hex") + "  " + label);
' "contracts/openapi.yaml=$C/openapi.yaml" "trial-pnpm-lock.yaml=$TRIAL/pnpm-lock.yaml" \
  "inventory/d4-inventory.csv=$W/inventory/d4-inventory.csv" "inventory/d4-inventory.json=$W/inventory/d4-inventory.json" \
  "inventory/d4-summary.json=$W/inventory/d4-summary.json" "orval-candidate/zod.gen.ts=$W/orval/zod.gen.ts" \
  "openapi-typescript.ts=$W/openapi-typescript.ts"
