// Mon Lucium: the ready styles, the colours of the spaces and whether they read, and the appearance as a file. Everything stays on this computer. A
// change made here is written with the usual actions (`settings/update`, `space/apply-themes`), and can be taken back: by the « Annuler » of the
// notice, and by « Revenir à l'apparence d'avant » while nothing else has changed it (kept in memory, for the time the window is open).

import { useContext, useState, type CSSProperties } from 'react'
import { ACCENT_COLORS, accentName } from '@shared/accent'
import { appearanceOf, chainApplied, correctedTheme, importPlan, lookOf, READY_STYLES, readyLook, sameLook, stillApplied, undoOf, type AppearanceState, type ImportPlan, type Look, type SpaceChange } from '@shared/appearance'
import { t, tp } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { encodeThemeCode, type ThemeReply } from '@shared/theme-code'
import { themeColorName } from '@shared/theme-colors'
import { spaceReadability } from '@shared/theme-roles'
import { api } from './api'
import { NoticeContext } from './settings-context'
import { Dialog, Group, Place, Row } from './settings-parts'
import { SpaceMark } from './SpaceMark'
import { useSystemDark } from './system-dark'
import './look-settings.css'

/** The last change made here, and the way back from it. */
let applied: { before: AppearanceState; after: AppearanceState } | null = null

const write = (to: { look: Partial<Look>; themes: AppearanceState['themes'] }): void => {
  if (Object.keys(to.look).length > 0) void api().dispatch({ type: 'settings/update', patch: to.look })
  if (to.themes.length > 0) void api().dispatch({ type: 'space/apply-themes', entries: to.themes })
}

/** Writes an appearance and says it, with « Annuler ». */
function useApply() {
  const notify = useContext(NoticeContext)
  return (state: UiSnapshot['state'], before: AppearanceState, after: AppearanceState, message: string) => {
    const previous = applied
    applied = chainApplied(previous, state, before, after)
    write(after)
    notify?.({
      text: message,
      undo: () => {
        notify(null)
        // The state of the moment of « Annuler », not of the change: what was chosen since stays.
        void api()
          .getSnapshot()
          .then((now) => {
            applied = previous
            write(undoOf(now.state, before, after))
          })
          .catch((error: unknown) => {
            console.error('[appearance] undo failed:', error)
            notify({ text: t('theme-editor.l-action-n-a-pas-abouti') })
          })
      }
    })
  }
}

// ---------- the ready styles ----------

const schemeName = (scheme: Look['interfaceAppearance']): string => (scheme === 'auto' ? t('menu.automatique') : scheme === 'dark' ? t('menu.sombre') : t('menu.clair'))

const densityName = (density: Look['density']): string => (density === 'compact' ? t('settings.densite-compacte') : density === 'airy' ? t('settings.densite-aeree') : t('settings.densite-standard'))
const shapeName = (shape: Look['shape']): string => (shape === 'sharp' ? t('settings.forme-nette') : t('settings.forme-arrondie'))

const summaryOf = (look: Look): string => t('styles.summary', { scheme: schemeName(look.interfaceAppearance), accent: accentName(look.accentColor), side: t(look.sidebarRight ? 'styles.side-right' : 'styles.side-left') })

/** The little window of a card: the side of the sidebar, the scheme and the accent. */
function StyleDrawing({ look }: { look: Look }) {
  const accent = ACCENT_COLORS[look.accentColor]
  const style = { ...(look.interfaceAppearance === 'auto' ? {} : { colorScheme: look.interfaceAppearance }), '--swatch': `light-dark(${accent.light}, ${accent.dark})` } as CSSProperties
  return (
    <span className={`style-drawing${look.sidebarRight ? ' right' : ''}`} style={style} aria-hidden="true">
      <i className="style-side">
        <b />
      </i>
      <i className="style-page" />
    </span>
  )
}

