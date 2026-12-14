#!/usr/bin/env bash
# ARC-001 B0 round 2 runner (evidence tooling; not pipeline code; never run in CI). Runs on macOS and inside the
# pinned Linux container with the same arguments; writes nothing to the repo.
#
# Usage: run-round2.sh <repo-root> <trial-dir> <run-name>
#   <trial-dir>: a scratch pnpm project made from trial-package.json + trial-pnpm-workspace.yaml + trial-pnpm-lock.yaml
#   (pnpm install --frozen-lockfile). Output goes to <trial-dir>/<run-name>/: steps.tsv (step, exit code),
#   hashes.tsv (file, sha256), logs/, results/.
set -u
REPO=$(cd "$1" && pwd); TRIAL=$(cd "$2" && pwd); RUN=$3
EV="$REPO/docs/03-build-pack/evidence/arc-001-b0-round2"; EV1="$REPO/docs/03-build-pack/evidence/arc-001-b0"
CONTRACTS="$REPO/docs/03-build-pack/contracts"; W="$TRIAL/$RUN"; BIN="$TRIAL/node_modules/.bin"
mkdir -p "$W/in" "$W/out" "$W/logs" "$W/results"
cd "$TRIAL" || exit 2
: > "$W/steps.tsv"; : > "$W/hashes.tsv"
sha() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
step() { local name=$1; shift; "$@" > "$W/logs/$name.log" 2>&1; local c=$?; printf '%s\t%s\n' "$name" "$c" >> "$W/steps.tsv"; return 0; }
hash() { printf '%s\t%s\n' "$1" "$(sha "$2")" >> "$W/hashes.tsv"; }
cp "$CONTRACTS/openapi.yaml" "$W/in/c1.yaml"; hash input/c1.yaml "$W/in/c1.yaml"
for t in node pnpm; do printf 'version\t%s\t%s\n' "$t" "$($t --version)" >> "$W/steps.tsv"; done
printf 'platform\t%s\n' "$(node -p 'process.platform+"/"+process.arch')" >> "$W/steps.tsv"
# Installed versions as resolved on this host (read from each package's own package.json), and whether the
# tr_TR.UTF-8 locale used by the T2 variant exists here (recorded, not normalised).
for p in orval @orval/zod @orval/core openapi-typescript @redocly/cli zod ajv ajv-formats typescript yaml esbuild; do
  printf 'installed\t%s\t%s\n' "$p" "$(node -p "require('$TRIAL/node_modules/.pnpm/node_modules/$p/package.json').version" 2>/dev/null || node -p "require('$TRIAL/node_modules/$p/package.json').version")" >> "$W/steps.tsv"
done
if locale -a 2>/dev/null | grep -qi '^tr_TR\.utf-\?8$'; then printf 'locale\ttr_TR.UTF-8\tpresent\n' >> "$W/steps.tsv"; else printf 'locale\ttr_TR.UTF-8\tabsent\n' >> "$W/steps.tsv"; fi

# D-4 inventory (C-1 is flattened, so no --revised), twice.
for r in 1 2; do
  step "inventory-run$r" node "$EV1/inventory.mjs" --input "$W/in/c1.yaml" --out "$W/inv$r"
  for f in d4-inventory.csv d4-inventory.json d4-summary.json; do hash "inventory-run$r/$f" "$W/inv$r/$f"; done
done
step inventory-diff diff -r "$W/inv1" "$W/inv2"

# openapi-typescript (the types generator the pipeline pairs with orval), twice.
for r in 1 2; do
  step "ots-run$r" "$BIN/openapi-typescript" "$W/in/c1.yaml" --redocly "$CONTRACTS/redocly.generate.yaml" -o "$W/out/ots-run$r.ts"
  hash "ots-run$r.ts" "$W/out/ots-run$r.ts"
done

