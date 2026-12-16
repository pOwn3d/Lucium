// The media player at the foot of the sidebar: the card of a tab that plays sound while another tab is on screen (planche A02). Always
// there: the picture, the title, the site and the space, where the media is, and −10 s, play or pause, +10 s, the volume and the picture
// in picture. The pointer unfolds previous, next, the speed and the cross; the speaker opens the volume slider. Measures: shared/media-player.ts.

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { tabName, type RuntimeState, type SidebarState, type TabItem, type TabRuntime } from '@shared/model'
import { MEDIA_PLAYER, MEDIA_TEXT, isPlaying, mediaClock, mediaLabels, nextPlaybackRate, playersFoldToButton, positionNow, rateText, tabRate, tabVolume, thumbLeft, volumeAt, type MediaCommand, type MediaRequest } from '@shared/media-player'
import type { PlusAnchor } from '@shared/plus-menu'
import { spaceListPlacement } from '@shared/space-bar'
import { hostOf } from '@shared/url'
import { api, useSnapshot } from './api'
import { Favicon } from './SidebarRows'
import { hideTooltip, tipProps } from './tooltip'
import { PauseGlyph, PlayGlyph } from './media-glyphs'
import { Icon } from './ui/Icon'
import { SizedIcon } from './ui/SizedIcon'
import './media-player.css'

/** The slider sends a value at most this often while it is dragged (each one reaches every frame of the page), and the last one always. */
const SEND_EVERY_MS = 40
/** After the pointer let go, the thumb stays where it was dropped this long: the shell's answer (the new level) comes back a moment later. */
const SETTLE_MS = 300
const VOLUME_STEP = 0.05

// The pictograms are drawn here, at these sizes: previous and next 14 x 11, the speaker 19 x 14 (crossed 13 x 13), picture in picture 16 x 13,
// the cross 11 x 11. Play (11 x 12) and pause (9 x 12) are in media-glyphs.tsx: every play and pause of Lucium is this one.

