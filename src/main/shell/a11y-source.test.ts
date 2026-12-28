// A static pass over the interface's source: a button with nothing but an icon in it, a field with no label, an image with no `alt` are the
// commonest accessibility faults, and they are written in the source. The engine test (main/smoke-a11y.ts) reads the real accessibility
// tree of every surface; this pass fails earlier, with the file and the line, and also covers the markup of a state the engine test does
// not open. A control whose name comes from a spread of props cannot be judged here and is left to the engine test.

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { fr } from '@shared/i18n-fr'

const RENDERER = fileURLToPath(new URL('../../renderer/', import.meta.url))

interface Tag {
  name: string
  attributes: string
  /** What is between the opening and the closing tag (empty for a self-closing tag). */
  children: string
  line: number
  index: number
}

/** Reads the end of a JSX opening tag from `start` (just after the tag name): braces and strings are skipped, so `=>` and `>` in a prop do not end it. */
function endOfOpeningTag(source: string, start: number): { end: number; selfClosing: boolean } {
  let depth = 0
  let quote = ''
  for (let i = start; i < source.length; i++) {
    const ch = source[i]!
    if (quote) {
      if (ch === quote && source[i - 1] !== '\\') quote = ''
      continue
    }
    if (depth === 0 && (ch === '"' || ch === "'")) quote = ch
    else if (ch === '`') quote = ch
    else if (ch === '{') depth++
    else if (ch === '}') depth--
    else if (ch === '>' && depth === 0) return { end: i, selfClosing: source[i - 1] === '/' }
  }
  return { end: source.length, selfClosing: false }
}

export function tagsOf(source: string, names: readonly string[]): Tag[] {
  const found: Tag[] = []
  const opening = new RegExp(`<(${names.join('|')})(?=[\\s/>])`, 'g')
  for (const match of source.matchAll(opening)) {
    const from = match.index! + match[0].length
    const { end, selfClosing } = endOfOpeningTag(source, from)
    const attributes = source.slice(from, selfClosing ? end - 1 : end)
    let children = ''
    if (!selfClosing) {
      const close = source.indexOf(`</${match[1]}>`, end)
      children = close === -1 ? '' : source.slice(end + 1, close)
    }
    found.push({ name: match[1]!, attributes, children, line: source.slice(0, match.index).split('\n').length, index: match.index! })
  }
  return found
}

const hasAttribute = (tag: Tag, ...names: string[]) => names.some((name) => new RegExp(`(^|\\s)${name}(=|\\s|$)`).test(tag.attributes))
const spreads = (tag: Tag) => /\{\s*\.\.\./.test(tag.attributes)

/** Whether what is inside a control says something: text, or an expression (a label held in a variable) — not an icon alone. */
export function hasLabelInside(children: string): boolean {
  const withoutIcons = children
    .replace(/<svg[\s\S]*?<\/svg>/g, '')
    .replace(/<[A-Z][A-Za-z]*(Glyph|Icon|Mark)\b[^>]*\/>/g, '')
    .replace(/<(img|span|i)\b[^>]*\/>/g, '')
    .replace(/<span[^>]*\baria-hidden\b[^>]*>[\s\S]*?<\/span>/g, '')
  return /[\p{L}\p{N}]/u.test(withoutIcons.replace(/<[^>]*>/g, ' ').replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, ''))
}

/** Whether a `<label>` is open around the tag (the last `<label` before it has not been closed): the label's text names the field. */
function insideLabel(source: string, tag: Tag): boolean {
  const before = source.slice(0, tag.index)
  return before.lastIndexOf('<label') > before.lastIndexOf('</label>')
}

/**
 * The source with its comments blanked out, the line breaks kept so that a line found is still the line of the file: a line that is a `//` comment, a
 * block that opens a line with `/*`, and a JSX comment `{/* … *\/}`. The header of a template shows its use in comments (`<input … />`), which is no
 * control. A `//` after code on the same line is left alone: it may be the start of an address in a string.
 */
