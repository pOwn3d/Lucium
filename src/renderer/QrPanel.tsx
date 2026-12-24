import { useMemo } from 'react'
import { encodeQr, qrPath, QR_MARGIN } from '@shared/qr'
import { api } from './api'
import { usePlatform } from './use-platform'
import { QrGlyph, Sheet, useSpaceHue } from './templates'
import { Button } from './ui/controls'
import './qr.css'
import { t } from '@shared/i18n'

/**
 * The QR code of an address (Page › Code QR de cette page, the menu « Partager la page », or a link's menu), drawn here from the modules the encoder
 * gives: nothing is asked of a service, and the address is sent nowhere. A text the code cannot hold is said so, not cut short.
 * `pageTitle` is given when the address is the page on screen, so that the person checks it is the right one.
 * It sits in the template of the small editors (templates/Sheet.tsx): Escape and "Fermer" leave it, the focus goes back to what had it.
 */
export function QrPanel({ text, pageTitle }: { text: string; pageTitle?: string }) {
  const result = useMemo(() => encodeQr(text), [text])
  const hue = useSpaceHue()
  const platform = usePlatform()
  const close = () => api().closeOverlay()
  const failed = 'error' in result
  const side = failed ? 0 : result.size + QR_MARGIN * 2
  return (
    <Sheet
      className="qr-panel"
      title={pageTitle === undefined ? t('qr-panel.code-qr') : t('qr-panel.code-qr-de-la-page')}
      glyph={<QrGlyph />}
      hue={hue}
      onCancel={close}
      cancelLabel={t('templates.fermer')}
      onSubmit={close}
      footStart={
        failed ? undefined : (
          <>
            <Button variant="text" dataAction="copy-image" onClick={() => api().qrImage('copy')}>
              {t('qr-panel.copier-l-image')}
            </Button>
            <Button variant="text" dataAction="save-image" onClick={() => api().qrImage('save')}>
              {t('qr-panel.enregistrer')}
            </Button>
          </>
        )
      }
    >
      {failed ? (
        <p className="muted warning" role="alert">
          {result.error}
        </p>
      ) : (
        <div className="qr-row">
          {/* Black on white whatever the theme: a reader needs a light margin around the dark modules. */}
          <svg className="qr-code" viewBox={`0 0 ${side} ${side}`} role="img" aria-label={t('qr-panel.code-qr-de-l-adresse')} shapeRendering="crispEdges">
            <rect width={side} height={side} fill="#fff" />
            <path d={qrPath(result)} fill="#000" />
          </svg>
          <div className="qr-about">
            {pageTitle !== undefined && <p className="qr-title">{pageTitle}</p>}
            <p className="muted qr-text" title={text}>
              {text.replace(/^https?:\/\//i, '')}
            </p>
            <p className="muted qr-hint">{t(platform === 'darwin' ? 'qr-panel.scannez-le-avec-l-appareil-photo-d-un-telephone' : 'qr-panel.scannez-le-avec-l-appareil-photo-d-un-telephone.hors-mac')}</p>
          </div>
        </div>
      )}
    </Sheet>
  )
}
