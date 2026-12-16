// The bar of the planche A08 above a page in « Aperçu mobile »: the device, turning it, 75 % or 100 %, what the site is told, the way out. A drawing
// only: nothing mounts it. Choosing a device and turning it do not exist yet, and a bar above the page needs the main process to give it the room.

import { t } from '@shared/i18n'
import './phone-bar.css'

export interface PhoneBarProps {
  devices: readonly { id: string; name: string; width: number; height: number }[]
  device: string
  zoom: number
  onDevice: (id: string) => void
  onRotate: () => void
  onZoom: (zoom: number) => void
  onLeave: () => void
}

export function PhoneBar({ devices, device, zoom, onDevice, onRotate, onZoom, onLeave }: PhoneBarProps) {
  const chosen = devices.find((each) => each.id === device)
  return (
    <div className="phone-bar" role="toolbar" aria-label={t('menu.apercu-mobile')}>
      <b>{t('menu.apercu-mobile')}</b>
      <select aria-label={t('app.apercu-mobile-appareil')} value={device} onChange={(event) => onDevice(event.target.value)}>
        {devices.map(({ id, name, width, height }) => (
          <option key={id} value={id}>
            {`${name} · ${width} × ${height}`}
          </option>
        ))}
      </select>
      <button type="button" onClick={onRotate}>
        {t('app.apercu-mobile-pivoter')}
      </button>
      <div className="phone-bar-zoom" role="group" aria-label={t('boost.taille')}>
        {[0.75, 1].map((size) => (
          <button key={size} type="button" aria-pressed={zoom === size} onClick={() => onZoom(size)}>
            {t('resources.pourcent', { n: size * 100 })}
          </button>
        ))}
      </div>
      {chosen && <p>{t('app.apercu-mobile-le-site-voit', { width: chosen.width })}</p>}
      <button type="button" onClick={onLeave}>
        {t('app.quitter-l-apercu-mobile')}
      </button>
    </div>
  )
}