function PreviousGlyph() {
  return (
    <SizedIcon name="skip-back" size={14} />
  )
}
function NextGlyph() {
  return (
    <SizedIcon name="skip-forward" size={14} />
  )
}
function SpeakerGlyph({ crossed }: { crossed: boolean }) {
  const body = 'M.5 4.7h2.6L7 1.2c.5-.4 1.2-.1 1.2.5v10.6c0 .6-.7.9-1.2.5L3.1 9.3H.5c-.3 0-.5-.2-.5-.5V5.2c0-.3.2-.5.5-.5z'
  return crossed ? (
    <svg viewBox="0 0 13 13" width="13" height="13" aria-hidden="true">
      <path d="M.4 4.2h2.4L6.2 1.1c.5-.4 1.1-.1 1.1.5v9.8c0 .6-.6.9-1.1.5L2.8 8.8H.4c-.3 0-.4-.2-.4-.5V4.7c0-.3.1-.5.4-.5z" fill="currentColor" />
      <path d="M2.2 1.2 12 11.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" fill="none" />
    </svg>
  ) : (
    <svg viewBox="0 0 19 14" width="19" height="14" aria-hidden="true">
      <path d={body} fill="currentColor" transform="translate(0 0)" />
      <path d="M11.4 3.7a4.6 4.6 0 0 1 0 6.6M14.4 1.7a7.6 7.6 0 0 1 0 10.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  )
}
function PipGlyph() {
  return (
    <Icon name="pip" />
  )
}
function CrossGlyph() {
  return (
    <SizedIcon name="close" size={11} />
  )
}
/** A note that flies off the site's icon while the tab plays. */
function NoteGlyph() {
  return (
    <svg viewBox="0 0 6 10" width="6" height="10" fill="currentColor" aria-hidden="true">
      <path d="M3.6 0v6.6A2 1.6 0 1 0 4.8 8V2.4l1.2.5V1.4z" />
    </svg>
  )
}

interface ButtonProps {
  label: string
  className?: string
  /** Dimmed, and it says why in its bubble. The button stays a button (not `disabled`): a disabled one would not show the bubble. */
  dim?: boolean
  /** Toned down but still at work (the pause of a tab that cannot be heard): neither said to be unavailable nor drawn as faint as one that is. */
  quiet?: boolean
  pressed?: boolean
  onClick: () => void
  children: ReactNode
}

/** A 24 x 24 button of the bar, with the bubble that shows after a wait. */
function BarButton({ label, className, dim, quiet, pressed, onClick, children }: ButtonProps) {
  return (
    <button
      type="button"
      className={['mp-button', className, dim && 'dim', quiet && 'quiet', pressed && 'pressed'].filter(Boolean).join(' ')}
      aria-label={label}
      aria-disabled={dim || undefined}
      aria-pressed={pressed}
      {...tipProps(label, undefined, 'media')}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

/** The slider: a track of 6 px, a thumb of 20 x 16 whose centre follows the pointer. Drag, click and arrow keys. */
function VolumeSlider({ volume, onChange }: { volume: number; onChange: (volume: number) => void }) {
  const zone = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const lastSent = useRef(0)
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => (settle.current ? clearTimeout(settle.current) : undefined), [])
  const width = zone.current?.clientWidth ?? 291
  const shown = drag ?? volume

  const send = (next: number, final: boolean) => {
    const now = Date.now()
    if (!final && now - lastSent.current < SEND_EVERY_MS) return
    lastSent.current = now
    onChange(next)
  }
  const follow = (event: PointerEvent<HTMLDivElement>, final: boolean) => {
    const box = zone.current?.getBoundingClientRect()
    if (!box) return
    const next = volumeAt(event.clientX - box.left, box.width)
    setDrag(next)
    send(next, final)
  }
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? VOLUME_STEP : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -VOLUME_STEP : 0
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : step === 0 ? null : Math.min(1, Math.max(0, Math.round((shown + step) * 100) / 100))
    if (next === null) return
    event.preventDefault()
    onChange(next)
  }

  return (
    <div
      ref={zone}
      className="mp-slider"
      role="slider"
      tabIndex={0}
      aria-label={t('media-player.volume-de-l-onglet')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(shown * 100)}
      onPointerDown={(event) => {
        if (settle.current) clearTimeout(settle.current)
        event.currentTarget.setPointerCapture(event.pointerId)
        follow(event, false)
      }}
      onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && follow(event, false)}
      onPointerUp={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
        follow(event, true)
        event.currentTarget.releasePointerCapture(event.pointerId)
        settle.current = setTimeout(() => setDrag(null), SETTLE_MS)
      }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={key}
    >
      <span className="mp-track" />
      <span className="mp-fill" style={{ width: thumbLeft(shown, width) + MEDIA_PLAYER.thumbWidth / 2 }} />
      <span className="mp-thumb" style={{ left: thumbLeft(shown, width) }} />
    </div>
  )
}

/** « −10 » or « +10 » in a circling arrow: no icon of the set says it. */
function SeekGlyph({ back }: { back: boolean }) {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={back ? 'M5.6 3.2A6.8 6.8 0 1 1 2.2 9M5.8.9 5.4 3.3l2.4.9' : 'M12.4 3.2A6.8 6.8 0 1 0 15.8 9M12.2.9l.4 2.4-2.4.9'} />
      <text x="9" y="11.6" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="currentColor" stroke="none">10</text>
    </svg>
  )
}

/** Where the media is and how long it lasts, for a media that has a length. It moves by itself between two looks at the page. */
function Progress({ info }: { info: TabRuntime }) {
  const [now, setNow] = useState(() => Date.now())
  const playing = isPlaying(info)
  useEffect(() => {
    setNow(Date.now())
    if (!playing) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [playing, info.positionAt])
  const duration = info.duration!
  const position = positionNow(info, now)
  return (
    <div className="mp-progress" role="progressbar" aria-label={t('media-player.position')} aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(position)} aria-valuetext={`${mediaClock(position)} / ${mediaClock(duration)}`}>
      <span className="mp-time">{mediaClock(position)}</span>
      <span className="mp-line">
        <span className="mp-done" style={{ width: `${(position / duration) * 100}%` }} />
      </span>
      <span className="mp-time">−{mediaClock(duration - Math.floor(position))}</span>
    </div>
  )
}

