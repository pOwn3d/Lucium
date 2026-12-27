import type { ReactNode } from 'react'
import type { RoundedRoom } from '@shared/rounded-window'
import './rounded-bands.css'

/** « Fenêtre à taille arrondie »: the bands around a rounded page, and the line where it stops. */
export function RoundedBands({ room, page }: RoundedRoom): ReactNode {
  return (
    <div className="rounded-room" aria-hidden="true" style={{ left: room.x, top: room.y, width: room.width, height: room.height }}>
      <div style={{ left: page.x - room.x, top: page.y - room.y, width: page.width, height: page.height }} />
    </div>
  )
}
