#!/usr/bin/env bash
# Run every fidelity regression in game/tools.
#
# There are ~90 of them and most are not in package.json as individual
# entries, so this walks the test:* scripts and reports a single summary.
# Every regression that proves something about the original belongs here:
# a proof nobody runs is not a proof.
set -u

cd "$(dirname "$0")/.." || exit 1

mapfile -t tests < <(node -e '
  const s = require("./package.json").scripts
  console.log(Object.keys(s).filter(k => k.startsWith("test:") && k !== "test:all").sort().join("\n"))
')

pass=0
fail=0
failed=()

for t in "${tests[@]}"; do
  if npm run --silent "$t" >/dev/null 2>&1; then
    pass=$((pass + 1))
  else
    fail=$((fail + 1))
    failed+=("$t")
  fi
done

echo "ok: $pass, failed: $fail (of $((pass + fail)))"

if [ "$fail" -ne 0 ]; then
  printf 'FAILED: %s\n' "${failed[*]}"
  exit 1
fi