export function withoutComments(source: string): string {
  const blank = (text: string): string => text.replace(/[^\n]/g, ' ')
  return source
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, blank)
    .replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, blank)
    .replace(/^[ \t]*\/\/.*$/gm, blank)
}

export function unnamedControls(file: string, code: string): string[] {
  const source = withoutComments(code)
  const problems: string[] = []
  const at = (tag: Tag, what: string) => problems.push(`${file}:${tag.line} ${what}`)
  for (const tag of tagsOf(source, ['button'])) {
    if (spreads(tag) || hasAttribute(tag, 'aria-label', 'aria-labelledby', 'title')) continue
    if (!hasLabelInside(tag.children)) at(tag, '<button> has no name (no text, aria-label or title)')
  }
  for (const tag of tagsOf(source, ['img'])) {
    if (!spreads(tag) && !hasAttribute(tag, 'alt')) at(tag, '<img> has no alt (use alt="" for a decorative picture)')
  }
  for (const tag of tagsOf(source, ['select', 'textarea'])) {
    if (spreads(tag) || hasAttribute(tag, 'aria-label', 'aria-labelledby', 'title', 'id')) continue
    if (insideLabel(source, tag)) continue
    at(tag, `<${tag.name}> has no label`)
  }
  for (const tag of tagsOf(source, ['input'])) {
    // `placeholder` is not a name: it goes when something is typed, and it is no label for most assistive technology (WCAG 3.3.2, 4.1.2).
    if (spreads(tag) || hasAttribute(tag, 'aria-label', 'aria-labelledby', 'title', 'id')) continue
    if (/type=["'](hidden|file)["']/.test(tag.attributes) || insideLabel(source, tag)) continue
    at(tag, '<input> has no label')
  }
  return problems
}

/** Every `.tsx` of src/renderer, folders below it included (`ui/`, `templates/`, `components/`): the name is the path from src/renderer, `/` as separator. */
export function tsxFilesBelow(directory: string, prefix = ''): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.name !== 'node_modules')
    .flatMap((entry) => (entry.isDirectory() ? tsxFilesBelow(join(directory, entry.name), `${prefix}${entry.name}/`) : entry.name.endsWith('.tsx') ? [`${prefix}${entry.name}`] : []))
    .sort()
}

const sources = (): Array<[string, string]> => tsxFilesBelow(RENDERER).map((name) => [name, readFileSync(join(RENDERER, name), 'utf8')])

describe('the source of the interface', () => {
  it('has no button, picture or field without a name', () => {
    const problems = sources().flatMap(([name, source]) => unnamedControls(name, source))
    expect(problems).toEqual([])
  })

  it('reads the folders below src/renderer too, where the components of the new interface live', () => {
    const names = sources().map(([name]) => name)
    for (const name of ['Sidebar.tsx', 'ui/controls.tsx', 'ui/surfaces.tsx', 'ui/Menu.tsx', 'templates/ListPanel.tsx', 'templates/Sheet.tsx']) expect(names, name).toContain(name)
  })

  it('has no live region added as an afterthought: the stack of messages is always there, not mounted with its message', () => {
    const messages = sources().find(([name]) => name === 'ui/Messages.tsx')![1]
    expect(messages).toMatch(/<div className="lu-messages" aria-live="polite">/)
    // The sidebar draws no notice of its own any more: no second region.
    expect(sources().find(([name]) => name === 'Sidebar.tsx')![1]).not.toContain('toast-region')
  })

  it('gives every tab row a role, a name and a place in the keyboard order', () => {
    const rows = sources().find(([name]) => name === 'SidebarRows.tsx')![1]
    const row = rows.slice(rows.indexOf('function TabRowView'), rows.indexOf('function SplitRowView'))
    // The row is not the button: the button inside it (`tab-main`) takes the keys, the name and the place in the Tab order.
    expect(row).not.toContain('role="button"')
    for (const needle of ['className="tab-main"', 'tabIndex={', 'aria-label={rowName}', "e.key === 'ArrowDown'", "e.key === 'Delete'", "e.key === 'F2'"]) expect(row, needle).toContain(needle)
    // The name of the row is the tab's name, to which the words of its states are added when the marks are on, and its turn in « Actualiser tous les onglets ».
    expect(row).toContain('[...spoken.map(tabStateLabel), ...reloadMarkWords(')
    expect(row).toContain('[tabName(tab), ...said]')
    expect(row).toContain(': tabName(tab)')
  })
})

