import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- a plain script of Node, without declarations
import * as script from './export-captures-catalogue.mjs'

interface Catalogue {
  source: string
  entries: { name: string; path: string; texts: { alt: string }[] }[]
  missing: string[]
}
const collect = script.collect as (root: string) => Catalogue
const toMarkdown = script.toMarkdown as (catalogue: Catalogue, outDir: string) => string
const toHtml = script.toHtml as (catalogue: Catalogue) => string
const exportCatalogue = script.exportCatalogue as (root: string, print: (html: string) => Promise<Buffer>, commit?: string) => Promise<unknown>

const SCRIPT = fileURLToPath(new URL('./export-captures-catalogue.mjs', import.meta.url))
const REPOSITORY = fileURLToPath(new URL('..', import.meta.url))
const fakePdf = async () => Buffer.from('%PDF-fake')

function folder(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'lucium-catalogue-'))
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), content)
  }
  return root
}

const card = (id: string, alt: string, file: string, source = 'capture') => ({
  card: id,
  source,
  shows: `ce que montre ${id}`,
  alt: { fr: alt, en: `${alt} (en)` },
  files: { fr: { file }, en: null }
})
const manifest = (...cards: unknown[]) => JSON.stringify({ version: 1, cards })

const imagesOf = (markdown: string) => [...markdown.matchAll(/!\[((?:\\.|[^\]\\])*)\]\(([^)]+)\)/g)].map(([, alt, path]) => ({ alt: alt!, path: decodeURI(path!) }))

