// Turns the screenshots already taken into a catalogue, in Markdown and in PDF: out-captures/export/captures.md and captures.pdf.
// `node scripts/export-captures-catalogue.mjs`. Takes no screenshot and starts no application: the PDF is printed by the headless Chromium of
// Playwright, from a page that holds its images and loads nothing else.
//
// Source: out-captures/features/manifest.json (written by `pnpm captures:site --features`) when it is there; otherwise the PNG files of
// docs/images/, with the alternative texts the documents of the repository already give them. No text is written here about an image.

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const TITLE = 'Catalogue des captures de Lucium'

/** The catalogue is meant to be handed over: no other browser is named in it, and no path of a person's machine. */
const FORBIDDEN = /\b(arc|chrome|safari|edge|brave|firefox)\b|\/Users\/|\/home\/|\\Users\\/i

/** The documents that show the images of docs/images/, with what leads from each to that folder. */
const DOCUMENTS = [
  { file: 'README.md', prefix: 'docs/images/' },
  { file: 'README.fr.md', prefix: 'docs/images/' },
  { file: 'docs/ios.md', prefix: 'images/' }
]

const MIME = { '.png': 'image/png', '.webp': 'image/webp' }

const posix = (path) => path.split(sep).join('/')

/** The alternative text of each image a Markdown document shows from `prefix`. */
function altTexts(markdown, prefix) {
  const found = new Map()
  for (const [, alt, target] of markdown.matchAll(/!\[([^\]]*)\]\(([^)\s]+)\)/g)) {
    if (target.startsWith(prefix)) found.set(target.slice(prefix.length), alt.trim())
  }
  return found
}

/** The rows « | `a.png`, `b.png` | what they show | » of docs/images/README.md. */
function shownBy(markdown) {
  const found = new Map()
  // The first cell is taken whole, and its names read afterwards: a pattern that repeats a name with optional spaces
  // can cut one line in exponentially many ways.
  for (const [, files, what] of markdown.matchAll(/^\|([^|\n]+)\|(.+)\|\s*$/gm)) {
    for (const [, file] of files.matchAll(/`([^`]+)`/g)) {
      if (file.endsWith('.png')) found.set(file, what.trim())
    }
  }
  return found
}

const readIfThere = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '')

/** One entry per PNG of docs/images/. */
function fromDocs(root) {
  const folder = join(root, 'docs', 'images')
  const files = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.png')).sort() : []
  const alts = new Map(DOCUMENTS.flatMap(({ file, prefix }) => [...altTexts(readIfThere(join(root, file)), prefix)]))
  const shows = shownBy(readIfThere(join(folder, 'README.md')))
  return files.map((file) => ({
    name: file,
    path: join(folder, file),
    texts: [{ alt: alts.get(file) ?? '', shows: shows.get(file) ?? '' }]
  }))
}

/** Where the image a manifest names is: a card either has its own image, or keeps one of the shots of the site. */
function imagePath(captures, card, lang, file) {
  if (basename(file) !== file) throw new Error(`manifeste : nom d’image refusé (${card.card}, ${lang}) : un nom de fichier seul est attendu`)
  if (card.source !== 'site') return join(captures, 'features', file)
  const shot = file.replace(new RegExp(`-${lang}-light\\.webp$`), '')
  return join(captures, lang, 'light', `${shot}-no-shadow.png`)
}

/** One entry per image of the manifest; the cards that share an image are gathered under it. */
function fromManifest(captures, manifestPath) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (manifest?.version !== 1 || !Array.isArray(manifest.cards)) throw new Error('manifeste : forme inconnue (version 1 avec une liste « cards » attendue)')
  const entries = new Map()
  const missing = []
  for (const card of manifest.cards) {
    for (const [lang, image] of Object.entries(card.files ?? {})) {
      const path = image ? imagePath(captures, card, lang, image.file) : null
      if (!path || !existsSync(path)) {
        missing.push(`${card.card} (${lang})`)
        continue
      }
      const entry = entries.get(path) ?? { name: basename(path) === image.file ? image.file : `${lang}/${basename(path)}`, path, texts: [] }
      entry.texts.push({ alt: String(card.alt?.[lang] ?? '').trim(), shows: String(card.shows ?? '').trim(), why: String(card.why ?? '').trim() })
      entries.set(path, entry)
    }
  }
  return { entries: [...entries.values()], missing }
}

/**
 * The build the images were taken from, written at the head of the catalogue so that the reader checks it on the first page: the short commit and `git describe`.
 * `commit` is the one of that build when it is not the one of the folder. Outside a repository, said in words.
 */
export function buildOf(root, commit = 'HEAD') {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  try {
    const short = git('rev-parse', '--short', '--verify', `${commit}^{commit}`)
    return `commit ${short}, git describe : ${git('describe', '--tags', '--always', short)}`
  } catch {
    if (commit !== 'HEAD') throw new Error(`commit de la build introuvable : ${commit}`)
    return 'commit non disponible'
  }
}

/** The entries of the catalogue, checked: it is never empty, and no image goes without an alternative text. */
export function collect(root) {
  const captures = join(root, 'out-captures')
  const manifestPath = join(captures, 'features', 'manifest.json')
  const { source, entries, missing } = existsSync(manifestPath)
    ? { source: 'out-captures/features/manifest.json', ...fromManifest(captures, manifestPath) }
    : { source: 'docs/images/', entries: fromDocs(root), missing: [] }
  if (entries.length === 0) throw new Error(`aucune capture à cataloguer (source : ${source}) : rien n’est écrit`)
  const bare = entries.filter((entry) => entry.texts.some((text) => !text.alt)).map((entry) => entry.name)
  if (bare.length > 0) throw new Error(`texte de remplacement absent : ${bare.join(', ')}`)
  return { source, entries, missing }
}

const inMarkdown = (text) => text.replace(/\s+/g, ' ').replace(/[\\[\]<>*_`]/g, '\\$&')

