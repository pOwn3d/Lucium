// The bar of the planche A08 above a single page in « Aperçu mobile »: the device, turning it, what the site is told, the way out. The main process
// keeps PHONE_BAR_HEIGHT free above the page for it. The 75 % / 100 % of the planche is drawn only when it is given, and nothing gives it: drawing
// the page smaller means changing its zoom, which Chromium keeps for the whole site, so the other tabs of that site would shrink too.

import { t } from '@shared/i18n'
import { SizedIcon } from './ui/SizedIcon'
import './phone-bar.css'

export interface PhoneBarProps {
  devices: readonly { id: string; name: string; width: number; height: number }[]
  device: string
  landscape?: boolean
  zoom?: number
  onDevice: (id: string) => void
  onRotate: () => void
  onZoom?: (zoom: number) => void
  onLeave: () => void
}

export function PhoneBar({ devices, device, landscape = false, zoom, onDevice, onRotate, onZoom, onLeave }: PhoneBarProps) {
  const chosen = devices.find((each) => each.id === device)
  return (
    <div className="phone-bar" role="toolbar" aria-label={t('menu.apercu-mobile')}>
      <b>{t('menu.apercu-mobile')}</b>
      <select aria-label={t('app.apercu-mobile-appareil')} value={device} onChange={(event) => onDevice(event.target.value)}>
        {devices.map(({ id, name, width, height }) => (
          <option key={id} value={id}>
            {`${name} · ${landscape ? height : width} × ${landscape ? width : height}`}
          </option>
        ))}
      </select>
      <button type="button" onClick={onRotate}>
        {t('app.apercu-mobile-pivoter')}
      </button>
      {onZoom && (
        <div className="phone-bar-zoom" role="group" aria-label={t('boost.taille')}>
          {[0.75, 1].map((size) => (
            <button key={size} type="button" aria-pressed={zoom === size} onClick={() => onZoom(size)}>
              {t('resources.pourcent', { n: size * 100 })}
            </button>
          ))}
        </div>
      )}
      {/* The sentence in the tooltip of « ⓘ »: a native tooltip is drawn above the page's own view, which a box of the bar would pass under. */}
      <span className="phone-bar-space" />
      {chosen && (
        <span className="phone-bar-info" role="img" tabIndex={0} title={t('app.apercu-mobile-le-site-voit', { width: landscape ? chosen.height : chosen.width })} aria-label={t('app.apercu-mobile-le-site-voit', { width: landscape ? chosen.height : chosen.width })}>
          <SizedIcon name="info" size={14} />
        </span>
      )}
      <button type="button" onClick={onLeave}>
        {t('app.quitter-l-apercu-mobile')}
      </button>
    </div>
  )
}
