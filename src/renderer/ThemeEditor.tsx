// The theme panel of a space, in three tabs: « Thème » (light or dark, the ready themes as cards, all of them once « Les 20 thèmes » is open, and the
// styles kept), « Couleur » (the colour, hue, texture and the advanced controls) and « Arrière-plan » (ThemeBackground.tsx). The alert of a colour that
// does not read and « Appliquer à tous les espaces » (done by « Terminé ») stay under the three. The sidebar behind the panel is the live preview, of what is chosen and of the
// theme under the pointer or the focus: the changes reach the main process at most once per frame. "Terminé" keeps them; "Annuler", Escape and
// "Réinitialiser" (in the « ⋯ » menu, with « Importer un style… ») go back to the theme the panel opened with.

import { ThemeStyles } from './ThemeStyles'
import { SizedIcon } from './ui/SizedIcon'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { t } from '@shared/i18n'
import { radioGroupKeys } from './radio-keys'
import { LIGHTNESS_RANGE, OVERLAYS, cleanTheme, colorAtPadPoint, hexToHsl, hslToHex, padPointOf, themeHue, withColorAt, type Appearance, type Overlay, type SpaceTheme } from '@shared/theme'
import { encodeThemeCode, parseThemeCode } from '@shared/theme-code'
import { NAMED_COLORS } from '@shared/theme-colors'
import { hueOfTheme, huePatch, noisePatch, overlayPatch } from '@shared/theme-controls'
import { THEME_STYLES_MAX } from '@shared/theme-styles'
import { currentChoice, featuredChoices, flatChoices, themeGroups, type ThemeChoice } from '@shared/theme-list'
import { appearanceLabel } from '@shared/space-customize'
import { builtinBackground } from '@shared/builtin-backgrounds'
import { userFileBackground, type AutoVeilLook } from '@shared/auto-veil'
import { nextRowIndex } from '@shared/panel-keys'
import { platformOf } from '@shared/platform'
import { api, useSnapshot } from './api'
import { startDrag } from './drag'
import { useFirstKnown } from './first-known'
import { ContrastNote } from './ContrastNote'
import { ThemeBackground } from './ThemeBackground'
import { MenuButton } from './ui/MenuButton'
import { Select } from './ui/Select'
import './templates/primitives.css'
import './theme-editor.css'

const OVERLAY_LABELS: Record<Overlay, string> = {
  get none() { return t('appearance-settings.aucune') },
  get grain() { return t('theme-panel.grain') },
  get fine() { return t('theme-panel.fine') },
  get coarse() { return t('theme-editor.grossiere') }
}
const APPEARANCES: readonly Appearance[] = ['auto', 'light', 'dark']
/** The words on the segment of the header, short (the full ones are the names of the buttons). */
const SHORT_APPEARANCE: Record<Appearance, () => string> = { auto: () => t('theme-panel.auto'), light: () => t('menu.clair'), dark: () => t('menu.sombre') }

export const THEME_TABS = ['theme', 'color', 'background'] as const
export type ThemeTab = (typeof THEME_TABS)[number]
const TAB_LABELS: Record<ThemeTab, () => string> = { theme: () => t('theme-panel.onglet-theme'), color: () => t('theme-panel.couleur'), background: () => t('theme-panel.onglet-arriere-plan') }

const PAD_SIZE = 340
const COPIED_MS = 1500

/**
 * The theme being edited. Changes show at once (the sidebar behind the panel is the live preview) and reach the main
 * process at most once per frame, merged into one patch so a fast drag never queues a backlog of IPC calls.
 */
