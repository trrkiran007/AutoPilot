#!/usr/bin/env bash
# ARC-001 spec AC-44, AC-45, AC-46: the contract pipeline runs from a clean clone in a clean node:24 container.
#
#   BP_NODE_IMAGE=<image@sha256:digest> scripts/fresh-checkout.sh [repo-path]
#
# Clones the COMMITTED state of the repo (uncommitted work is not tested) into a temporary directory, then:
#   phase 1 (bridge network; the registry is the only host used, but the network is NOT restricted to it): corepack enable, pnpm install --frozen-lockfile, contracts:lint,
#           contracts:generate, `git status --porcelain` empty, contracts:check, typecheck, pnpm test        (AC-44)
#   phase 2 (--network none):                  contracts:generate and contracts:check, then `git status` empty  (AC-46)
#   phase 3 (--network none, PATH reduced to the image's node, pnpm and coreutils): contracts:generate         (AC-45)
# The container has no global packages, no pnpm store and no node_modules before phase 1. Needs Docker and git.
set -euo pipefail

IMAGE="${BP_NODE_IMAGE:?set BP_NODE_IMAGE to a digest-pinned node:24 image, for example node@sha256:...}"
SRC="${1:-$(git rev-parse --show-toplevel)}"
WORK="$(mktemp -d)"
cleanup() { docker run --rm -v "$WORK:/w" "$IMAGE" chown -R "$(id -u):$(id -g)" /w >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

git clone --quiet --no-hardlinks "$SRC" "$WORK/repo"
mkdir -p "$WORK/home" "$WORK/bin"
echo "fresh-checkout: $(git -C "$WORK/repo" rev-parse HEAD) in $IMAGE"

run() { # run <network> <script>
  local net="$1"
  shift
  # BP_DB_TESTS=skip: the database-backed API tests (Vitest project `db`) start a Postgres container through Docker.
  # They run in the CI `verify` job, which has Docker; this container has none. `verify` must NEVER set this variable.
  docker run --rm --network "$net" --user "$(id -u):$(id -g)" \
    -v /etc/passwd:/etc/passwd:ro -v "$WORK/repo:/opt/bp-checkout" -v "$WORK/home:/home/bp" -v "$WORK/bin:/home/bin" -w /opt/bp-checkout \
    -e HOME=/home/bp -e npm_config_store_dir=/home/bp/pnpm-store -e pnpm_config_store_dir=/home/bp/pnpm-store -e COREPACK_HOME=/home/bp/corepack -e CI=true -e BP_DB_TESTS=skip -e GIT_CONFIG_COUNT=1 \
    -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0='*' \
    "$IMAGE" bash -euo pipefail -c "$@"
}

# The image must be the Node the repository pins: its `node -v` must equal .nvmrc.
want="v$(tr -d '[:space:]' < "$WORK/repo/.nvmrc")"
got="$(docker run --rm "$IMAGE" node -v)"
[ "$got" = "$want" ] || { echo "image node is $got but .nvmrc pins $want"; exit 1; }

echo "== phase 1: install, lint, generate, check, typecheck, test (network) =="
run bridge '
  corepack enable --install-directory /home/bin
  export PATH=/home/bin:$PATH
  pnpm install --frozen-lockfile --store-dir /home/bp/pnpm-store
  pnpm contracts:lint
  pnpm contracts:generate
  test -z "$(git status --porcelain)" || { git status --porcelain; echo "generate changed the tree"; exit 1; }
  pnpm contracts:check
  pnpm typecheck
  pnpm test
'
echo "== phase 2: generate and check with the network disabled =="
run none '
  export PATH=/home/bin:$PATH
  pnpm contracts:generate
  pnpm contracts:check
  test -z "$(git status --porcelain)" || { git status --porcelain; echo "generate changed the tree"; exit 1; }
'
echo "== phase 3: generate with PATH holding only node, pnpm and coreutils, no network =="
run none '
  # A directory that links only node, the pnpm shim, a fixed list of coreutils (and sh/bash) and git, nothing else.
  # git is there because contracts:lint (run by contracts:generate) reads lint-baseline.json at the merge base through
  # git; without it generate fails with `baseline-shrink-only: cannot read lint-baseline.json at the merge base`.
  # That is a finding against spec AC-45 ("Node, pnpm and coreutils"), reported in PR #19.
  mkdir -p /home/bp/minbin && rm -f /home/bp/minbin/*
  ln -s "$(command -v node)" /home/bp/minbin/node
  ln -s /home/bin/pnpm /home/bp/minbin/pnpm
  for t in sh bash env cat cp mv rm mkdir rmdir ls dirname basename sed grep tr head tail sort uniq wc chmod ln readlink mktemp uname cut tee touch date id git; do
    p="$(command -v "$t" || true)"; [ -n "$p" ] && ln -s "$p" "/home/bp/minbin/$t"
  done
  env -i HOME=/home/bp pnpm_config_store_dir=/home/bp/pnpm-store COREPACK_HOME=/home/bp/corepack PATH=/home/bp/minbin /home/bp/minbin/pnpm contracts:generate
  test -z "$(git status --porcelain)" || { git status --porcelain; echo "generate changed the tree"; exit 1; }
'
echo "fresh-checkout: all phases passed"