# orval: the round-1 configuration ("r1") and the round-2 candidate ("cand"): two runs, a TZ/locale variant, and a
# different working directory (the T2 variant round 1 did not run).
gen() { local cfg=$1 out=$2; shift 2; mkdir -p "$out"; env "$@" B0_INPUT="$W/in/c1.yaml" B0_OUT="$out" "$BIN/orval" --config "$cfg"; }
for c in r1 cand; do
  if [ $c = r1 ]; then CFG="$EV1/orval.config.mjs"; else CFG="$EV/orval.config.candidate.mjs"; fi
  for r in 1 2; do step "gen-$c-run$r" gen "$CFG" "$W/out/$c-run$r"; hash "$c-run$r/zod.gen.ts" "$W/out/$c-run$r/zod.gen.ts"; done
  step "gen-$c-env" gen "$CFG" "$W/out/$c-env" TZ=Asia/Kolkata LC_ALL=tr_TR.UTF-8; hash "$c-env/zod.gen.ts" "$W/out/$c-env/zod.gen.ts"
  mkdir -p "$W/cwd-variant"; (cd "$W/cwd-variant" && step "gen-$c-cwd" gen "$CFG" "$W/out/$c-cwd"); hash "$c-cwd/zod.gen.ts" "$W/out/$c-cwd/zod.gen.ts"
  Z="$W/out/$c-run1/zod.gen.ts"
  step "coverage-$c" node "$EV1/coverage.mjs" --contract "$W/in/c1.yaml" --gen orval --zod "$Z"
  step "tsc-$c" "$BIN/tsc" --noEmit --strict --exactOptionalPropertyTypes --noUncheckedIndexedAccess --target es2023 --module nodenext --moduleResolution nodenext --skipLibCheck "$Z"
  step "t5-$c" node "$EV/t5-conformance.mjs" --contract "$W/in/c1.yaml" --zod "$Z" --out "$W/results/t5-$c.json"
  step "t5p-$c" node "$EV/t5-preservation.mjs" --contract "$W/in/c1.yaml" --inventory "$W/inv1/d4-inventory.json" --zod "$Z" --out "$W/results/t5p-$c.json"
  step "t6-$c" node "$EV/t6-formats-patterns.mjs" --contract "$W/in/c1.yaml" --zod "$Z" --out "$W/results/t6-$c.json"
  step "t7-$c" node "$EV/t7-types.mjs" --contract "$W/in/c1.yaml" --zod "$Z" --ots "$W/out/ots-run1.ts" --work "$W/t7-$c" --tsc "$BIN/tsc"
  cp "$W/t7-$c/result.json" "$W/results/t7-$c.json"
done
# Negative control for t5-preservation.mjs: the candidate output with every open object made stripping
# (`looseObject(` -> `object(`, `record(string, unknown)` -> `object({})`) must FAIL preservation.
mkdir -p "$W/negctl"; sed -e 's/zod\.looseObject(/zod.object(/g' -e 's/zod\.record(zod\.string(), zod\.unknown())/zod.object({})/g' "$W/out/cand-run1/zod.gen.ts" > "$W/negctl/zod.gen.ts"
step t5p-negative-control node "$EV/t5-preservation.mjs" --contract "$W/in/c1.yaml" --inventory "$W/inv1/d4-inventory.json" --zod "$W/negctl/zod.gen.ts" --out "$W/results/t5p-negative-control.json"
step unsupported-scan node "$EV/unsupported-scan.mjs" --contract "$W/in/c1.yaml" --work "$W/scan" --orval "$BIN/orval" --config "$EV1/orval.config.mjs"
step t12-cand node "$EV/t12-perf.mjs" --contract "$W/in/c1.yaml" --zod "$W/out/cand-run1/zod.gen.ts" --orval "$BIN/orval" --config "$EV/orval.config.candidate.mjs" --work "$W/t12" --out "$W/results/t12-cand.json"
for f in "$W"/results/t5-*.json "$W"/results/t5p-*.json "$W"/results/t6-*.json; do hash "results/$(basename "$f")" "$f"; done
cat "$W/steps.tsv"
