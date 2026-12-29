// The help page (Aide → Premiers pas): the README in the language of the interface, with its sections listed at the left. It is the internal page at
// `/help` (shared/internal-page.ts). The file arrives as data (shared/help-document.ts) and is drawn as elements: nothing of it is interpreted as
// HTML, no image and no other resource of it is loaded, and a link opens in a tab only when it is clicked.

import { createElement, useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { HELP_SECTIONS, helpLinkTarget, type HelpBlock, type HelpDocument, type HelpSection, type HelpSpan } from '@shared/help-document'
import { getLanguage, t } from '@shared/i18n'
import type { InternalPageApi } from '@shared/ipc'
import { api, useSnapshot } from './api'

const pageApi = (): InternalPageApi => api() as unknown as InternalPageApi

export interface HelpActions {
  link(href: string): void
  /** An anchor of the page itself. */
  jump(id: string): void
  copy(index: number): Promise<boolean>
}

export function Spans({ list, actions }: { list: HelpSpan[]; actions: HelpActions }): ReactNode {
  return list.map((span, i) => {
    if (!('spans' in span)) return span.kind === 'code' ? <code key={i}>{span.text}</code> : span.text
    const inner = <Spans list={span.spans} actions={actions} />
    if (!('href' in span)) return span.kind === 'strong' ? <strong key={i}>{inner}</strong> : <em key={i}>{inner}</em>
    const anchor = span.href.startsWith('#') ? span.href.slice(1) : null
    const web = anchor === null ? helpLinkTarget(span.href) : null
    // A link that leads nowhere is said as it is read.
    if (anchor === null && web === null) return <span key={i}>{inner}</span>
    const follow = (event: MouseEvent) => {
      event.preventDefault()
      if (anchor !== null) actions.jump(anchor)
      else actions.link(span.href)
    }
    return (
      <a key={i} className={anchor === null ? 'help-out' : undefined} href={web ?? span.href} onClick={follow} onAuxClick={(event) => event.button === 1 && follow(event)}>
        {inner}
      </a>
    )
  })
}

function CodeBlock({ text, index, actions }: { text: string; index: number; actions: HelpActions }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <div className="help-code">
      <pre tabIndex={0}>{text}</pre>
      <button type="button" aria-live="polite" onClick={() => void actions.copy(index).then(setCopied, (error) => console.error('[help] the block was not copied:', error))}>
        {copied ? t('help.copied') : t('help.copy')}
      </button>
    </div>
  )
}

function Blocks({ blocks, actions }: { blocks: HelpBlock[]; actions: HelpActions }) {
  let code = 0
  const cell = (list: HelpSpan[]) => <Spans list={list} actions={actions} />
  return blocks.map((block, i) => {
    switch (block.kind) {
      case 'heading':
        return createElement(
          `h${block.level}`,
          { key: i, id: block.id },
          block.alias !== undefined ? <span key="alias" id={block.alias} /> : null,
          <Spans key="title" list={block.spans} actions={actions} />
        )
      case 'paragraph':
        return <p key={i}>{cell(block.spans)}</p>
      case 'quote':
        return <blockquote key={i}>{cell(block.spans)}</blockquote>
      case 'list': {
        const items = block.items.map((item, n) => <li key={n}>{cell(item)}</li>)
        return block.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>
      }
      case 'table':
        return (
          <div key={i} className="help-table" tabIndex={0}>
            <table>
              <thead>
                <tr>{block.header.map((head, n) => <th key={n}>{cell(head)}</th>)}</tr>
              </thead>
              <tbody>
                {block.rows.map((row, n) => <tr key={n}>{row.map((value, m) => <td key={m}>{cell(value)}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
        )
      case 'code':
        return <CodeBlock key={i} text={block.text} index={code++} actions={actions} />
    }
  })
}

/** The section of the address (`#privacy`), « Utiliser Lucium » without one. */
export function sectionAsked(hash: string): HelpSection {
  const asked = hash.slice(1)
  return Object.hasOwn(HELP_SECTIONS, asked) ? (asked as HelpSection) : 'start'
}

/** How far under the top a heading may be and still be the one being read. */
const READING_LINE = 48

export function HelpView({ doc, lang, actions }: { doc: HelpDocument; lang: string; actions: Pick<HelpActions, 'link' | 'copy'> }) {
  const [current, setCurrent] = useState<string | undefined>(doc.sections[0]?.id)
  const [open, setOpen] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)

  const jump = useCallback((id: string) => {
    let name = id
    try {
      name = decodeURIComponent(id)
    } catch (error) {
      console.warn('[help] an anchor that is not well written is taken as it is:', error)
    }
    const target = document.getElementById(name)
    if (!target) return console.warn('[help] no such place in the page')
    target.scrollIntoView({ block: 'start' })
    if (doc.sections.some((section) => section.id === name)) setCurrent(name)
    setOpen(false)
  }, [doc])

  // The place the page was asked for, when it opens and each time the menu asks for another one.
  useEffect(() => {
    const go = () => {
      const wanted: readonly string[] = HELP_SECTIONS[sectionAsked(location.hash)]
      const section = doc.sections.find((s) => wanted.includes(s.id))
      if (section) jump(section.id)
    }
    go()
    scroller.current?.focus({ preventScroll: true })
    window.addEventListener('hashchange', go)
    return () => window.removeEventListener('hashchange', go)
  }, [doc, jump])

  const follow = () => {
    const box = scroller.current
    if (!box) return
    const top = box.getBoundingClientRect().top + READING_LINE
    // At the very end the last sections are too short to reach the top: the last one is the one read.
    const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 2
    const passed = doc.sections.filter((section) => atEnd || (document.getElementById(section.id)?.getBoundingClientRect().top ?? Infinity) <= top)
    setCurrent((passed[passed.length - 1] ?? doc.sections[0])?.id)
  }

  return (
    <div className={open ? 'help help-open' : 'help'}>
      <button type="button" className="help-menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span aria-hidden="true">☰</span> {t('help.contents')}
      </button>
      <nav className="help-nav" aria-label={t('help.contents')}>
        <h1>{t('help.nav')}</h1>
        <ul>
          {doc.sections.map((section) => (
            <li key={section.id}>
              <button type="button" aria-current={section.id === current ? 'location' : undefined} onClick={() => jump(section.id)}>
                {section.title}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="help-scroll" ref={scroller} tabIndex={-1} onScroll={follow}>
        <article className="help-doc" lang={lang}>
          <Blocks blocks={doc.blocks} actions={{ ...actions, jump }} />
        </article>
      </div>
    </div>
  )
}

const ACTIONS = {
  link: (href: string) => pageApi().helpLink(href),
  copy: (index: number) => pageApi().helpCopy(index)
}

export function HelpPage() {
  const snapshot = useSnapshot()
  const language = snapshot ? getLanguage() : null
  // Undefined while the file is read, null when it could not be.
  const [doc, setDoc] = useState<HelpDocument | null | undefined>(undefined)

  useEffect(() => {
    if (language === null) return
    document.title = t('help.title')
    pageApi()
      .help()
      .then(setDoc, (error) => {
        console.error('[help] the help could not be asked for:', error)
        setDoc(null)
      })
  }, [language])

  if (doc === undefined) return null
  if (doc === null) return <p className="help-failed" role="alert">{t('help.failed')}</p>
  // The README is written in French and in English: the Spanish interface reads the English one.
  return <HelpView doc={doc} lang={language === 'fr' ? 'fr' : 'en'} actions={ACTIONS} />
}
