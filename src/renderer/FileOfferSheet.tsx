// The sheet hung from the window when a page asks for a file (main/shell/file-offer.ts): the last downloads and captures the field accepts. A
// click selects a row; a file leaves only by « Joindre », Return or a double click. Nothing is selected to start with, and nothing answers in the
// first half second, so that a click or a key meant for the page cannot choose a file. The sheet holds names and keys, never a path.

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { OFFER_ARM_MS, fileBadge, fileOfferAge, type FileOfferRow } from '@shared/file-offer'
import { getLanguage, t, tp } from '@shared/i18n'
import { api } from './api'
import { Button } from './ui/controls'
import { Icon } from './ui/Icon'
import { Sheet } from './ui/surfaces'
import './file-offer.css'

function age(at: number): string {
  const found = fileOfferAge(at, Date.now())
  if (found.unit === 'now') return t('sessions.a-l-instant')
  if (found.unit === 'minutes') return t('page-watch.il-y-a-minutes-min', { minutes: found.count })
  if (found.unit === 'hours') return t('page-watch.il-y-a-hours-h', { hours: found.count })
  if (found.unit === 'yesterday') return t('file-offer.yesterday')
  return new Date(at).toLocaleDateString(getLanguage(), { day: 'numeric', month: 'short' })
}

const sourceName = (row: FileOfferRow): string => (row.source === 'capture' ? t('file-offer.capture') : t('file-offer.download'))

/** What a screen reader says of a row: the name, the kind of file, where it comes from and how old it is. */
function spoken(row: FileOfferRow, usable: boolean): string {
  const { label, family } = fileBadge(row.name)
  const dot = row.name.lastIndexOf('.')
  const stem = label ? row.name.slice(0, dot) : row.name
  const kind = label ? t(family === 'image' || family === 'photo' ? 'file-offer.kind-image' : 'file-offer.kind-file', { type: label }) : ''
  return [stem, kind, ...(usable ? [sourceName(row), age(row.at)] : [t('file-offer.gone')])].filter(Boolean).join(', ')
}

function Picture({ id, row, usable }: { id: string; row: FileOfferRow; usable: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (row.image) void api().fileOfferThumbnail(id, row.key).then(setUrl)
  }, [id, row.key, row.image])
  const { label, family } = fileBadge(row.name)
  return (
    <span className="file-offer-picture" data-family={usable && !url ? family : undefined} aria-hidden="true">
      {url ? <img src={url} alt="" /> : label || <Icon name="document" />}
    </span>
  )
}

/** The extension in a box of its own that never shrinks: wide characters (capitals, CJK) would otherwise push it out of the row. */
function FileName({ name }: { name: string }) {
  const dot = name.lastIndexOf('.')
  const cut = dot > 0 && name.length - dot <= 12 ? dot : name.length
  return (
    <span className="file-offer-name">
      <span className="file-offer-stem">{name.slice(0, cut)}</span>
      <span className="file-offer-ext">{name.slice(cut)}</span>
    </span>
  )
}

export function FileOfferSheet({ id, host, multiple, rows }: { id: string; host: string; multiple: boolean; rows: FileOfferRow[] }) {
  const [selected, setSelected] = useState<readonly number[]>([])
  const [active, setActive] = useState(-1)
  const [gone, setGone] = useState<readonly number[]>(() => rows.filter((row) => row.gone).map((row) => row.key))
  const openedAt = useRef(performance.now())
  const armed = (): boolean => performance.now() - openedAt.current >= OFFER_ARM_MS
  const usable = (key: number): boolean => !gone.includes(key)

  const attach = (keys: readonly number[] = selected): void => {
    if (!armed() || keys.length === 0) return
    void api()
      .fileOfferAnswer({ id, action: 'attach', keys: [...keys] })
      .then((reply) => {
        if (reply.ok || reply.reason !== 'gone') return
        setGone((before) => [...before, ...reply.keys])
        setSelected((before) => before.filter((key) => !reply.keys.includes(key)))
      })
  }
  const choose = (key: number): void => {
    if (!armed() || !usable(key)) return
    setActive(key)
    setSelected((before) => (!multiple ? [key] : before.includes(key) ? before.filter((one) => one !== key) : [...before, key]))
  }
  const cancel = (): void => void api().fileOfferAnswer({ id, action: 'cancel' })

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      let next = active === -1 && step === -1 ? rows.length : active
      do next += step
      while (next >= 0 && next < rows.length && !usable(rows[next]!.key))
      if (next < 0 || next >= rows.length || !armed()) return
      setActive(next)
      // One file: the arrows move the selection. Several: they move, Space ticks.
      if (!multiple) setSelected([rows[next]!.key])
    } else if (event.key === ' ' && active >= 0) {
      event.preventDefault()
      choose(rows[active]!.key)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      attach()
    }
  }

  return (
    <Sheet
      width={420}
      name="file-offer"
      title={t('file-offer.title', { host })}
      onCancel={cancel}
      footStart={
        <Button dataAction="browse" onClick={() => armed() && void api().fileOfferAnswer({ id, action: 'browse' })}>
          {t('file-offer.browse')}
        </Button>
      }
      actions={
        <>
          <Button dataAction="cancel" onClick={cancel}>
            {t('file-offer.cancel')}
          </Button>
          <Button dataAction="attach" variant="primary" disabled={selected.length === 0} onClick={() => attach()}>
            {multiple && selected.length > 0 ? tp('file-offer.attach-count', selected.length) : t('file-offer.attach')}
          </Button>
        </>
      }
    >
      <p className="file-offer-note">{t(multiple ? 'file-offer.note-multiple' : 'file-offer.note')}</p>
      <ul className="file-offer-list" role="listbox" aria-multiselectable={multiple || undefined} aria-activedescendant={active >= 0 ? `file-offer-${active}` : undefined} tabIndex={0} data-autofocus onKeyDown={onKeyDown}>
        {rows.map((row) => (
          <li key={row.key} id={`file-offer-${row.key}`} className="file-offer-row" role="option" data-active={active === row.key || undefined} aria-label={spoken(row, usable(row.key))} aria-selected={selected.includes(row.key)} aria-disabled={!usable(row.key) || undefined} onClick={() => choose(row.key)} onDoubleClick={() => usable(row.key) && attach(!multiple ? [row.key] : selected.includes(row.key) ? selected : [...selected, row.key])}>
            {multiple && (
              <span className="file-offer-tick" aria-hidden="true">
                {selected.includes(row.key) && <Icon name="check" />}
              </span>
            )}
            <Picture id={id} row={row} usable={usable(row.key)} />
            <span className="file-offer-text">
              <FileName name={row.name} />
              <span className="file-offer-about">{usable(row.key) ? `${sourceName(row)} · ${age(row.at)}` : t('file-offer.gone')}</span>
            </span>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
