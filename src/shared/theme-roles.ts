// The roles of the new interface (src/renderer/ui/ui-tokens.css, handoff § 1.1) for a theme, and the contrast check of § 15.2. Pure.
//
// A theme gives `--fenetre`, `--surface`, `--texte` and `--accent` at most (§ 15.1); the others are derived with the same gaps of lightness as the default
// theme. The pairs are those of docs/refonte/jetons/contrastes.txt (text 4.5:1, focus and outlines 3:1). A pair that fails is repaired by moving the
// foreground, the least that passes: the same walk as the colour of a space (`adjustUntil`, outils/tokens.py). The roles a theme is rendered with are
// always the repaired ones, so a theme read from a save or a file never reaches the screen unreadable; `roleFailures` on the raw roles tells whether
// it needed the repair (the editor says so). The colour of a space as text goes the same way: `themeNeedsAdjusting` tells whether a theme that comes in from outside
// (a pasted code, a file) will be drawn with a moved colour, and the import says so once (theme-actions.ts, shell/boost-share.ts).
//
//   const raw = deriveRoles({ fenetre: '#282a36', accent: '#bd93f9' }, 'dark')
//   const { roles, changed } = fixRoles(raw)        // roles reads everywhere; changed lists what was moved

import { clamp } from './clamp'
import { compositeOver, contrastRatio, parseColor, AA_CONTROL, AA_TEXT, type Rgba } from './contrast'
import { backgroundColors, hexToHsl, hslToHex, isHex, mix, defaultTheme, resolveAppearance, SPACE_BASE, SPACE_TINT, type ResolvedAppearance, type SpaceTheme, themeFromHue } from './theme'
import { readyThemeOf } from './theme-presets'

export type Scheme = ResolvedAppearance

export const ROLE_NAMES = [
  'fenetre', 'surface', 'surface-2', 'ligne', 'ligne-forte', 'voile', 'survol', 'presse',
  'texte', 'texte-2', 'texte-3', 'texte-inverse', 'inverse',
  'accent', 'sur-accent', 'accent-doux', 'focus',
  'danger', 'sur-danger', 'danger-doux', 'attention', 'attention-doux', 'succes', 'succes-doux', 'info', 'info-doux'
] as const
export type RoleName = (typeof ROLE_NAMES)[number]
export type ThemeRoles = Record<RoleName, string>

/** The roles of the default theme, as ui-tokens.css has them (theme-roles.test.ts keeps both equal). `voile`, `survol` and `presse` are translucent. */
export const DEFAULT_ROLES: Record<Scheme, ThemeRoles> = {
  light: {
    'fenetre': '#F5F4F8', 'surface': '#FFFFFF', 'surface-2': '#EFEEF4', 'ligne': '#E4E2EA', 'ligne-forte': '#8E8A9C',
    'voile': 'rgba(20,18,40,.32)', 'survol': 'rgba(30,28,60,.07)', 'presse': 'rgba(30,28,60,.12)',
    'texte': '#1B1A24', 'texte-2': '#4A4757', 'texte-3': '#68657A', 'texte-inverse': '#F2F2F6', 'inverse': '#1F1E27',
    'accent': '#3D2BD0', 'sur-accent': '#FFFFFF', 'accent-doux': '#ECE9FB', 'focus': '#3D2BD0',
    'danger': '#B3261E', 'sur-danger': '#FFFFFF', 'danger-doux': '#FBE4E2',
    'attention': '#8A5300', 'attention-doux': '#FCEBD2', 'succes': '#17703A', 'succes-doux': '#DDF3E4', 'info': '#1F5E9E', 'info-doux': '#DCEAFB'
  },
  dark: {
    'fenetre': '#1E1E25', 'surface': '#2A2A33', 'surface-2': '#34343E', 'ligne': '#3A3A44', 'ligne-forte': '#7C7A8C',
    'voile': 'rgba(0,0,0,.50)', 'survol': 'rgba(255,255,255,.08)', 'presse': 'rgba(255,255,255,.14)',
    'texte': '#F2F2F6', 'texte-2': '#CFCDDA', 'texte-3': '#A9A7B7', 'texte-inverse': '#1B1A24', 'inverse': '#F2F2F6',
    'accent': '#A193F8', 'sur-accent': '#16141F', 'accent-doux': '#2F2B50', 'focus': '#A193F8',
    'danger': '#FF8F87', 'sur-danger': '#2A0E0B', 'danger-doux': '#4A2A2E',
    'attention': '#F2C14E', 'attention-doux': '#4A3B1E', 'succes': '#6EE7A8', 'succes-doux': '#1E3D2C', 'info': '#8CC2FF', 'info-doux': '#1E3047'
  }
}

