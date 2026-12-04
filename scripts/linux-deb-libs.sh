#!/usr/bin/env bash
# Run as root inside a throwaway container of a bare system (.github/workflows/linux.yml, "The .deb, on bare systems"): installs the .deb with apt,
# without the recommended packages, then fails if a binary of the application asks for a library that is not there. It starts nothing: the
# libraries loaded at run time (dlopen) are not seen here.
set -euo pipefail

deb="$1"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq --no-install-recommends "$deb" > /dev/null
test -x /opt/Lucium/lucium

missing=0
files=0
# The musl build of a native module is never loaded on these systems.
while IFS= read -r -d '' file; do
  files=$((files + 1))
  linked="$(ldd "$file")"
  if grep -q 'not found' <<< "$linked"; then
    echo "$file"
    grep 'not found' <<< "$linked"
    missing=1
  fi
done < <(find /opt/Lucium -type f \( -name lucium -o -name chrome-sandbox -o -name chrome_crashpad_handler -o -name '*.so' -o -name '*.so.*' -o -path '*/linux_*/*.node' \) -print0)

[ "$files" -gt 0 ]
if [ "$missing" != 0 ]; then echo "::error::the .deb does not declare every library it needs"; exit 1; fi
echo "$files binaries, every library found"
