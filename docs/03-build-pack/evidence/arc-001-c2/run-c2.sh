#!/usr/bin/env bash
# ARC-001-C2 runner (architect-run evidence; not pipeline code; never run in CI). Same steps on macOS and in the
# pinned Linux containers. Writes nothing to either repo.
#
# Usage: run-c2.sh <c2-repo> <round2-repo> <c1-openapi.yaml> <trial-dir> <run-name>
#   <c2-repo>     : this branch (the revised contract).
#   <round2-repo> : PR #9 checked out at de837d9 (the round-2 scripts and candidate config; not on main yet).
#   <c1-openapi>  : the C-1 contract (main 59fc319), for the negative control.
#   <trial-dir>   : scratch pnpm project from PR #9's trial-package.json / trial-pnpm-workspace.yaml /
#                   trial-pnpm-lock.yaml (pnpm install --frozen-lockfile).
set -u
REPO=$(cd "$1" && pwd); R2=$(cd "$2" && pwd); C1IN=$3; TRIAL=$(cd "$4" && pwd); RUN=$5
EV2="$R2/docs/03-build-pack/evidence/arc-001-b0-round2"; EV1="$R2/docs/03-build-pack/evidence/arc-001-b0"
EVC2="$REPO/docs/03-build-pack/evidence/arc-001-c2"; CONTRACTS="$REPO/docs/03-build-pack/contracts"
W="$TRIAL/$RUN"; BIN="$TRIAL/node_modules/.bin"; CAND="$EV2/orval.config.candidate.mjs"
mkdir -p "$W/in" "$W/out" "$W/logs" "$W/results"
cd "$TRIAL" || exit 2
: > "$W/steps.tsv"; : > "$W/hashes.tsv"
sha() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
step() { local name=$1; shift; "$@" > "$W/logs/$name.log" 2>&1; local c=$?; printf '%s\t%s\n' "$name" "$c" >> "$W/steps.tsv"; return 0; }
hash() { printf '%s\t%s\n' "$1" "$(sha "$2")" >> "$W/hashes.tsv"; }
for t in node pnpm; do printf 'version\t%s\t%s\n' "$t" "$($t --version)" >> "$W/steps.tsv"; done
printf 'platform\t%s\n' "$(node -p 'process.platform+"/"+process.arch')" >> "$W/steps.tsv"
for p in orval @orval/zod @orval/core openapi-typescript @redocly/cli zod ajv ajv-formats typescript yaml esbuild; do
  printf 'installed\t%s\t%s\n' "$p" "$(node -p "require('$TRIAL/node_modules/.pnpm/node_modules/$p/package.json').version" 2>/dev/null || node -p "require('$TRIAL/node_modules/$p/package.json').version")" >> "$W/steps.tsv"
done
if locale -a 2>/dev/null | grep -qi '^tr_TR\.utf-\?8$'; then printf 'locale\ttr_TR.UTF-8\tpresent\n' >> "$W/steps.tsv"; else printf 'locale\ttr_TR.UTF-8\tabsent\n' >> "$W/steps.tsv"; fi
printf 'lockfile\t%s\n' "$(sha "$TRIAL/pnpm-lock.yaml")" >> "$W/steps.tsv"
cp "$CONTRACTS/openapi.yaml" "$W/in/c2.yaml"; cp "$C1IN" "$W/in/c1.yaml"
hash input/c2.yaml "$W/in/c2.yaml"; hash input/c1.yaml "$W/in/c1.yaml"
for f in redocly.yaml redocly.generate.yaml .redocly.lint-ignore.yaml lint-baseline.json lint-exceptions.yaml; do hash "contracts/$f" "$CONTRACTS/$f"; done

# Strict lint gate, from the contracts directory (so the ignore file next to the contract applies).
step lint-strict sh -c "cd '$CONTRACTS' && '$BIN/redocly' lint openapi.yaml --config redocly.yaml --format=summary --max-problems 1000"

# Inventory twice.
for r in 1 2; do
  step "inventory-run$r" node "$EV1/inventory.mjs" --input "$W/in/c2.yaml" --out "$W/inv$r"
  for f in d4-inventory.csv d4-inventory.json d4-summary.json; do hash "inventory-run$r/$f" "$W/inv$r/$f"; done
done
step inventory-diff diff -r "$W/inv1" "$W/inv2"

