// The contrast of the text and the icons of the sidebar over each video of Lucium (builtin-backgrounds.ts, resources/backgrounds), from the measures of
// scripts/background-contrast/measure.mjs: the 90th percentile of the picture under the rows of the sidebar, over every frame of the loop and every
// common framing of « Cadrage de la vidéo », with the veil of the video laid over it. The report is docs/contraste-fonds-video.md.
//   node scripts/background-contrast/measure.mjs                          redoes the measures (ffmpeg only, no application)
//   LUCIUM_WRITE_CONTRAST_REPORT=1 pnpm vitest run src/shared/builtin-contrast.test.ts   rewrites the report

import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AA_TEXT } from './contrast'
import { NOT_GUARANTEED_COLUMN, cellContrasts, effectiveContrast, leastScrim, leastVeil, worstCell, type CellContrast, type ContrastResults } from './background-contrast'
import { BUILTIN_BACKGROUND_IDS, builtinBackground, builtinButtonScrim, builtinScrimOf, builtinVeil, builtinVideoFile, type BuiltinBackgroundId } from './builtin-backgrounds'

const ROOT = join(__dirname, '..', '..')
const results = JSON.parse(readFileSync(join(ROOT, 'scripts', 'background-contrast', 'results.json'), 'utf8')) as ContrastResults
const look = (id: BuiltinBackgroundId) => builtinBackground(builtinVideoFile(id))!
const guaranteed = (cells: readonly CellContrast[]) => cells.filter((cell) => cell.column !== NOT_GUARANTEED_COLUMN)
/** The least veils approved on the board FV03 (card 2062): the others are 15 at the least. */
const APPROVED: Partial<Record<BuiltinBackgroundId, number>> = { 'ile-flottante': 35, 'aurores-boreales': 25, 'bateau-pirate': 20 }

const ZONES: Record<string, string> = { text: 'texte', 'icon-lead': 'icônes de gauche', 'icon-trail': 'icônes de droite' }
const where = (cell: CellContrast): string => `cadrage ${cell.aspect} / ${cell.position} %, à ${cell.second.toFixed(1)} s`
const describeCell = (cell: CellContrast): string => `${ZONES[cell.cell]}, ${where(cell)}`

const trailing = (id: BuiltinBackgroundId, scrim = 0) => worstCell(cellContrasts(results, id, look(id), look(id).veil!, scrim).filter((cell) => cell.column === NOT_GUARANTEED_COLUMN))
/** The share (percent) of the pixels under the text, over the whole loop, where white letters stay under 4.5:1 with the delivered veil. */
const under = (id: BuiltinBackgroundId): number => {
  const spread = results.videos[id]!.spread
  return (100 * spread.filter((luma) => effectiveContrast(luma, look(id), look(id).veil! / 100) < AA_TEXT).length) / spread.length
}

function report(): string {
  const framings = results.framings.map(([aspect, position], i) => `${i === 0 ? '**par défaut** : ' : ''}boîte ${aspect}, vidéo à ${position} %`).join(' ; ')
  const lines = [
    '# Contraste des fonds vidéo de Lucium',
    '',
    'Généré par `LUCIUM_WRITE_CONTRAST_REPORT=1 pnpm vitest run src/shared/builtin-contrast.test.ts` à partir de `scripts/background-contrast/results.json` (mesures de `scripts/background-contrast/measure.mjs`, ffmpeg seul, aucune application lancée). Ne pas éditer à la main.',
    '',
    '## Critère (carte 2062, planche FV03)',
    '',
    '- **Rendu** : un voile noir uni, sans flou, sur toute la barre, sous du texte blanc ; aucune ombre de texte. L’onglet à l’écran a une pastille sombre (noir à 55 %).',
    '- **Où** : sous les lignes de la barre, sur trois zones : le texte (4 à 82 % de la largeur), les icônes de gauche (4 à 14 %) et de droite (86 à 96 %). C’est une approximation de `sidebar.css`, sans relevé sur une fenêtre réelle.',
    '- **Quand** : dix images par seconde sur toute la boucle.',
    '- **Quoi** : le **90e centile** de la luminance des pixels de la zone, image par image ; la plus claire est retenue. Seuils : **4,5:1** le texte, **3:1** les icônes.',
    `- **Cadrages mesurés** (${results.framings.length}) : ${framings}. Les extrêmes ne sont pas mesurés.`,
    '- **Plancher** : le voile d’une vidéo ne descend pas sous la valeur livrée tant que les lettres sont claires, réglage de la personne compris. Sous des lettres claires, le voile est aussi toujours uni : « Côté du texte » n’est pas proposé, et un réglage enregistré avec lui est dessiné uni. Avec des lettres sombres choisies à la main, rien n’est imposé.',
    '',
    '## Résultat par vidéo, avec le voile livré',
    '',
    'La dernière colonne donne la part des pixels sous les lignes, sur toute la boucle et tous les cadrages, où le texte reste sous 4,5:1 : le critère au 90e centile en admet jusqu’à 10 %.',
    '',
    '| Vidéo | Voile livré | Pire texte (≥ 4,5) | Sur quoi | Pire icône de gauche (≥ 3) | Icônes de droite sans pastille | Pastille | Avec pastille (≥ 3) | Pixels sous 4,5:1 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |'
  ]
  for (const id of BUILTIN_BACKGROUND_IDS) {
    const veil = look(id).veil!
    const cells = cellContrasts(results, id, look(id), veil)
    const text = worstCell(cells.filter((cell) => cell.column === 'text'))
    const lead = worstCell(cells.filter((cell) => cell.column === 'icon-lead'))
    lines.push(`| ${id} | ${veil} % | ${text.contrast.toFixed(2)} | ${where(text)} | ${lead.contrast.toFixed(2)} | ${trailing(id).contrast.toFixed(2)} | ${builtinScrimOf(id)} % | ${trailing(id, builtinScrimOf(id)).contrast.toFixed(2)} | ${under(id).toFixed(1)} % |`)
  }
  lines.push(
    '',
    '## L’exception des aurores',
    '',
    `Décision du chef (22/12) : les reflets les plus vifs des aurores boréales restent sous 4,5:1, ce sont des éclats brefs dans la boucle. Mesuré avec le voile livré (${builtinVeil('aurores-boreales')} %) : ${under('aurores-boreales').toFixed(1)} % des pixels sous les lignes. Le 90e centile, lui, tient les 4,5:1.`,
    ''
  )
  return lines.join('\n')
}