// ---------- the pairs ----------

export interface RolePair {
  fg: RoleName
  bg: RoleName
  /** 4.5 for a text, 3 for a focus ring or an outline. */
  min: number
  use: string
}
const text = (fg: RoleName, ...grounds: RoleName[]): RolePair[] => grounds.map((bg) => ({ fg, bg, min: AA_TEXT, use: `${fg} on ${bg}` }))
const control = (fg: RoleName, ...grounds: RoleName[]): RolePair[] => grounds.map((bg) => ({ fg, bg, min: AA_CONTROL, use: `${fg} on ${bg}` }))

/** The 29 pairs of PAIRS in outils/tokens.py (the 58 first lines of contrastes.txt, once for each scheme). */
export const ROLE_PAIRS: readonly RolePair[] = [
  ...text('texte', 'fenetre', 'surface'),
  ...text('texte-2', 'fenetre', 'surface', 'surface-2'),
  ...text('texte-3', 'fenetre', 'surface'),
  ...text('texte-inverse', 'inverse'),
  ...text('accent', 'surface', 'fenetre'),
  ...text('sur-accent', 'accent'),
  ...text('texte', 'accent-doux'),
  ...text('accent', 'accent-doux'),
  ...control('focus', 'surface', 'fenetre'),
  ...control('ligne-forte', 'surface'),
  ...text('danger', 'surface', 'danger-doux'),
  ...text('sur-danger', 'danger'),
  ...text('attention', 'surface', 'attention-doux'),
  ...text('succes', 'surface', 'succes-doux'),
  ...text('info', 'surface', 'info-doux'),
  ...text('texte', 'danger-doux', 'attention-doux', 'info-doux', 'succes-doux')
]

export interface RoleFailure extends RolePair {
  ratio: number
}

/** The pairs of a set of roles that do not reach their ratio, with the ratio they have. */
export function roleFailures(roles: ThemeRoles): RoleFailure[] {
  return ROLE_PAIRS.flatMap((pair) => {
    const ratio = contrastRatio(roles[pair.fg], roles[pair.bg])
    return ratio < pair.min ? [{ ...pair, ratio }] : []
  })
}

// ---------- the walk of lightness (the same as the colour of a space) ----------

/** What the walk asks beyond the ratio itself: the engine rounds a colour to a whole channel, which can cost a hundredth. */
const MARGIN = 0.01
/** The share of lightness a step moves: tokens.py `adjust_until`. */
const STEP = 0.01
const STEPS = 100

/**
 * The colour nearest to `color` (same hue and saturation, lightness moved by a hundredth at a time, lighter or darker) that reaches `target` over
 * every ground. The direction is the one that takes it away from the grounds; the colour itself when it passes already; plain black or white
 * (whichever reads better) when the walk runs out.
 */
export function adjustUntil(color: string, grounds: readonly string[], target: number, darker?: boolean): string {
  const passes = (candidate: string): boolean => grounds.every((ground) => contrastRatio(candidate, ground) >= target + MARGIN)
  if (grounds.every((ground) => contrastRatio(color, ground) >= target)) return color
  const hsl = hexToHsl(color)
  // Away from the grounds: darker over light ones, lighter over dark ones (the middle of the scale is about 0.18 of relative luminance).
  const toDark = darker ?? grounds.reduce((sum, ground) => sum + contrastRatio('#000000', ground) - contrastRatio('#ffffff', ground), 0) > 0
  const step = toDark ? -STEP : STEP
  for (let i = 1; i <= STEPS; i++) {
    const candidate = hslToHex({ ...hsl, l: clamp(hsl.l + step * i, 0, 1) })
    if (passes(candidate)) return candidate
  }
  const worst = (candidate: string): number => Math.min(...grounds.map((ground) => contrastRatio(candidate, ground)))
  return worst('#000000') >= worst('#ffffff') ? '#000000' : '#ffffff'
}

/** `#rrggbb` of a role as upper case, which is how the stylesheet and the handoff write them. */
const upper = (hex: string): string => hex.toUpperCase()

// ---------- the derivation ----------

export interface ThemeRoleSource {
  fenetre: string
  surface?: string
  texte?: string
  accent?: string
}

