// The controls of Lucium's floating video window (shell/floating-video.ts), laid over the page in the window, all in one bar at the foot, as the
// 1.1.20 bar was: the time elapsed, the title of the video, the time left and the progress (a recorded video), then play or pause, the sound and its
// volume, −10 s and +10 s (a recorded video only) or « En direct » (which takes the stream back to its live edge when it is behind), the speed,
// « Garder au premier plan », full screen, « Revenir à l'onglet » and the close button. Nothing else is drawn over the picture, and the whole video
// moves the window. A small window keeps pause, the sound, full screen, « Revenir à l'onglet » and the close button. The bar shows as the pointer
// moves over the window and hides 2 s after it stops (shared/floating-video.ts, BarVisibility); what it shows comes from the main process.

import { useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type PointerEvent } from 'react'
import { hasDecimalComma, t } from '@shared/i18n'
import { api } from './api'
import { FULL_SCREEN_KEYS, FULL_SCREEN_KEYS_OUT, nextPlaybackRate } from '@shared/media-player'
import { PauseGlyph, PlayGlyph } from './media-glyphs'
import { SizedIcon } from './ui/SizedIcon'
import {
  BarVisibility,
  FLOATING_SEEK_SECONDS,
  canSeek,
  compactBar,
  floatingKeyCommand,
  playedShare,
  remainingText,
  clockText,
  soundCut,
  type DragPhase,
  type FloatingVideoCommand,
  type FloatingVideoState
} from '@shared/floating-video'

const rateText = (rate: number): string => (hasDecimalComma() ? String(rate).replace('.', ',') : String(rate))
const GLYPH = { width: 18, height: 18, viewBox: '0 0 20 20', 'aria-hidden': true, focusable: false } as const
const LINE = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const SoundGlyph = ({ cut }: { cut: boolean }) => <SizedIcon name={cut ? 'muted' : 'sound'} size={18} />
const JumpGlyph = ({ forward }: { forward: boolean }) => (
  <svg {...GLYPH}>
    <path d={forward ? 'M15.5 10a5.5 5.5 0 1 1-2-4.2M15.5 4v3.5H12' : 'M4.5 10a5.5 5.5 0 1 0 2-4.2M4.5 4v3.5H8'} {...LINE} />
    <text x="10" y="12.6" fontSize="6.5" textAnchor="middle" fill="currentColor" fontWeight="700">
      {FLOATING_SEEK_SECONDS}
    </text>
  </svg>
)
export interface FloatingVideoViewProps {
  state: FloatingVideoState | null
  /** The bar is on screen (the pointer moved over the window, a key was pressed, or the keyboard is in it). */
  visible: boolean
  /** The width of the window, in CSS pixels: under FLOATING_COMPACT_WIDTH the bar is the small one. */
  width: number
  act: (command: FloatingVideoCommand) => void
  /** The keyboard came into the bar or left it (the bar stays while it is in). */
  onKeyboard?: (inside: boolean) => void
  /** A drag of the volume slider started or ended (the bar stays while it lasts). */
  onSliding?: (sliding: boolean) => void
}

