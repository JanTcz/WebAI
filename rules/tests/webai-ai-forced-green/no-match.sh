#!/bin/sh
# A RED contract is committed with --no-verify (by a person, by hand); a comment that says so is not a script that does it.
set -eu
node tools/secrets.ts staged && exec npm run -s check:all
asks=$(cat "$S/drain-asks" 2> /dev/null || echo 0)
rm -f "$STATE/pending" || echo "cannot remove $STATE/pending" >&2