const lightnessGap = (scheme: Scheme, name: RoleName): number => hexToHsl(DEFAULT_ROLES[scheme][name]).l - hexToHsl(DEFAULT_ROLES[scheme].fenetre).l

/** A role placed at the gap of lightness the default theme has between it and `fenetre`, on the hue and saturation of `from`. */
function atGap(from: string, scheme: Scheme, name: RoleName): string {
  const { h, s, l } = hexToHsl(from)
  return upper(hslToHex({ h, s, l: clamp(l + lightnessGap(scheme, name), 0, 1) }))
}

/** A soft ground (« doux ») for an intention: the hue of the intention at the gap, and the saturation, of the default theme. */
function soft(hue: string, scheme: Scheme, name: RoleName, fenetre: string): string {
  const own = hexToHsl(hue)
  const reference = hexToHsl(DEFAULT_ROLES[scheme][name])
  return upper(hslToHex({ h: own.h, s: reference.s, l: clamp(hexToHsl(fenetre).l + lightnessGap(scheme, name), 0, 1) }))
}

/**
 * The roles of a theme, before any repair: what the theme gives, and for the rest the default ones, or the default gaps of lightness from `fenetre`.
 * The intentions (danger, attention, succès, info) keep their colours of the default theme: they mean the same in every theme.
 */
export function deriveRoles(source: ThemeRoleSource, scheme: Scheme): ThemeRoles {
  const base = DEFAULT_ROLES[scheme]
  const fenetre = upper(source.fenetre)
  const accent = upper(source.accent ?? base.accent)
  const roles: ThemeRoles = { ...base, fenetre, accent }
  roles.surface = upper(source.surface ?? atGap(fenetre, scheme, 'surface'))
  roles['surface-2'] = atGap(fenetre, scheme, 'surface-2')
  roles.ligne = atGap(fenetre, scheme, 'ligne')
  roles['ligne-forte'] = atGap(fenetre, scheme, 'ligne-forte')
  if (source.texte) roles.texte = upper(source.texte)
  // The ring of the keyboard is the accent (mockup U01): no colour of its own.
  roles.focus = accent
  for (const [ground, intention] of [['accent-doux', 'accent'], ['danger-doux', 'danger'], ['attention-doux', 'attention'], ['succes-doux', 'succes'], ['info-doux', 'info']] as const) {
    roles[ground] = soft(roles[intention], scheme, ground, fenetre)
  }
  return roles
}

/** The roles a theme is rendered with: a ready theme gives the background and the accent of its palette; any other theme, the colour of its background. */
export function sourceOfTheme(theme: SpaceTheme, appearance: Scheme): ThemeRoleSource {
  const ready = readyThemeOf(theme)
  return ready ? { fenetre: ready.background, accent: ready.accent } : { fenetre: backgroundColors(theme, appearance)[0]! }
}

export const rawRolesOf = (theme: SpaceTheme, appearance: Scheme): ThemeRoles => deriveRoles(sourceOfTheme(theme, appearance), appearance)

// ---------- the repair ----------

/** The foregrounds repaired, in the order that leaves the grounds they stand on as they are: the grounds are never moved. */
const REPAIRED: readonly RoleName[] = ['texte', 'texte-2', 'texte-3', 'texte-inverse', 'accent', 'ligne-forte', 'danger', 'attention', 'succes', 'info']
/** The text on a plain colour (a button): the default one where it reads, else plain black or white. Chosen once the colour under it is final. */
const ON_COLOR: ReadonlyArray<readonly [RoleName, RoleName]> = [['sur-accent', 'accent'], ['sur-danger', 'danger']]

/**
 * The roles with every failing pair repaired, and the roles that moved. A set of roles that passes comes back as it is (same values, nothing listed).
 * `roleFailures(fixRoles(r).roles)` is empty for the roles of a theme: the walk ends on black or white, one of which reads at 4.58:1 on any ground,
 * and the grounds of a theme are all light or all dark.
 */
export function fixRoles(raw: ThemeRoles): { roles: ThemeRoles; changed: RoleName[] } {
  const roles: ThemeRoles = { ...raw }
  for (const name of REPAIRED) {
    const pairs = ROLE_PAIRS.filter((pair) => pair.fg === name)
    roles[name] = upper(adjustUntil(roles[name], pairs.map((pair) => roles[pair.bg]), Math.max(...pairs.map((pair) => pair.min))))
  }
  // The ring follows the accent as repaired (it reads as text, so it reads as a ring).
  roles.focus = roles.accent
  for (const [name, ground] of ON_COLOR) {
    const candidates = [roles[name], '#FFFFFF', '#000000']
    roles[name] = candidates.find((candidate) => contrastRatio(candidate, roles[ground]) >= AA_TEXT + MARGIN) ?? '#000000'
  }
  const changed = ROLE_NAMES.filter((name) => roles[name] !== raw[name])
  return { roles, changed }
}

