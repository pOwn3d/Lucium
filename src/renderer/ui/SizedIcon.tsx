// An icon of the family (§ 3) at the size a control gives it: the drawing stays the family's (1.5 px stroke, 16 grid), only the box it is drawn in changes.
// `Icon` takes 16, 20 or 24; the small controls of the interface (a 10 px cross, a 14 px chevron) keep their size through `--glyph-size`.

import type { CSSProperties } from 'react'
import { Icon } from './Icon'
import './ui.css'

export function SizedIcon({ name, size, turn = 0, className }: { name: string; size: number; turn?: number; className?: string }) {
  return (
    <span className={className ? `lu-sized ${className}` : 'lu-sized'} style={{ '--glyph-size': `${size}px`, transform: turn ? `rotate(${turn}deg)` : undefined } as CSSProperties}>
      <Icon name={name} />
    </span>
  )
}