describe('the catalogue of the captures', () => {
  // On a copy of the documents, so that a manifest left by a capture on this machine changes nothing.
  it('cites every PNG of docs/images/ once, each with an alternative text', async () => {
    const pngs = readdirSync(join(REPOSITORY, 'docs/images')).filter((name) => name.endsWith('.png'))
    const copied = ['README.md', 'README.fr.md', 'docs/ios.md', 'docs/images/README.md']
    const root = folder({
      ...Object.fromEntries(copied.map((name) => [name, readFileSync(join(REPOSITORY, name), 'utf8')])),
      ...Object.fromEntries(pngs.map((name) => [`docs/images/${name}`, 'png']))
    })
    await exportCatalogue(root, fakePdf)
    const outDir = join(root, 'out-captures/export')
    const images = imagesOf(readFileSync(join(outDir, 'captures.md'), 'utf8'))
    expect(pngs.length).toBeGreaterThan(0)
    expect(images.map(({ path }) => path).sort()).toEqual(pngs.map((name) => `../../docs/images/${name}`).sort())
    for (const { alt, path } of images) {
      expect(alt.trim(), path).not.toBe('')
      expect(existsSync(resolve(outDir, path)), path).toBe(true)
    }
  })

  it('reads the manifest first, and lists an image two cards share only once', async () => {
    const root = folder({
      'docs/images/ignored.png': 'png',
      'out-captures/features/manifest.json': manifest(
        card('fn-a', 'Texte A', 'a-fr-light.webp'),
        card('fn-b', 'Texte B', 'main-window-fr-light.webp', 'site'),
        card('fn-c', 'Texte C', 'main-window-fr-light.webp', 'site'),
        card('fn-d', 'Texte D', 'gone-fr-light.webp')
      ),
      'out-captures/features/a-fr-light.webp': 'webp',
      'out-captures/fr/light/main-window-no-shadow.png': 'png'
    })
    const catalogue = collect(root)
    const markdown = toMarkdown(catalogue, join(root, 'out-captures/export'))
    expect(imagesOf(markdown).map(({ path }) => path)).toEqual(['../features/a-fr-light.webp', '../fr/light/main-window-no-shadow.png'])
    expect(markdown).toContain('Texte C')
    expect(markdown).toContain('ce que montre fn-b')
    expect(markdown).not.toContain('ignored')
    expect(catalogue.missing).toEqual(['fn-a (en)', 'fn-b (en)', 'fn-c (en)', 'fn-d (fr)', 'fn-d (en)'])
    const html = toHtml(catalogue)
    expect(html).toContain(`data:image/webp;base64,${Buffer.from('webp').toString('base64')}`)
    expect(html).not.toMatch(/(src|href)="(?!data:)/)
  })

  // The row never closes: a pattern that can cut its first cell in several ways tries them all. In a child process,
  // because nothing else can stop a regular expression that runs away.
  it('reads the table of docs/images/README.md, in linear time on a row that never closes', () => {
    const root = folder({
      'docs/images/a.png': 'png',
      'docs/images/b.png': 'png',
      'README.md': '![A](docs/images/a.png)\n![B](docs/images/b.png)',
      'docs/images/README.md': `| Files | What they show |\n| --- | --- |\n| \`a.png\`, \`b.png\` | both windows |\n|\`_.png\`${'\t`_.png`'.repeat(40)}\n`
    })
    const code = `const { collect } = await import(process.argv[1]); console.log(JSON.stringify(collect(process.argv[2]).entries.map((entry) => entry.texts[0].shows)))`
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', code, pathToFileURL(SCRIPT).href, root], { encoding: 'utf8', timeout: 4000 })
    expect(run.error, 'the table was not read in time').toBeUndefined()
    expect(run.status, run.stderr).toBe(0)
    expect(JSON.parse(run.stdout)).toEqual(['both windows', 'both windows'])
  })

  it('refuses an image without an alternative text', async () => {
    const root = folder({ 'docs/images/orphan.png': 'png' })
    await expect(exportCatalogue(root, fakePdf)).rejects.toThrow('texte de remplacement absent : orphan.png')
    expect(existsSync(join(root, 'out-captures'))).toBe(false)
  })

  it.each(['Importer depuis Arc', 'Les extensions de Chrome', 'Le fichier /Users/someone/notes'])('refuses « %s » in the catalogue', async (alt) => {
    const root = folder({ 'docs/images/a.png': 'png', 'README.md': `![${alt}](docs/images/a.png)` })
    await expect(exportCatalogue(root, fakePdf)).rejects.toThrow('autre navigateur ou chemin personnel')
    expect(existsSync(join(root, 'out-captures'))).toBe(false)
  })

  it('refuses a manifest that names a file outside its folder', () => {
    const root = folder({ 'out-captures/features/manifest.json': manifest(card('fn-a', 'Texte', '../../secret.webp')) })
    expect(() => collect(root)).toThrow('nom d’image refusé')
  })

  it('refuses a manifest of an unknown shape', () => {
    const root = folder({ 'out-captures/features/manifest.json': JSON.stringify({ version: 2, cards: [] }) })
    expect(() => collect(root)).toThrow('forme inconnue')
  })

  it('keeps the markup of a text as text, in both files', () => {
    const root = folder({
      'out-captures/features/manifest.json': manifest(card('fn-a', 'A [b] <i>"c"', 'a-fr-light.webp')),
      'out-captures/features/a-fr-light.webp': 'webp'
    })
    const catalogue = collect(root)
    expect(toMarkdown(catalogue, join(root, 'out-captures/export'))).toContain('![A \\[b\\] \\<i\\>"c"](../features/a-fr-light.webp)')
    expect(toHtml(catalogue)).toContain('alt="A [b] &#60;i&#62;&#34;c&#34;"')
  })

  it('writes nothing when the PDF cannot be printed', async () => {
    const root = folder({ 'docs/images/a.png': 'png', 'README.md': '![Texte](docs/images/a.png)' })
    await expect(exportCatalogue(root, () => Promise.reject(new Error('no browser')))).rejects.toThrow('no browser')
    expect(existsSync(join(root, 'out-captures'))).toBe(false)
  })

  it.each([
    ['neither manifest nor PNG', {} as Record<string, string>],
    ['a manifest without a single image', { 'out-captures/features/manifest.json': manifest() }]
  ])('exits with an error and writes no catalogue with %s', (_case, files) => {
    const root = folder(files)
    const run = spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' })
    expect(run.status).toBe(1)
    expect(run.stderr).toContain('aucune capture à cataloguer')
    expect(existsSync(join(root, 'out-captures/export'))).toBe(false)
  })
})

describe('the head of the catalogue', () => {
  const git = (root: string, ...args: string[]) => spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { encoding: 'utf8' }).stdout.trim()
  const captured = () => folder({ 'docs/images/a.png': 'png', 'README.md': '![une image](docs/images/a.png)' })

  it('says the commit and git describe of the build, on the Markdown and on the page printed', async () => {
    const root = captured()
    git(root, 'init', '-q')
    git(root, 'add', '.')
    git(root, 'commit', '-qm', 'one')
    git(root, 'tag', 'v9.9.9')
    const first = git(root, 'rev-parse', '--short', 'HEAD')
    git(root, 'commit', '-qm', 'two', '--allow-empty')
    let printed = ''
    await exportCatalogue(root, async (html) => ((printed = html), fakePdf()), first)
    const line = `Build : commit ${first}, git describe : v9.9.9.`
    expect(readFileSync(join(root, 'out-captures/export/captures.md'), 'utf8')).toContain(line)
    expect(printed).toContain(`<p>${line}</p>`)
  })

  it('says it has no commit outside a repository, and refuses an unknown one', async () => {
    const root = captured()
    await exportCatalogue(root, fakePdf)
    expect(readFileSync(join(root, 'out-captures/export/captures.md'), 'utf8')).toContain('Build : commit non disponible.')
    await expect(exportCatalogue(root, fakePdf, 'deadbeef')).rejects.toThrow(/introuvable/)
  })
})
