#!/usr/bin/env bash
# Run as root inside a throwaway Fedora container (.github/workflows/linux.yml, "Fedora (x64)"), from the folder that holds scripts/:
#   linux-rpm-check.sh <file.rpm>
# 1. installs the .rpm with dnf on the bare image, without the weak dependencies, then fails if a binary of the application asks for a library that is not there;
# 2. installs it again over itself, the way an upgrade does, and checks that the command `lucium` is still there;
# 3. installs what a virtual screen needs (after the checks above: it brings libraries of its own) and starts the application as a user who is not root, with
#    linux-ci.sh, which fails when a process carries --no-sandbox or a renderer has no seccomp filter;
# 4. removes the package.
# The container must be run with `--security-opt seccomp=unconfined`: the filter of Docker forbids the user namespaces the sandbox of Chromium is made of. It takes
# nothing from that sandbox, and leaves the filters of the renderers as the only ones, so the check of linux-ci.sh reads Chromium's own.
set -euo pipefail

rpm="$(realpath "${1:?the .rpm to check}")"
scripts="$(cd "$(dirname "$0")" && pwd)"
grep PRETTY_NAME /etc/os-release
dnf install -y --setopt=install_weak_deps=False "$rpm"
test -x /opt/Lucium/lucium
test -x /usr/bin/lucium
[ "$(cat /opt/Lucium/resources/package-format)" = rpm ]
# libGL is loaded with dlopen, so the loop below cannot see it.
grep -q 'libGL\.so\.1 ' <<< "$(ldconfig -p)" || { echo "::error::the .rpm does not bring libGL.so.1"; exit 1; }

dnf install -y --setopt=install_weak_deps=False findutils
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
if [ "$missing" != 0 ]; then echo "::error::the .rpm does not declare every library it needs"; exit 1; fi
echo "$files binaries, every library found"

dnf reinstall -y "$rpm"
test -x /usr/bin/lucium || { echo "::error::/usr/bin/lucium is gone after the package was installed again"; exit 1; }

dnf install -y --setopt=install_weak_deps=False xorg-x11-server-Xvfb xwininfo procps-ng util-linux
useradd --create-home tester
logs="$(mktemp -d)"
chown tester "$logs"
status=0
runuser -u tester -- env "LUCIUM_CI_LOGS=$logs" bash "$scripts/linux-ci.sh" smoke "rpm-x64" start /usr/bin/lucium || status=$?
# The logs go where the workflow keeps them, when it gave a folder.
if [ -d /out ]; then cp "$logs"/*.log /out/; fi
[ "$status" = 0 ]

dnf remove -y lucium
if [ -e /usr/bin/lucium ] || [ -L /usr/bin/lucium ]; then echo "::error::/usr/bin/lucium is still there after the package was removed"; exit 1; fi
echo "the .rpm installs, starts with its sandbox and is removed cleanly"
