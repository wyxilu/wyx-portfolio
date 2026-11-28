#!/usr/bin/env bash
set -euo pipefail
archive=${1:?Enter an absolute path for the deployment archive}
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
git archive HEAD .openai/hosting.json dist drizzle | tar -x -C "$scratch"
mkdir "$scratch/dist/client"
find "$scratch/dist" -mindepth 1 -maxdepth 1 ! -name server ! -name client -exec mv -t "$scratch/dist/client" -- {} +
tar -C "$scratch" -czf "$archive" .openai/hosting.json dist drizzle