function useThemeDraft(spaceId: string, saved: SpaceTheme) {
  const [draft, setDraft] = useState<SpaceTheme | null>(null)
  const working = useRef(saved)
  const queued = useRef<Partial<SpaceTheme> | null>(null)
  const frame = useRef(0)
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Without a draft in progress the saved theme is the truth (it can also change from elsewhere).
  if (!draft) working.current = saved

  const flush = () => {
    frame.current = 0
    const patch = queued.current
    queued.current = null
    if (!patch) return
    void api()
      .dispatch({ type: 'space/update', id: spaceId, patch: { theme: patch } })
      .finally(() => {
        if (queued.current) return
        // The snapshot normally lands before this; the timer is only a fallback so a stale draft cannot stick.
        settle.current = setTimeout(() => setDraft(null), 300)
      })
  }

  const change = (patch: Partial<SpaceTheme>) => {
    if (settle.current) clearTimeout(settle.current)
    const next = cleanTheme({ ...working.current, ...patch }, working.current)
    working.current = next
    setDraft(next)
    queued.current = { ...queued.current, ...patch }
    if (!frame.current) frame.current = requestAnimationFrame(flush)
  }

  // Another theme only looked at (pointer or focus on a ready theme): the main process draws it and writes nothing, so a panel closed, a space
  // locked or a window shut has nothing to give back.
  const looking = useRef(false)
  const look = (next?: SpaceTheme) =>
    void api()
      .themeCode({ kind: 'preview', spaceId, ...(next ? { theme: next } : {}) })
      .catch((error: unknown) => console.warn('[theme] preview failed:', error))
  const preview = (next: SpaceTheme) => {
    looking.current = true
    look(next)
  }
  const endPreview = () => {
    if (!looking.current) return
    looking.current = false
    look()
  }

  /** Sends what is waiting now (the panel is about to close: a frame that has not come yet would be lost). */
  const flushNow = () => {
    if (!frame.current) return
    cancelAnimationFrame(frame.current)
    flush()
  }

  useEffect(
    () => () => {
      endPreview()
      flushNow()
      if (settle.current) clearTimeout(settle.current)
    },
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  // As soon as the saved theme catches up with the draft, hand control back to it.
  useEffect(() => {
    if (draft && !queued.current && JSON.stringify(saved) === JSON.stringify(draft)) setDraft(null)
  }, [saved, draft])

  const theme = draft ?? saved
  return { theme, change, preview, endPreview, flushNow }
}

function Segmented<T extends string>({ value, options, labels, onChange, label }: { value: T; options: readonly T[]; labels: Record<T, string>; onChange: (value: T) => void; label: string }) {
  return (
    <div className="segmented" role="radiogroup" onKeyDown={radioGroupKeys} aria-label={label}>
      {options.map((option) => (
        <button key={option} role="radio" aria-checked={option === value} className={option === value ? 'current' : ''} onClick={() => onChange(option)}>
          {labels[option]}
        </button>
      ))}
    </div>
  )
}

/** The grid of dots behind the colour dots: each dot shows the colour a position would give. Drawn once. */
function PadGrid() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current
    const context = el?.getContext('2d')
    if (!el || !context) return
    const ratio = window.devicePixelRatio || 1
    el.width = PAD_SIZE * ratio
    el.height = PAD_SIZE * ratio
    context.scale(ratio, ratio)
    for (let x = 4; x < PAD_SIZE; x += 6) {
      for (let y = 4; y < PAD_SIZE; y += 6) {
        context.fillStyle = colorAtPadPoint(x / PAD_SIZE, y / PAD_SIZE, 0.6)
        context.globalAlpha = 0.5
        context.beginPath()
        context.arc(x, y, 0.9, 0, Math.PI * 2)
        context.fill()
      }
    }
  }, [])
  return <canvas ref={canvas} className="pad-grid" width={PAD_SIZE} height={PAD_SIZE} aria-hidden="true" />
}

/**
 * The colour pad: one dot per base colour, the first one big. With a derived harmony only the first moves; the others follow it.
 * Dragging changes a colour's hue (along) and lightness (up and down) and keeps its saturation.
 */
