// Gathers the inputs of the bench into BENCH_BASE/donnees (outside the repository): the filter lists Lucium downloads, the rule sets of
// uBlock Origin Lite (a large declarativeNetRequest extension) and the requests of public pages, loaded by a headless Chromium (no window,
// a new profile). Public data only. Run it once: node scripts/bench-rust/fetch-data.mjs
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import './lib/loader.mjs'

const BASE = process.env.BENCH_BASE ?? join(homedir(), '.cache', 'lucium-bench-rust')
const DATA = join(BASE, 'donnees')
const UBOL = '2026.1204.2038'

const { FILTER_LISTS } = await import('@shared/filter-lists')

mkdirSync(join(DATA, 'listes'), { recursive: true })
for (const list of FILTER_LISTS) {
  const file = join(DATA, 'listes', `${list.id}.txt`)
  if (!existsSync(file)) {
    const response = await fetch(list.url, { headers: { 'user-agent': 'list-bench' } })
    if (!response.ok) throw new Error(`${list.id}: HTTP ${response.status}`)
    writeFileSync(file, await response.text())
  }
  console.log(list.id, createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16))
}

const ubol = join(DATA, 'ubol')
if (!existsSync(join(ubol, 'manifest.json'))) {
  mkdirSync(ubol, { recursive: true })
  const zip = join(DATA, `uBOLite_${UBOL}.chromium.zip`)
  const response = await fetch(`https://github.com/uBlockOrigin/uBOL-home/releases/download/${UBOL}/uBOLite_${UBOL}.chromium.zip`)
  if (!response.ok) throw new Error(`uBOL: HTTP ${response.status}`)
  writeFileSync(zip, Buffer.from(await response.arrayBuffer()))
  // Data only: the rule files are read as JSON, nothing of the archive is run.
  execFileSync('unzip', ['-q', '-o', zip, 'manifest.json', 'rulesets/*', '-d', ubol])
}

const corpus = join(DATA, 'requetes.json')
if (!existsSync(corpus)) {
  const { chromium } = await import('@playwright/test')
  const SITES = [
    'https://www.lemonde.fr/', 'https://www.lefigaro.fr/', 'https://www.leparisien.fr/', 'https://www.20minutes.fr/', 'https://www.francetvinfo.fr/',
    'https://www.ouest-france.fr/', 'https://www.lequipe.fr/', 'https://www.marmiton.org/', 'https://www.allocine.fr/', 'https://www.jeuxvideo.com/',
    'https://www.clubic.com/', 'https://www.01net.com/', 'https://www.programme-tv.net/', 'https://meteofrance.com/', 'https://www.leboncoin.fr/',
    'https://www.theguardian.com/', 'https://www.bbc.com/', 'https://edition.cnn.com/', 'https://www.theverge.com/', 'https://arstechnica.com/',
    'https://stackoverflow.com/questions', 'https://github.com/electron/electron', 'https://fr.wikipedia.org/wiki/Rust_(langage)', 'https://developer.mozilla.org/fr/',
    'https://www.youtube.com/', 'https://www.reddit.com/', 'https://www.amazon.fr/', 'https://www.cdiscount.com/', 'https://www.booking.com/', 'https://news.ycombinator.com/'
  ]
  const KIND = { document: 'main_frame', stylesheet: 'stylesheet', image: 'image', media: 'media', font: 'font', script: 'script', xhr: 'xmlhttprequest', fetch: 'xmlhttprequest', websocket: 'websocket' }
  const browser = await chromium.launch({ headless: true })
  const pages = []
  for (const site of SITES) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-FR' })
    const page = await context.newPage()
    const requests = []
    page.on('request', (request) => {
      if (!/^(https?|wss?):/.test(request.url())) return
      const frame = request.frame()
      let kind = KIND[request.resourceType()] ?? 'other'
      if (kind === 'main_frame' && frame.parentFrame()) kind = 'sub_frame'
      const source = kind === 'main_frame' ? '' : frame.url().startsWith('http') ? frame.url() : site
      requests.push({ url: request.url(), source, kind, method: request.method() })
    })
    try {
      await page.goto(site, { waitUntil: 'load', timeout: 30_000 })
      for (let i = 0; i < 4; i++) {
        await page.mouse.wheel(0, 900)
        await page.waitForTimeout(800)
      }
    } catch (error) {
      console.warn(site, String(error).split('\n')[0])
    }
    // What the cosmetic filter is asked with: the classes and ids of the page.
    const hints = await page
      .evaluate(() => {
        const classes = new Set()
        const ids = new Set()
        for (const element of document.querySelectorAll('[class],[id]')) {
          for (const name of element.classList) classes.add(name)
          if (element.id) ids.add(element.id)
        }
        return { classes: [...classes].slice(0, 5000), ids: [...ids].slice(0, 3000) }
      })
      .catch((error) => {
        console.warn(site, 'no hints:', String(error).split('\n')[0])
        return { classes: [], ids: [] }
      })
    console.log(site, requests.length, hints.classes.length)
    pages.push({ site, requests, hints })
    await context.close()
  }
  await browser.close()
  writeFileSync(corpus, JSON.stringify(pages))
}