/**
 * What a theme is rendered with (its roles, repaired), the roles that moved, and the pairs the raw roles failed: the theme did not read as it came
 * (a ready theme ships remapped, so these are the changes the remap makes; an import would be corrected the same way).
 */
export function themeRoles(theme: SpaceTheme, appearance: Scheme): { roles: ThemeRoles; failures: RoleFailure[]; changed: RoleName[] } {
  const raw = rawRolesOf(theme, appearance)
  return { ...fixRoles(raw), failures: roleFailures(raw) }
}

/**
 * The six names the stylesheet of today already uses with other values (ui-tokens.css: they take the new value inside `.lu` only). A theme gives
 * its value for them as `--theme-<name>`, which `.lu` reads before its own: written as `--surface` on the window, it would recolour the whole old interface.
 */
export const SHARED_NAMES: readonly RoleName[] = ['surface', 'surface-2', 'accent', 'focus', 'danger', 'info']

/** The CSS custom properties of the roles (`--fenetre`, `--texte`...), as a style gives them; the six shared names go by `--theme-<name>`. */
export function roleVars(roles: ThemeRoles): Record<string, string> {
  return Object.fromEntries(ROLE_NAMES.map((name) => [SHARED_NAMES.includes(name) ? `--theme-${name}` : `--${name}`, roles[name]]))
}

const varsOfTheme = new WeakMap<SpaceTheme, Partial<Record<Scheme, Record<string, string>>>>()

/**
 * The roles a window is given for the theme of its space: those of a ready theme (one of the twenty, § 15), repaired. Any other theme keeps the
 * tokens of the stylesheet: the colour of its space reaches the interface through `--espace`, not through the roles.
 */
export function readyThemeRoleVars(theme: SpaceTheme, appearance: Scheme): Record<string, string> {
  // The window asks at every render: a theme object is the same until it is edited, and finding the ready theme it is encodes all twenty.
  const known = varsOfTheme.get(theme)?.[appearance]
  if (known) return known
  const vars = readyThemeOf(theme) ? roleVars(themeRoles(theme, appearance).roles) : {}
  varsOfTheme.set(theme, { ...varsOfTheme.get(theme), [appearance]: vars })
  return vars
}

// ---------- the colour of a space (§ 1.2) ----------

/** The four tokens a colour of space sets on the window (`.espace-<name>` in ui-tokens.css). */
export const SPACE_TOKEN_NAMES = ['espace', 'espace-glyphe', 'espace-plein', 'sur-espace-plein'] as const
export type SpaceTokenName = (typeof SPACE_TOKEN_NAMES)[number]
export type SpaceTokens = Record<SpaceTokenName, string>

/** What the active space carries on its solid colour: white or the near-black of the text (tokens.py, `space_tokens`). */
const ON_SPACE_PLEIN: readonly string[] = ['#FFFFFF', '#1B1A24']

/**
 * tokens.py `adjust_until`, to the letter: the lightness of `color` moved by a hundredth at a time (up to a hundred steps) until it reaches `target` over
 * `against`; the last colour tried when none does. Unlike `adjustUntil` it asks for no margin and has no black or white to end on: the four tokens of a
 * space have to come out as the ten `.espace-<name>` of the stylesheet do, since a custom colour goes through the same calculation (§ 1.2).
 */
function adjustSpace(color: string, against: string, target: number, darker: boolean): string {
  const { h, s, l: start } = hexToHsl(color)
  let current = color
  let l = start
  for (let i = 0; i < STEPS; i++) {
    if (contrastRatio(current, against) >= target) return current
    l = clamp(l + (darker ? -STEP : STEP), 0, 1)
    current = hslToHex({ h, s, l })
  }
  return current
}

const DEFAULT_DARK_MARK = '#B48BC9'
/** The colour Lucium gives a space (`defaultTheme`). */
const isDefaultSpaceColor = (color: string): boolean => color.toLowerCase() === defaultTheme().baseColors[0]!.toLowerCase()

