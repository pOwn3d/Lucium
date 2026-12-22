// The contrast of the text and the icons of the sidebar over each video of Lucium (builtin-backgrounds.ts, resources/backgrounds), from the measures of
// scripts/background-contrast/measure.mjs: the brightest 10 % of the picture behind each cell of the sidebar, over every second of the loop and every
// framing « Cadrage de la vidéo » allows, with the veil of the video laid over it. The report is docs/contraste-fonds-video.md.
//   node scripts/background-contrast/measure.mjs                          redoes the measures (ffmpeg only, no application)
//   LUCIUM_WRITE_CONTRAST_REPORT=1 pnpm vitest run src/shared/builtin-contrast.test.ts   rewrites the report

import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { NOT_GUARANTEED_COLUMN, TEXT_SHADOW_ALPHA, cellContrasts, effectiveContrast, leastScrim, leastVeil, worstCell, type CellContrast, type ContrastResults } from './background-contrast'
import { BUILTIN_BACKGROUND_IDS, builtinBackground, builtinButtonScrim, builtinMinVeil, builtinScrimOf, builtinRampVeil, builtinVideoFile, type BuiltinBackgroundId } from './builtin-backgrounds'

const ROOT = join(__dirname, '..', '..')
const results = JSON.parse(readFileSync(join(ROOT, 'scripts', 'background-contrast', 'results.json'), 'utf8')) as ContrastResults
const look = (id: BuiltinBackgroundId) => builtinBackground(builtinVideoFile(id))!
const guaranteed = (cells: readonly CellContrast[]) => cells.filter((cell) => cell.column !== NOT_GUARANTEED_COLUMN)

const ROW_NAMES: Record<string, string> = { name: 'nom de l’espace', today: 'en-tête « Aujourd’hui »', tabs: 'onglets et dossiers', bottom: 'rangée du bas' }
const describeCell = (cell: CellContrast): string => {
  const [row, , column] = cell.cell.split('.')
  const what = cell.kind === 'icon' ? (column === 'icon-lead' ? 'icônes de gauche' : 'icônes de droite') : 'texte'
  return `${what}, ${ROW_NAMES[row!]} (${cell.cell}), cadrage ${cell.aspect} / ${cell.position} %, à ${cell.second} s`
}

// The floor of each video before the text shadow was counted and with the nine framings, extremes included (the first run of the measure, 17 December 2026), for the report.
const FLOOR_WITHOUT_SHADOW: Record<BuiltinBackgroundId, number> = {
  'aurores-boreales': 95, 'temple-brume': 85, 'serre-lucioles': 80, village: 80, foret: 85, montagnes: 95, 'ville-cyberpunk': 55, 'fonds-marins': 100,
  'hublot-spatial': 75, taverne: 60, 'ile-flottante': 75, 'route-synthwave': 70, 'chambre-pluie': 80, 'bateau-pirate': 65, 'arcade-nuit': 85,
  'blocs-chutants': 100, 'pixel-plateformes': 85, 'console-retro': 75, dunes: 65, 'cerisiers-etang': 85, lavande: 100, 'cascade-mousse': 80
}

