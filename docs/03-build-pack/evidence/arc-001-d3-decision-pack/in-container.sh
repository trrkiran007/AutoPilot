#!/usr/bin/env bash
# ARC-001 D-3 decision pack: run inside the pinned Linux container, with the repo mounted read-only at /repo.
# Installs pnpm 11.20.0 and the trial project from the committed lockfile into /trial (inside the container), then
# prints the same hash lines as on macOS. Install output goes to log files; on a failure their last lines go to
# stderr and the script exits non-zero.
set -euo pipefail
R2=/repo/docs/03-build-pack/evidence/arc-001-b0-round2
logged() {
  local log=$1; shift
  if ! "$@" > "$log" 2>&1; then
    echo "in-container.sh: '$*' failed; last lines of $log:" >&2; tail -30 "$log" >&2; exit 1
  fi
}
logged /tmp/npm-pnpm.log npm install -g pnpm@11.20.0
mkdir -p /trial
cp "$R2/trial-package.json" /trial/package.json
cp "$R2/trial-pnpm-workspace.yaml" /trial/pnpm-workspace.yaml
cp "$R2/trial-pnpm-lock.yaml" /trial/pnpm-lock.yaml
cd /trial
logged /trial/install.log pnpm install --frozen-lockfile
cd /
bash /repo/docs/03-build-pack/evidence/arc-001-d3-decision-pack/verify-hashes.sh /repo /trial