export function toMarkdown({ source, entries, build }, outDir) {
  const lines = [`# ${TITLE}`, '', ...(build ? [`Build : ${inMarkdown(build)}.`, ''] : []), `${entries.length} image(s), d’après \`${source}\`.`]
  for (const entry of entries) {
    const path = encodeURI(posix(relative(outDir, entry.path))).replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'))
    lines.push('', `## ${inMarkdown(entry.name)}`, '', `![${inMarkdown(entry.texts[0].alt)}](${path})`)
    for (const text of entry.texts) {
      lines.push('', `- Texte de remplacement : ${inMarkdown(text.alt)}`)
      if (text.shows) lines.push(`- Ce qu’elle montre : ${inMarkdown(text.shows)}`)
      if (text.why) lines.push(`- Pourquoi cette image : ${inMarkdown(text.why)}`)
    }
  }
  const markdown = `${lines.join('\n')}\n`
  const found = FORBIDDEN.exec(markdown)
  if (found) throw new Error(`le catalogue contiendrait « ${found[0]} » (autre navigateur ou chemin personnel) : rien n’est écrit`)
  return markdown
}

const inHtml = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

/** The same entries as a page that needs no file and no network: the images are in it. */
export function toHtml({ source, entries, build }) {
  const sections = entries.map((entry) => {
    const mime = MIME[entry.path.slice(entry.path.lastIndexOf('.'))]
    const data = readFileSync(entry.path).toString('base64')
    const texts = entry.texts.map((text) => {
      const rows = [['Texte de remplacement', text.alt], ['Ce qu’elle montre', text.shows], ['Pourquoi cette image', text.why]]
      return `<ul>${rows.filter(([, value]) => value).map(([label, value]) => `<li><b>${label} :</b> ${inHtml(value)}</li>`).join('')}</ul>`
    })
    return `<section><h2>${inHtml(entry.name)}</h2><img src="data:${mime};base64,${data}" alt="${inHtml(entry.texts[0].alt)}">${texts.join('')}</section>`
  })
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>${TITLE}</title>
<style>body{font:11pt system-ui,sans-serif;margin:0}section{break-inside:avoid;margin-bottom:10mm}img{display:block;max-width:100%;max-height:170mm}h2{font-size:12pt;break-after:avoid}</style>
</head><body><h1>${TITLE}</h1>${build ? `<p>Build : ${inHtml(build)}.</p>` : ''}<p>${entries.length} image(s), d’après ${inHtml(source)}.</p>${sections.join('')}</body></html>`
}

async function printPdf(html) {
  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage({ javaScriptEnabled: false })
    await page.setContent(html, { waitUntil: 'load' })
    return await page.pdf({ format: 'A4', printBackground: true, tagged: true, margin: { top: '14mm', bottom: '14mm', left: '14mm', right: '14mm' } })
  } finally {
    await browser.close()
  }
}

/** Writes both files, once both are made: a failure leaves no half of a catalogue. */
export async function exportCatalogue(root, print = printPdf, commit = 'HEAD') {
  const outDir = join(root, 'out-captures', 'export')
  const catalogue = { ...collect(root), build: buildOf(root, commit) }
  const markdown = toMarkdown(catalogue, outDir)
  const pdf = await print(toHtml(catalogue))
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, 'captures.md'), markdown)
  writeFileSync(join(outDir, 'captures.pdf'), pdf)
  return { outDir, ...catalogue }
}

// `node scripts/export-captures-catalogue.mjs [root] [commit]`: the root is the repository unless another folder is given (the tests do), the commit is that of the
// build captured (HEAD by default).
if (import.meta.main) {
  try {
    const root = process.argv[2] ?? fileURLToPath(new URL('..', import.meta.url))
    const { entries, missing, source } = await exportCatalogue(root, printPdf, process.argv[3])
    console.log(`${entries.length} image(s) cataloguée(s) d’après ${source} : out-captures/export/captures.md et captures.pdf`)
    if (missing.length > 0) console.log(`${missing.length} image(s) du manifeste absente(s), non cataloguée(s) : ${missing.join(', ')}`)
  } catch (error) {
    console.error(`Export des captures impossible : ${error.message}`)
    process.exitCode = 1
  }
}