/**
 * The four tokens of a colour of space in a scheme (§ 1.2; `space_tokens` of outils/tokens.py):
 *   - `espace`: the colour at 22 % over `#F7F6FB` (light) or at 16 % over `#1A1A24` (dark), the tint of the sidebar;
 *   - `espace-glyphe`: the colour moved in lightness to 3:1 over `espace`, the icon of a space that is not the active one;
 *   - `espace-plein`: the colour moved to 3:1 over white or over `#1B1A24`, whichever moves it the less; `sur-espace-plein` is that white or near-black.
 */
export function spaceTokens(color: string, scheme: Scheme): SpaceTokens {
  const tint = upper(mix(SPACE_BASE[scheme], color, SPACE_TINT[scheme]))
  // The default colour is too dark to be drawn on the dark bar (2:1): its marks take the dark variant of « Lavande ». Drawn only, never saved.
  if (scheme === 'dark' && isDefaultSpaceColor(color)) return { 'espace': tint, 'espace-glyphe': DEFAULT_DARK_MARK, 'espace-plein': DEFAULT_DARK_MARK, 'sur-espace-plein': ON_SPACE_PLEIN[1]! }
  const glyph = adjustSpace(color, tint, AA_CONTROL, scheme === 'light')
  const startLightness = hexToHsl(color).l
  let best: { drift: number; solid: string; on: string } | null = null
  for (const on of ON_SPACE_PLEIN) {
    const solid = adjustSpace(color, on, AA_CONTROL, on === '#FFFFFF')
    const drift = Math.abs(hexToHsl(solid).l - startLightness)
    if (best === null || drift < best.drift) best = { drift, solid, on }
  }
  return { 'espace': tint, 'espace-glyphe': upper(glyph), 'espace-plein': upper(best!.solid), 'sur-espace-plein': best!.on }
}

/** The colour of a space as its theme gives it: the first of the colours, the one that drives the others (`themeHue` reads it too). Null when it is not one. */
export const spaceColorOf = (theme: SpaceTheme): string | null => (isHex(theme.baseColors[0]) ? theme.baseColors[0] : null)

const spaceVarsOfTheme = new WeakMap<SpaceTheme, Partial<Record<Scheme, Record<string, string>>>>()

/**
 * The four tokens of the colour of a space as the style of its window gives them (`--espace`, `--espace-glyphe`...), for any colour: the ten named ones,
 * the pad, a code, an import. Worked out when the window is drawn, from the colour alone, so the saved theme keeps its format; empty without a usable colour.
 */
export function spaceColorVars(theme: SpaceTheme, appearance: Scheme): Record<string, string> {
  const known = spaceVarsOfTheme.get(theme)?.[appearance]
  if (known) return known
  const color = spaceColorOf(theme)
  const vars = color ? Object.fromEntries(Object.entries(spaceTokens(color, appearance)).map(([name, value]) => [`--${name}`, value])) : {}
  spaceVarsOfTheme.set(theme, { ...spaceVarsOfTheme.get(theme), [appearance]: vars })
  return vars
}

// ---------- the inks written on the colour of a space ----------

const hexOf = ({ r, g, b }: Rgba): string => `#${[r, g, b].map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`
/** A translucent role laid over an opaque colour, as the colour the eye gets. */
const washed = (wash: string, ground: string): string => hexOf(compositeOver(parseColor(wash)!, parseColor(ground)!))

/**
 * The two inks of the sidebar on the colour of its space: `--texte` and `--texte-2` (of the ready theme, or of the stylesheet), moved in lightness only
 * where they read under 4.5:1 on the colour itself or on it under the wash of a row pointed at or pressed. A person chooses any colour: on the darkest
 * and the lightest ones the second text of the tokens falls to 4:1.
 */
export function spaceInkVars(theme: SpaceTheme, appearance: Scheme): Record<string, string> {
  const color = spaceColorOf(theme)
  if (!color) return {}
  const roles = readyThemeOf(theme) ? themeRoles(theme, appearance).roles : DEFAULT_ROLES[appearance]
  const ground = spaceTokens(color, appearance).espace
  const grounds = [ground, washed(roles.survol, ground), washed(roles.presse, ground)]
  return { '--space-texte': adjustUntil(roles.texte, grounds, AA_TEXT), '--space-texte-2': adjustUntil(roles['texte-2'], grounds, AA_TEXT) }
}

// ---------- the colour of a space as text (§ 15.2) ----------

