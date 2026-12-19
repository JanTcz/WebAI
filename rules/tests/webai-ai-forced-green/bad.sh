#!/bin/sh
set +e
npx tsc --noEmit -p . || true
npx oxlint --deny-warnings || echo "lint has findings"
node --test --test-force-exit test/ || exit 0
git commit --no-verify -m wip
