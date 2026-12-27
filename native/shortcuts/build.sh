#!/usr/bin/env bash
# Builds the actions of the Shortcuts app: the App Intents extension (main.swift) as out-native/LuciumShortcuts.appex, which the application
# carries in Contents/Extensions/, and the addon that answers it (reply.m) as out-native/shortcuts-reply.node, carried in Contents/Resources/.
#
#   native/shortcuts/build.sh                      universal (arm64 + x86_64), signed ad hoc
#   native/shortcuts/build.sh --arch arm64         Apple silicon only
#   native/shortcuts/build.sh --arch x64           Intel (x86_64) only
#
# Signed with LUCIUM_SIGN_IDENTITY when it is set, with the hardened runtime; the extension with the sandbox alone (entitlements.plist). The
# signature of the application must leave it as it is (signIgnore). Nothing of the identity is written in this repository.
#
# The list of the actions Shortcuts reads (Contents/Resources/Metadata.appintents) is written by appintentsmetadataprocessor, which comes
# with Xcode and not with the command line tools. Without it, and without an identity, the extension is skipped: the application is built
# without the actions. A signed build stops instead.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
out="${LUCIUM_NATIVE_OUT:-$root/out-native}"
appex="$out/LuciumShortcuts.appex"
addon="$out/shortcuts-reply.node"
module="LuciumShortcuts"
bundle_id="app.lucium.browser.shortcuts"
minimum="13.0"
arch="universal"

while [ $# -gt 0 ]; do
  case "$1" in
    --arch) arch="${2:-}"; shift 2 ;;
    *) echo "build.sh: unknown option $1" >&2; exit 2 ;;
  esac
done
case "$arch" in
  universal) targets="arm64 x86_64" ;;
  arm64) targets="arm64" ;;
  x64) targets="x86_64" ;;
  *) echo "build.sh: --arch is arm64, x64 or universal" >&2; exit 2 ;;
esac

fail() { echo "build.sh: $*" >&2; exit 1; }
[ "$(uname -s)" = "Darwin" ] || fail "the actions of Shortcuts are built on macOS only"
command -v clang >/dev/null || fail "clang not found (Xcode or its command line tools)"
command -v node >/dev/null || fail "node not found: its headers declare Node-API"
headers="$(cd "$(dirname "$(node -p process.execPath)")/../include/node" 2>/dev/null && pwd)" || fail "no include/node beside the local Node"
[ -f "$headers/node_api.h" ] || fail "no node_api.h in $headers"
version="$(node -p 'require(process.argv[1]).version' "$root/package.json")"
identity="${LUCIUM_SIGN_IDENTITY:-}"

sign() {
  local piece="$1"
  shift
  if [ -z "$identity" ]; then
    codesign --force --options runtime "$@" --sign - "$piece"
  else
    codesign --force --options runtime --timestamp "$@" --sign "$identity" "$piece" \
      || { echo "build.sh: no timestamp from Apple, signing without" >&2; codesign --force --options runtime --timestamp=none "$@" --sign "$identity" "$piece"; }
  fi
  codesign --verify --strict "$piece"
}

mkdir -p "$out"
arch_flags=()
for target in $targets; do arch_flags+=(-arch "$target"); done
clang -bundle -undefined dynamic_lookup "${arch_flags[@]}" -mmacosx-version-min=12.0 -O2 -fobjc-arc -fvisibility=hidden -fstack-protector-strong \
  -Wall -Wextra -Werror -DNAPI_VERSION=8 -I"$headers" \
  -framework AppKit -framework Foundation \
  -o "$addon" "$here/reply.m"
sign "$addon"
echo "build.sh: $addon"

# The developer folder that has the processor: the one in use, else an Xcode installed beside the command line tools.
developer="${DEVELOPER_DIR:-$(xcode-select -p 2>/dev/null || true)}"
if ! DEVELOPER_DIR="$developer" xcrun -f appintentsmetadataprocessor >/dev/null 2>&1; then
  developer="/Applications/Xcode.app/Contents/Developer"
fi
if ! DEVELOPER_DIR="$developer" xcrun -f appintentsmetadataprocessor >/dev/null 2>&1; then
  rm -rf "$appex"
  [ -z "$identity" ] || fail "appintentsmetadataprocessor not found: a signed build needs Xcode for the actions of Shortcuts"
  echo "build.sh: no Xcode (appintentsmetadataprocessor): the actions of Shortcuts are left out of this build" >&2
  exit 0
fi
export DEVELOPER_DIR="$developer"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
sdk="$(xcrun --sdk macosx --show-sdk-path)"
toolchain="$(dirname "$(dirname "$(dirname "$(xcrun -f swiftc)")")")"
xcode_build="$(xcodebuild -version | awk '/^Build version/ { print $3 }')"
# The protocols whose constant values the processor reads.
printf '%s' '["AppIntent","SetFocusFilterIntent","AppEntity","TransientAppEntity","AppEnum","EntityQuery","AppShortcutsProvider","AppIntentsPackage","AppExtension","AppIntentsExtension"]' > "$work/protocols.json"
printf '%s\n' "$here/main.swift" > "$work/sources.txt"

rm -rf "$appex"
mkdir -p "$appex/Contents/MacOS" "$appex/Contents/Resources"

slices=()
triple=""
: > "$work/constants.txt"
for target in $targets; do
  triple="$target-apple-macos$minimum"
  swiftc -O -whole-module-optimization -parse-as-library -application-extension -target "$triple" -sdk "$sdk" -module-name "$module" \
    -emit-const-values-path "$work/$target.swiftconstvalues" -Xfrontend -const-gather-protocols-file -Xfrontend "$work/protocols.json" \
    -o "$work/$module-$target" "$here/main.swift"
  slices+=("$work/$module-$target")
  printf '%s\n' "$work/$target.swiftconstvalues" >> "$work/constants.txt"
done
if [ "${#slices[@]}" -gt 1 ]; then
  lipo -create -output "$appex/Contents/MacOS/$module" "${slices[@]}"
else
  cp "${slices[0]}" "$appex/Contents/MacOS/$module"
fi
chmod 755 "$appex/Contents/MacOS/$module"

xcrun appintentsmetadataprocessor --output "$appex/Contents/Resources" --toolchain-dir "$toolchain" --module-name "$module" \
  --sdk-root "$sdk" --xcode-version "$xcode_build" --platform-family macOS --deployment-target "$minimum" --target-triple "$triple" \
  --bundle-identifier "$bundle_id" --binary-file "$appex/Contents/MacOS/$module" --source-file-list "$work/sources.txt" \
  --swift-const-vals-list "$work/constants.txt" --compile-time-extraction --force
[ -f "$appex/Contents/Resources/Metadata.appintents/extract.actionsdata" ] || fail "no list of actions was written (Metadata.appintents)"

cp "$here/Info.plist" "$appex/Contents/Info.plist"
plutil -replace CFBundleShortVersionString -string "$version" "$appex/Contents/Info.plist"
plutil -replace CFBundleVersion -string "$version" "$appex/Contents/Info.plist"
for language in fr en es; do
  mkdir -p "$appex/Contents/Resources/$language.lproj"
  plutil -lint -s "$here/$language.lproj/Localizable.strings"
  cp "$here/$language.lproj/Localizable.strings" "$appex/Contents/Resources/$language.lproj/"
done

sign "$appex" --entitlements "$here/entitlements.plist"
echo "build.sh: $appex ($([ -z "$identity" ] && echo 'signed ad hoc' || echo 'Developer ID, sandbox'))"
