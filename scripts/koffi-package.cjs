// koffi ships one prebuilt binary per system and processor (@koromix/koffi-<platform>-<arch>), and a machine set up to build the Intel application
// has both Mac ones installed. A Mac package carries the one of its own processor and no other: `mac.files` of electron-builder.yml leaves the
// other out, and scripts/after-pack.cjs stops the build when the result is not that, since nothing else would say so before the application runs.
// CommonJS: required from scripts/after-pack.cjs.
const { existsSync } = require('node:fs')
const { join } = require('node:path')

/** electron-builder's `Arch` numbers of the two processors a Mac build exists for. */
const BUILDER_ARCHES = { 1: 'x64', 3: 'arm64' }

/** What is wrong with the koffi binaries of the Mac package whose `Contents/Resources` is `resources`, built for `arch` ('x64' or 'arm64'). */
function koffiPackageProblems(resources, arch) {
  const modules = join(resources, 'app.asar.unpacked', 'node_modules', '@koromix')
  const other = arch === 'x64' ? 'arm64' : 'x64'
  const problems = []
  // The layout of the package itself: its index.js requires ./darwin_<arch>/koffi.node.
  if (!existsSync(join(modules, `koffi-darwin-${arch}`, `darwin_${arch}`, 'koffi.node'))) {
    const install = arch === 'x64' ? ' (install it first: `pnpm install --frozen-lockfile --ignore-scripts --cpu=arm64,x64`)' : ''
    problems.push(`@koromix/koffi-darwin-${arch} is not in the package: the application would lack koffi${install}`)
  }
  if (existsSync(join(modules, `koffi-darwin-${other}`))) problems.push(`@koromix/koffi-darwin-${other} is in the ${arch} package (mac.files of electron-builder.yml leaves it out)`)
  return problems
}

module.exports = { BUILDER_ARCHES, koffiPackageProblems }
