#!/usr/bin/env bash
# Builds the text recognition helper (main.swift and pdf.swift, with native/shared/caller.swift: the check that the process that starts it is Lucium) as
# out-native/LuciumOcr.app, the bundle the application carries in Contents/Helpers/ and that src/main/ocr/engines.ts runs, once for an image.
#
#   native/ocr-vision/build.sh                   universal (arm64 + x86_64), signed ad hoc with the hardened runtime
#   native/ocr-vision/build.sh --arch arm64      Apple silicon only
#   native/ocr-vision/build.sh --arch x64        Intel (x86_64) only
#
# Signed for distribution when LUCIUM_SIGN_IDENTITY is set: hardened runtime, timestamp, and NO entitlement (Vision runs in the process, on the
# machine). Nothing of the identity is written in this repository.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
out="${LUCIUM_NATIVE_OUT:-$root/out-native}"
app="$out/LuciumOcr.app"
executable="lucium-ocr"
minimum="12.0"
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
[ "$(uname -s)" = "Darwin" ] || fail "the helper is built on macOS only"
command -v swiftc >/dev/null || fail "swiftc not found (Xcode or its command line tools)"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

slices=()
for target in $targets; do
  swiftc -O -whole-module-optimization -target "$target-apple-macos$minimum" -o "$work/$executable-$target" "$here/main.swift" "$here/pdf.swift" "$here/../shared/caller.swift"
  slices+=("$work/$executable-$target")
done

rm -rf "$app"
mkdir -p "$app/Contents/MacOS"
cp "$here/Info.plist" "$app/Contents/Info.plist"
printf 'APPL????' > "$app/Contents/PkgInfo"
if [ "${#slices[@]}" -gt 1 ]; then
  lipo -create -output "$app/Contents/MacOS/$executable" "${slices[@]}"
else
  cp "${slices[0]}" "$app/Contents/MacOS/$executable"
fi
chmod 755 "$app/Contents/MacOS/$executable"

identity="${LUCIUM_SIGN_IDENTITY:-}"
if [ -z "$identity" ]; then
  codesign --force --options runtime --sign - "$app"
  codesign --verify --strict "$app"
  echo "build.sh: $app (signed ad hoc)"
  exit 0
fi

sign() {
  codesign --force --options runtime "$1" --sign "$identity" "$app"
}
sign --timestamp || { echo "build.sh: no timestamp from Apple, signing without" >&2; sign --timestamp=none; }
codesign --verify --strict --verbose=2 "$app"
echo "build.sh: $app (Developer ID, hardened runtime, no entitlement)"