/** `open`: the rows under the bar stay unfolded (the popover of a small window has the room, and no pointer to unfold them). */
export function MediaPlayer({ tab, info, space, open = false }: { tab: TabItem; info: TabRuntime | undefined; space?: string; open?: boolean }) {
  const act = api()
  // The title row opens while the pointer is on the bar; the slider row when the speaker is pressed, and it holds the bar open a while after the pointer left.
  // It opens too while the keyboard has the focus on one of its buttons: the first Tab stops of the bar are in the title row, and a button
  // that has the focus must be on screen. A focus a click gave opens nothing (the pointer is on the bar already).
  const [inside, setInside] = useState(false)
  const [keyboard, setKeyboard] = useState(false)
  const [slider, setSlider] = useState(false)
  const [foldMs, setFoldMs] = useState<number>(MEDIA_PLAYER.unfoldMs)
  const grace = useRef<ReturnType<typeof setTimeout> | null>(null)
  const playing = isPlaying(info)
  const muted = info?.muted === true
  const labels = mediaLabels({ playing, previous: info?.previous === true, next: info?.next === true, video: info?.video === true })
  const rate = tabRate(info)
  const site = hostOf(tab.url) || tab.url
  // A media can be moved through when it has a length and no protection: a live stream has none, a protected player keeps its own clock.
  const seekable = info?.duration !== undefined && info.protected !== true
  const seek = (command: 'rewind' | 'forward') => seekable && send({ command })
  const send = (order: { command: MediaCommand } | { command: 'volume'; volume: number } | { command: 'rate'; rate: number }) => act.media({ tabId: tab.id, ...order } as MediaRequest)
  const cancelGrace = () => {
    if (grace.current) clearTimeout(grace.current)
    grace.current = null
  }
  useEffect(() => cancelGrace, [])
  const enter = () => {
    cancelGrace()
    setFoldMs(MEDIA_PLAYER.unfoldMs)
    setInside(true)
  }

  const closeSlider = () => {
    // The row folds in a little longer than the title row does.
    setFoldMs(MEDIA_PLAYER.foldFromSliderMs)
    setSlider(false)
  }
  const state = slider ? 'volume' : open || inside || keyboard ? 'open' : 'folded'

  return (
    <div
      className={`media-player ${state}`}
      // The bar is named for a screen reader as the spec asks (§ 18.4): « Lecteur : Atelier musique, exemple.fr ».
      role="group"
      aria-label={t('media-player.lecteur-title-site', { title: tabName(tab), site: hostOf(tab.url) || tab.url })}
      data-media-player={tab.id}
      data-state={state}
      data-playing={playing && !muted ? 'true' : 'false'}
      style={{ '--mp-ms': `${foldMs}ms` } as CSSProperties}
      onFocus={(event) => {
        if (!event.target.matches(':focus-visible')) return
        setFoldMs(MEDIA_PLAYER.unfoldMs)
        setKeyboard(true)
      }}
      onBlur={(event) => {
        // A focus that goes from one button of the bar to another stays in the bar.
        if (!event.currentTarget.contains(event.relatedTarget)) setKeyboard(false)
      }}
      onPointerEnter={enter}
      // A bar that slides under a still pointer (the player below it was closed) gets no enter from React: its first move says the pointer is there.
      onPointerMove={() => {
        if (!inside) enter()
      }}
      onPointerLeave={() => {
        hideTooltip()
        cancelGrace()
        if (!slider) return setInside(false)
        grace.current = setTimeout(() => {
          grace.current = null
          setInside(false)
          closeSlider()
        }, MEDIA_PLAYER.sliderGraceMs)
      }}
    >
      <div className="mp-notes" aria-hidden="true">
        <span className="mp-note n1"><NoteGlyph /></span>
        <span className="mp-note n2"><NoteGlyph /></span>
        <span className="mp-note n3"><NoteGlyph /></span>
      </div>
      <div className="mp-clip">
        {/* The picture, the title, the site and the space: a click takes to the tab, in whatever space it is (planche A02). */}
        <div className="mp-controls">
          <button type="button" className="mp-site" aria-label={labels.back} {...tipProps(labels.back, undefined, 'media')} onClick={() => send({ command: 'back' })}>
            <span className="mp-thumb-box">
              {/* A frame of the video, made in the page; else the icon of the site. The artwork a site names is not fetched: that would be a connection of its own. */}
              {info?.picture ? <img className="mp-picture" src={info.picture} alt="" /> : <Favicon tab={tab} />}
            </span>
            <span className="mp-text">
              {/* The title of the tab (renamed or not: what its row says), not the track name of the MediaSession: it is the same on every site and needs no question to the page. */}
              <span className="mp-title">{tabName(tab)}</span>
              <span className="mp-origin">{space ? `${site} · ${space}` : site}</span>
            </span>
            <span className="mp-go" aria-hidden="true">
              <SizedIcon name="chevron-right" size={12} />
            </span>
          </button>
        </div>
        {info?.duration !== undefined && <Progress info={info} />}
        <div className="mp-commands">
          <BarButton label={seekable ? MEDIA_TEXT.rewind : MEDIA_TEXT.noSeek} className="mp-rewind" dim={!seekable} onClick={() => seek('rewind')}>
            <SeekGlyph back />
          </BarButton>
          {/* Muted: the button is toned down but still works, so a tab that cannot be heard can still be paused. */}
          <BarButton label={labels.toggle} className="mp-toggle" quiet={muted} onClick={() => send({ command: 'toggle' })}>
            {playing ? <PauseGlyph /> : <PlayGlyph />}
          </BarButton>
          <BarButton label={seekable ? MEDIA_TEXT.forward : MEDIA_TEXT.noSeek} className="mp-forward" dim={!seekable} onClick={() => seek('forward')}>
            <SeekGlyph back={false} />
          </BarButton>
          <BarButton
            label={labels.volume}
            className="mp-volume-button"
            pressed={slider}
            onClick={() => {
              cancelGrace()
              if (slider) return closeSlider()
              setFoldMs(MEDIA_PLAYER.unfoldMs)
              setSlider(true)
            }}
          >
            <SpeakerGlyph crossed={muted} />
          </BarButton>
          <BarButton label={labels.pip} className="mp-pip" dim={info?.video !== true} onClick={() => info?.video === true && send({ command: 'pip' })}>
            <PipGlyph />
          </BarButton>
        </div>
        {/* What the card has besides (nothing is taken away): the previous and next track, the speed and the cross. They unfold under the commands. */}
        <div className="mp-header">
          <BarButton label={labels.previous} className="mp-previous" dim={info?.previous !== true} onClick={() => info?.previous === true && send({ command: 'previous' })}>
            <PreviousGlyph />
          </BarButton>
          <BarButton label={labels.next} className="mp-next" dim={info?.next !== true} onClick={() => info?.next === true && send({ command: 'next' })}>
            <NextGlyph />
          </BarButton>
          <BarButton label={t('media-player.vitesse-de-lecture', { rate: rateText(rate), next: rateText(nextPlaybackRate(rate)) })} className="mp-rate" onClick={() => send({ command: 'rate', rate: nextPlaybackRate(rate) })}>
            <span>{rateText(rate)}</span>
          </BarButton>
          <BarButton label={labels.close} className="mp-close" onClick={() => send({ command: 'close' })}>
            <CrossGlyph />
          </BarButton>
        </div>
        <div className="mp-volume-row">
          <VolumeSlider volume={tabVolume(info)} onChange={(volume) => send({ command: 'volume', volume })} />
        </div>
      </div>
    </div>
  )
}

