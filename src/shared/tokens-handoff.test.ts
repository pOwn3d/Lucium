// The tokens of the design handoff (docs/refonte/jetons/tokens.json, contrastes.txt) as tokens.css carries them: same values, same contrasts, and the same as
// ui-tokens.css for every name both sheets declare. The names already taken (--surface, --surface-2, --accent, --danger, --info) keep their old value in
// tokens.css until the last screen has moved (ui-tokens.css gives the new one inside `.lu`), so the pairs that name one of them are measured by ui-tokens.test.ts.

import { describe, expect, it } from 'vitest'
import contrastsText from '../../docs/refonte/jetons/contrastes.txt?raw'
import handoff from '../../docs/refonte/jetons/tokens.json'
import tokensCss from '../renderer/tokens.css?raw'
import uiTokensCss from '../renderer/ui/ui-tokens.css?raw'
import { pairRatio, tokenValues, type Scheme } from './design-tokens'

const SCHEMES: readonly Scheme[] = ['light', 'dark']
const KEPT_OLD = new Set(['surface', 'surface-2', 'accent', 'danger', 'info'])
const squash = (text: string): string => text.replace(/\s+/g, '').toLowerCase()
const values = (scheme: Scheme, scopes: string[] = []) => tokenValues(tokensCss, { scheme, hue: 250, scopes })

const roles = handoff.roles as Record<string, { light: string; dark: string }>
const spaces = handoff.espaces as Record<string, Record<Scheme, Record<string, string>>>

describe('tokens.css and the handoff tokens.json', () => {
  it.each(Object.keys(roles).filter((name) => !KEPT_OLD.has(name)))('give --%s the value of the handoff in both schemes', (name) => {
    for (const scheme of SCHEMES) expect(squash(values(scheme).get(`--${name}`) ?? 'missing'), `${scheme} --${name}`).toBe(squash(roles[name]![scheme]))
  })

  it.each(Object.keys(spaces))('give the space colour %s its four tokens, as the handoff does', (name) => {
    for (const scheme of SCHEMES) {
      const worked = values(scheme, [`.espace-${name}`])
      for (const [token, value] of Object.entries(spaces[name]![scheme])) expect(squash(worked.get(`--${token}`) ?? 'missing'), `${scheme} .espace-${name} --${token}`).toBe(squash(value))
    }
  })

  it('keep the five names already taken as they were', () => {
    const light = values('light')
    expect(light.get('--surface')).toBe('#ffffff')
    expect(light.get('--accent')).toMatch(/^hsl\(250 /)
  })

  it('moved the old names that take the new value at once', () => {
    for (const scheme of SCHEMES) {
      const worked = values(scheme)
      expect(squash(worked.get('--text-3')!)).toBe(squash(roles['texte-3']![scheme]))
      // Darker than the handoff in the light scheme, on purpose: 3:1 on a sunken field (tokens.css says why).
      expect(squash(worked.get('--line-strong')!)).toBe(scheme === 'light' ? '#858194' : squash(roles['ligne-forte']![scheme]))
      expect(squash(worked.get('--focus')!)).toBe(squash(roles['focus']![scheme]))
    }
    expect(squash(values('dark').get('--accent-soft')!)).toBe(squash(roles['accent-doux']!.dark))
    // The light accent-soft is the one of the hue, as before.
    expect(values('light').get('--accent-soft')).toMatch(/^hsl\(250 /)
  })

  it('declare the same value as ui-tokens.css for every colour and scale name both sheets set on the root', () => {
    const declared = (css: string): Map<string, string> => {
      const root = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/:root\s*\{([\s\S]*?)\n\}/)![1]!
      return new Map([...root.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1]!, squash(m[2]!)] as const))
    }
    const mine = declared(tokensCss.slice(tokensCss.indexOf('The tokens of the new interface')))
    const theirs = declared(uiTokensCss)
    const shared = [...mine.keys()].filter((name) => theirs.has(name))
    expect(shared.length).toBeGreaterThan(40)
    expect(shared.filter((name) => mine.get(name) !== theirs.get(name))).toEqual([])
  })
})

describe('the contrasts of the handoff (jetons/contrastes.txt) on the tokens taken over', () => {
  const LINE = /^(light|dark)\s+(?:espace (\S+)\s+)?(.+?)\s+([\d.]+):1 \(min ([\d.]+)\) (\S+)\s*$/
  const SPACE_PAIRS: Record<string, [string, string]> = {
    'texte sur la barre': ['texte', 'espace'],
    'texte-2 sur la barre': ['texte-2', 'espace'],
    "glyphe d'espace": ['espace-glyphe', 'espace'],
    "icône sur l'espace actif": ['sur-espace-plein', 'espace-plein']
  }
  const lines = contrastsText.split('\n').flatMap((raw) => {
    const m = LINE.exec(raw)
    if (!m) return []
    const [, scheme, space, label, listed, min] = m
    const [fg, bg] = space ? SPACE_PAIRS[label!]! : label!.split(/\s+sur\s+/)
    return [{ scheme: scheme as Scheme, space, fg: fg!, bg: bg!, listed: Number(listed), min: Number(min), raw }]
  })
  const taken = lines.filter((line) => !KEPT_OLD.has(line.fg) && !KEPT_OLD.has(line.bg))

  it('read every line of the file, and keep the lines that name only the tokens taken over', () => {
    expect(lines).toHaveLength(138)
    expect(taken.length).toBeGreaterThan(100)
  })

  it('reach every minimum, and the ratio the handoff lists, with the values of tokens.css', () => {
    const wrong = taken.flatMap((line) => {
      const worked = values(line.scheme, line.space ? [`.espace-${line.space}`] : [])
      const ratio = pairRatio(worked, { fg: `var(--${line.fg})`, bg: `var(--${line.bg})`, min: line.min, use: line.raw }, line.scheme)
      return ratio < line.min || Math.abs(ratio - line.listed) > 0.02 ? [`${line.raw.trim()} -> ${ratio.toFixed(2)}`] : []
    })
    expect(wrong).toEqual([])
  })
})
