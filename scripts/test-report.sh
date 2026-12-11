#!/bin/sh
# Saves the real output of each check into docs/test-results/ (run from the repository root).
set -e
out=docs/test-results
mkdir -p $out
run() {
  name=$1; shift
  { echo "\$ $*"; echo "run at $(date '+%Y-%m-%d %H:%M:%S %z') with Node $(node -v)"; NO_COLOR=1 "$@" 2>&1; echo "exit code: 0"; } >"$out/$name.tmp" ||
    { cat "$out/$name.tmp"; exit 1; }
  sed "s#$PWD#<repo>#g" "$out/$name.tmp" >"$out/$name.txt"; rm "$out/$name.tmp"
  echo "ok $name"
}
run backend npm test -w backend -- --reporter=verbose --coverage.enabled=false
run frontend npm test -w frontend -- --reporter=verbose
run typecheck npm run typecheck
run build npm run build
run audit npm audit
run e2e python3 scripts/e2e.py
