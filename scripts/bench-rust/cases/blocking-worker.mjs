// What compiling the lists takes from the main thread, when it is done in a worker thread by the same JavaScript library: the best
// JavaScript answer to the freeze of a compilation, to compare with the one on the main thread (cases/blocking.mjs, size build).
import { Worker } from 'node:worker_threads'
import { performance } from 'node:perf_hooks'
import { readData, timedAsync } from '../lib/common.mjs'

export const variants = ['js-worker']
export const sizes = ['build']

const ADS = ['easylist', 'easyprivacy', 'ublock-filters', 'ublock-badware', 'ublock-privacy', 'ublock-unbreak', 'ublock-quick-fixes', 'adguard-fr']
const COOKIES = ['easylist-cookie', 'ublock-cookies']

const WORKER = `
const { parentPort, workerData } = require('node:worker_threads')
;(async () => {
  await import(workerData.loader)
  const { loadGhosteryBackend } = await import(workerData.engine)
  const backend = await loadGhosteryBackend()
  const bytes = []
  for (const lists of workerData.lists) bytes.push((await backend.build(lists)).serialize())
  parentPort.postMessage(bytes, bytes.map((b) => b.buffer))
})()
`

export async function run() {
  const { loadGhosteryBackend } = await import('../../../src/main/blocking/ghostery-engine.ts')
  const backend = await loadGhosteryBackend()
  const lists = [ADS, COOKIES].map((ids) => ids.map((id) => readData('listes', `${id}.txt`)))
  let longest = 0
  let last = performance.now()
  const watch = setInterval(() => {
    const now = performance.now()
    longest = Math.max(longest, now - last)
    last = now
  }, 1)
  const { value: bytes, ms: wall } = await timedAsync(
    () =>
      new Promise((resolve, reject) => {
        last = performance.now()
        const worker = new Worker(WORKER, {
          eval: true,
          workerData: {
            lists,
            loader: new URL('../lib/loader.mjs', import.meta.url).href,
            engine: new URL('../../../src/main/blocking/ghostery-engine.ts', import.meta.url).href
          }
        })
        worker.once('message', resolve)
        worker.once('error', reject)
      })
  )
  clearInterval(watch)
  const { ms: adopt } = await timedAsync(() => Promise.all(bytes.map((b) => backend.load(b))))
  return { metrics: { mainLongestGap: longest, mainDeserialize: adopt, wall }, info: {}, digest: 'n/a' }
}