function ColorPad({ theme, onMove }: { theme: SpaceTheme; onMove: (index: number, hex: string) => void }) {
  const pad = useRef<HTMLDivElement>(null)
  const free = theme.harmony === 'custom'

  return (
    <div
      ref={pad}
      className="color-pad"
      style={{ width: PAD_SIZE, height: PAD_SIZE }}
      role="group"
      aria-label={t('theme-editor.pave-de-couleurs')}
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest('button')) return
        event.preventDefault()
        const rect = pad.current!.getBoundingClientRect()
        const at = (e: { clientX: number; clientY: number }) => ({ x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height })
        const start = at(event)
        // Grab the nearest dot when they are all free; otherwise the primary colour is the only one that moves.
        let index = 0
        if (free) {
          const distance = (i: number) => {
            const p = padPointOf(theme.baseColors[i]!)
            return Math.hypot(p.x - start.x, p.y - start.y)
          }
          index = theme.baseColors.map((_, i) => i).sort((a, b) => distance(a) - distance(b))[0]!
        }
        const saturation = Math.max(0.35, hexToHsl(theme.baseColors[index]!).s)
        const move = (e: { clientX: number; clientY: number }) => {
          const p = at(e)
          onMove(index, colorAtPadPoint(p.x, p.y, saturation))
        }
        move(event)
        startDrag(move)
      }}
    >
      <PadGrid />
      {theme.baseColors.map((color, index) => {
        const p = padPointOf(color)
        const movable = free || index === 0
        return (
          <span
            key={index}
            className={`pad-dot ${index === 0 ? 'primary' : ''} ${movable ? '' : 'derived'}`}
            style={{ left: p.x * PAD_SIZE, top: p.y * PAD_SIZE, background: color }}
          />
        )
      })}
    </div>
  )
}

/** The pastille of a choice in the list. Only values of the tables (shared/theme-presets.ts) or of a validated theme reach the style. */
const swatchStyle = (choice: ThemeChoice): CSSProperties => ({ background: choice.swatch })