/**
 * Whether the colour of a space reads as text on its own tint (the ground `espace` it is drawn on), and the nearest colour that does: the walk of
 * `adjustSpace` (same hue and saturation, lightness a hundredth at a time, darker on the light scheme, lighter on the dark one), at 4.5:1. The tint
 * follows the colour, so it is worked out again at each step. A colour that passes comes back as it is; the saved format of a theme is not touched.
 */
export function spaceTextContrast(color: string, scheme: Scheme): { ok: boolean; ratio: number; fixed: string } {
  const ratioOf = (candidate: string): number => contrastRatio(candidate, mix(SPACE_BASE[scheme], candidate, SPACE_TINT[scheme]))
  const ratio = ratioOf(color)
  if (ratio >= AA_TEXT) return { ok: true, ratio, fixed: color }
  const { h, s, l: start } = hexToHsl(color)
  let fixed = color
  for (let i = 1; i <= STEPS && ratioOf(fixed) < AA_TEXT; i++) {
    fixed = hslToHex({ h, s, l: clamp(start + (scheme === 'light' ? -STEP : STEP) * i, 0, 1) })
  }
  return { ok: false, ratio, fixed }
}

/**
 * Whether a theme that comes in from outside (a pasted code, a file) is drawn with a colour moved to read (§ 15.2): the colour of its space does not read as
 * text on its own tint in the scheme it is shown in (`auto` follows the system: `systemDark`). The saved theme keeps its own colour; the window draws the
 * repaired tokens (`spaceColorVars`), and this is what lets the import say so once. One of the twenty ready themes is never adjusted: it ships remapped
 * and checked on its roles (`themeRoles`, § 15.1), and the person chose it by name.
 */
export function themeNeedsAdjusting(theme: SpaceTheme, systemDark: boolean): boolean {
  const color = spaceColorOf(theme)
  return color !== null && readyThemeOf(theme) === null && !spaceTextContrast(color, resolveAppearance(theme, systemDark)).ok
}

export interface SpaceReading {
  ok: boolean
  /** The lowest ratio among the schemes that fail; of the schemes measured when none does. */
  ratio: number
  /** The schemes the colour does not read in. */
  failing: Scheme[]
  /** The colour that reads instead, to write with `pin` when there is one. Null when nothing fails, or for an « auto » theme whose shown scheme is not given. */
  fixed: string | null
  /** For an « auto » theme (no colour reads in both schemes): the scheme shown, which the correction fixes the theme on. */
  pin?: Scheme
}

/**
 * The colours Lucium gives a new space itself (the sheet and the importers, `themeFromHue` of a hue that walks round the wheel by 47, so every whole
 * degree comes up): nobody chose them, so they are not reported.
 */
let givenSpaceColors: Set<string> | null = null
function isGivenSpaceColor(color: string): boolean {
  givenSpaceColors ??= new Set(Array.from({ length: 360 }, (_, hue) => themeFromHue(hue).baseColors[0]!.toLowerCase()))
  return givenSpaceColors.has(color.toLowerCase())
}

/**
 * The one measure of « peu lisible » (the theme editor, « Personnaliser l'espace », « Mon Lucium » and the import of an appearance): the colour of the
 * space as text on its tint, in the scheme of the theme, and in both for an « auto » theme, so that the verdict does not change with the system; only
 * its correction follows `shown`. A ready theme ships repaired, and a colour Lucium gave is repaired by the sidebar as it draws: neither is reported.
 */
export function spaceReadability(theme: SpaceTheme, shown?: Scheme): SpaceReading {
  const color = spaceColorOf(theme)
  if (color === null || readyThemeOf(theme) !== null || isGivenSpaceColor(color)) return { ok: true, ratio: AA_TEXT, failing: [], fixed: null }
  const schemes: Scheme[] = theme.appearance === 'auto' ? ['light', 'dark'] : [theme.appearance]
  const measures = schemes.map((scheme) => ({ scheme, ...spaceTextContrast(color, scheme) }))
  const bad = measures.filter((measure) => !measure.ok)
  const pin = theme.appearance === 'auto' && bad.length > 0 ? shown : undefined
  const corrected = theme.appearance === 'auto' ? measures.find((measure) => measure.scheme === pin) : bad[0]
  return {
    ok: bad.length === 0,
    ratio: Math.min(...(bad.length > 0 ? bad : measures).map((measure) => measure.ratio)),
    failing: bad.map((measure) => measure.scheme),
    fixed: corrected?.fixed ?? null,
    ...(pin ? { pin } : {})
  }
}
