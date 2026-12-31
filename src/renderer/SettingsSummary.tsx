// The summary at the head of « Vie privée et sécurité »: a chip for each section of the page, which scrolls to it, and nothing for the pages apart
// (« Mots de passe », « Autorisations des sites »): their rows are in one of these sections. The page is the longest of the Settings: without it, what one comes for is two screens down.
//
// The sections are read from the page once drawn, as « Plus de réglages » reads its own (SettingsMore.tsx): no list to keep in step with the panes.

import { useLayoutEffect, useRef, useState } from 'react'
import { t } from '@shared/i18n'
import { FLASH_MS, focusLanding } from './settings-anchor'

export interface SummarySection {
  id: string
  title: string
}

/** The titled sections at the top of the page, in the order drawn; what waits in « Plus de réglages » is named by its own line. */
export const summarySections = (root: ParentNode): SummarySection[] =>
  [...root.querySelectorAll<HTMLElement>('.pref-section[id]')]
    .filter((section) => section.closest('.more-settings') === null)
    .map((section) => ({ id: section.id, title: section.querySelector(':scope > h3 .pref-title')?.textContent?.trim() ?? '' }))
    .filter((section) => section.title !== '')

const same = (a: readonly SummarySection[], b: readonly SummarySection[]): boolean => a.map((one) => `${one.id} ${one.title}`).join('\n') === b.map((one) => `${one.id} ${one.title}`).join('\n')

export function SettingsSummary() {
  const nav = useRef<HTMLElement>(null)
  const [sections, setSections] = useState<SummarySection[]>([])
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- read after every draw on purpose: a switch may draw or take away a section
  useLayoutEffect(() => {
    const page = nav.current?.parentElement
    if (!page) return
    const read = summarySections(page)
    setSections((previous) => (same(previous, read) ? previous : read))
  })
  const go = (id: string) => {
    const section = document.getElementById(id)
    if (!section) return
    section.scrollIntoView?.({ block: 'start' })
    section.classList.add('pref-flash')
    setTimeout(() => section.classList.remove('pref-flash'), FLASH_MS)
    focusLanding(section)
  }
  return (
    <nav ref={nav} className="settings-summary" aria-label={t('settings.sommaire')}>
      {sections.map((section) => (
        <button key={section.id} type="button" onClick={() => go(section.id)}>
          {section.title}
        </button>
      ))}
    </nav>
  )
}
