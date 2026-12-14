#!/bin/sh

# The %postun of the .rpm, in place of electron-builder's after-remove.tpl. On an upgrade, rpm runs the script of the OLD package after the %post of the new one,
# with 1 as its argument (the number of copies still installed): electron-builder's script ignores it, and removed /usr/bin/lucium at every upgrade.
if [ "${1:-0}" -ge 1 ]; then
  exit 0
fi

if type update-alternatives >/dev/null 2>&1; then
  update-alternatives --remove '${executable}' '/opt/${sanitizedProductName}/${executable}' || true
fi
# The plain link of an installation made without update-alternatives (after-install.tpl).
if [ -L '/usr/bin/${executable}' ]; then
  rm -f '/usr/bin/${executable}'
fi
