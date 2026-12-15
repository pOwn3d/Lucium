// « Aperçu en direct » (design handoff § 18.9): a card at the top of the pages that hold visual settings, with a schematic window of 168 x 96 that is drawn with
// the settings as they are now, so that the effect of a switch is seen without a button « Voir l'effet ». Drawn with the tokens of the interface, not a
// capture. What the window looks like is decided in shared/settings-preview.ts. Only the top of a page draws it: a search, « Réglages modifiés » and
// « Plus de réglages » show settings, not this card.

import { useContext, type CSSProperties } from 'react'
import type { Settings } from '@shared/model'
import { previewDescription, previewModel } from '@shared/settings-preview'
import { t } from '@shared/i18n'
import { FoldPassContext } from './settings-context'
import './live-preview.css'

/** Five rows of tabs in the sidebar, the first of them the one on screen. */
const TAB_ROWS = [0, 1, 2, 3, 4]
/** Four tiles of favourites, over the rows. */
const FAVORITES = [0, 1, 2, 3]

export function LivePreview({ settings }: { settings: Settings }) {
  const pass = useContext(FoldPassContext)
  if (pass !== 'page') return null
  const model = previewModel(settings)
  // The continuous settings reach the stylesheet as custom properties; the scheme is forced only when the interface setting forces it.
  const style = {
    ...(model.scheme === 'auto' ? {} : { colorScheme: model.scheme }),
    '--pv-scale': String(model.scale),
    '--pv-border': String(model.border),
    '--pv-opacity': String(model.opacity),
    '--pv-bar-width': `${model.bar.width}%`,
    '--pv-bar-height': `${model.bar.height}%`
  } as CSSProperties
  return (
    <div className="preview-card">
      {/* The picture is one image for a screen reader, which is told what it shows; the forced scheme is the one of the interface setting. */}
      <div
        className="preview-thumb"
        role="img"
        aria-label={previewDescription(model)}
        data-side={model.side}
        data-sidebar={model.sidebar}
        data-toolbar={model.toolbar}
        data-rows={model.rows}
        data-scheme={model.scheme}
        data-outline={model.outline}
        style={style}
      >
        {model.sidebar !== 'none' && (
          <div className="pv-sidebar" aria-hidden="true">
            <div className="pv-favorites">
              {FAVORITES.map((index) => (
                <span key={index} className="pv-favorite" />
              ))}
            </div>
            <div className="pv-tabs">
              {TAB_ROWS.map((index) => (
                <span key={index} className={index === 0 ? 'pv-tab active' : 'pv-tab'} />
              ))}
            </div>
            <div className="pv-foot">
              <span />
              <span />
            </div>
          </div>
        )}
        <div className="pv-main" aria-hidden="true">
          <div className="pv-card">
            {model.toolbar && (
              <div className="pv-toolbar">
                <span className="pv-address" />
              </div>
            )}
            <div className="pv-page">
              <span />
              <span />
              <span />
              {/* The card of the command bar, at the size, the shape and the width the Search settings give it. */}
              <div className="pv-bar">
                <span className="pv-bar-field" />
                <span className="pv-bar-row" />
                <span className="pv-bar-row" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="preview-text">
        <div className="preview-title">{t('settings.apercu-titre')}</div>
        <div className="preview-help">{t('settings.apercu-aide')}</div>
      </div>
    </div>
  )
}