export function ReadyStyles({ snapshot, update }: { snapshot: UiSnapshot; update: (patch: Partial<Settings>) => void }) {
  const apply = useApply()
  const notify = useContext(NoticeContext)
  const { state } = snapshot
  const current = lookOf(state.settings)
  const { savedLook } = state.settings
  const styles = [...READY_STYLES.map((style) => ({ id: style.id as string, name: style.name(), look: readyLook(style.look, current) })), ...(savedLook ? [{ id: 'mine', name: t('styles.mine'), look: savedLook }] : [])]
  const back = applied && stillApplied(state, applied.after) ? applied : null
  const revert = back && (
    <button
      type="button"
      className="link-button"
      onClick={() => {
        applied = null
        write(back.before)
        notify?.(null)
      }}
    >
      {t('styles.back')}
    </button>
  )
  return (
    <Place at="page">
      <Group title={t('styles.title')} footnote={t('styles.note')} aside={revert || undefined} bare={false} className="style-group">
        <div className="style-cards">
          {styles.map((style) => (
            <button
              key={style.id}
              type="button"
              className="style-card"
              aria-pressed={sameLook(current, style.look)}
              onClick={() => !sameLook(current, style.look) && apply(state, appearanceOf(state), { look: style.look, themes: [] }, t('styles.applied', { name: style.name }))}
            >
              <StyleDrawing look={style.look} />
              <span className="style-name">{style.name}</span>
              <span className="style-summary">{summaryOf(style.look)}</span>
            </button>
          ))}
        </div>
        {/* A link, not a fifth card: it keeps a style, it does not apply one. */}
        <div className="style-keep">
          <button
            type="button"
            className="link-button"
            title={t('styles.keep-hint')}
            onClick={() => {
              update({ savedLook: current })
              notify?.({ text: t('styles.kept') })
            }}
          >
            {t('styles.keep')}
          </button>
        </div>
      </Group>
    </Place>
  )
}

// ---------- the colours of the spaces ----------

export function SpaceColors({ snapshot }: { snapshot: UiSnapshot }) {
  const locked = snapshot.lock?.lockedSpaces ?? []
  return (
    <Place at="page">
      <Group title={t('space-colors.title')} footnote={t('space-colors.note')}>
        {snapshot.state.spaces.map((space) => {
          const reading = spaceReadability(space.theme)
          const reads = reading.ok
          return (
            <div key={space.id} className="pref-row space-color-row">
              <SpaceMark space={space} className="space-color-mark" />
              <div className="pref-label">{space.name}</div>
              <span className={`space-color-state ${reads ? 'ok' : 'low'}`}>
                <span aria-hidden="true">{reads ? '✓' : '⚠'}</span> {t(reads ? 'space-colors.readable' : space.theme.appearance !== 'auto' ? 'space-colors.unreadable' : reading.failing.length > 1 ? 'space-colors.unreadable-both' : reading.failing[0] === 'dark' ? 'space-colors.unreadable-dark' : 'space-colors.unreadable-light')}
              </span>
              <i className="space-color-dot" style={{ '--swatch': space.theme.baseColors[0] } as CSSProperties} title={themeColorName(space.theme)} />
              <button type="button" className="button" disabled={locked.includes(space.id)} aria-label={t('space-colors.edit-label', { name: space.name })} onClick={() => api().openOverlay({ panel: 'space', spaceId: space.id, focus: 'color' })}>
                {t('space-colors.edit')}
              </button>
            </div>
          )
        })}
      </Group>
    </Place>
  )
}

// ---------- the appearance as a file ----------

type Picked = NonNullable<ThemeReply['appearance']>

export function ShareLook({ snapshot }: { snapshot: UiSnapshot }) {
  const notify = useContext(NoticeContext)
  const [picked, setPicked] = useState<Picked | null>(null)
  const ask = (kind: 'export-appearance' | 'pick-appearance') => {
    void api()
      .themeCode({ kind })
      .then((reply) => {
        if (reply.appearance) setPicked(reply.appearance)
        else if (reply.message && !reply.shown) notify?.({ text: reply.message })
      })
      .catch((error: unknown) => {
        console.error(`[appearance] ${kind} failed:`, error)
        notify?.({ text: t('theme-editor.l-action-n-a-pas-abouti') })
      })
  }
  return (
    <Place at="page">
      <Group title={t('look-share.title')}>
        <Row label={t('look-share.export-title')} hint={t('look-share.export-hint')}>
          <button type="button" className="button" onClick={() => ask('export-appearance')}>
            {t('look-share.export')}
          </button>
        </Row>
        <Row label={t('look-share.import-title')} hint={t('look-share.import-hint')}>
          <button type="button" className="button" onClick={() => ask('pick-appearance')}>
            {t('look-share.import')}
          </button>
        </Row>
      </Group>
      {picked && (
        <ImportLook
          snapshot={snapshot}
          picked={picked}
          onAnother={() => {
            setPicked(null)
            ask('pick-appearance')
          }}
          onClose={() => setPicked(null)}
        />
      )}
    </Place>
  )
}

/** The name of a theme colour before and after: said as another theme when the two themes differ and their colour has one name. */
const colorChange = (change: SpaceChange, after: string): [string, string] => {
  const before = themeColorName(change.before)
  return [before, before === after && encodeThemeCode(change.before) !== encodeThemeCode(change.after) ? t('import-look.other-theme', { color: after }) : after]
}

