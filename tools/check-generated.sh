#!/usr/bin/env bash
# Fails when a generated file is not what its generator writes now. The generators run in a copy of the working tree,
# so nothing here is touched, and uncommitted changes are checked as they are.
#   tools/check-generated.sh
# Generated: conformance/tests/{paragraph,copy,extensions}.json, conformance/data/dither-tile.json, acid/*.json,
# examples/cluster/cluster.ooidget.json (generators: see CONTRIBUTING.md).
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git ls-files -z --cached --others --exclude-standard | xargs -0 cp --parents -t "$work"

(
  cd "$work"
  python3 conformance/tools/plref.py
  python3 conformance/tools/copyref.py
  node tools/registry.mjs
  node conformance/tools/dither-tile.mjs
  (cd acid && node make.mjs)
  (cd examples/cluster && node make.mjs)
) >/dev/null

status=0
for file in conformance/tests/paragraph.json conformance/tests/copy.json conformance/tests/extensions.json \
  conformance/data/dither-tile.json examples/cluster/cluster.ooidget.json acid/*.json; do
  if ! cmp -s "$file" "$work/$file"; then
    echo "out of date: $file (run its generator, see CONTRIBUTING.md)" >&2
    status=1
  fi
done
[ "$status" -eq 0 ] && echo "generated files are current"
exit "$status"
