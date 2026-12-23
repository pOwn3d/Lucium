// « Aperçu en direct »: the card at the top of « Mon Lucium », a schematic of the window drawn with the settings as they are now and the colour of the
// space on screen, so that the effect of a switch is seen without a button. Drawn, not a capture. What the window looks like is decided in
// shared/settings-preview.ts. Only the top of that page draws it: a search, « Réglages modifiés » and « Plus de réglages » show settings, not this card.

import { useContext, type CSSProperties } from 'react'
import type { Settings, Space } from '@shared/model'
import { previewDescription, previewModel } from '@shared/settings-preview'
import { spaceGround } from '@shared/theme'
import { spaceColorVars } from '@shared/theme-roles'
import { t } from '@shared/i18n'
import { Icon } from './ui/Icon'
import { FoldPassContext } from './settings-context'
import './live-preview.css'

/** Four rows of tabs in the sidebar, the first of them the one on screen. */
const TAB_ROWS = [0, 1, 2, 3]

/** The colours of the space on screen, in both schemes: the ground of its window and the mark of its button. Nothing without a space: the card keeps its own. */
function spaceStyle(space: Space | undefined): Record<string, string> {
  if (!space) return {}
  const mark = (scheme: 'light' | 'dark'): string | undefined => spaceColorVars(space.theme, scheme)['--espace-plein']
  const [light, dark] = [mark('light'), mark('dark')]
  return {
    '--pv-space': `light-dark(${spaceGround(space.theme, 'light')}, ${spaceGround(space.theme, 'dark')})`,
    ...(light && dark ? { '--pv-mark': `light-dark(${light}, ${dark})` } : {})
  }
}

export function LivePreview({ settings, space }: { settings: Settings; space?: Space }) {
  const pass = useContext(FoldPassContext)
  if (pass !== 'page') return null
  const model = previewModel(settings, space?.theme.appearance)
  // The continuous settings reach the stylesheet as custom properties; the scheme is forced only when the space or the interface setting forces it.
  const style = {
    ...(model.scheme === 'auto' ? {} : { colorScheme: model.scheme }),
    '--pv-scale': String(model.scale),
    '--pv-border': String(model.border),
    '--pv-opacity': String(model.opacity),
    ...spaceStyle(space)
  } as CSSProperties
  return (
    <div className="preview-card">
      {/* The picture is one image for a screen reader, which is told what it shows; the forced scheme is the one of the window. */}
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
        data-density={model.density}
        data-shape={model.shape}
        style={style}
      >
        {model.sidebar !== 'none' && (
          <div className="pv-sidebar" aria-hidden="true">
            <div className="pv-head">
              <span className="pv-lights">
                <span />
                <span />
                <span />
              </span>
              <span className="pv-buttons">
                {model.reload && (
                  <>
                    <Icon name="reload" />
                    <Icon name="reload-all" />
                  </>
                )}
                <Icon name="archive" />
              </span>
            </div>
            <div className="pv-tabs">
              {TAB_ROWS.map((index) => (
                <span key={index} className={index === 0 ? 'pv-tab active' : 'pv-tab'} />
              ))}
            </div>
            <span className="pv-mark" />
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