describe('what a name or a state of the sidebar is made of', () => {
  const read = (file: string) => sources().find(([name]) => name === file)![1]

  it('names a favourite and a space by their title, not by the letter or the emoji they show', () => {
    const sidebar = read('Sidebar.tsx')
    expect(sidebar).toContain('aria-label={f.title}')
    // Since the foot of § 5 a space is a dot whose name says where it goes, around the name of the space (« Aller à l’espace {name} »).
    expect(sidebar).toContain("aria-label={t('sidebar.bottom.space-dot', { name: s.name })}")
    expect(fr['sidebar.bottom.space-dot']).toBe('Aller à l’espace {name}')
  })

  it('makes the command bar a combobox whose chosen result is the one read aloud', () => {
    const bar = read('CommandBar.tsx')
    for (const needle of ['role="combobox"', 'aria-activedescendant={', 'aria-controls="cb-results"', 'role="listbox"', 'role="option"', 'aria-selected={i === selected}', 'id={`cb-option-${i}`}']) expect(bar, needle).toContain(needle)
  })

  it('gives the focus to a panel that draws late (it waits for the panel instead of giving up when there is none yet)', () => {
    // The host watches what the panel draws, and overlay-focus.ts gives the focus to the panel (its behaviour is measured in overlay-focus.test.ts).
    const host = read('OverlayHost.tsx')
    expect(host).toContain('keepPanelFocus(root, document,')
    expect(host).toContain('new MutationObserver(')
    expect(host).toContain('observer.disconnect()')
    expect(readFileSync(join(RENDERER, 'overlay-focus.ts'), 'utf8')).toContain(`'[role="dialog"], [role="alertdialog"], [role="menu"]'`)
  })

  it('says whether a folder is open', () => {
    expect(read('SidebarRows.tsx')).toContain('aria-expanded={!folder.collapsed}')
  })

  it('names the fields that rename a tab and a folder in place', () => {
    const rows = read('SidebarRows.tsx')
    // The names come from the catalogue now; the French ones are the originals.
    expect(rows).toContain("aria-label={t('sidebar.nom-de-l-onglet')}")
    expect(rows).toContain("label = t('sidebar.nom-du-dossier')")
    expect(fr['sidebar.nom-de-l-onglet']).toBe('Nom de l’onglet')
    expect(fr['sidebar.nom-du-dossier']).toBe('Nom du dossier')
  })
})