const trailing = (id: BuiltinBackgroundId, scrim = 0) => worstCell(cellContrasts(results, id, look(id), look(id).veil!, scrim).filter((cell) => cell.column === NOT_GUARANTEED_COLUMN))
function report(): string {
  const framings = results.framings.map(([aspect, position], i) => `${i === 0 ? '**par défaut** : ' : ''}boîte ${aspect}, vidéo à ${position} %`).join(' ; ')
  const lines = [
    '# Contraste des fonds vidéo de Lucium',
    '',
    'Généré par `LUCIUM_WRITE_CONTRAST_REPORT=1 pnpm vitest run src/shared/builtin-contrast.test.ts` à partir de `scripts/background-contrast/results.json` (mesures de `scripts/background-contrast/measure.mjs`, ffmpeg seul, aucune application lancée). Ne pas éditer à la main.',
    '',
    '## Critère (choix du chef, carte 1851 : option A)',
    '',
    '- **Où** : sous chaque cellule de la barre latérale : dix rangées (nom de l’espace, en-tête « Aujourd’hui », onglets et dossiers, rangée du bas) × trois colonnes de texte (4–24, 24–44, 44–62 % de la largeur) et deux colonnes d’icônes (4–14 % à gauche, 86–96 % à droite). Les rangées et colonnes approximent la mise en page de `sidebar.css`, sans relevé sur une fenêtre réelle. Barre à gauche ou à droite : le voile est le même, seuls les boutons sont inversés, ce que couvrent les deux colonnes d’icônes.',
    '- **Quoi** : contraste WCAG du texte le plus pâle de la liste (titre d’un onglet en veille : blanc à 85 %) contre la **moyenne des 10 % de pixels les plus clairs** de la cellule, le voile de la vidéo posé dessus (lu au bord de la cellule où il est le plus faible), **puis l’ombre du texte**. Seuils : **4,5:1** le texte, **3:1** les icônes.',
    '- **Ombre du texte (modélisée)** : les titres, dossiers et l’en-tête « Aujourd’hui » ont `text-shadow: 0 0 2px, 0 1px 4px, 0 0 12px à 65 %` de `--text-halo`, noir (`sidebar.css`, `.text-halo`), sauf le titre de l’onglet à l’écran, écrit sur sa propre pastille, et jamais sous une encre sombre (`haloHelps`). Pour un trait de 1,5 px (titre de 13 px, graisse 500), les trois couches valent environ 0,6 ; 0,3 et 0,065 de leur opacité, qui s’empilent en 1 − 0,4 × 0,7 × 0,935 = 0,74 ; retenu : **0,7 de noir** sous le texte (`TEXT_SHADOW_ALPHA`). C’est un modèle, pas une mesure de l’écran. Les icônes n’ont aucun crédit d’ombre (seules quelques-unes ont un filtre, ni les favicons ni les boutons de droite).',
    '- **Quand** : une image par seconde sur toute la boucle (0 à 5 s).',
    `- **Cadrages mesurés** (${results.framings.length}) : ${framings}. Chaque cellule garde le pire de tous.`,
    '- **Cadrages non mesurés** : les extrêmes, une boîte de 0,2 ou de 0,7 (barre de 200 pt dans une fenêtre de 1000, ou de 420 dans une fenêtre de 600) et la vidéo poussée à 0 ou 100 % de l’axe : peu de fenêtres les atteignent, et le chef a demandé de s’en tenir au défaut et aux cadrages courants. Une barre plus étroite (0,3) et plus large (0,6) que la barre par défaut, au centre, et la vidéo déplacée d’un quart de chaque côté représentent les réglages d’une personne qui touche à « Cadrage de la vidéo » sans le pousser à bout.',
    '- **Thème clair et sombre** : une vidéo de Lucium impose sa couleur de texte et son voile sombre, identiques dans les deux thèmes ; la mesure ne les distingue pas. Le pied de barre en thème clair a son propre défaut (retour du graphiste, 1.1), hors de cette carte.',
    '- **En cas d’échec** : un plancher de voile propre à la vidéo (`MIN_VEIL`, `builtin-backgrounds.ts`), au pas du curseur de 5 ; jamais un réglage global.',
    '',
    '## Résultat par vidéo, avec le voile livré',
    '',
    'Le plancher est le voile le plus faible qui tient tout le texte et les icônes de gauche. Le voile livré est le plus fort de la rampe de luminosité (35 à 65 %) et du plancher : **aucun voile n’est à plus de 65 %**, et aucun plancher ne dépasse sa rampe.',
    '',
    '| Vidéo | Voile livré | Plancher avant (sans ombre, 9 cadrages) | Plancher maintenant | Pire texte (≥ 4,5) | Sur quoi | Pire icône de gauche (≥ 3) | Sur quoi | Icônes de droite sans pastille | Pastille | Icônes de droite avec pastille (≥ 3) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |'
  ]
  for (const id of BUILTIN_BACKGROUND_IDS) {
    const veil = look(id).veil!
    const cells = cellContrasts(results, id, look(id), veil)
    const text = worstCell(cells.filter((cell) => cell.kind === 'text'))
    const lead = worstCell(cells.filter((cell) => cell.column === 'icon-lead'))
    const trail = trailing(id)
    const withScrim = trailing(id, builtinScrimOf(id))
    lines.push(`| ${id} | ${veil} % | ${FLOOR_WITHOUT_SHADOW[id]} % | ${builtinMinVeil(id)} % | ${text.contrast.toFixed(2)} | ${describeCell(text)} | ${lead.contrast.toFixed(2)} | ${describeCell(lead)} | ${trail.contrast.toFixed(2)} | ${builtinScrimOf(id)} % | ${withScrim.contrast.toFixed(2)} |`)
  }
  const scrims = BUILTIN_BACKGROUND_IDS.map(builtinScrimOf)
  lines.push(
    '',
    '## Les icônes de droite : une pastille sombre derrière chaque bouton',
    '',
    `Le voile « côté texte » n’y garde que 15 % de sa force (10 % de noir au plus) : aucune force de ce voile ne tient les 3:1 là où l’image est claire. Chaque vidéo de Lucium a donc, derrière les boutons du bout de rangée (vidéo flottante, son, croix, « Dégeler »), **une pastille sombre qui est le fond du bouton** (\`.sidebar.button-scrim\`, \`--button-scrim\`, \`BUTTON_SCRIM\` dans \`builtin-backgrounds.ts\`) : de 0 à ${Math.max(...scrims)} % de la couleur du voile, ${scrims.filter((n) => n <= 30).length} vidéos sur ${scrims.length} à 30 % ou moins, ${scrims.filter((n) => n === 0).length} sans pastille. Le reste de l’image n’est pas touché, et un bouton survolé ou focalisé garde son fond habituel. La pastille est le plus petit multiple de 5 qui tient la pire icône de droite par-dessus le voile de la vidéo ; le test refait ce calcul. Le rendu à l’écran (taille, bord des pastilles) n’a pas été vu : aucune application lancée.`,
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

  it('holds the text at 4.5:1 and the left icons at 3:1 in every cell, with the veil each video comes with', () => {
    for (const id of BUILTIN_BACKGROUND_IDS) {
      const worst = worstCell(guaranteed(cellContrasts(results, id, look(id), look(id).veil!)))
      expect(worst.contrast, `${id}: ${describeCell(worst)}`).toBeGreaterThanOrEqual(worst.need)
    }
  })

  it('has for each video the least floor that holds, and none of them is above 65 %: the veils stay moderate', () => {
    for (const id of BUILTIN_BACKGROUND_IDS) {
      expect(leastVeil(results, id, look(id)), id).toBe(builtinMinVeil(id))
      expect(look(id).veil!, id).toBeLessThanOrEqual(65)
      expect(builtinMinVeil(id), id).toBeLessThanOrEqual(builtinRampVeil(id))
    }
  })

  it('counts the shadow of the text: with it the same picture and veil read better, and without it the floors would be higher', () => {
    expect(TEXT_SHADOW_ALPHA).toBe(0.7)
    const veiled = (shadow: boolean) => effectiveContrast(0.6, look('dunes'), 0.3, shadow)
    expect(veiled(false)).toBeLessThan(3)
    expect(veiled(true)).toBeGreaterThan(4.5)
    // Without the shadow, the veil of Lucium's videos would not hold the brightest of them: it is the shadow that lets the floors stay under the ramps.
    const bright = BUILTIN_BACKGROUND_IDS.filter((id) => cellContrasts(results, id, look(id), look(id).veil!).some((cell) => cell.kind === 'text' && effectiveContrast(results.videos[id]!.cells[cell.cell]!.luma, look(id), (look(id).veil! / 100) * (1 - 0.3 * 0.8), false) < 4.5))
    expect(bright.length).toBeGreaterThan(0)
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
    expect(trailing('lavande').contrast).toBeLessThan(3)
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