const spaceName = (state: SidebarState, tab: TabItem): string | undefined => state.spaces?.find((space) => space.id === tab.spaceId)?.name

/** The tabs the shell opened a bar for, oldest first. */
export function playerTabs(state: SidebarState, runtime: RuntimeState): TabItem[] {
  return (runtime.media ?? []).map((id) => state.tabs.find((t) => t.id === id)).filter((t): t is TabItem => t !== undefined)
}

/** The players of the tabs the shell opened one for, oldest first. Nothing when there is none, or when a small window folded them into the button of the foot (`folded`). */
export function MediaPlayers({ state, runtime, folded = false }: { state: SidebarState; runtime: RuntimeState; folded?: boolean }) {
  const [all, setAll] = useState(false)
  const players = playerTabs(state, runtime)
  if (players.length === 0 || folded) return null
  // One card in front (refonte A02): the most recent, and every other that plays. The paused ones wait behind a line that shows them.
  const front = players[players.length - 1]!
  const paused = players.filter((tab) => tab !== front && !isPlaying(runtime.tabs[tab.id]))
  return (
    <div className="media-players">
      {players
        .filter((tab) => all || !paused.includes(tab))
        .map((tab) => (
          <MediaPlayer key={tab.id} tab={tab} info={runtime.tabs[tab.id]} space={spaceName(state, tab)} />
        ))}
      {paused.length > 0 && (
        <button type="button" className="mp-others" aria-expanded={all} onClick={() => setAll(!all)}>
          <span>{tp('media-player.autres-en-pause', paused.length)}</span>
          <SizedIcon name="chevron-right" size={12} turn={all ? 90 : 0} />
        </button>
      )}
    </div>
  )
}