/** What the bar draws for a state: a function of its props, so that its labels, its states and its small form are tested without a window. */
export function FloatingVideoView({ state, visible, width, act, onKeyboard, onSliding }: FloatingVideoViewProps) {
  const facts = state?.facts ?? null
  const compact = compactBar(width)
  const live = facts?.live === true
  const playing = facts !== null && !facts.paused && !facts.ended
  const cut = state !== null && soundCut(state)
  const full = state?.fullscreen === true
  const share = facts ? playedShare(facts) : null
  const left = facts ? remainingText(facts) : null
  const keyboard = (inside: boolean) => (event: FocusEvent<HTMLElement>) => {
    // The keyboard only: a click also gives the button the focus, and the bar would then never hide.
    if (inside && !(event.target as HTMLElement).matches?.(':focus-visible')) return
    if (!inside && event.currentTarget.contains(event.relatedTarget as Node | null)) return
    onKeyboard?.(inside)
  }
  // The window is held by its video: it follows the pointer on the screen from the press to the release (the main process moves it). The pointer is
  // captured, so the drag goes on when it leaves the window, and the bar's own pointer events (hover, buttons) are not taken by a draggable region.
  const held = useRef<number | null>(null)
  const grab = (phase: DragPhase) => (event: PointerEvent<HTMLElement>) => {
    if (phase === 'start') {
      if (event.button !== 0) return
      held.current = event.pointerId
      event.currentTarget.setPointerCapture(event.pointerId)
    } else if (held.current !== event.pointerId) return
    // The capture ends with the release or the cancel by itself: the loss of it that follows finds nothing held and says nothing more.
    else if (phase === 'end') held.current = null
    act({ kind: 'drag', phase, x: event.screenX, y: event.screenY })
  }
  return (
    <div className={`fv${visible ? ' shown' : ''}${compact ? ' compact' : ''}`}>
      {/* The whole video moves the window (under the bar: its buttons and its slider are above it); a click on it does nothing, as before. */}
      <div className="fv-grab" aria-hidden="true" onPointerDown={grab('start')} onPointerMove={grab('move')} onPointerUp={grab('end')} onPointerCancel={grab('end')} onLostPointerCapture={grab('end')} />
      {/* Only the foot takes a shade, so that the white text reads over any picture: nothing is drawn at the top nor in the middle. */}
      <div className="fv-shade" aria-hidden="true" />
      {/* The handle that moves the frameless window: nothing is drawn in it. */}
      <div className="fv-top" aria-hidden="true" />
      {/* A group, not a toolbar: ← and → seek the video here (see the keys of the window), so they cannot also go from button to button. */}
      <div className="fv-bar" role="group" aria-label={t('floating-video.commandes')} onFocus={keyboard(true)} onBlur={keyboard(false)}>
        <div className="fv-foot">
          {!compact && facts !== null && (
            <>
              <div className="fv-line">
                {!live && (
                  <span className="fv-time" role="timer" aria-label={t('floating-video.temps')}>
                    {clockText(facts.currentTime)}
                  </span>
                )}
                <span className="fv-site" title={state?.title ?? state?.site}>{state?.title ?? state?.site}</span>
                {!live && <span className="fv-time">{left ?? ''}</span>}
              </div>
              {share !== null && canSeek(facts) ? (
                <input
                  type="range"
                  className="fv-seek"
                  min={0}
                  max={1}
                  step={0.001}
                  value={share}
                  style={{ '--fv-played': `${share * 100}%` } as CSSProperties}
                  aria-label={t('floating-video.position')}
                  aria-valuetext={`${clockText(facts.currentTime)} / ${clockText(facts.duration ?? 0)}`}
                  onChange={(event) => act({ kind: 'seekTo', fraction: Number(event.currentTarget.value) })}
                  onPointerDown={() => onSliding?.(true)}
                  onPointerUp={() => onSliding?.(false)}
                />
              ) : share !== null ? (
                <div className="fv-progress" aria-hidden="true">
                  <i style={{ width: `${share * 100}%` }} />
                </div>
              ) : null}
            </>
          )}
          {/* The order of the 1.1.20 bar: play, sound, −10 s and +10 s, the live edge; then the window's own buttons on the right. */}
          <div className="fv-controls">
            <button
              type="button"
              className="fv-icon fv-play"
              aria-label={playing ? t('floating-video.pause') : t('floating-video.lecture')}
              title={playing ? t('floating-video.pause-espace') : t('floating-video.lecture-espace')}
              aria-keyshortcuts="Space"
              disabled={facts === null}
              onClick={() => act({ kind: 'toggle' })}
            >
              {playing ? <PauseGlyph /> : <PlayGlyph />}
            </button>
            <span className="fv-sound">
              <button
                type="button"
                className="fv-icon"
                aria-label={cut ? t('floating-video.reactiver-le-son') : t('floating-video.couper-le-son')}
                title={cut ? t('floating-video.reactiver-le-son-m') : t('floating-video.couper-le-son-m')}
                aria-keyshortcuts="M"
                disabled={state === null}
                onClick={() => act({ kind: 'mute' })}
              >
                <SoundGlyph cut={cut} />
              </button>
              {!compact && (
                <input
                  type="range"
                  className="fv-slider"
                  min={0}
                  max={1}
                  step={0.05}
                  value={cut ? 0 : (facts?.volume ?? 1)}
                  aria-label={t('floating-video.volume')}
                  title={t('floating-video.volume-fleches')}
                  aria-keyshortcuts="ArrowUp ArrowDown"
                  disabled={facts === null}
                  onChange={(event) => act({ kind: 'volume', value: Number(event.currentTarget.value) })}
                  onPointerDown={() => onSliding?.(true)}
                  onPointerUp={() => onSliding?.(false)}
                />
              )}
            </span>
            {!compact && canSeek(facts) && (
              <button type="button" className="fv-icon" aria-label={t('floating-video.reculer-de-10-s')} title={t('floating-video.reculer-de-10-s-fleche')} aria-keyshortcuts="ArrowLeft" onClick={() => act({ kind: 'seek', seconds: -FLOATING_SEEK_SECONDS })}>
                <JumpGlyph forward={false} />
              </button>
            )}
            {!compact && canSeek(facts) && (
              <button type="button" className="fv-icon" aria-label={t('floating-video.avancer-de-10-s')} title={t('floating-video.avancer-de-10-s-fleche')} aria-keyshortcuts="ArrowRight" onClick={() => act({ kind: 'seek', seconds: FLOATING_SEEK_SECONDS })}>
                <JumpGlyph forward />
              </button>
            )}
            {!compact && live && (
              facts?.behindLive ? (
                <button type="button" className="fv-live behind" onClick={() => act({ kind: 'live' })}>
                  {t('floating-video.revenir-au-direct')}
                </button>
              ) : (
                <span className="fv-time">{t('floating-video.en-direct')}</span>
              )
            )}
            <span className="fv-spacer" />
            {!compact && facts !== null && !live && (
              <button type="button" className="fv-rate" aria-label={t('floating-video.vitesse', { rate: rateText(facts.rate) })} title={t('floating-video.vitesse', { rate: rateText(facts.rate) })} onClick={() => act({ kind: 'rate', value: nextPlaybackRate(facts.rate) })}>
                {rateText(facts.rate)}×
              </button>
            )}
            {!compact && (
              <button type="button" className="fv-icon" aria-label={t('floating-video.premier-plan')} title={t('floating-video.premier-plan')} aria-pressed={state?.pinned === true} disabled={state === null} onClick={() => act({ kind: 'pin' })}>
                <SizedIcon name="pin" size={16} />
              </button>
            )}
            <button
              type="button"
              className="fv-icon"
              aria-label={full ? t('floating-video.quitter-le-plein-ecran') : t('floating-video.plein-ecran')}
              title={full ? t('floating-video.quitter-le-plein-ecran-echap') : t('floating-video.plein-ecran-f')}
              aria-keyshortcuts={full ? FULL_SCREEN_KEYS_OUT : FULL_SCREEN_KEYS}
              aria-pressed={full}
              disabled={state === null}
              onClick={() => act({ kind: 'fullscreen', on: !full })}
            >
              <SizedIcon name={full ? 'compact' : 'expand'} size={16} />
            </button>
            <button type="button" className="fv-icon" aria-label={t('floating-video.revenir-a-l-onglet')} title={t('floating-video.revenir-a-l-onglet')} onClick={() => act({ kind: 'back' })}>
              <SizedIcon name="app-window" size={16} />
            </button>
            <button type="button" className="fv-icon" aria-label={t('floating-video.fermer')} title={t('floating-video.fermer')} onClick={() => act({ kind: 'close' })}>
              <SizedIcon name="close" size={13} />
            </button>
          </div>
        </div>
      </div>
      {facts === null && (
        <div className="fv-search" role="status">
          <span className="fv-spinner" aria-hidden="true" />
          <span>
            <b>{t('floating-video.recherche-de-la-video')}</b>
            <small>{t('floating-video.lancez-la-lecture')}</small>
          </span>
        </div>
      )}
    </div>
  )
}