describe('the contrast behind the sidebar over each video of Lucium', () => {
  it('is measured for every video, from the file that is in the resources', () => {
    expect(Object.keys(results.videos).sort()).toEqual([...BUILTIN_BACKGROUND_IDS].sort())
    for (const id of BUILTIN_BACKGROUND_IDS) {
      const bytes = readFileSync(join(ROOT, 'resources', 'backgrounds', builtinVideoFile(id)))
      expect(results.videos[id]!.sha256, `${id}: measure the video again (node scripts/background-contrast/measure.mjs ${id})`).toBe(createHash('sha256').update(bytes).digest('hex'))
    }
  })

  it('holds the text at 4.5:1 and the left icons at 3:1, with the even veil each video comes with', () => {
    for (const id of BUILTIN_BACKGROUND_IDS) {
      const worst = worstCell(guaranteed(cellContrasts(results, id, look(id), look(id).veil!)))
      expect(worst.contrast, `${id}: ${describeCell(worst)}`).toBeGreaterThanOrEqual(worst.need)
    }
  })

  it('delivers for each video the least veil that holds, and never under the approved one', () => {
    for (const id of BUILTIN_BACKGROUND_IDS) {
      expect(look(id).veil, id).toBe(Math.max(APPROVED[id] ?? 15, leastVeil(results, id, look(id))!))
    }
  })

  it('holds the right-hand icons at 3:1 with the scrim behind each button, the least one (a step less fails), 40 % at most, where the veil alone does not', () => {
    for (const id of BUILTIN_BACKGROUND_IDS) {
      const scrim = builtinScrimOf(id)
      expect(builtinButtonScrim(builtinVideoFile(id)), id).toBe(scrim)
      expect(leastScrim(results, id, look(id), look(id).veil!), id).toBe(scrim)
      expect(scrim, id).toBeLessThanOrEqual(40)
      expect(trailing(id, scrim).contrast, id).toBeGreaterThanOrEqual(3)
    }
    // Without the scrim the right-hand icons of the bright videos fail: the veil keeps 15 % of its strength there.
    expect(trailing('arcade-nuit').contrast).toBeLessThan(3)
    expect(builtinButtonScrim('1730000000000-0a1b2c3d.mp4')).toBe(0)
  })

  it('is drawn: the sidebar sets the scrim of a video of Lucium and its stylesheet lays it behind the buttons only, not on their hover', () => {
    const tsx = readFileSync(join(ROOT, 'src', 'renderer', 'Sidebar.tsx'), 'utf8')
    expect(tsx).toContain("builtinButtonScrim(bg.value)")
    expect(tsx).toContain("'--button-scrim'")
    const css = readFileSync(join(ROOT, 'src', 'renderer', 'sidebar.css'), 'utf8')
    expect(css).toContain('.sidebar.button-scrim :is(.tab-button, .tab-thaw):not(:hover, :focus-visible) { background: color-mix(in srgb, var(--veil-dark) var(--button-scrim), transparent); }')
  })

  it('is written down in docs/contraste-fonds-video.md, with the worst case of each video', () => {
    const path = join(ROOT, 'docs', 'contraste-fonds-video.md')
    if (process.env['LUCIUM_WRITE_CONTRAST_REPORT'] === '1') writeFileSync(path, report())
    expect(readFileSync(path, 'utf8')).toBe(report())
  })
})