describe('the name and the tooltip of an icon button', () => {
  // SPEC § 16: « Bouton-icône : aria-label = info-bulle ». The tooltip is what a sighted person reads, the name what a screen reader says: they are one sentence.
  // The tooltip may add the shortcut after it (« Fermer (Échap) », « Reculer de 10 s · ← »), which is no part of a name. Only the buttons that take both from the
  // catalogue with a plain `t('key')` are compared here; a name with the item in it (`{ name }`) or a tooltip that is built (a ternary, `tip(…)`) is read by eye.
  const attributeKey = (attribute: string) => new RegExp(`(?:^|\\s)${attribute}=\\{t\\('([^']+)'\\)\\}`)
  const texts = fr as Record<string, unknown>

  /** The icon buttons of a source whose tooltip is neither their name nor their name and a shortcut. */
  function mismatches(file: string, source: string): string[] {
    const problems: string[] = []
    for (const tag of tagsOf(source, ['button'])) {
      if (hasLabelInside(tag.children)) continue
      const tooltipKey = attributeKey('title').exec(tag.attributes)?.[1]
      const nameKey = attributeKey('aria-label').exec(tag.attributes)?.[1]
      if (!tooltipKey || !nameKey) continue
      const tooltip = texts[tooltipKey]
      const name = texts[nameKey]
      if (typeof tooltip !== 'string' || typeof name !== 'string') continue
      if (tooltip === name || (tooltip.startsWith(name) && /^[\s  ]*[(·]/.test(tooltip.slice(name.length)))) continue
      problems.push(`${file}:${tag.line} title « ${tooltip} » is not the aria-label « ${name} »`)
    }
    return problems
  }

  it('has the same words in the tooltip and in the name of every icon button of the interface, but for the reviewed ones', () => {
    expect(sources().flatMap(([name, source]) => mismatches(name, source))).toEqual([])
  })

  /** The value of an attribute as it is written: a string in quotes or an expression in braces. */
  function attributeValue(attributes: string, name: string): string | undefined {
    const found = new RegExp(`(?:^|\\s)${name}=`).exec(attributes)
    if (!found) return undefined
    const start = found.index + found[0].length
    const quote = attributes[start]
    if (quote === '"' || quote === "'") return attributes.slice(start, attributes.indexOf(quote, start + 1) + 1)
    let depth = 0
    for (let i = start; i < attributes.length; i++) {
      if (attributes[i] === '{') depth++
      else if (attributes[i] === '}' && --depth === 0) return attributes.slice(start, i + 1)
    }
    return undefined
  }

  /** The first argument of a call, as written, and the position of its closing parenthesis; `from` is just after the opening one. */
  function readCall(text: string, from: number): { first: string; end: number } {
    let depth = 0
    let quote = ''
    let first = ''
    let firstEnd = -1
    for (let i = from; i < text.length; i++) {
      const ch = text[i]!
      if (quote) {
        if (ch === quote && text[i - 1] !== '\\') quote = ''
        continue
      }
      if (ch === '"' || ch === "'" || ch === '`') quote = ch
      else if (ch === '(' || ch === '[' || ch === '{') depth++
      else if (ch === ',' && depth === 0 && firstEnd === -1) firstEnd = i
      else if (ch === ')' && depth === 0) return { first: text.slice(from, firstEnd === -1 ? i : firstEnd).trim(), end: i }
      else if (ch === ')' || ch === ']' || ch === '}') depth--
    }
    return { first: first || text.slice(from).trim(), end: text.length }
  }

  /**
   * An expression with its shortcut helpers taken out: `tip(label, key)`, `withKey(label, command)` and `tipProps(label, keys)` say their label first and the
   * shortcut after it, so `label` is what is compared with the name.
   */
  function withoutShortcutHelpers(expression: string): string {
    let out = expression
    for (;;) {
      const call = /\b(?:tip|tipProps|withKey)\(/.exec(out)
      if (!call) return out
      const { first, end } = readCall(out, call.index + call[0].length)
      out = out.slice(0, call.index) + first + out.slice(end + 1)
    }
  }

  /**
   * The tooltip of a button as written: its `title`, or what the capsule of the shell is given (`{...tipProps(label, keys)}`, and `{...tip(label, command)}` in the
   * toolbar, where the helper adds the suffix of the shortcut), written as an expression between braces like the other attributes.
   */
  function tooltipOf(attributes: string): string | undefined {
    const title = attributeValue(attributes, 'title')
    if (title !== undefined) return withoutShortcutHelpers(title)
    const spread = /\{\s*\.\.\.(?:tipProps|tip)\(/.exec(attributes)
    return spread ? `{${readCall(attributes, spread.index + spread[0].length).first}}` : undefined
  }

  /**
   * The icon buttons of a source whose tooltip, as written, is not built on their name: the same expression, the name followed by a shortcut
   * (`${name} (⌥↑)`, `${name}${suffix}`, `tip(name, key)`), or the name unless a refusal says why the button is greyed out (`refusal ?? name`, SPEC § 4.1). Read on
   * the code, so a name or a tooltip held in a variable or built from the item is judged too.
   */
  function writtenApart(file: string, source: string): string[] {
    const problems: string[] = []
    for (const tag of tagsOf(withoutComments(source), ['button'])) {
      if (hasLabelInside(tag.children)) continue
      const tooltip = tooltipOf(tag.attributes)
      const name = attributeValue(tag.attributes, 'aria-label')
      if (!tooltip || !name || tooltip === name) continue
      if (mismatches(file, `<button title=${tooltip} aria-label=${name}><i /></button>`).length === 0 && /^\{t\('[^']+'\)\}$/.test(tooltip) && /^\{t\('[^']+'\)\}$/.test(name)) continue
      // The same choice on both sides (`cut ? t('…-m') : t('…')`): each branch is judged on its texts, as a plain pair is.
      const branches = (value: string) => /^\{(.+?) \? (t\('[^']+'\)) : (t\('[^']+'\))\}$/.exec(value)
      const [tip, said] = [branches(tooltip), branches(name)]
      if (tip && said && tip[1] === said[1] && [2, 3].every((i) => mismatches(file, `<button title={${tip[i]}} aria-label={${said[i]}}><i /></button>`).length === 0)) continue
      const inner = name.startsWith('{') ? name.slice(1, -1) : name
      if (tooltip.startsWith(`{\`\${${inner}}\${`) && /^\w*suffix/i.test(tooltip.slice(inner.length + 7)) || tooltip.includes(`\${${inner}} (`) || tooltip.includes(`\${${inner}} ·`) || tooltip.includes(`?? ${inner}`)) continue
      // A toggle keeps its name and says its state with `aria-pressed`; its tooltip says what a click does now (« Réactiver le son » on a tab that is muted).
      if (hasAttribute(tag, 'aria-pressed') && tooltip.includes(`: ${inner}}`)) continue
      problems.push(`${file}:${tag.line} title=${tooltip} aria-label=${name}`)
    }
    return problems
  }

  /**
   * The icon buttons of a source that have a name and no tooltip (SPEC § 16: « un `aria-label` et une info-bulle identiques »). A tooltip is a `title`, a `data-tip`
   * (the capsule of the foot of the sidebar), the capsule of the shell given by a spread (`{...tipProps(…)}`, `{...tip(…)}`), or the name that a button draws itself on
   * the pointer and the focus: the one of a tile of the sidebar (`favorite-name`), or a `cb-tip` of the command bar holding the very expression of the name. A switch carries its label beside it, and a button whose props are spread is judged by the engine test.
   */
  function drawsOwnName(attributes: string, children: string): boolean {
    const name = attributeValue(attributes, 'aria-label')
    return !!name?.startsWith('{') && /[' "]cb-tip[' "]/.test(children) && children.replace(/\s+/g, '').includes(`>${name.replace(/\s+/g, '')}</span>`)
  }

  function withoutTooltip(file: string, source: string): string[] {
    const problems: string[] = []
    for (const tag of tagsOf(withoutComments(source), ['button'])) {
      if (hasLabelInside(tag.children) || !hasAttribute(tag, 'aria-label') || /role=["']switch["']/.test(tag.attributes)) continue
      const spreadsOther = [...tag.attributes.matchAll(/\{\s*\.\.\.(\w+)/g)].some((found) => !['tipProps', 'tip'].includes(found[1]!))
      if (spreadsOther || hasAttribute(tag, 'title', 'data-tip') || /\{\s*\.\.\.(?:tipProps|tip)\(/.test(tag.attributes) || /className="favorite-name"/.test(tag.children) || drawsOwnName(tag.attributes, tag.children)) continue
      problems.push(`${file}:${tag.line} has an aria-label and no tooltip`)
    }
    return problems
  }

  it('gives every icon button a tooltip as well as a name', () => {
    expect(sources().flatMap(([name, source]) => withoutTooltip(name, source))).toEqual([])
  })

  it('refuses an icon button with a name and no tooltip, and accepts each way of drawing one', () => {
    expect(withoutTooltip('A.tsx', `<button aria-label={t('a.b')} onClick={go}>✕</button>`)).toEqual(['A.tsx:1 has an aria-label and no tooltip'])
    expect(withoutTooltip('B.tsx', `<button aria-label={t('a.b')} title={t('a.b')}>✕</button>`)).toEqual([])
    expect(withoutTooltip('C.tsx', `<button aria-label={t('a.b')} data-tip={t('a.b')}><i /></button>`)).toEqual([])
    expect(withoutTooltip('D.tsx', `<button aria-label={t('a.b')} {...tipProps(t('a.b'))}><i /></button>`)).toEqual([])
    expect(withoutTooltip('E.tsx', `<button aria-label={t('a.b')}><i /><span className="favorite-name" aria-hidden="true">{name}</span></button>`)).toEqual([])
    expect(withoutTooltip('I.tsx', `<button aria-label={name}><i /><span className="cb-tip" aria-hidden="true">{name}</span></button>`)).toEqual([])
    expect(withoutTooltip('J.tsx', `<button aria-label={name}><i /><span className="cb-tip" aria-hidden="true">{other}</span></button>`)).toEqual(['J.tsx:1 has an aria-label and no tooltip'])
    expect(withoutTooltip('F.tsx', `<button role="switch" aria-label={label} aria-checked={on} />`)).toEqual([])
    expect(withoutTooltip('G.tsx', `<button aria-label={t('a.b')}>Texte</button>`)).toEqual([])
    expect(withoutTooltip('H.tsx', `<button aria-label={t('a.b')} {...props}><i /></button>`)).toEqual([])
  })

  it('builds the tooltip of every icon button on its name, whatever the name is made of', () => {
    expect(sources().flatMap(([name, source]) => writtenApart(name, source))).toEqual([])
  })

  it('reads a tooltip built apart from its name as one, wherever the name comes from', () => {
    expect(writtenApart('A.tsx', `<button aria-label={t('notes.supprimer-la-note-title', { title })} title={t('notes.nouvelle-note')}><TrashGlyph /></button>`)).toEqual([
      "A.tsx:1 title={t('notes.nouvelle-note')} aria-label={t('notes.supprimer-la-note-title', { title })}"
    ])
    expect(writtenApart('B.tsx', `<button title={c} aria-label={t('theme-styles.renommer-name', { name })} />`)).toHaveLength(1)
    expect(writtenApart('C.tsx', `<button aria-label={t('a.b', { name })} title={\`\${t('a.b', { name })} (⌥↑)\`}><i /></button>`)).toEqual([])
    expect(writtenApart('D.tsx', `<button aria-label={t('a.b', { name })} title={refusal ?? t('a.b', { name })}><i /></button>`)).toEqual([])
    expect(writtenApart('E.tsx', `<button aria-label={label} title={label}><i /></button>`)).toEqual([])
    expect(writtenApart('F.tsx', `<button aria-label={t('a.b')} title={t('a.c')}>Texte</button>`)).toEqual([])
    expect(writtenApart('G.tsx', `<button title={cut ? t('floating-video.reactiver-le-son-m') : t('floating-video.couper-le-son-m')} aria-label={cut ? t('floating-video.reactiver-le-son') : t('floating-video.couper-le-son')}><i /></button>`)).toEqual([])
    expect(writtenApart('H.tsx', `<button title={cut ? t('floating-video.couper-le-son-m') : t('floating-video.reactiver-le-son-m')} aria-label={cut ? t('floating-video.reactiver-le-son') : t('floating-video.couper-le-son')}><i /></button>`)).toHaveLength(1)
  })

  it('reads the tooltip the shell draws (`{...tipProps(label, keys)}`, `{...tip(label, command)}`) and the helpers that add a shortcut to a title', () => {
    // The toolbar, the docked sidebar and the bar of a pane give their capsule through a spread, not a `title`: the label is the first argument.
    expect(writtenApart('A.tsx', `<button aria-label={t('toolbar.precedent')} {...tip(t('toolbar.page-precedente'), 'back')}><i /></button>`)).toEqual([
      "A.tsx:1 title={t('toolbar.page-precedente')} aria-label={t('toolbar.precedent')}"
    ])
    expect(writtenApart('B.tsx', `<button aria-label={t('toolbar.precedent')} {...tip(t('toolbar.precedent'), 'back')}><i /></button>`)).toEqual([])
    expect(writtenApart('C.tsx', `<button aria-label={t('toolbar.precedent')} {...tipProps(t('toolbar.suivant'), keys.length > 0 ? [...keys] : undefined, undefined, side)}><i /></button>`)).toHaveLength(1)
    // The name and a suffix for the shortcut, as the toolbar builds it.
    expect(writtenApart('D.tsx', `<button aria-label={t('toolbar.precedent')} {...tipProps(\`\${t('toolbar.precedent')}\${suffix}\`, keys)}><i /></button>`)).toEqual([])
    expect(writtenApart('E.tsx', `<button aria-label={t('toolbar.precedent')} {...tipProps(\`\${t('toolbar.suivant')}\${suffix}\`, keys)}><i /></button>`)).toHaveLength(1)
    // `tip(label, key)` and `withKey(label, command)` in a title: the label is judged, the shortcut is not.
    expect(writtenApart('F.tsx', `<button aria-label={t('toolbar.precedent')} title={tip(t('toolbar.precedent'), key('x'))}><i /></button>`)).toEqual([])
    expect(writtenApart('G.tsx', `<button aria-label={t('toolbar.precedent')} title={tip(t('toolbar.suivant'), key('x'))}><i /></button>`)).toHaveLength(1)
    expect(writtenApart('H.tsx', `<button aria-label={copied ? t('panels.adresse-copiee') : t('panels.copier-l-adresse')} title={copied ? t('panels.adresse-copiee') : withKey(t('panels.copier-l-adresse'), 'copyUrl')}><i /></button>`)).toEqual([])
    // A button with a visible text keeps its tooltip as a complement.
    // A toggle (`aria-pressed`) keeps its name, and its tooltip may say what a click does now; a button that is no toggle may not.
    expect(writtenApart('K.tsx', `<button aria-pressed={muted} aria-label={t('sidebar.couper-le-son-de-l-onglet')} title={muted ? t('sidebar.reactiver-le-son-de-l-onglet') : t('sidebar.couper-le-son-de-l-onglet')}><i /></button>`)).toEqual([])
    expect(writtenApart('L.tsx', `<button aria-label={t('sidebar.couper-le-son-de-l-onglet')} title={muted ? t('sidebar.reactiver-le-son-de-l-onglet') : t('sidebar.couper-le-son-de-l-onglet')}><i /></button>`)).toHaveLength(1)
    expect(writtenApart('J.tsx', `<button aria-label={t('toolbar.precedent')} {...tipProps(t('toolbar.suivant'))}>Texte</button>`)).toEqual([])
  })

  it('accepts the name alone and the name followed by a shortcut, and refuses another sentence', () => {
    const button = (title: string, label: string) => `<button title={t('${title}')} aria-label={t('${label}')}><CloseGlyph /></button>`
    // « Fermer (Échap) » is the name « Fermer » and a key; « Reculer de 10 s · ← » likewise.
    expect(mismatches('A.tsx', button('cmd.fermer-echap', 'translate.close'))).toEqual([])
    expect(mismatches('B.tsx', button('floating-video.reculer-de-10-s-fleche', 'floating-video.reculer-de-10-s'))).toEqual([])
    expect(mismatches('C.tsx', button('annotate-sheet.annuler-la-derniere-annotation-z', 'annotate-sheet.annuler-la-derniere-annotation'))).toEqual([])
    expect(mismatches('D.tsx', button('boost-editor.pipette-inserer-une-couleur-de-l-ecran', 'theme-panel.couleur'))).toEqual([
      'D.tsx:1 title « Pipette : insérer une couleur de l’écran » is not the aria-label « Couleur »'
    ])
    // A button with a visible text, or a name that carries the item, is not judged here.
    expect(mismatches('E.tsx', `<button title={t('cmd.fermer-echap')} aria-label={t('theme-panel.couleur')}>Fermer</button>`)).toEqual([])
  })
})

describe('the scanner itself', () => {
  it('finds a button with only an icon in it, and accepts the other ways of naming one', () => {
    const bad = `<div>\n<button className="x" onClick={() => go()}>\n  <CloseGlyph />\n</button>\n</div>`
    expect(unnamedControls('Bad.tsx', bad)).toEqual(['Bad.tsx:2 <button> has no name (no text, aria-label or title)'])
    expect(unnamedControls('A.tsx', `<button aria-label="Fermer"><CloseGlyph /></button>`)).toEqual([])
    expect(unnamedControls('B.tsx', `<button title="Fermer"><svg><path d="M0 0" /></svg></button>`)).toEqual([])
    expect(unnamedControls('C.tsx', `<button onClick={() => a > b}>Fermer</button>`)).toEqual([])
    expect(unnamedControls('D.tsx', `<button>{label}</button>`)).toEqual([])
    expect(unnamedControls('E.tsx', `<button {...props}><svg /></button>`)).toEqual([])
    expect(unnamedControls('F.tsx', `<button><svg><path /></svg><span>Vider</span></button>`)).toEqual([])
  })

  it('finds a picture without alt and a field without a label', () => {
    expect(unnamedControls('G.tsx', `<img src="a.png" />`)).toEqual(['G.tsx:1 <img> has no alt (use alt="" for a decorative picture)'])
    expect(unnamedControls('H.tsx', `<img src="a.png" alt="" />`)).toEqual([])
    expect(unnamedControls('I.tsx', `<input className="field" />`)).toEqual(['I.tsx:1 <input> has no label'])
    // A placeholder is not a name: only a label, aria-label, aria-labelledby, title or an id (for a `htmlFor`) is.
    expect(unnamedControls('J.tsx', `<input placeholder="Rechercher" />`)).toEqual(['J.tsx:1 <input> has no label'])
    expect(unnamedControls('J2.tsx', `<input placeholder="Rechercher" aria-label="Rechercher" />`)).toEqual([])
    expect(unnamedControls('J3.tsx', `<label>Rechercher <input placeholder="Rechercher" /></label>`)).toEqual([])
    expect(unnamedControls('K.tsx', `<select className="field"><option>a</option></select>`)).toEqual(['K.tsx:1 <select> has no label'])
    expect(unnamedControls('L.tsx', `<label>Nom <input className="field" /></label>`)).toEqual([])
    expect(unnamedControls('M.tsx', `<label>Nom</label><input className="field" />`)).toEqual(['M.tsx:1 <input> has no label'])
  })

  it('reads no control in a comment, and keeps the line of the ones below it', () => {
    const header = `// The use of the template:\n//   <input className="tk-field" … />\n/**\n * footStart={<button …>}\n */\n<div>{/* <img src="a.png" /> */}</div>\n<input className="field" />`
    expect(unnamedControls('N.tsx', header)).toEqual(['N.tsx:7 <input> has no label'])
    // A `//` after code is no comment for the scanner: it may be an address.
    expect(unnamedControls('O.tsx', `<a href="https://exemple.org">x</a><img src="a.png" />`)).toEqual(['O.tsx:1 <img> has no alt (use alt="" for a decorative picture)'])
  })

  it('is not fooled by an arrow function or a greater-than sign inside a prop', () => {
    expect(tagsOf(`<button onClick={(e) => e.x > 1 && go()} disabled>Ok</button>`, ['button'])[0]).toMatchObject({ children: 'Ok' })
  })
})