/** The bar in its window: the state the main process sends, the pointer, the keys, and the size of the window. */
export function FloatingVideoBar({ act }: { act: (command: FloatingVideoCommand) => void }) {
  const [state, setState] = useState<FloatingVideoState | null>(null)
  const [visible, setVisible] = useState(false)
  const [width, setWidth] = useState(() => window.innerWidth)
  const visibility = useMemo(() => new BarVisibility(setVisible), [])
  // The keys read the latest state without the listener being made again at each one.
  const latest = useRef<FloatingVideoState | null>(null)
  latest.current = state

  useEffect(() => api().onFloatingVideoState(setState), [])
  // Once read, the video is read again only while the bar is on screen: a window nobody looks at costs nothing. Kept after the subscription above:
  // this first message is what has the state sent to a bar that just mounted.
  useEffect(() => act({ kind: 'watch', on: visible }), [visible, act])
  useEffect(() => {
    document.title = state?.site ? t('floating-video.titre', { site: state.site }) : t('floating-video.titre-sans-site')
  }, [state?.site])
  useEffect(() => {
    const resized = () => setWidth(window.innerWidth)
    const moved = () => visibility.moved()
    const left = () => visibility.left()
    // A button the keyboard reached, not one the pointer just clicked: after a click on « Couper le son », Space still plays or pauses.
    const keyboardOnButton = (target: HTMLElement | null): boolean => target instanceof HTMLButtonElement && target.matches(':focus-visible')
    const key = (event: KeyboardEvent) => {
      visibility.moved()
      const target = event.target as HTMLElement | null
      const command = floatingKeyCommand({ key: event.key, meta: event.metaKey, ctrl: event.ctrlKey, alt: event.altKey, onSlider: target instanceof HTMLInputElement && target.type === 'range', onButton: keyboardOnButton(target), fullscreen: latest.current?.fullscreen === true }, latest.current?.facts ?? null)
      if (!command) return
      // The key is the bar's: the page behind must not scroll or act on it. (Space on a button gives no command: it presses the button.)
      event.preventDefault()
      act(command)
    }
    window.addEventListener('resize', resized)
    document.addEventListener('mousemove', moved)
    document.documentElement.addEventListener('mouseleave', left)
    document.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('resize', resized)
      document.removeEventListener('mousemove', moved)
      document.documentElement.removeEventListener('mouseleave', left)
      document.removeEventListener('keydown', key)
      visibility.dispose()
    }
  }, [visibility, act])

  return <FloatingVideoView state={state} visible={visible} width={width} act={act} onKeyboard={(inside) => visibility.hold(inside)} onSliding={(sliding) => visibility.hold(sliding)} />
}
