// koffi ships one prebuilt binary per system and processor (@koromix/koffi-<platform>-<arch>), and a machine set up to build for the other
// processor (the Intel Mac application, the ARM64 Windows installer) has both installed. A Mac or Windows package carries the one of its own
// processor and no other: `mac.files` and `win.files` of electron-builder.yml leave the other out, and scripts/after-pack.cjs stops the build
// when the result is not that, since nothing else would say so before the application runs.
// CommonJS: required from scripts/after-pack.cjs.
const { existsSync } = require('node:fs')
const { join } = require('node:path')

/** electron-builder's `Arch` numbers of the two processors a Mac or a Windows build exists for. */
const BUILDER_ARCHES = { 1: 'x64', 3: 'arm64' }

/** The section of electron-builder.yml that leaves the other processor's binary out, by system. */
const FILES_SECTION = { darwin: 'mac.files', win32: 'win.files' }

/**
 * What is wrong with the koffi binaries of the package whose resources folder is `resources` (`Contents/Resources` on macOS, `resources` on
 * Windows), built for `platform` ('darwin' or 'win32') and `arch` ('x64' or 'arm64').
 */
function koffiPackageProblems(resources, arch, platform = 'darwin') {
  const modules = join(resources, 'app.asar.unpacked', 'node_modules', '@koromix')
  const other = arch === 'x64' ? 'arm64' : 'x64'
  const problems = []
  // The layout of the package itself: its index.js requires ./<platform>_<arch>/koffi.node.
  if (!existsSync(join(modules, `koffi-${platform}-${arch}`, `${platform}_${arch}`, 'koffi.node'))) {
    // Missing on a plain install: the processor the machine does not have. A Mac builds on arm64, a Windows runner is x64.
    const foreign = arch === (platform === 'win32' ? 'arm64' : 'x64')
    const install = foreign ? ' (install it first: `pnpm install --frozen-lockfile --ignore-scripts --cpu=arm64,x64`)' : ''
    problems.push(`@koromix/koffi-${platform}-${arch} is not in the package: the application would lack koffi${install}`)
  }
  if (existsSync(join(modules, `koffi-${platform}-${other}`))) problems.push(`@koromix/koffi-${platform}-${other} is in the ${arch} package (${FILES_SECTION[platform]} of electron-builder.yml leaves it out)`)
  return problems
}

module.exports = { BUILDER_ARCHES, koffiPackageProblems }