/**
 * Whether the bars are folded into the button of the foot (§ 18.4): the list of tabs would keep less than three lines with them on screen. The room is the
 * list's height plus what the bars take now, so that the answer is the same whether they are shown or not; it is asked again whenever the list is resized.
 */
export function useFoldedPlayers(list: RefObject<HTMLElement | null>, count: number): boolean {
  const [folded, setFolded] = useState(false)
  useEffect(() => {
    const box = list.current
    if (count === 0 || !box || typeof ResizeObserver === 'undefined') return setFolded(false)
    const measure = () => {
      const bars = box.parentElement?.querySelector<HTMLElement>(':scope > .media-players')
      setFolded(playersFoldToButton(box.clientHeight + (bars ? bars.offsetHeight + MEDIA_PLAYER.gap : 0), count))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [list, count])
  return folded
}

/**
 * The button that stands for the bars when they are folded (§ 18.4): 26 px, play or pause in the colour of the space; it opens the popover of 280 px with the
 * same controls. In the icons-only bar it is the first button of the column. `bubble` gives the bubble its own way (the icons-only bar's go to the right).
 */
export function MediaPlayerButton({ state, runtime, className = 'footer-side footer-player', bubble }: { state: SidebarState; runtime: RuntimeState; className?: string; bubble?: (label: string) => object }) {
  const act = api()
  const first = playerTabs(state, runtime)[0]
  if (!first) return null
  const playing = playerTabs(state, runtime).some((tab) => isPlaying(runtime.tabs[tab.id]))
  // « Lecteur : {titre}, {site} » (§ 18.4, VoiceOver); the glyph says the state, as the label of the play button does inside the popover.
  const label = t('media-player.lecteur-title-site', { title: tabName(first), site: hostOf(first.url) || first.url })
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      aria-haspopup="dialog"
      data-playing={playing ? 'true' : 'false'}
      {...(bubble ? bubble(label) : { 'data-tip': label })}
      onClick={(event) => {
        const { x, y, width, height } = event.currentTarget.getBoundingClientRect()
        act.openOverlay({ panel: 'mediaplayer', anchor: { x, y, width, height } })
      }}
    >
      {playing ? <PauseGlyph /> : <PlayGlyph />}
    </button>
  )
}

/** The popover the button opens: the same bars, 280 px wide, with their rows unfolded, above the button. It closes by itself when the last bar goes. */
export function MediaPopover({ anchor }: { anchor: PlusAnchor }) {
  const snapshot = useSnapshot()
  const act = api()
  const card = useRef<HTMLDivElement>(null)
  const count = snapshot ? playerTabs(snapshot.state, snapshot.runtime).length : -1
  useEffect(() => {
    if (count === 0) act.closeOverlay()
    else if (count > 0) card.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
    // When the bars first show (the snapshot may come after the first draw) and if the last one goes, not each time a bar comes or goes: the focus is not taken back
    // from a control the user moved to.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [count === 0, count > 0])
  if (!snapshot || count <= 0) return null
  const place = spaceListPlacement(anchor, { width: window.innerWidth, height: window.innerHeight }, MEDIA_PLAYER.popoverWidth)
  const first = playerTabs(snapshot.state, snapshot.runtime)[0]!
  return (
    <div ref={card} className="media-popover" role="group" aria-label={t('media-player.lecteur-title-site', { title: tabName(first), site: hostOf(first.url) || first.url })} style={{ left: place.left, bottom: place.bottom, width: MEDIA_PLAYER.popoverWidth }}>
      <div className="media-players">
        {playerTabs(snapshot.state, snapshot.runtime).map((tab) => (
          <MediaPlayer key={tab.id} tab={tab} info={snapshot.runtime.tabs[tab.id]} space={spaceName(snapshot.state, tab)} open />
        ))}
      </div>
    </div>
  )
}

import { t, tp } from '@shared/i18n'