// Real prose for the search in the content of the pages, kept outside the repository and never published: random articles of the French
// Wikipedia (CC BY-SA, their wiki markup roughly taken off; random, so another run gathers other articles) and public-domain novels in
// English (Project Gutenberg). 10.5 million characters of each at least. A file already there is kept.
const french = join(DATA, 'texte-fr.txt')
if (!existsSync(french)) {
  const strip = (source) => {
    let text = source.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, ' ')
    for (const inner of [/\{\{[^{}]*\}\}/g, /\{\|(?:(?!\{\|)[\s\S])*?\|\}/g]) for (let before = ''; before !== text; ) [before, text] = [text, text.replace(inner, ' ')]
    for (let before = ''; before !== text; ) [before, text] = [text, text.replace(/\[\[(?:[^[\]|]*\|)*([^[\]|]*)\]\]/g, '$1')]
    return text.replace(/\[https?:\S+ ?([^\]]*)\]/g, '$1').replace(/<[^>]+>/g, ' ').replace(/'{2,}|={2,}|^[*#:;]+/gm, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  }
  const articles = []
  for (let length = 0, calls = 0; length < 10_500_000; calls++) {
    if (calls > 600) throw new Error(`French Wikipedia: not enough text after ${calls} calls (rate limit?)`)
    const url = 'https://fr.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&generator=random&grnnamespace=0&grnlimit=50&prop=revisions&rvprop=content&rvslots=main'
    const response = await fetch(url, { headers: { 'user-agent': 'list-bench' } })
    if (response.status === 429) {
      console.warn('French Wikipedia asks to slow down, waiting 10 s')
      await new Promise((resolve) => setTimeout(resolve, 10_000))
      continue
    }
    if (!response.ok) throw new Error(`French Wikipedia: HTTP ${response.status}`)
    for (const page of (await response.json()).query?.pages ?? []) {
      const text = strip(page.revisions?.[0]?.slots?.main?.content ?? '')
      if (text.length < 200) continue
      articles.push(text)
      length += text.length + 1
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  writeFileSync(french, articles.join(' '))
}
const english = join(DATA, 'texte-en.txt')
if (!existsSync(english)) {
  // War and Peace, Les Misérables, Don Quixote, Anna Karenina, Moby-Dick, The Count of Monte Cristo.
  const books = []
  for (const id of [2600, 135, 996, 1399, 2701, 1184]) {
    const response = await fetch(`https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`, { headers: { 'user-agent': 'list-bench' } })
    if (!response.ok) throw new Error(`Gutenberg ${id}: HTTP ${response.status}`)
    books.push((await response.text()).replace(/\s+/g, ' '))
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  const all = books.join(' ')
  if (all.length < 10_500_000) throw new Error(`Gutenberg: ${all.length} characters only`)
  writeFileSync(english, all)
}
for (const file of [french, english]) console.log(file.split('/').pop(), readFileSync(file, 'utf8').length, createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16))
