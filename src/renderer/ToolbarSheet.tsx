// « Personnaliser la barre d'outils… » (the menu of « Plus d'actions »): which buttons the bar draws, and on which side of the address. Every change
// applies at once through the reducer. Moving is two buttons, so that the keyboard and a screen reader do all of it.

import { useLayoutEffect, useRef, useState } from 'react'
import { defaultToolbarLayout, isDefaultToolbarLayout, isMovable, moveSlot, showButton, type ToolbarButton, type ToolbarLayout, type ToolbarSlot } from '@shared/toolbar-layout'
import { t } from '@shared/i18n'
import { api, useSnapshot } from './api'
import { Button, Checkbox } from './ui/controls'
import { Sheet } from './ui/surfaces'
import './toolbar-sheet.css'

const buttonName = (button: ToolbarButton): string =>
  ({
    sidebar: t('toolbar-layout.sidebar'),
    reload: t('toolbar.actualiser'),
    link: t('toolbar.copier-l-adresse'),
    site: t('toolbar.infos-et-reglages-du-site'),
    extensions: t('toolbar.extensions')
  })[button]

export function ToolbarSheet() {
  const layout = useSnapshot()?.state.settings.toolbarLayout
  const list = useRef<HTMLOListElement>(null)
  // The button that moved a row: React moves the row in the list, which may take the focus away, so it is given back once the new order is drawn.
  const moved = useRef<string | null>(null)
  const [said, setSaid] = useState('')
  useLayoutEffect(() => {
    if (moved.current === null) return
    list.current?.querySelector<HTMLButtonElement>(`[data-action="${moved.current}"]`)?.focus()
    moved.current = null
  }, [layout?.order])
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
      <h3 className="tbs-head" id="tbs-order">
        {t('toolbar-layout.order')}
      </h3>
      <ol className="tbs-list" aria-labelledby="tbs-order" ref={list}>
        {layout.order.map((slot) => (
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
                    <Button dataAction={`${slot}:-1`} ariaLabel={t('toolbar-layout.up-name', { name: buttonName(slot) })} disabled={layout.order[0] === slot} onClick={() => move(slot, -1)}>
                      {t('toolbar-layout.up')}
                    </Button>
                    <Button dataAction={`${slot}:1`} ariaLabel={t('toolbar-layout.down-name', { name: buttonName(slot) })} disabled={layout.order.at(-1) === slot} onClick={() => move(slot, 1)}>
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
        <li>{box('link')}</li>
      </ul>
      <p className="lu-sr" role="status">
        {said}
      </p>
    </Sheet>
  )
}
