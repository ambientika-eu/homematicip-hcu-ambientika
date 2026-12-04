#!/bin/sh
# Builds the plugin image for the HCU (ARM64) and packs it as the .tar.gz that
# HCUweb installs (Plugins > Install from file). No step runs on ARM64 while
# building (see Dockerfile), so any machine with docker buildx will do.
# Next to it: SBOM.txt, the list of software in the image (for eQ-3's certification).
set -eu
cd "$(dirname "$0")/.."
VERSION="$(node -p "require('./package.json').version")"
IMAGE="homematicip-hcu-ambientika"
BASE="$(sed -n 's/^FROM \(--platform=[^ ]* \)\{0,1\}\([^ ]*\).*/\2/p' Dockerfile | head -n 1)"
node scripts/dockerfile.js
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
mkdir -p dist
# In the local image store as well, so that SBOM.txt can name its digest.
docker pull --quiet --platform linux/arm64 "${BASE}" > /dev/null || true
docker buildx build --platform linux/arm64 --provenance=false --tag "${IMAGE}:${VERSION}" --load .
docker save "${IMAGE}:${VERSION}" | gzip -9 > "dist/${IMAGE}-${VERSION}.tar.gz"
DIGEST="$(docker image inspect "${BASE}" --format '{{index .RepoDigests 0}}' 2>/dev/null || true)"
NODE="$(docker image inspect "${IMAGE}:${VERSION}" --format '{{range .Config.Env}}{{println .}}{{end}}' | sed -n 's/^NODE_VERSION=//p')"
node scripts/sbom.js "dist/SBOM.txt" "${DIGEST}" "${NODE}"
echo "dist/${IMAGE}-${VERSION}.tar.gz"