/** `allOpen` draws the panel with every theme already open, `initialTab` on one of its tabs (a test). */
export function ThemeEditor({ spaceId, from, allOpen = false, initialTab = 'theme' }: { spaceId: string; from?: 'space'; allOpen?: boolean; initialTab?: ThemeTab }) {
  const [tab, setTab] = useState<ThemeTab>(initialTab)
  // Ticked, « Terminé » gives the theme to every space; « Annuler » and Escape leave the other spaces alone.
  const [everywhere, setEverywhere] = useState(false)
  const snapshot = useSnapshot()
  const space = snapshot?.state.spaces.find((s) => s.id === spaceId)
  // While a theme is only looked at, the snapshot shows it on the space: the panel goes on editing the theme that is saved.
  const saved = snapshot?.themePreview?.spaceId === spaceId ? snapshot.themePreview.saved : space?.theme
  // What the theme and media background were when the panel opened: "Réinitialiser" and Escape go back to them.
  const original = useRef<SpaceTheme | null>(null)
  // Taken once: a space that had no background when the panel opened goes back to none, whatever was added since.
  const originalBackground = useFirstKnown(space !== undefined, space?.background)
  if (saved && !original.current) original.current = saved
  const [hexInput, setHexInput] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [allShown, setAllShown] = useState(allOpen)
  const [rover, setRover] = useState<string | null>(null)
  const [pasted, setPasted] = useState('')
  const [codeNotice, setCodeNotice] = useState<{ text: string; ok: boolean } | null>(null)
  const [copied, setCopied] = useState<'color' | 'code' | null>(null)
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const { theme, change, preview, endPreview, flushNow } = useThemeDraft(spaceId, saved ?? cleanTheme(null))

  const close = () => {
    endPreview()
    flushNow()
    void api().closeOverlay()
  }
  const restoreBackground = () => {
    void api().dispatch({ type: 'space/update', id: spaceId, patch: { background: originalBackground.current ? { ...originalBackground.current } : undefined } })
  }
  // Escape goes back to the theme and background the panel opened with (and says so in the foot): the sidebar behind showed every step, so nothing is asked.
  const cancel = () => {
    endPreview()
    if (original.current) change(original.current)
    restoreBackground()
    close()
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !event.defaultPrevented && cancel()
    window.addEventListener('keydown', onKey)
    card.current?.focus()
    return () => {
      window.removeEventListener('keydown', onKey)
      if (copiedTimer.current) clearTimeout(copiedTimer.current)
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!snapshot || !space || !saved) return null

  const groups = themeGroups(snapshot.state.spaces, space.id)
  const choices = flatChoices(groups)
  const current = currentChoice(groups, theme)
  const readyCount = choices.filter((choice) => choice.id.startsWith('ready:')).length
  // The window is one flat colour (§ 18.3): only the first colour of a theme is edited.
  const index = 0
  const color = theme.baseColors[index]!
  const hsl = hexToHsl(color)
  const free = theme.harmony === 'custom'
  // A bar filled with the colour of the theme follows it; a plain colour of its own (brought by a space file) stays as it is.
  const recolor = (patch: Partial<SpaceTheme>) => {
    change(patch)
    const next = patch.baseColors?.[0]?.toLowerCase()
    const background = space.background
    if (next && background?.type === 'color' && background.value === theme.baseColors[0]?.toLowerCase() && next !== background.value) {
      void api().dispatch({ type: 'space/update', id: spaceId, patch: { background: { type: 'color', value: next } } })
    }
  }
  const moveColor = (i: number, hex: string) => {
    const patch = withColorAt(theme, i, hex)
    if (patch) recolor(patch)
  }
  const canEditSelected = free || index === 0
  const themeCode = encodeThemeCode(theme)
  const primary = theme.baseColors[0]?.toLowerCase()

  // A request the main process did not answer (it threw, or the channel failed): said in the line of the panel, with the cause in the console.
  // Without this the button would do nothing and say nothing.
  const told = (what: string, work: Promise<void>) =>
    void work.catch((error: unknown) => {
      console.warn(`[theme] ${what} failed:`, error)
      setCodeNotice({ text: t('theme-editor.l-action-n-a-pas-abouti'), ok: false })
    })
  // The shell owns the clipboard: a copy or a paste is a request, answered with the sentence to show.
  const copyText = async (text: string, what: 'color' | 'code') => {
    const reply = await api().themeCode({ kind: 'copy', text })
    setCodeNotice(reply.ok ? null : { text: reply.message, ok: false })
    if (!reply.ok) return
    setCopied(what)
    if (copiedTimer.current) clearTimeout(copiedTimer.current)
    copiedTimer.current = setTimeout(() => setCopied(null), COPIED_MS)
  }
  const pasteText = async (text?: string) => {
    const reply = await api().themeCode({ kind: 'paste', spaceId, ...(text === undefined ? {} : { text }) })
    setCodeNotice({ text: reply.message, ok: reply.ok })
    if (!reply.ok) return
    setPasted('')
  }
  const applyToAll = async () => {
    // The draft is sent along: the last move of a slider may not have reached the saved theme yet.
    const reply = await api().themeCode({ kind: 'apply-all', spaceId, theme })
    setCodeNotice(reply.ok ? null : { text: reply.message, ok: false })
    return reply.ok
  }
  // The panel stays open on a refusal: its line says why the other spaces did not change.
  const done = () => {
    if (!everywhere || snapshot.state.spaces.length < 2) return close()
    told('applying the theme to every space', applyToAll().then((ok) => void (ok && close())))
  }
  const onTabKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = THEME_TABS[(THEME_TABS.indexOf(tab) + step + THEME_TABS.length) % THEME_TABS.length]!
    setTab(next)
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus()
  }
  const changeBackground = (media: { filename: string; mimeType: string; look?: AutoVeilLook } | null) => {
    if (!media) {
      void api().dispatch({ type: 'space/update', id: spaceId, patch: { background: undefined } })
      return
    }
    void api().dispatch({
      type: 'space/update',
      id: spaceId,
      patch: {
        // A video of Lucium comes with its look (veil, text colour, shadow), in the same update; a file of the user's with the look measured from it,
        // or the one set by hand it replaces (as in Personnaliser l'espace).
        background: builtinBackground(media.filename) ?? userFileBackground(space.background, media)
      }
    })
  }
  const takeSiteColor = async () => {
    const hex = await api().siteColor()
    if (!hex) return setNotice(t('theme-editor.cette-page-ne-declare-pas-de-couleur'))
    setNotice('')
    moveColor(0, hex)
  }

  const choose = (choice: ThemeChoice) => {
    // Written first, then the look ends: the other way round shows the old theme for an instant.
    recolor(choice.theme)
    flushNow()
    endPreview()
    setRover(choice.id)
  }
  // The cards hold one tab stop.
  const featured = featuredChoices(choices, current?.id)
  const drawn = allShown ? choices : featured
  const rovingId = rover && drawn.some((choice) => choice.id === rover) ? rover : (drawn.find((choice) => choice.id === current?.id)?.id ?? drawn[0]?.id)
  const onListKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // Left and right walk the cards as up and down do.
    const key = event.key === 'ArrowRight' ? 'ArrowDown' : event.key === 'ArrowLeft' ? 'ArrowUp' : event.key
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return
    const buttons = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const to = buttons[nextRowIndex(at, buttons.length, key)]
    if (!to) return
    event.preventDefault()
    to.focus()
    to.scrollIntoView?.({ block: 'nearest' })
  }

  const themeButton = (choice: ThemeChoice, withAppearance: boolean) => (
    <button
      key={choice.id}
      type="button"
      className="tp-theme"
      aria-pressed={current?.id === choice.id}
      tabIndex={choice.id === rovingId ? 0 : -1}
      onMouseEnter={() => preview(choice.theme)}
      onFocus={() => {
        preview(choice.theme)
        setRover(choice.id)
      }}
      onClick={() => choose(choice)}
    >
      <i style={swatchStyle(choice)} aria-hidden="true" />
      <span>{choice.name}</span>
      {withAppearance && <small>{choice.appearance === 'auto' ? t('menu.automatique') : choice.appearance === 'dark' ? t('menu.sombre') : t('menu.clair')}</small>}
    </button>
  )

  return (
    <div ref={card} tabIndex={-1} className="theme-pop tk-panel tk-hue" role="dialog" aria-label={t('cmd.modifier-le-theme-de-l-espace')} style={{ '--hue': themeHue(theme) } as CSSProperties}>
      <div className="tp-head">
        {from === 'space' && (
          <button
            type="button"
            className="tk-btn quiet tp-back"
            title={t('theme-panel.retour-a-personnaliser-l-espace')}
            aria-label={t('theme-panel.retour-a-personnaliser-l-espace')}
            onClick={() => {
              flushNow()
              void api().openOverlay({ panel: 'space', spaceId })
            }}
          >
            <SizedIcon name="chevron-left" size={14} />
          </button>
        )}
        <h2 title={space.name}>{t('theme-panel.titre', { name: space.name })}</h2>
        <MenuButton
          className="tp-menu"
          variant="text"
          end
          buttonLabel={t('theme-panel.autres-actions')}
          entries={[
            { id: 'reset', label: t('theme-panel.reinitialiser') },
            { id: 'site', label: t('theme-panel.couleur-du-site') },
            { id: 'import', label: t('theme-styles.importer'), disabled: snapshot.state.themeStyles.length >= THEME_STYLES_MAX }
          ]}
          onChoose={(id) => {
            if (id === 'import') {
              setCodeNotice(null)
              return told('importing a style', api().themeCode({ kind: 'import-style' }).then((reply) => void (reply.message && setCodeNotice({ text: reply.message, ok: reply.ok }))))
            }
            if (id === 'site') return told('reading the colour of the site', takeSiteColor())
            if (original.current) change(original.current)
            restoreBackground()
          }}
        >
          ⋯
        </MenuButton>
      </div>

      <div className="tp-tabs" role="tablist" aria-label={t('cmd.modifier-le-theme-de-l-espace')} onKeyDown={onTabKey}>
        {THEME_TABS.map((id) => (
          <button key={id} type="button" role="tab" data-tab={id} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>
            {TAB_LABELS[id]()}
          </button>
        ))}
      </div>

      {/* The three panels stay in the document, hidden: a name being typed or a list opened is still there on the way back. */}
      <div className="tp-panel" role="tabpanel" aria-label={TAB_LABELS.theme()} hidden={tab !== 'theme'}>
        <div className="tp-mode">
          <span>{t('theme-panel.mode')}</span>
          <div className="ip-seg" role="group" aria-label={t('menu.apparence')}>
            {APPEARANCES.map((appearance) => (
              <button key={appearance} type="button" aria-pressed={theme.appearance === appearance} aria-label={appearanceLabel(appearance)} onClick={() => change({ appearance })}>
                {SHORT_APPEARANCE[appearance]()}
              </button>
            ))}
          </div>
        </div>
        <div
          ref={list}
          className={`tp-list${allShown ? ' all' : ''}`}
          role="group"
          aria-label={t('theme-panel.liste-des-themes')}
          title={t('theme-panel.apercu-au-survol')}
          onKeyDown={onListKey}
          onMouseLeave={endPreview}
          onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && endPreview()}
        >
          {allShown ? (
            groups.map((group) => (
              <section key={group.id}>
                <h3 className="tp-group">{group.id === 'dark' ? t('theme-panel.sombres') : group.id === 'light' ? t('theme-panel.clairs') : t('theme-panel.mes-themes')}</h3>
                <div className="tp-grid">{group.choices.map((choice) => themeButton(choice, group.id === 'mine'))}</div>
              </section>
            ))
          ) : (
            <div className="tp-grid">{featured.map((choice) => themeButton(choice, false))}</div>
          )}
        </div>
        <button type="button" className="tp-link tp-all tp-ready" aria-expanded={allShown} onClick={() => setAllShown((shown) => !shown)}>
          {t('theme-panel.les-n-themes', { count: readyCount })}
          <SizedIcon name="chevron-right" size={11} turn={allShown ? 90 : 0} />
        </button>
        <ThemeStyles styles={snapshot.state.themeStyles} theme={theme} choose={(next) => { recolor(next); flushNow(); endPreview() }} preview={preview} endPreview={endPreview} />
      </div>

      <div className="tp-panel" role="tabpanel" aria-label={TAB_LABELS.color()} hidden={tab !== 'color'}>
      <div className="tp-label">{t('theme-panel.couleur')}</div>
      <div className="tp-swatches" role="group" aria-label={t('theme-panel.couleur-de-depart')}>
        {NAMED_COLORS.map((named) => (
          <button key={named.id} type="button" className="tp-swatch" style={{ '--c': named.hex } as CSSProperties} title={named.name()} aria-label={named.name()} aria-pressed={primary === named.hex} onClick={() => moveColor(0, named.hex)} />
        ))}
      </div>
      <div className="tp-sliders">
        <label>
          {t('theme-panel.teinte')}
          <input
            type="range"
            min={0}
            max={359}
            value={hueOfTheme(theme)}
            disabled={!canEditSelected && index !== 0}
            aria-label={t('theme-panel.teinte')}
            onChange={(event) => {
              const patch = huePatch(theme, Number(event.target.value))
              if (patch) change(patch)
            }}
          />
        </label>
        {/* A div, not a label: a click on a row of the list would bubble to a label and press the button again, which reopens the list. */}
        <div className="tp-field">
          {t('theme-panel.texture')}
          <Select<Overlay> label={t('theme-panel.texture')} value={theme.overlay} onChange={(overlay) => change(overlayPatch(theme, overlay))} options={OVERLAYS.map((overlay) => ({ value: overlay, label: OVERLAY_LABELS[overlay] }))} />
        </div>
      </div>

      <details className="theme-advanced">
        <summary>{t('theme-editor.controles-de-couleur-avances')}</summary>
        {/* The window is one flat colour (§ 18.3): only the first colour is edited. The other colours and the gradient settings of a saved theme stay in its data, read and written back unchanged. */}
        <ColorPad theme={{ ...theme, baseColors: [theme.baseColors[0]!] }} onMove={moveColor} />
        <label>
          {t('theme-panel.code-couleur')}
          <span className="code-row">
            <input
              className="tk-field"
              value={hexInput ?? color}
              disabled={!canEditSelected}
              spellCheck={false}
              onChange={(e) => {
                setHexInput(e.target.value)
                // A code pasted without its "#" counts too; only six digits apply, so a half-typed code never moves the colour.
                const text = e.target.value.trim()
                const typed = /^#?[0-9a-f]{6}$/i.test(text) ? parseThemeCode(text) : null
                if (typed?.ok && typed.kind === 'color') moveColor(index, typed.color)
              }}
              onBlur={() => setHexInput(null)}
            />
            <button type="button" className="tk-btn" onClick={() => told('copying the colour', copyText(color, 'color'))}>
              {copied === 'color' ? t('theme-editor.copie') : t('menu.copier')}
            </button>
          </span>
        </label>
        <label>
          {t('theme-panel.saturation', { value: Math.round(hsl.s * 100) })}
          <input className="hue-slider zoom-slider" type="range" min={0} max={100} disabled={!canEditSelected} value={Math.round(hsl.s * 100)} onChange={(e) => moveColor(index, hslToHex({ ...hsl, s: Number(e.target.value) / 100 }))} />
        </label>
        {/* The pad sets the lightness with the pointer only (up and down); this slider is the way of the keyboard, over the same range. */}
        <label>
          {t('theme-panel.luminosite', { value: Math.round(hsl.l * 100) })}
          <input
            className="hue-slider zoom-slider"
            type="range"
            min={LIGHTNESS_RANGE.min}
            max={LIGHTNESS_RANGE.max}
            disabled={!canEditSelected}
            value={Math.round(hsl.l * 100)}
            onChange={(e) => moveColor(index, hslToHex({ ...hsl, l: Number(e.target.value) / 100 }))}
          />
        </label>
        <label>
          {t('theme-panel.quantite-de-texture', { value: Math.round(theme.noise * 100) })}
          <input className="hue-slider zoom-slider" type="range" min={0} max={100} value={Math.round(theme.noise * 100)} onChange={(e) => change(noisePatch(theme, Number(e.target.value) / 100))} />
        </label>
        <label className="inline">
          <input type="checkbox" checked={theme.vibrant} onChange={(e) => change({ vibrant: e.target.checked })} /> {t('theme-panel.couleurs-vives')}
        </label>
        <div className="tp-label">{t('theme-editor.translucidite')}</div>
        <Segmented value={theme.translucency} options={['light', 'dark'] as const} labels={{ get light() { return t('theme-panel.claire') }, get dark() { return t('menu.sombre') } }} label={t('theme-editor.translucidite')} onChange={(translucency) => change({ translucency })} />
        <div className="tp-label">{t('theme-editor.code-du-theme')}</div>
        <div className="code-row">
          <input className="tk-field code-text" readOnly value={themeCode} aria-label={t('theme-editor.code-du-theme')} spellCheck={false} onFocus={(e) => e.currentTarget.select()} />
          <button type="button" className="tk-btn" onClick={() => told('copying the code of the theme', copyText(themeCode, 'code'))}>
            {copied === 'code' ? t('theme-editor.copie') : t('menu.copier')}
          </button>
        </div>
        <div className="code-row">
          <input
            className="tk-field code-text"
            value={pasted}
            placeholder={t('theme-editor.coller-un-code-de-theme-ou-une-couleur')}
            aria-label={t('theme-editor.coller-un-code-de-theme')}
            spellCheck={false}
            maxLength={400}
            onChange={(e) => setPasted(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              // An empty field pastes the clipboard, like the button.
              told('pasting a code', pasteText(pasted.trim() ? pasted : undefined))
            }}
          />
          <button type="button" className="tk-btn" onClick={() => told('pasting a code', pasteText(pasted.trim() ? pasted : undefined))}>
            {t('menu.coller')}
          </button>
        </div>
      </details>
      </div>

      <div className="tp-panel" role="tabpanel" aria-label={TAB_LABELS.background()} hidden={tab !== 'background'}>
      <ThemeBackground
        space={space}
        color={color.toLowerCase()}
        onMediaChange={changeBackground}
        onBackgroundChange={(background) => void api().dispatch({ type: 'space/update', id: spaceId, patch: { background } })}
        onPositionChange={(x, y) => void api().dispatch({ type: 'space/background-position', id: spaceId, x, y })}
        forceReduceMotion={snapshot.state.settings.forceReduceMotion}
        platform={platformOf(snapshot.platform)}
      />
      </div>

      <ContrastNote theme={theme} warningClass="tp-note warning" onFix={(hex, appearance) => recolor({ ...withColorAt(theme, 0, hex), appearance })} />


      {notice && (
        <p className="tp-note warning" role="status">
          {notice}
        </p>
      )}
      {codeNotice && (
        <p className={`tp-note ${codeNotice.ok ? '' : 'warning'}`} role="status">
          {codeNotice.text}
        </p>
      )}
      <div className="tp-foot">
        <label className="tp-everywhere">
          <input type="checkbox" checked={everywhere} disabled={snapshot.state.spaces.length < 2} onChange={(event) => setEverywhere(event.target.checked)} />
          {t('theme-panel.appliquer-a-tous-les-espaces')}
        </label>
        <span className="tp-spacer" />
        <button type="button" className="tk-btn quiet" onClick={cancel}>
          {t('theme-styles.annuler')}
        </button>
        <button type="button" className="tk-btn primary" onClick={done}>
          {t('templates.termine')}
        </button>
      </div>
    </div>
  )
}
