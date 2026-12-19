#!/bin/sh
set -eu
npx tsc --noEmit -p .
npx oxlint --deny-warnings
if ! node --test test/; then
  echo "== unit red" >&2
  exit 1
fi
rm -f .tools/opengrep.part
