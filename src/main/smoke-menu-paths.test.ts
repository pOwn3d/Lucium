// The engine checks (smoke*.ts) reach menu entries by their path (`choose('Page', 'Capturer', 'Capturer…')`) and the engine run opens windows,
// so a path left behind by a menu change shows up only in the nightly chain. This guard reads the paths out of the sources and resolves them
// against the record of the menu bar (the snapshot of menu-templates.test.ts, taken for six states), without starting anything.

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { setLanguage, t, type MessageKey } from '@shared/i18n'

const SHELL = join(__dirname, 'shell')
const SNAPSHOT = readFileSync(join(SHELL, '__snapshots__', 'menu-templates.test.ts.snap'), 'utf8')

/** Every path of the menu bar, over all the recorded states: "Page › Capturer › Capturer…". */
const barPaths = (snapshot: string): Set<string> => {
  const paths = new Set<string>()
  let stack: string[] = []
  let inBar = false
  for (const raw of snapshot.split('\n')) {
    if (raw.startsWith('exports[')) {
      inBar = raw.includes('the menu bar, as built')
      stack = []
    }
    if (!inBar) continue
    const line = raw.startsWith('"- ') ? raw.slice(1) : raw
    const match = /^(\s*)- (.*)$/.exec(line)
    if (!match) continue
    const depth = match[1]!.length / 2
    const label = /label="([^"]*)"/.exec(match[2]!)?.[1]
    if (label === undefined) continue
    stack = [...stack.slice(0, depth), label]
    paths.add(stack.join(' › '))
  }
  return paths
}

/** The entries whose label depends on a state (Hide / Show, Pin / Unpin, Undo) and is recorded under its other wording. */
const STATE_VARIANTS = new Set(['Affichage › Afficher la barre latérale', 'Onglets › Désépingler l’onglet', 'Édition › Annuler'])

/** The menus the paths of these checks may start from: the ten of the bar, and the names the bar no longer has. */
const RETIRED_MENUS = ['Archive', 'Espaces', 'Outils']

const CALL = /\b(?:itemByPath|choose|enabled|menuItem|clipboardAfter)\(((?:\s*'[^'`]*'\s*,?)+)\)/g

/** The line with each `t('key')` written out as its French label, which is what the run reads and the record holds. */
const spelled = (line: string): string => {
  setLanguage('fr')
  return line.replace(/\bt\('([\w.-]+)'\)/g, (_, key: string) => `'${t(key as MessageKey)}'`)
}

/** [file:line, path] of every call with a menu path (two labels or more, the first one a menu), written as plain strings or as `t('key')`. */
const smokePaths = (files: Array<{ name: string; source: string }>, menus: Set<string>): Array<[string, string[]]> => {
  const found: Array<[string, string[]]> = []
  for (const { name, source } of files) {
    source.split('\n').forEach((line, i) => {
      for (const match of spelled(line).matchAll(CALL)) {
        const labels = [...match[1]!.matchAll(/'([^']*)'/g)].map((m) => m[1]!)
        if (labels.length >= 2 && (menus.has(labels[0]!) || RETIRED_MENUS.includes(labels[0]!))) found.push([`${name}:${i + 1}`, labels])
      }
    })
  }
  return found
}

const smokeSources = (): Array<{ name: string; source: string }> =>
  readdirSync(__dirname)
    .filter((name) => /^smoke.*\.ts$/.test(name) && !name.endsWith('.test.ts'))
    .map((name) => ({ name, source: readFileSync(join(__dirname, name), 'utf8') }))

/** The unresolved paths, one per line, for a message that says where to look. */
const unresolved = (files: Array<{ name: string; source: string }>, paths: Set<string>): string[] => {
  const menus = new Set([...paths].map((path) => path.split(' › ')[0]!))
  return smokePaths(files, menus)
    .map(([at, labels]) => [at, labels.join(' › ')] as const)
    .filter(([, path]) => !paths.has(path) && !STATE_VARIANTS.has(path))
    .map(([at, path]) => `${at}: ${path}`)
}

describe('the menu paths of the engine checks', () => {
  const paths = barPaths(SNAPSHOT)

  it('resolve against the menu bar as recorded (ten menus, submenus included)', () => {
    expect(paths.has('Page › Capturer › Capturer…')).toBe(true)
    expect(unresolved(smokeSources(), paths)).toEqual([])
  })

  it('read the labels a check takes from the catalogue', () => {
    const stale = [{ name: 'smoke-x.ts', source: "choose(t('menu.fichier'), t('menu.sessions'))\nchoose(t('menu.affichage'), t('menu.sessions'))" }]
    expect(unresolved(stale, paths)).toEqual(['smoke-x.ts:2: Affichage › Sessions…'])
  })

  it('refuse a path left on the menu an entry moved out of', () => {
    const stale = [{ name: 'smoke-x.ts', source: "choose('Fichier', 'Partager…')\nenabled('Archive', 'Page précédente')\nchoose('Affichage', 'Fermer ce volet scindé')" }]
    expect(unresolved(stale, paths)).toEqual([
      'smoke-x.ts:1: Fichier › Partager…',
      'smoke-x.ts:2: Archive › Page précédente',
      'smoke-x.ts:3: Affichage › Fermer ce volet scindé'
    ])
  })
})
