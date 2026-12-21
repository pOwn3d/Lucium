// The videos Lucium comes with for the background of a space (« Vidéos de Lucium » in the Fond panel). They are made for Lucium
// (resources/backgrounds/README.md) and shipped in the application's resources. A space names one in its background as it names a user's file
// (`value`), and main/media-storage.ts reads it from the resources, never writes it and never deletes it. Every package carries them (electron-builder.yml).

import { TEXT_COLORS, VEIL_COLORS, type SpaceBackground } from './space-media'

/** The videos, in the order the panel shows them. */
export const BUILTIN_BACKGROUND_IDS = ['aurores-boreales', 'temple-brume', 'serre-lucioles', 'village', 'foret', 'montagnes', 'ville-cyberpunk', 'fonds-marins', 'hublot-spatial', 'taverne', 'ile-flottante', 'route-synthwave', 'chambre-pluie', 'bateau-pirate', 'arcade-nuit', 'blocs-chutants', 'pixel-plateformes', 'console-retro', 'dunes', 'cerisiers-etang', 'lavande', 'cascade-mousse'] as const

export type BuiltinBackgroundId = (typeof BUILTIN_BACKGROUND_IDS)[number]

/** The file of a video, as a space's background names it. Its form cannot be the one of a user's file (`<timestamp>-<8 hex>.<ext>`, media-storage.ts). */
export function builtinVideoFile(id: BuiltinBackgroundId): string {
  return `lucium-${id}.mp4`
}

/** The small picture of a video, for the panel. */
export function builtinPosterFile(id: BuiltinBackgroundId): string {
  return `lucium-${id}.jpg`
}

const BUILTIN_FILES: ReadonlySet<string> = new Set(BUILTIN_BACKGROUND_IDS.flatMap((id) => [builtinVideoFile(id), builtinPosterFile(id)]))

/** Whether a name is one of the files Lucium comes with (a video or its picture): only those exact names, so no other file of the resources can be reached. */
export function isBuiltinBackgroundFile(name: string): boolean {
  return BUILTIN_FILES.has(name)
}

/**
 * Whether a system has the videos Lucium comes with: all three do (decision of the project lead, card 1947), the same list under `mac`, `win` and `linux`
 * of electron-builder.yml, which windows-backgrounds-packaging.test.ts keeps equal. Kept as the one place a system without them would be named; the caller
 * hands the platform in (`process.platform`, or the one of the snapshot).
 */
export function shipsBuiltinBackgrounds(_platform: string): boolean {
  return true
}

/**
 * The background a space is drawn with: none when it names a video this system does not have, so the space shows its own colour, with the text of its
 * theme, rather than the veil and the white text made for the video. The state keeps the choice, for the systems that have the video.
 */
export function drawnBackground(background: SpaceBackground | undefined, platform: string): SpaceBackground | undefined {
  if (background && background.type !== 'color' && !shipsBuiltinBackgrounds(platform) && isBuiltinBackgroundFile(background.value)) return undefined
  return background
}

// The look each video comes with, so that choosing one gives a sidebar that reads at once, not only a picture: the darkest veil on the text side, white
// text with its shadow, and a veil whose strength follows how bright the left of the picture is, where the tabs are drawn.
//
// The brightness is the mean luminance (0 to 255) of the left 60 % of the picture of the video (resources/backgrounds/lucium-<id>.jpg), measured with
//   ffmpeg -i lucium-<id>.jpg -vf "crop=iw*0.6:ih:0:0,signalstats,metadata=print:key=lavfi.signalstats.YAVG" -f null -
// and the strength is 35 % at a luminance of 10 or less, 65 % at 60 or more, in a straight line between, rounded to 5 (the step of the slider).
// To redo it after a video changed: make its picture again (resources/backgrounds/README.md), measure it, write the figure in LEFT_LUMA, and update the
// strengths pinned by builtin-backgrounds.test.ts.
// Measured on 2026-11-07:
//   aurores-boreales 58.6 → 65   temple-brume 49.8 → 60 (the value the maintainer validated)   village 52.1 → 60
//   foret 42.7 → 55   montagnes 41.2 → 55   ville-cyberpunk 46.8 → 55
//   fonds-marins 28.6 → 45   serre-lucioles 21.5 → 40   hublot-spatial 13.8 → 35
// Measured on 2026-12-05:
//   taverne 41.1 → 55   ile-flottante 131.9 → 65   route-synthwave 18.3 → 40   chambre-pluie 40.0 → 55   bateau-pirate 103.2 → 65
// Measured on 2026-12-17:
//   arcade-nuit 34.9 → 50   blocs-chutants 58.5 → 65   pixel-plateformes 85.1 → 65   console-retro 33.6 → 50
//   dunes 66.0 → 65   cerisiers-etang 173.3 → 65   lavande 118.4 → 65   cascade-mousse 53.0 → 60
const LEFT_LUMA: Record<BuiltinBackgroundId, number> = {
  'aurores-boreales': 58.6,
  'temple-brume': 49.8,
  'serre-lucioles': 21.5,
  village: 52.1,
  foret: 42.7,
  montagnes: 41.2,
  'ville-cyberpunk': 46.8,
  'fonds-marins': 28.6,
  'hublot-spatial': 13.8,
  taverne: 41.1,
  'ile-flottante': 131.9,
  'route-synthwave': 18.3,
  'chambre-pluie': 40,
  'bateau-pirate': 103.2,
  'arcade-nuit': 34.9,
  'blocs-chutants': 58.5,
  'pixel-plateformes': 85.1,
  'console-retro': 33.6,
  dunes: 66,
  'cerisiers-etang': 173.3,
  lavande: 118.4,
  'cascade-mousse': 53
}