/** What the file would change, before anything is written. */
export function ImportLook({ snapshot, picked, onAnother, onClose }: { snapshot: UiSnapshot; picked: Picked; onAnother: () => void; onClose: () => void }) {
  const apply = useApply()
  const [fix, setFix] = useState(true)
  // What « Automatique » will give: the system's own scheme, not the one on screen, which a forced appearance of Lucium changes.
  const onScreen = useSystemDark() ? 'dark' : 'light'
  const { state } = snapshot
  const plan: ImportPlan = importPlan(state, picked.file, snapshot.lock?.lockedSpaces ?? [], picked.systemScheme ?? onScreen)
  const low = plan.spaces.filter((change) => !change.readable.ok)
  const unreadable = low.length
  const themes = plan.spaces.map((change) => ({ change, theme: fix ? correctedTheme(change) : change.after })).filter(({ change, theme }) => encodeThemeCode(change.before) !== encodeThemeCode(theme))
  const { before, after } = plan.look
  const lines: Array<[label: string, from: string, to: string]> = [
    [t('import-look.scheme'), schemeName(before.interfaceAppearance), schemeName(after.interfaceAppearance)],
    [t('accent.title'), accentName(before.accentColor), accentName(after.accentColor)],
    [t('import-look.side'), t(before.sidebarRight ? 'styles.side-right' : 'styles.side-left'), t(after.sidebarRight ? 'styles.side-right' : 'styles.side-left')],
    // Said only when they change: most files carry neither.
    ...(before.density === after.density ? [] : ([[t('settings.densite'), densityName(before.density), densityName(after.density)]] as Array<[string, string, string]>)),
    ...(before.shape === after.shape ? [] : ([[t('settings.forme-interface'), shapeName(before.shape), shapeName(after.shape)]] as Array<[string, string, string]>)),
    ...plan.spaces.map((change): [string, string, string] => {
      const theme = themes.find((entry) => entry.change.id === change.id)?.theme
      const [from, to] = theme ? colorChange({ ...change, after: theme }, themeColorName(theme)) : [themeColorName(change.before), themeColorName(change.before)]
      return [t('import-look.space', { name: change.name }), from, to]
    })
  ]
  const nothing = sameLook(before, after) && themes.length === 0
  const confirm = () => {
    const ids = themes.map(({ change }) => change.id)
    apply(state, appearanceOf(state, ids), { look: after, themes: themes.map(({ change, theme }) => ({ id: change.id, theme })) }, t('import-look.applied'))
    onClose()
  }
  return (
    <Dialog
      title={t('import-look.title')}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="button another" onClick={onAnother}>
            {t('import-look.another')}
          </button>
          <button type="button" className="button" onClick={onClose}>
            {t('import-look.cancel')}
          </button>
          <button type="button" className="button primary" disabled={nothing} onClick={confirm}>
            {t('import-look.apply')}
          </button>
        </>
      }
    >
      <p className="import-look-file">
        <strong>{picked.name}</strong>
        <span>{t('import-look.file', { size: Math.max(1, Math.round(picked.size / 1024)) })}</span>
      </p>
      <p className={`space-color-state ${unreadable === 0 ? 'ok' : 'low'}`}>
        <span aria-hidden="true">{unreadable === 0 ? '✓' : '⚠'}</span> {unreadable === 0 ? t('import-look.readable') : tp('import-look.unreadable', unreadable)}
      </p>
      {low
        .filter((change) => change.after.appearance === 'auto')
        .map((change) => (
          <p key={change.id} className="dialog-note">
            {t(
              fix && change.readable.pin
                ? change.readable.pin === 'dark'
                  ? 'import-look.pin-dark'
                  : 'import-look.pin-light'
                : change.readable.failing.length > 1
                  ? 'import-look.low-both'
                  : change.readable.failing[0] === 'dark'
                    ? 'import-look.low-dark'
                    : 'import-look.low-light',
              { name: change.name }
            )}
          </p>
        ))}
      {low.some((change) => change.readable.fixed !== null) && (
        <label className="import-look-fix">
          <input type="checkbox" checked={fix} onChange={(event) => setFix(event.target.checked)} /> {t('import-look.fix')}
        </label>
      )}
      <table className="import-look-table">
        <thead>
          <tr>
            <th scope="col">{t('import-look.changes')}</th>
            <th scope="col">{t('import-look.today')}</th>
            <th scope="col">{t('import-look.after')}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map(([label, from, to], index) => (
            <tr key={index} className={from === to ? undefined : 'changed'}>
              <th scope="row">{label}</th>
              <td>{from}</td>
              <td>{to}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {plan.missing.length > 0 && <p className="dialog-note">{t('import-look.missing', { names: plan.missing.join(', ') })}</p>}
      {plan.locked.length > 0 && <p className="dialog-note">{t('import-look.locked', { names: plan.locked.join(', ') })}</p>}
      <p className="dialog-note">{nothing ? t('import-look.nothing') : t('import-look.untouched')}</p>
    </Dialog>
  )
}
