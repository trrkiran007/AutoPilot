#!/usr/bin/env bash
# ARC-001 D-3 decision pack: run inside the pinned Linux container, with the repo mounted read-only at /repo.
# Installs pnpm 11.20.0 and the trial project from the committed lockfile into /trial (inside the container), then
# prints the same hash lines as on macOS. Install output goes to /trial/*.log, not stdout.
set -eu
R2=/repo/docs/03-build-pack/evidence/arc-001-b0-round2
npm install -g pnpm@11.20.0 > /tmp/npm-pnpm.log 2>&1
mkdir -p /trial
cp "$R2/trial-package.json" /trial/package.json
cp "$R2/trial-pnpm-workspace.yaml" /trial/pnpm-workspace.yaml
cp "$R2/trial-pnpm-lock.yaml" /trial/pnpm-lock.yaml
(cd /trial && pnpm install --frozen-lockfile > /trial/install.log 2>&1)
bash /repo/docs/03-build-pack/evidence/arc-001-d3-decision-pack/verify-hashes.sh /repo /trial