// The least strength of the veil of each video, from the contrast measured behind the text and the icons of the sidebar over the whole loop and the common
// framings of « Cadrage de la vidéo » (scripts/background-contrast/measure.mjs, results.json; the rule and the report: docs/contraste-fonds-video.md). It is
// the least multiple of 5 at which the palest text (4.5:1, its shadow counted) and the leading icons (3:1) hold over the brightest 10 % of the picture behind
// them, in every cell of the sidebar. A video whose ramp above is stronger keeps the ramp: today every floor is under its ramp, so the floors guard a
// change (a new video, a new ramp) more than they raise a veil. Checked by builtin-contrast.test.ts, which fails when a video, its measure or the shadow
// model changes without this table. Never a global setting: each video has its own floor.
const MIN_VEIL: Record<BuiltinBackgroundId, number> = {
  'aurores-boreales': 50,
  'temple-brume': 35,
  'serre-lucioles': 30,
  village: 20,
  foret: 0,
  montagnes: 30,
  'ville-cyberpunk': 15,
  'fonds-marins': 25,
  'hublot-spatial': 10,
  taverne: 30,
  'ile-flottante': 30,
  'route-synthwave': 0,
  'chambre-pluie': 0,
  'bateau-pirate': 25,
  'arcade-nuit': 0,
  'blocs-chutants': 35,
  'pixel-plateformes': 25,
  'console-retro': 0,
  dunes: 0,
  'cerisiers-etang': 35,
  lavande: 15,
  'cascade-mousse': 0
}

// The dark scrim (percent of the veil colour) behind each button at the right end of a row (the floating video, the sound, the cross, « Dégeler »): the text
// side of the veil keeps only 15 % of its strength there, which does not carry the icons at 3:1 over a bright picture. It is the button's own background:
// the rest of the picture stays as it is. The least multiple of 5 that holds the worst right-hand icon of the video over its veil, 40 % at most
// (docs/contraste-fonds-video.md); checked by builtin-contrast.test.ts.
const BUTTON_SCRIM: Record<BuiltinBackgroundId, number> = {
  'aurores-boreales': 35,
  'temple-brume': 25,
  'serre-lucioles': 0,
  village: 20,
  foret: 30,
  montagnes: 25,
  'ville-cyberpunk': 0,
  'fonds-marins': 10,
  'hublot-spatial': 15,
  taverne: 0,
  'ile-flottante': 20,
  'route-synthwave': 0,
  'chambre-pluie': 30,
  'bateau-pirate': 10,
  'arcade-nuit': 35,
  'blocs-chutants': 40,
  'pixel-plateformes': 25,
  'console-retro': 25,
  dunes: 15,
  'cerisiers-etang': 25,
  lavande: 40,
  'cascade-mousse': 20
}

/** The scrim behind the right-hand buttons of a space whose background is this file (percent), 0 for any other file (a user's own, or none). */
export function builtinButtonScrim(file: string): number {
  const id = BUILTIN_BACKGROUND_IDS.find((candidate) => builtinVideoFile(candidate) === file)
  return id ? BUTTON_SCRIM[id] : 0
}

/** The scrim of a video by its id, for the tests. */
export function builtinScrimOf(id: BuiltinBackgroundId): number {
  return BUTTON_SCRIM[id]
}

/** The strength of the veil a video comes with: the ramp of its brightness, raised to the floor its measured contrast needs. */
export function builtinVeil(id: BuiltinBackgroundId): number {
  return Math.max(veilStrength(LEFT_LUMA[id]), MIN_VEIL[id])
}

/** The strength the brightness alone gives (before the floor): what the sidebar's own measure of a file is compared with (auto-veil.test.ts). */
export function builtinRampVeil(id: BuiltinBackgroundId): number {
  return veilStrength(LEFT_LUMA[id])
}

/** The floor of the veil of a video (percent). */
export function builtinMinVeil(id: BuiltinBackgroundId): number {
  return MIN_VEIL[id]
}

const VEIL_MIN = 35
const VEIL_MAX = 65
const LUMA_FOR_MIN = 10
const LUMA_FOR_MAX = 60
const SLIDER_STEP = 5

/** The strength of the veil (percent) for a left side of this mean luminance: brighter, stronger. */
export function veilStrength(luma: number): number {
  const share = Math.min(1, Math.max(0, (luma - LUMA_FOR_MIN) / (LUMA_FOR_MAX - LUMA_FOR_MIN)))
  return Math.round((VEIL_MIN + share * (VEIL_MAX - VEIL_MIN)) / SLIDER_STEP) * SLIDER_STEP
}

/**
 * The background a space gets when it is given a video of Lucium: the video, played in a loop without sound, with the look of the video (above). Nothing
 * for any other file (a user's own), which keeps the background it always had.
 */
export function builtinBackground(file: string): SpaceBackground | undefined {
  const id = BUILTIN_BACKGROUND_IDS.find((candidate) => builtinVideoFile(candidate) === file)
  if (!id) return undefined
  return { type: 'video', value: file, muted: true, loop: true, veilColor: VEIL_COLORS[0], veilShape: 'text', veil: builtinVeil(id), textColor: TEXT_COLORS[0], textHalo: true }
}
