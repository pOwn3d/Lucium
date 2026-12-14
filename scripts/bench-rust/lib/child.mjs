// One sample: a new process that runs one variant of one case at one size, and writes its measures on the last line.
import './loader.mjs'

const [name, variant, size] = process.argv.slice(2)
const module = await import(new URL(`../cases/${name}.mjs`, import.meta.url).href)
// '__prepare' builds what a case needs before its samples (cached engines…), outside any measure.
const result = variant === '__prepare' ? { prepared: await module.prepare?.() } : await module.run({ variant, size })
process.stdout.write(`\nBENCH ${JSON.stringify(result)}\n`)
