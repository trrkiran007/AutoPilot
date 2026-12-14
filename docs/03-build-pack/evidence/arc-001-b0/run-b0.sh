#!/usr/bin/env bash
# ARC-001 B0 trial runner (evidence tooling; not pipeline code; never run in CI).
#
# Usage: run-b0.sh <repo-root> <trial-dir> <run-name>
#   <trial-dir> is a throwaway npm project with trial-package.json's exact pins installed (npm install), outside
#   the repo. Everything is written under <trial-dir>/<run-name>/. Nothing is written to the repo.
# Every step's exit code goes to <run-name>/steps.tsv; every generated file's sha256 to <run-name>/hashes.tsv.
set -u
REPO=$(cd "$1" && pwd); TRIAL=$(cd "$2" && pwd); RUN=$3
EV="$REPO/docs/03-build-pack/evidence/arc-001-b0"
CONTRACT="$REPO/docs/03-build-pack/contracts/openapi.yaml"
W="$TRIAL/$RUN"; BIN="$TRIAL/node_modules/.bin"
mkdir -p "$W/in" "$W/out" "$W/logs" "$W/results"
cd "$TRIAL" || exit 2
: > "$W/steps.tsv"; : > "$W/hashes.tsv"
step() { local name=$1; shift; "$@" > "$W/logs/$name.log" 2>&1; local c=$?; printf '%s\t%s\n' "$name" "$c" >> "$W/steps.tsv"; return 0; }
hash() { printf '%s\t%s\n' "$1" "$(shasum -a 256 "$2" | cut -d' ' -f1)" >> "$W/hashes.tsv"; }

# 1. D-4 inventory, twice; the first run also writes input (b).
for r in 1 2; do
  step "inventory-run$r" node "$EV/inventory.mjs" --input "$CONTRACT" --out "$W/inv$r" --revised "$W/inv$r/openapi.d4-revised.yaml"
  for f in d4-inventory.csv d4-inventory.json d4-summary.json openapi.d4-revised.yaml; do hash "inventory-run$r/$f" "$W/inv$r/$f"; done
done
step inventory-diff diff -r "$W/inv1" "$W/inv2"
cp "$CONTRACT" "$W/in/a.yaml"; cp "$W/inv1/openapi.d4-revised.yaml" "$W/in/b.yaml"
grep -v 'x-bp-object-class' "$W/in/b.yaml" > "$W/in/b-nox.yaml"
for i in a b b-nox; do hash "input/$i.yaml" "$W/in/$i.yaml"; done
step lint-a "$BIN/redocly" lint "$W/in/a.yaml" --config "$EV/trial-redocly.yaml"
step lint-b "$BIN/redocly" lint "$W/in/b.yaml" --config "$EV/trial-redocly.yaml"

# 2. Generation: two runs per generator and input (T1, T2), one locale/time-zone variant, and the x-bp ablation (T11).
gen() { # gen <generator> <input-file> <out-dir> [env...]
  local g=$1 in=$2 out=$3; shift 3; mkdir -p "$out"
  if [ "$g" = orval ]; then env "$@" B0_INPUT="$in" B0_OUT="$out" "$BIN/orval" --config "$EV/orval.config.mjs"
  else env "$@" B0_INPUT="$in" B0_OUT="$out" "$BIN/openapi-ts" --file "$EV/heyapi.config.mjs"; fi
}
for g in orval heyapi; do
  for i in a b; do
    for r in 1 2; do step "gen-$g-$i-run$r" gen $g "$W/in/$i.yaml" "$W/out/$g-$i-run$r"; hash "$g-$i-run$r/zod.gen.ts" "$W/out/$g-$i-run$r/zod.gen.ts"; done
    step "gen-$g-$i-env" gen $g "$W/in/$i.yaml" "$W/out/$g-$i-env" TZ=Asia/Kolkata LC_ALL=tr_TR.UTF-8
    hash "$g-$i-env/zod.gen.ts" "$W/out/$g-$i-env/zod.gen.ts"
  done
  step "gen-$g-b-nox" gen $g "$W/in/b-nox.yaml" "$W/out/$g-b-nox"; hash "$g-b-nox/zod.gen.ts" "$W/out/$g-b-nox/zod.gen.ts"
done

# 3. Coverage (T3, T9), TypeScript 6 (T8), semantics (T4, T5) on run 1 of each.
for g in orval heyapi; do
  for i in a b; do
    z="$W/out/$g-$i-run1/zod.gen.ts"
    step "coverage-$g-$i" node "$EV/coverage.mjs" --contract "$W/in/$i.yaml" --gen $g --zod "$z"
    step "tsc-$g-$i" "$BIN/tsc" --noEmit --strict --exactOptionalPropertyTypes --noUncheckedIndexedAccess --target es2023 --module nodenext --moduleResolution nodenext --skipLibCheck "$z"
    step "semantics-$g-$i" node "$EV/semantics.mjs" --input $i --contract "$W/in/$i.yaml" --inventory "$W/inv1/d4-inventory.json" --gen $g --zod "$z" --out "$W/results/$g-$i.json"
  done
done
cat "$W/steps.tsv"
