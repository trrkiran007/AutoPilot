# ARC-001 D-3 decision pack: the owner's independent verification, copy-paste on a Mac with Docker.
# Run from an empty working folder. Needs Node 24.18.0, pnpm 11.20.0, git, Docker, and network access to GitHub,
# the npm registry and Docker Hub. Nothing is written outside this folder except Docker's image cache.
node --version; pnpm --version; docker --version
git clone https://github.com/trrkiran007/AutoPilot.git d3-verify
cd d3-verify
git checkout bp/ARC-001-D3-decision-pack
git rev-parse HEAD
P=docs/03-build-pack/evidence/arc-001-d3-decision-pack
R2=docs/03-build-pack/evidence/arc-001-b0-round2
mkdir -p ../d3-trial
cp $R2/trial-package.json ../d3-trial/package.json
cp $R2/trial-pnpm-workspace.yaml ../d3-trial/pnpm-workspace.yaml
cp $R2/trial-pnpm-lock.yaml ../d3-trial/pnpm-lock.yaml
(cd ../d3-trial && pnpm install --frozen-lockfile > install.log 2>&1); echo "trial install exit $?"
bash $P/verify-hashes.sh . ../d3-trial | tee ../hashes-macos.txt
docker run --name bp-d3-verify-linux-arm64 --platform linux/arm64 -v "$PWD":/repo:ro node@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d bash /repo/$P/in-container.sh | tee ../hashes-linux-arm64.txt
docker rm bp-d3-verify-linux-arm64
docker run --name bp-d3-verify-linux-amd64 --platform linux/amd64 -v "$PWD":/repo:ro node@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d bash /repo/$P/in-container.sh | tee ../hashes-linux-amd64.txt
docker rm bp-d3-verify-linux-amd64
diff <(grep -v '^#' ../hashes-macos.txt) <(grep -v '^#' ../hashes-linux-arm64.txt) && echo "macOS = Linux arm64: IDENTICAL"
diff <(grep -v '^#' ../hashes-macos.txt) <(grep -v '^#' ../hashes-linux-amd64.txt) && echo "macOS = Linux amd64: IDENTICAL"
grep -h '^#' ../hashes-macos.txt ../hashes-linux-arm64.txt ../hashes-linux-amd64.txt
(cd ../d3-trial && node ../d3-verify/$P/sample.mjs ../d3-verify verify/orval/zod.gen.ts)
(cd ../d3-trial && node ../d3-verify/$P/format-values.mjs --contract ../d3-verify/docs/03-build-pack/contracts/openapi.yaml --zod verify/orval/zod.gen.ts --out verify/format-values.json)
