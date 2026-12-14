// What every case of the bench uses: where the data and the compiled modules are, deterministic texts, timing and fingerprints.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'

export const BASE = process.env.BENCH_BASE ?? join(homedir(), '.cache', 'lucium-bench-rust')
export const DATA = join(BASE, 'donnees')
export const BUILT = join(BASE, 'cible', 'modules')

export const native = () => createRequire(import.meta.url)(join(BUILT, 'bench_native.node'))

export const readData = (...parts) => readFileSync(join(DATA, ...parts), 'utf8')

/** Mulberry32: the same data in every process, whatever the variant. */
export function random(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const WORDS =
  'le la les un une des de du et en à pour dans sur avec sans été déjà très où là même après données réglages sécurité navigateur espace onglet historique recherche page article météo actualité réunion projet facture réservation hôtel élève français l’été d’abord qu’il the of and to in for with without data settings security browser space tab history search page article weather news meeting project invoice booking hotel student english release notes documentation tutorial guide reference'.split(
    ' '
  )

export function words(rng, count) {
  const out = []
  for (let i = 0; i < count; i++) out.push(WORDS[Math.floor(rng() * WORDS.length)])
  return out.join(' ')
}

const HOSTS = ['example.org', 'news.example.com', 'docs.example.net', 'www.exemple.fr', 'shop.example.co.uk', 'git.example.io', 'forum.exemple.fr', 'mail.example.com']

export function address(rng, i) {
  const host = HOSTS[Math.floor(rng() * HOSTS.length)]
  return `https://${host}/${words(rng, 2).replace(/ /g, '-')}/${i}${rng() < 0.4 ? `?ref=${Math.floor(rng() * 1e9).toString(36)}&page=${Math.floor(rng() * 20)}` : ''}`
}

/** Runs `work` once and gives how long it took, in milliseconds, with what it returned. */
export function timed(work) {
  const start = performance.now()
  const value = work()
  return { ms: performance.now() - start, value }
}

export async function timedAsync(work) {
  const start = performance.now()
  const value = await work()
  return { ms: performance.now() - start, value }
}

export const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
}

/** The median time of `times` calls, after the first one was already made and measured apart. */
export function warm(work, times = 15) {
  const all = []
  for (let i = 0; i < times; i++) all.push(timed(() => work(i)).ms)
  return median(all)
}

export const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16)

export const rssMb = () => process.memoryUsage().rss / 1048576
export const gc = () => {
  for (let i = 0; i < 4; i++) globalThis.gc?.()
}
