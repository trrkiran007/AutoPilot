#!/usr/bin/env bash
# ARC-001 D-3 decision pack: the owner's independent verification, on a Mac with Docker.
# Needs Node 24.18.0, pnpm 11.20.0, git and Docker, and network access to GitHub, the npm registry and Docker Hub.
# Run it from a fresh clone (README §3.1), from the folder that holds the clone:
#   git clone https://github.com/trrkiran007/AutoPilot.git d3-verify
#   git -C d3-verify checkout bp/ARC-001-D3-decision-pack
#   bash d3-verify/docs/03-build-pack/evidence/arc-001-d3-decision-pack/VERIFY-COMMANDS.sh
# It writes only beside the clone (d3-trial/, hashes-*.txt), plus Docker's image cache and the pnpm store.
# It creates exactly two containers, bp-d3-verify-linux-arm64 and bp-d3-verify-linux-amd64, and removes those two
# names (and no others) on every exit, including a failure part-way. Exit 0 only if every check passes.
set -euo pipefail

IMG=node@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d
NAMES=(bp-d3-verify-linux-arm64 bp-d3-verify-linux-amd64)

cleanup() {
  local status=$?
  for n in "${NAMES[@]}"; do docker rm -f "$n" > /dev/null 2>&1 || true; done
  if [ "$status" -eq 0 ]; then echo "VERIFY PASSED"; else echo "VERIFY FAILED (exit $status)" >&2; fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
fail() { echo "FAIL: $*" >&2; exit 1; }

P_ABS=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
REPO=$(git -C "$P_ABS" rev-parse --show-toplevel)
WORK=$(dirname "$REPO")
P=docs/03-build-pack/evidence/arc-001-d3-decision-pack
R2=docs/03-build-pack/evidence/arc-001-b0-round2
T="$WORK/d3-trial"

echo "== prerequisites"
NODE_V=$(node --version); PNPM_V=$(pnpm --version); DOCKER_V=$(docker --version)
echo "$NODE_V"; echo "$PNPM_V"; echo "$DOCKER_V"
[ "$NODE_V" = v24.18.0 ] || fail "Node must be v24.18.0, found $NODE_V"
[ "$PNPM_V" = 11.20.0 ] || fail "pnpm must be 11.20.0, found $PNPM_V"
for n in "${NAMES[@]}"; do
  [ -z "$(docker ps -aq --filter "name=^${n}\$")" ] || fail "a container named $n already exists; remove it first (docker rm -f $n)"
done

echo "== clone"
git -C "$REPO" rev-parse HEAD
git -C "$REPO" status --short

echo "== trial install (committed lockfile)"
mkdir "$T" || fail "$T already exists; use an empty folder"
cp "$REPO/$R2/trial-package.json" "$T/package.json"
cp "$REPO/$R2/trial-pnpm-workspace.yaml" "$T/pnpm-workspace.yaml"
cp "$REPO/$R2/trial-pnpm-lock.yaml" "$T/pnpm-lock.yaml"
if ! (cd "$T" && pnpm install --frozen-lockfile > install.log 2>&1); then tail -30 "$T/install.log" >&2; fail "trial install"; fi
echo "trial install exit 0"

echo "== hashes: macOS"
bash "$REPO/$P/verify-hashes.sh" "$REPO" "$T" | tee "$WORK/hashes-macos.txt"
echo "== hashes: Linux arm64 (container ${NAMES[0]})"
docker run --name "${NAMES[0]}" --platform linux/arm64 -v "$REPO":/repo:ro "$IMG" bash "/repo/$P/in-container.sh" | tee "$WORK/hashes-linux-arm64.txt"
docker rm "${NAMES[0]}"
echo "== hashes: Linux amd64, emulated (container ${NAMES[1]})"
docker run --name "${NAMES[1]}" --platform linux/amd64 -v "$REPO":/repo:ro "$IMG" bash "/repo/$P/in-container.sh" | tee "$WORK/hashes-linux-amd64.txt"
docker rm "${NAMES[1]}"

echo "== compare"
for h in macos linux-arm64 linux-amd64; do
  grep -v '^#' "$WORK/hashes-$h.txt" > "$WORK/hashes-$h.cmp.txt"
  [ "$(wc -l < "$WORK/hashes-$h.cmp.txt")" -eq 7 ] || fail "hashes-$h.txt does not have 7 hash lines"
done
for h in linux-arm64 linux-amd64; do
  if ! cmp -s "$WORK/hashes-macos.cmp.txt" "$WORK/hashes-$h.cmp.txt"; then
    diff "$WORK/hashes-macos.cmp.txt" "$WORK/hashes-$h.cmp.txt" >&2 || true
    fail "macOS and $h hashes differ"
  fi
  echo "macOS = $h: IDENTICAL"
done
grep -h '^#' "$WORK/hashes-macos.txt" "$WORK/hashes-linux-arm64.txt" "$WORK/hashes-linux-amd64.txt"

echo "== sample (expected 9/9)"
(cd "$T" && node "$REPO/$P/sample.mjs" "$REPO" verify/orval/zod.gen.ts)

echo "== format values against the committed baseline"
(cd "$T" && node "$REPO/$P/format-values.mjs" --contract "$REPO/docs/03-build-pack/contracts/openapi.yaml" --zod verify/orval/zod.gen.ts --out verify/format-values.json)
if ! cmp -s "$T/verify/format-values.json" "$REPO/$P/results/format-values-c2.json"; then
  diff "$REPO/$P/results/format-values-c2.json" "$T/verify/format-values.json" | head -40 >&2 || true
  fail "generated format values differ from the committed baseline $P/results/format-values-c2.json"
fi
echo "format values = committed baseline results/format-values-c2.json: IDENTICAL"
