// « Personnaliser la barre d'outils… » (the menu of « Plus d'actions »): which buttons the bar draws, and on which side of the address. Every change
// applies at once through the reducer. Moving is two buttons, so that the keyboard and a screen reader do all of it.

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { defaultToolbarLayout, isDefaultToolbarLayout, isMovable, MOVABLE_SLOTS, moveSlot, showButton, type ToolbarButton, type ToolbarLayout, type ToolbarSlot } from '@shared/toolbar-layout'
import { t } from '@shared/i18n'
import { placeSlot, stepSlot } from '@shared/toolbar-drag'
import { api, useSnapshot } from './api'
import { Button, Checkbox } from './ui/controls'
import { Icon } from './ui/Icon'
import { Sheet } from './ui/surfaces'
import { GLYPH, ToolbarGhost } from './ToolbarGhost'
import { useSlotDrag } from './use-slot-drag'
import { offeredSlot } from './ToolbarAction'
import { buttonName, dragAnnouncement } from './toolbar-words'
import './toolbar-sheet.css'

export function ToolbarSheet() {
  const snapshot = useSnapshot()
  const layout = snapshot?.state.settings.toolbarLayout
  const offered = (slot: ToolbarSlot) => offeredSlot(slot, snapshot)
  const list = useRef<HTMLOListElement>(null)
  // The button that moved a row: React moves the row in the list, which may take the focus away, so it is given back once the new order is drawn.
  const moved = useRef<string | null>(null)
  const [said, setSaid] = useState('')
  // The button just added from the palette: its chip there turns into words, so the focus goes to the new chip of the bar once it is drawn.
  const added = useRef<ToolbarSlot | null>(null)
  // The button taken in hand from the keyboard (Space), and where the arrows have put it: saved when it is put down.
  const [grab, setGrab] = useState<{ slot: ToolbarSlot; layout: ToolbarLayout } | null>(null)
  const strip = useRef<HTMLDivElement>(null)
  const palette = useRef<HTMLDivElement>(null)
  const { drag, press } = useSlotDrag({ root: strip, palette, layout: layout ?? defaultToolbarLayout(), say: setSaid, commit: (toolbarLayout) => void api().dispatch({ type: 'settings/update', patch: { toolbarLayout } }) })
  useLayoutEffect(() => {
    if (grab) strip.current?.querySelector<HTMLButtonElement>(`[data-slot="${grab.slot}"]`)?.focus()
  }, [grab])
  useLayoutEffect(() => {
    if (moved.current === null) return
    list.current?.querySelector<HTMLButtonElement>(`[data-action="${moved.current}"]`)?.focus()
    moved.current = null
  }, [layout?.order])
  useLayoutEffect(() => {
    if (added.current === null) return
    const chip = strip.current?.querySelector<HTMLButtonElement>(`button[data-slot="${added.current}"]`)
    if (!chip) return
    chip.focus()
    added.current = null
  }, [layout?.hidden])
  if (layout === undefined) return null

  const act = api()
  const save = (next: ToolbarLayout) => void act.dispatch({ type: 'settings/update', patch: { toolbarLayout: next } })
  const move = (slot: ToolbarButton & ToolbarSlot, step: -1 | 1) => {
    const next = moveSlot(layout, slot, step)
    if (next === layout) return
    moved.current = `${slot}:${step}`
    setSaid(t('toolbar-layout.position', { name: buttonName(slot), position: String(next.order.indexOf(slot) + 1), total: String(next.order.length) }))
    save(next)
  }
  const box = (button: ToolbarButton) => (
    <Checkbox label={buttonName(button)} checked={!layout.hidden.includes(button)} onChange={(shown) => save(showButton(layout, button, shown))} />
  )
  const fixed = (name: string) => (
    <span className="tbs-fixed">
      {name} <span>({t('toolbar-layout.always')})</span>
    </span>
  )

  /** A button as a chip shows it (board PB02): its icon and its name. */
  const chipContent = (slot: ToolbarSlot) => {
    const glyph = GLYPH[slot]
    return (
      <>
        {glyph && <Icon name={glyph} />}
        <span>{buttonName(slot)}</span>
      </>
    )
  }

  const bar = drag?.preview ?? grab?.layout ?? layout
  const isHidden = (slot: ToolbarSlot) => (bar.hidden as readonly ToolbarSlot[]).includes(slot)
  const take = (slot: ToolbarSlot) => {
    if (!grab) {
      setGrab({ slot, layout })
      setSaid(dragAnnouncement('grabbed', layout, slot))
      return
    }
    setGrab(null)
    setSaid(dragAnnouncement('dropped', grab.layout, grab.slot))
    save(grab.layout)
  }
  const letGo = () => {
    if (!grab) return
    setGrab(null)
    setSaid(dragAnnouncement('cancelled', layout, grab.slot))
  }
  const onGrabKey = (e: KeyboardEvent) => {
    if (!grab) return
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (step === 0 && e.key !== 'Escape') return
    // Escape gives the button back and leaves the sheet open.
    e.preventDefault()
    e.stopPropagation()
    if (step === 0) return letGo()
    const next = stepSlot(grab.layout, grab.slot, step)
    if (next === grab.layout) return
    setGrab({ slot: grab.slot, layout: next })
    setSaid(dragAnnouncement('moved', next, grab.slot))
  }
  const add = (slot: ToolbarSlot) => {
    const at = layout.order[layout.order.indexOf(slot) + 1] ?? null
    const next = placeSlot(layout, slot, at)
    setSaid(dragAnnouncement('added', next, slot))
    added.current = slot
    save(next)
  }

  return (
    <Sheet
      width={520}
      name="toolbar-layout"
      title={t('toolbar-layout.title')}
      onCancel={() => act.closeOverlay()}
      footStart={
        <Button variant="text" disabled={isDefaultToolbarLayout(layout)} onClick={() => save(defaultToolbarLayout())}>
          {t('toolbar-layout.reset')}
        </Button>
      }
      actions={
        <Button variant="primary" onClick={() => act.closeOverlay()}>
          {t('toolbar-layout.done')}
        </Button>
      }
    >
      <p className="tbs-intro">{t('toolbar-layout.intro')}</p>
      <h3 className="tbs-head" id="tbs-bar">
        {t('toolbar-drag.bar')}
      </h3>
      <div className={`tbs-strip${drag ? ` arranging ${drag.kind}` : ''}`} role="group" aria-labelledby="tbs-bar" ref={strip}>
        {bar.order.filter(offered).map((slot) =>
          !isMovable(slot) ? (
            <span key={slot} className="tbs-chip fixed" data-slot={slot} data-fixed="">
              {buttonName(slot)}
            </span>
          ) : isHidden(slot) ? null : (
            <button
              key={slot}
              type="button"
              className="tbs-chip"
              data-slot={slot}
              data-held={drag?.slot === slot ? (drag.kind === 'place' ? 'place' : 'origin') : undefined}
              aria-pressed={grab?.slot === slot}
              onPointerDown={(e) => press(slot, e)}
              onClick={() => take(slot)}
              onKeyDown={onGrabKey}
              onBlur={(e) => {
                // A row moved by React loses the focus to nothing: only the focus gone elsewhere puts the button back.
                if (e.relatedTarget) letGo()
              }}
            >
              {chipContent(slot)}
            </button>
          )
        )}
      </div>
      <h3 className="tbs-head" id="tbs-palette">
        {t('toolbar-drag.palette')}
      </h3>
      <div className="tbs-strip" role="group" aria-labelledby="tbs-palette" ref={palette}>
        {MOVABLE_SLOTS.filter(offered).map((slot) =>
          (layout.hidden as readonly ToolbarSlot[]).includes(slot) ? (
            <button key={slot} type="button" className="tbs-chip" onPointerDown={(e) => press(slot, e)} onClick={() => add(slot)}>
              {chipContent(slot)}
            </button>
          ) : (
            <span key={slot} className="tbs-chip fixed">
              {chipContent(slot)} {t('toolbar-drag.in-bar')}
            </span>
          )
        )}
      </div>
      <h3 className="tbs-head" id="tbs-order">
        {t('toolbar-layout.order')}
      </h3>
      <ol className="tbs-list" aria-labelledby="tbs-order" ref={list}>
        {layout.order.filter(offered).map((slot) => (
          <li key={slot} data-slot={slot}>
            {slot === 'nav' ? (
              fixed(t('toolbar-layout.nav'))
            ) : slot === 'address' ? (
              fixed(t('toolbar-layout.address'))
            ) : (
              <>
                {box(slot)}
                {isMovable(slot) && (
                  <span className="tbs-moves">
                    <Button dataAction={`${slot}:-1`} ariaLabel={t('toolbar-layout.up-name', { name: buttonName(slot) })} disabled={layout.order.filter(offered)[0] === slot} onClick={() => move(slot, -1)}>
                      {t('toolbar-layout.up')}
                    </Button>
                    <Button dataAction={`${slot}:1`} ariaLabel={t('toolbar-layout.down-name', { name: buttonName(slot) })} disabled={layout.order.filter(offered).at(-1) === slot} onClick={() => move(slot, 1)}>
                      {t('toolbar-layout.down')}
                    </Button>
                  </span>
                )}
              </>
            )}
          </li>
        ))}
      </ol>
      <h3 className="tbs-head">{t('toolbar-layout.fixed')}</h3>
      <ul className="tbs-list">
        <li>{box('sidebar')}</li>
        <li>{box('site')}</li>
        <li>{box('link')}</li>
      </ul>
      <p className="lu-sr" role="status">
        {said}
      </p>
      <ToolbarGhost drag={drag} />
    </Sheet>
  )
}
