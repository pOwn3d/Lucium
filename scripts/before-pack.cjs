// Run by electron-builder before it copies the resources: the translation files the package carries are there and are the pinned ones
// (scripts/translation-models.cjs). electron-builder leaves out a missing `extraResources` folder with a mere warning, so after-pack checks again.
const { join, resolve } = require('node:path')
const { bundledProblems, fetchBundled } = require('./translation-models.cjs')

exports.default = async function beforePack() {
  const dir = join(resolve(__dirname, '..'), 'out-models', 'translation')
  await fetchBundled(dir)
  const problems = bundledProblems(dir)
  if (problems.length > 0) throw new Error(`before-pack: ${problems.join('; ')}`)
}
