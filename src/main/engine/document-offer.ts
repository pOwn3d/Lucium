// Lays the band of shared/document-offer.ts on a JSON or Markdown file the engine shows as text. Nothing is bound in the page before the address
// says it is one of those files, and nothing is run for any other page.

import tokensCss from '../../renderer/tokens.css?raw'
import offerCss from '../../renderer/document-offer.css?raw'
import { DOCUMENT_OFFER_WORLD, MARKDOWN_PROBE, documentOffer, jsonOfferScript, markdownOfferScript, type BandWords } from '@shared/document-offer'
import { documentName, jsonDocumentKind } from '@shared/json-document'
import { t } from '@shared/i18n'
import { jsonViewScriptFor, JSON_VIEW_STYLE } from './json-viewer'

/** The part of a web contents used here (Electron's `WebContents` fits it). */
export interface OfferPage {
  isDestroyed(): boolean
  getURL(): string
  on(event: 'did-finish-load', listener: () => void): unknown
  executeJavaScriptInIsolatedWorld(worldId: number, scripts: { code: string }[]): Promise<unknown>
  insertCSS(css: string): Promise<string>
}

const words = (kind: 'json' | 'markdown'): BandWords => ({
  said: t(kind === 'json' ? 'docoffer.fichier-json' : 'docoffer.fichier-markdown'),
  action: t(kind === 'json' ? 'docoffer.ouvrir-le-formateur' : 'docoffer.mettre-en-forme'),
  raw: t('docoffer.texte-brut'),
  close: t('docoffer.fermer')
})

export async function offerFor(wc: OfferPage, jsonViewerOn: boolean): Promise<void> {
  if (wc.isDestroyed()) return
  const url = wc.getURL()
  const kind = documentOffer(url, jsonViewerOn)
  if (kind === null) return
  try {
    let script: string
    if (kind === 'json') {
      await wc.insertCSS(`${JSON_VIEW_STYLE}\n${offerCss}`)
      script = jsonOfferScript(words(kind), jsonViewScriptFor(jsonDocumentKind({ url }) ?? 'maybe', documentName(url)))
    } else {
      const source = await wc.executeJavaScriptInIsolatedWorld(DOCUMENT_OFFER_WORLD, [{ code: MARKDOWN_PROBE }])
      if (typeof source !== 'string') return
      await wc.insertCSS(`${tokensCss}\n${offerCss}`)
      script = markdownOfferScript(words(kind), source)
    }
    // The page may have gone elsewhere while it was read.
    if (wc.isDestroyed() || wc.getURL() !== url) return
    await wc.executeJavaScriptInIsolatedWorld(DOCUMENT_OFFER_WORLD, [{ code: script }])
  } catch (error) {
    if (!wc.isDestroyed()) console.warn('[document offer] the band could not be laid:', error instanceof Error ? error.message : typeof error)
  }
}