# openapi-typescript twice.
for r in 1 2; do
  step "ots-run$r" "$BIN/openapi-typescript" "$W/in/c2.yaml" --redocly "$CONTRACTS/redocly.generate.yaml" -o "$W/out/ots-run$r.ts"
  hash "ots-run$r.ts" "$W/out/ots-run$r.ts"
done

gen() { local cfg=$1 in=$2 out=$3; shift 3; mkdir -p "$out"; env "$@" B0_INPUT="$in" B0_OUT="$out" "$BIN/orval" --config "$cfg"; }
# orval on C2: round-1 config (for hashes only) and candidate config (the gates); runs, TZ/locale, cwd.
for c in r1 cand; do
  if [ $c = r1 ]; then CFG="$EV1/orval.config.mjs"; else CFG="$CAND"; fi
  for r in 1 2; do step "gen-$c-run$r" gen "$CFG" "$W/in/c2.yaml" "$W/out/$c-run$r"; hash "$c-run$r/zod.gen.ts" "$W/out/$c-run$r/zod.gen.ts"; done
  step "gen-$c-env" gen "$CFG" "$W/in/c2.yaml" "$W/out/$c-env" TZ=Asia/Kolkata LC_ALL=tr_TR.UTF-8; hash "$c-env/zod.gen.ts" "$W/out/$c-env/zod.gen.ts"
  mkdir -p "$W/cwd-variant"; (cd "$W/cwd-variant" && step "gen-$c-cwd" gen "$CFG" "$W/in/c2.yaml" "$W/out/$c-cwd"); hash "$c-cwd/zod.gen.ts" "$W/out/$c-cwd/zod.gen.ts"
done
# Candidate output of the C-1 contract, for the negative control.
step gen-cand-c1 gen "$CAND" "$W/in/c1.yaml" "$W/out/cand-c1"; hash "cand-c1/zod.gen.ts" "$W/out/cand-c1/zod.gen.ts"

Z="$W/out/cand-run1/zod.gen.ts"
step regression-c2 node "$EVC2/regression.mjs" --corpus "$EV2/corpus.mjs" --contract "$W/in/c2.yaml" --zod "$Z" --out "$W/results/regression-c2.json"
step regression-negative-control-c1 node "$EVC2/regression.mjs" --corpus "$EV2/corpus.mjs" --contract "$W/in/c1.yaml" --zod "$W/out/cand-c1/zod.gen.ts" --out "$W/results/regression-negative-control-c1.json"
step coverage-cand node "$EV1/coverage.mjs" --contract "$W/in/c2.yaml" --gen orval --zod "$Z"
step tsc-cand "$BIN/tsc" --noEmit --strict --exactOptionalPropertyTypes --noUncheckedIndexedAccess --target es2023 --module nodenext --moduleResolution nodenext --skipLibCheck "$Z"
step t5-cand node "$EV2/t5-conformance.mjs" --contract "$W/in/c2.yaml" --zod "$Z" --out "$W/results/t5-cand.json"
step t5p-cand node "$EV2/t5-preservation.mjs" --contract "$W/in/c2.yaml" --inventory "$W/inv1/d4-inventory.json" --zod "$Z" --out "$W/results/t5p-cand.json"
step t6-cand node "$EV2/t6-formats-patterns.mjs" --contract "$W/in/c2.yaml" --zod "$Z" --out "$W/results/t6-cand.json"
step t7-cand node "$EV2/t7-types.mjs" --contract "$W/in/c2.yaml" --zod "$Z" --ots "$W/out/ots-run1.ts" --work "$W/t7-cand" --tsc "$BIN/tsc"
cp "$W/t7-cand/result.json" "$W/results/t7-cand.json"
step unsupported-scan node "$EV2/unsupported-scan.mjs" --contract "$W/in/c2.yaml" --work "$W/scan" --orval "$BIN/orval" --config "$EV1/orval.config.mjs"
cp "$W/logs/unsupported-scan.log" "$W/results/unsupported-scan.json"
step t12-cand node "$EV2/t12-perf.mjs" --contract "$W/in/c2.yaml" --zod "$Z" --orval "$BIN/orval" --config "$CAND" --work "$W/t12" --out "$W/results/t12-cand.json"
for f in regression-c2 regression-negative-control-c1 t5-cand t5p-cand t6-cand unsupported-scan; do hash "results/$f.json" "$W/results/$f.json"; done
cat "$W/steps.tsv"
