#!/bin/sh
# Builds the two Rust modules of the bench (native addon and WebAssembly) outside the repository, under $BENCH_BASE.
# The toolchain is the one of $BENCH_BASE/outils when it is there (see README.md), else the cargo of the PATH.
set -eu
HERE="$(cd "$(dirname "$0")" && pwd)"
# The folder is defined once, by the bench itself (lib/common.mjs, which reads BENCH_BASE).
BASE="$(node -e 'import(process.argv[1]).then((m) => console.log(m.BASE))' "$HERE/lib/common.mjs")"
if [ -x "$BASE/outils/cargo/bin/cargo" ]; then
  export RUSTUP_HOME="$BASE/outils/rustup" CARGO_HOME="$BASE/outils/cargo"
  export PATH="$CARGO_HOME/bin:$PATH"
fi
command -v cargo >/dev/null || { echo "cargo not found: install the toolchain first (README.md)" >&2; exit 1; }
case "$(uname -s)" in
  Darwin) library=libbench_native.dylib ;;
  *) library=libbench_native.so ;;
esac
mkdir -p "$BASE/cible/modules"
# Each crate is built from its own folder: the WebAssembly one reads its .cargo/config.toml (SIMD) from there.
(cd "$HERE/native" && CARGO_TARGET_DIR="$BASE/cible/native" cargo build --release --locked)
cp "$BASE/cible/native/release/$library" "$BASE/cible/modules/bench_native.node"
(cd "$HERE/wasm" && CARGO_TARGET_DIR="$BASE/cible/wasm" cargo build --release --locked --target wasm32-unknown-unknown)
cp "$BASE/cible/wasm/wasm32-unknown-unknown/release/bench_wasm.wasm" "$BASE/cible/modules/"
