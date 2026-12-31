import { useEffect, useId, useRef, useState, type HTMLAttributes, type ReactNode } from 'react'
import type { PlatformId } from '@shared/platform'
import { archiveBuckets } from '@shared/archive'
import { ARCHIVE_LIMIT } from '@shared/state-clean'
import { PEEK_HEADER_HEIGHT, type FindOptions } from '@shared/ipc'
import { commandPress, platformOf, revealLabel, ariaKeyShortcut } from '@shared/platform'
import { isPeekOpenKey, peekAccent, peekAddress, peekAddressParts, peekOnAccent, PEEK_OPEN_KEYS } from '@shared/peek'
import { NO_FIND_TOGGLES, REGEX_ERROR_DETAILS, findCounterText, findHasNoMatch, findPanelFor, findRequest, type FindToggle, type FindToggles } from '@shared/regex-find'
import { pageColorBehind, popoverSurface } from '@shared/command-bar'
import { activeTab } from '@shared/sidebar'
import { opensMenu } from '@shared/menu-key'
import { effectiveAccelerator, formatAccelerator } from '@shared/keybindings'
import { spaceGlyph } from '@shared/space-icon'
import { resolveAppearance, themeHue } from '@shared/theme'
import { hostnameOf } from '@shared/url'
import { PERMISSION_ANCHOR, PERMISSION_ARM_MS, allowLabel, appLinkSchemeOf, mayRemember, permissionPhrase } from '@shared/permissions'
import { type ArchiveSource, type DownloadInfo, type PermissionRequest, type Space } from '@shared/model'
import { speedOf, withSpeed } from '@shared/download-speed'
import { canPauseDownload, downloadProgress, popoverStatus, remainingText, finishedDownloads, offersResume, offersRetry, shownDownload, sortDownloads } from '@shared/downloads-view'
import { keptOrigin } from '@shared/download-history'
import { useCardScheme } from './card-scheme'
import { api, useSnapshot } from './api'
import { useDownloadSpeeds } from './DownloadStatus'
import { ListEmpty, ListGroup, ListPanel, ListRow } from './templates'
import { Icon as UiIcon } from './ui/Icon'
import { Button, Checkbox, Field } from './ui/controls'
import { isLeaveKey } from '@shared/panel-keys'
import { archiveDelayLabel, profileArchiveHours } from '@shared/profiles'
import { authText, type AuthRequest } from '@shared/http-auth'
import { PROMPT_VALUE_MAX, promptTitle, safeDialogsMessage, type DialogRequest } from '@shared/page-dialog'
// The tokens of the new interface, for the find bar and the Glance (`.lu`).
import './ui/ui.css'
import './find-peek.css'
import './find-bar.css'
import './prompt-panel.css'
import { FileName } from './FileName'
import { displayFileName } from '@shared/file-names'
import { COPIED_MS, useTransient } from './transient'
import { useSystemDark } from './system-dark'
import { HostText } from './HostText'
import { Banner, Dialog, EmptyState, Popover } from './ui/surfaces'
import { PauseGlyph, PlayGlyph } from './media-glyphs'
import { RetryGlyph } from './sidebar-icons'
import { settingsPath } from '@shared/settings-path'
import { zoneKey, type Zone } from '@shared/capture-zone'
import type { CaptureThen } from '@shared/annotate'

/** The icon of a space in plain text, for a line of meta (nothing for a space that is gone). */
const spaceGlyphOf = (space: Space | undefined): string => (space ? spaceGlyph(space) : '')

// ---------- Find in page ----------


/** The find-in-page panel: magnifier, field, counter, previous and next, case and whole words, close, and the keys under them. */
export function FindBar() {
  const snapshot = useSnapshot()
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  // A search already under way (Edit › Use Selection to Find) is the one shown, unless the user has begun typing another.
  const typed = useRef(false)
  const known = snapshot?.find?.text
  useEffect(() => {
    if (!typed.current && known) setText(known)
  }, [known])

  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])

  const find = snapshot?.find
  const searching = text !== ''
  const matches = find?.matches ?? 0
  const noMatch = findHasNoMatch(find)
  const counter = findCounterText(find)
  // Case and whole words are always there; the accents and ".*" only when Settings ask for them.
  const available = snapshot?.state.settings.findRegex === true
  const panel = findPanelFor({ findRegex: available })
  const [toggles, setToggles] = useState<FindToggles>(NO_FIND_TOGGLES)
  const optionsFor = (more: FindOptions) => findRequest(toggles, available, more)
  const toggle = (key: FindToggle) => {
    const next = { ...toggles, [key]: !toggles[key] }
    setToggles(next)
    if (searching) api().find(text, findRequest(next, available))
  }
  const FIND_BUTTONS: Array<{ key: FindToggle; label: string; face: React.ReactNode }> = [
    { key: 'matchCase', label: t('panels.respecter-la-casse'), face: 'Aa' },
    { key: 'wholeWord', label: t('panels.mot-entier'), face: t('panels.mot-entier') },
    { key: 'accents', label: t('panels.distinguer-les-accents'), face: 'é' },
    { key: 'regex', label: t('panels.expression-reguliere'), face: '.*' }
  ]
  // The keys of « next » and « previous » as the user set them: the line under the field announces them beside Return.
  const platform = platformOf(snapshot?.platform)
  const keyOf = (id: 'findNext' | 'findPrevious') => {
    const accelerator = effectiveAccelerator(id, snapshot?.state.settings.keyBindings ?? {}, platform)
    return accelerator ? ` ${formatAccelerator(accelerator, platform)}` : ''
  }
  const step = (forward: boolean) => api().find(text, optionsFor({ next: true, forward }))
  // The arrows must not take the focus from the field: Return keeps stepping after a click on them.
  const keepFocus = (e: React.MouseEvent) => e.preventDefault()

  return (
    <div className="fb-host">
      <div
        className="fb lu"
        role="search"
        aria-label={t('cmd.rechercher-dans-la-page')}
        style={{ '--fb-shadow': `${panel.shadow}px`, width: panel.width, height: panel.height } as React.CSSProperties}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            api().closeOverlay()
          }
        }}
      >
        <div className="fb-row">
          {/* The field of § 4.2, 28 px: a miss gives it the contour of the danger, and the words « Aucun résultat » say it too (never the colour alone). */}
          <span className={searching && noMatch ? 'fb-field none' : 'fb-field'}>
            <span className="fb-icon">
              <UiIcon name="search" />
            </span>
            <input
              ref={input}
              className="fb-input"
              value={text}
              placeholder={t('panels.rechercher-dans-la-page')}
              aria-label={t('cmd.rechercher-dans-la-page')}
              aria-invalid={searching && noMatch ? true : undefined}
              spellCheck={false}
              onChange={(e) => {
                typed.current = true
                setText(e.target.value)
                api().find(e.target.value, optionsFor({}))
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.preventDefault()
                if (searching) step(!e.shiftKey)
              }}
            />
          </span>
          {searching && (
            <>
              {/* The counter is drawn; the line under it is the one a screen reader hears (a region that stays in the page, so that its change is announced). */}
              <span className={find?.error ? 'fb-count fb-error' : noMatch ? 'fb-count fb-none' : 'fb-count'} aria-hidden="true" title={find?.error ? REGEX_ERROR_DETAILS[find.error] : undefined}>
                {counter}
              </span>
              <button className="fb-btn fb-prev" title={t('panels.occurrence-precedente')} aria-label={t('panels.occurrence-precedente')} disabled={matches === 0} onMouseDown={keepFocus} onClick={() => step(false)}>
                <UiIcon name="arrow-up" />
              </button>
              <button className="fb-btn fb-next" title={t('panels.occurrence-suivante')} aria-label={t('panels.occurrence-suivante')} disabled={matches === 0} onMouseDown={keepFocus} onClick={() => step(true)}>
                <UiIcon name="arrow-down" />
              </button>
            </>
          )}
          {FIND_BUTTONS.filter(({ key }) => available || key === 'matchCase' || key === 'wholeWord').map(({ key, label, face }) => (
            <button key={key} className={key === 'wholeWord' ? 'fb-toggle fb-word' : 'fb-toggle'} data-find-toggle={key} title={label} aria-label={label} aria-pressed={toggles[key]} onMouseDown={keepFocus} onClick={() => toggle(key)}>
              {face}
            </button>
          ))}
          <button className="fb-btn fb-close" title={t('panels.fermer-la-recherche-echap')} aria-label={t('panels.fermer-la-recherche-echap')} onClick={() => api().closeOverlay()}>
            <UiIcon name="close" />
          </button>
        </div>
        <div className="fb-hint">{t('panels.aide-recherche', { next: keyOf('findNext'), previous: keyOf('findPrevious') })}</div>
        <span className="lu-sr fb-status" role="status">
          {searching ? counter : ''}
        </span>
      </div>
    </div>
  )
}

// ---------- Downloads ----------

/** Pause and resume of a download are the play and pause of the media player (media-glyphs.tsx), at the height of the strokes of the 16 px icons. */
const DOWNLOAD_GLYPH_HEIGHT = 10

/** The tile of a row says where the download is: coming, waiting, done or failed. It is also a handle that drags a finished file. */
function FileTile({ download, ...drag }: { download: DownloadInfo } & DragHandle) {
  const name = download.paused === true && download.state === 'progressing' ? 'pause' : TILE_ICON[download.state]
  return (
    <span className="dlpop-icon" aria-hidden="true" {...drag}>
      <UiIcon name={name} />
    </span>
  )
}

const TILE_ICON = { progressing: 'download', completed: 'download-done', cancelled: 'close', interrupted: 'download-failed' } as const

/** What makes a part of a row the handle that drags its file out. */
type DragHandle = Pick<HTMLAttributes<HTMLElement>, 'draggable' | 'onDragStart'>

const NO_DOWNLOADS: DownloadInfo[] = []

/** The downloads tray: a popover above the downloads button of the sidebar, one row per file. */
export function DownloadsPanel() {
  const scheme = useCardScheme()
  const snapshot = useSnapshot()
  const card = useRef<HTMLDivElement>(null)
  const act = api()
  // Escape is heard on the window: removing the row that has the focus would otherwise leave it nowhere.
  useEffect(() => {
    card.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && api().closeOverlay()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const downloads = sortDownloads(snapshot?.downloads ?? [])
  const finished = finishedDownloads(downloads)
  // Measured while the list is open, for the time left; the speed itself is written only with the status chip on.
  const speeds = useDownloadSpeeds(snapshot?.downloads ?? NO_DOWNLOADS, true)
  const showsSpeed = snapshot?.state.settings.downloadStatusChip === true
  // Extra: the buttons that pause and resume exist only with the setting on.
  const buttons = { pause: snapshot?.state.settings.downloadPause === true, resumeRecorded: snapshot?.state.settings.downloadResume === true }
  const pausable = buttons.pause
  const reveal = revealLabel(platformOf(snapshot?.platform ?? 'darwin'))
  // The same glass as the site control center, over the page behind.
  const tab = snapshot ? activeTab(snapshot.state) : undefined
  const surface = popoverSurface(pageColorBehind(tab ? (snapshot?.runtime.tabs[tab.id]?.color ?? null) : undefined), scheme)
  return (
    <div ref={card} tabIndex={-1} className="dlpop" role="dialog" aria-label={t('sidebar.telechargements')} style={{ colorScheme: scheme, '--scc-fill': surface.fill } as React.CSSProperties}>
      <div className="dlpop-head">
        <h2>{t('sidebar.telechargements')}</h2>
      </div>
      {/* The empty state of § 4.13, kept in the width of the popover. */}
      {downloads.length === 0 && (
        <div className="dlpop-empty">
          <EmptyState icon="download" title={t('empty.downloads.title')}>
            {t('empty.downloads.text')}
          </EmptyState>
        </div>
      )}
      <ul className="dlpop-list">
        {downloads.map((raw) => {
          // Without the settings the popover is the default one: a download is running or it is not (a pause that outlived the setting is lifted by the main process).
          const d = shownDownload(raw, buttons)
          const progress = downloadProgress(d)
          const speed = speedOf(speeds, d.id)
          const left = remainingText(d, speed)
          const line = showsSpeed ? withSpeed(popoverStatus(d), speed) : popoverStatus(d)
          // One button for each row, the main action of its state; every other one is in the menu of the row (right click, the key of the menu). With the pause
          // setting on, the button that pauses stays beside it: the setting promises it.
          const action = d.state === 'completed' ? 'reveal' : offersResume(d, buttons) ? 'resume' : offersRetry(d, buttons) ? 'retry' : d.state === 'progressing' ? 'cancel' : 'clear'
          const actionLabel = { reveal, resume: t('ctx.reprendre-le-telechargement'), retry: t('ctx.relancer-le-telechargement'), cancel: t('ctx.annuler-le-telechargement'), clear: t('ctx.retirer-de-la-liste') }[action]
          // A finished file is dragged out by its icon or its name, never by the whole row: a click on a button that slips a few pixels would
          // drag the file instead. The drag is the system's, which only the main process can start.
          const drag: DragHandle = {
            draggable: d.state === 'completed',
            onDragStart: (e) => {
              e.preventDefault()
              act.dragDownload(d.id)
            }
          }
          return (
            <li
              key={d.id}
              className={`dlpop-row ${d.state}${d.resumable ? ' resumable' : ''}${d.paused ? ' paused' : ''}`}
              onContextMenu={(e) => {
                e.preventDefault()
                act.showMenu({ kind: 'download', id: d.id })
              }}
              // The row takes no focus itself: the key is the one of a button of the row (reveal, open, cancel), which reaches here.
              onKeyDown={(e) => {
                if (!opensMenu(e)) return
                e.preventDefault()
                act.showMenu({ kind: 'download', id: d.id })
              }}
            >
              <FileTile download={d} {...drag} />
              <div className="dlpop-main" {...drag}>
                {d.state === 'completed' ? (
                  // « Ouvrir » without the menu of the row: a click, Enter or Space. The second click of a double click opens nothing more.
                  <div
                    className="dlpop-name"
                    role="button"
                    tabIndex={0}
                    title={t('panels.ouvrir-name', { name: displayFileName(d.filename) })}
                    onClick={(e) => e.detail <= 1 && act.downloadAction(d.id, 'open')}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' && e.key !== ' ') return
                      e.preventDefault()
                      if (e.repeat) return
                      act.downloadAction(d.id, 'open')
                    }}
                  >
                    <FileName name={d.filename} />
                  </div>
                ) : (
                  <div className="dlpop-name" title={displayFileName(d.filename)}>
                    <FileName name={d.filename} />
                  </div>
                )}
                <div className="dlpop-status">{[line, left, keptOrigin(d, Date.now())].filter(Boolean).join(' · ')}</div>
                {d.state === 'progressing' && <progress value={progress ?? undefined} max={1} aria-label={t('panels.progression-de-filename', { filename: displayFileName(d.filename) })} />}
              </div>
              <div className="dlpop-actions">
                {pausable && canPauseDownload(d) && (
                  <button className="dlpop-button" data-action="pause" title={t('ctx.mettre-en-pause')} aria-label={t('ctx.mettre-en-pause')} onClick={() => act.downloadAction(d.id, 'pause')}>
                    <PauseGlyph height={DOWNLOAD_GLYPH_HEIGHT} />
                  </button>
                )}
                <button className="dlpop-button" data-action={action} title={actionLabel} aria-label={actionLabel} onClick={() => act.downloadAction(d.id, action)}>
                  {action === 'resume' ? <PlayGlyph height={DOWNLOAD_GLYPH_HEIGHT} /> : action === 'retry' ? <RetryGlyph size={DOWNLOAD_GLYPH_HEIGHT} /> : <UiIcon name={action === 'reveal' ? 'folder-open' : action === 'clear' ? 'clean' : 'close'} />}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {/* The foot of the popover: the file library at the left, « Effacer la liste » at the right. */}
      {(snapshot?.private !== true || finished.length > 0) && (
        <div className="dlpop-foot">
          {snapshot?.private !== true && (
            <button className="link-button dlpop-library" onClick={() => act.openOverlay({ panel: 'filelibrary' })}>
              <UiIcon name="library" />
              {t('file-library.titre')}
            </button>
          )}
          {finished.length > 0 && (
            <button className="link-button dlpop-clear" onClick={() => finished.forEach((d) => act.downloadAction(d.id, 'clear'))}>
              {t('panels.tout-effacer')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ---------- Permission prompt ----------

/** The title of a request with the name of the site in the code face (mock-up W02): a look-alike letter shows in it. */
function siteTitle(title: string, site: string, full?: string): ReactNode {
  const at = site === '' ? -1 : title.indexOf(site)
  return at < 0 ? title : (
    <>
      {title.slice(0, at)}
      <code title={full}>{site}</code>
      {title.slice(at + site.length)}
    </>
  )
}

/** The icon of a request (§ 10: 18 px, in the header of the popover): what the site asks for, at a glance. The others have the plain `info`. */
const PERMISSION_ICON: Record<string, string> = { geolocation: 'location', media: 'video', camera: 'video', microphone: 'mic', notifications: 'bell', 'display-capture': 'screen-share', openExternal: 'external' }

/** The sentence under the title for the permissions that have one; every other permission has the title alone. */
const PERMISSION_LEAD: Record<string, () => string> = {
  geolocation: () => t('permissions.explication-position'),
  media: () => t('permissions.explication-camera-micro'),
  camera: () => t('permissions.explication-camera-micro'),
  microphone: () => t('permissions.explication-camera-micro'),
  notifications: () => t('permissions.explication-notifications')
}

/** Escape belongs to a request while it is open, wherever the focus is: the page behind must not get it. The same for a permission and a sign-in. */
function useLeaveKey(leave: () => void): void {
  const latest = useRef(leave)
  latest.current = leave
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isLeaveKey({ key: e.key })) return
      e.preventDefault()
      e.stopImmediatePropagation()
      latest.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
}

/** The longest address a permission question writes. */
const SITE_SHOWN_MAX = 100

/**
 * A site asks for a permission (§ 10): a popover under the address, the page left visible beside it. The title says « {site} veut… » with the icon
 * of what it asks for, one line of help when there is one, the box "Se souvenir pour ce site" (never ticked for the person, and not offered when the
 * answer cannot be kept), then "Refuser" and "Autoriser". "Refuser" has the focus; Escape and a click outside refuse.
 * The prompt does not take the keyboard from the page; once the person clicks in it, Escape refuses.
 */
export function PermissionPrompt({ request }: { request: PermissionRequest }) {
  // An external application is asked about each time, unless the box « Toujours ouvrir les liens de ce type depuis ce site » is ticked: the
  // question then comes under a name that carries the scheme, and the yes is kept for that scheme of that site only.
  // A question from a private tab is never remembered (the main process ignores the box anyway): it is not offered.
  const canRemember = request.ephemeral !== true && mayRemember(request.origin, request.permission)
  const rememberLabel = appLinkSchemeOf(request.permission) !== null ? t('permissions.toujours-ouvrir-les-liens-de-ce-type-depuis-ce-site') : t('permissions.se-souvenir-sinon-cette-fois')
  const [remember, setRemember] = useState(false)
  const act = api()
  // « Autoriser » answers once this very question has been on screen for PERMISSION_ARM_MS: a click that lands on it as it is drawn is not an answer.
  // The wait is counted for each question (a second one that takes the place of the first starts its own).
  const [armedFor, setArmedFor] = useState<string | null>(null)
  const armed = armedFor === request.id
  useEffect(() => {
    const timer = setTimeout(() => setArmedFor(request.id), PERMISSION_ARM_MS)
    return () => clearTimeout(timer)
  }, [request.id])
  const answer = (allow: boolean) => {
    if (allow && !armed) return
    act.answerPermission(request.id, allow, canRemember && remember)
  }
  const address = request.origin.replace(/^https?:\/\//, '')
  // The layer has a fixed height: a very long address is cut at its start, so that its end (the domain) and the two answers stay on screen.
  const site = address.length > SITE_SHOWN_MAX ? `…${address.slice(1 - SITE_SHOWN_MAX)}` : address
  const lead = PERMISSION_LEAD[request.permission]?.()
  // A tab of a container answers for that container alone: its name is said, so that the answer is not taken for the profile's.
  const container = useSnapshot()?.state?.settings.containers?.find((one) => one.id === request.container)
  const body = [lead, container && t('permissions.onglet-de-conteneur', { name: container.name })].filter(Boolean).join(' ')
  return (
    <Popover
      anchor={PERMISSION_ANCHOR}
      side="bottom"
      align="center"
      wide
      icon={appLinkSchemeOf(request.permission) !== null ? 'external' : (PERMISSION_ICON[request.permission] ?? 'info')}
      tile
      title={siteTitle(t('permissions.site-veut', { site, what: permissionPhrase(request.permission, request.detail) }), site, site === address ? undefined : address)}
      onClose={() => answer(false)}
      className="site-ask"
      foot={
        <>
          {canRemember && <Checkbox label={rememberLabel} checked={remember} onChange={setRemember} />}
          <Button autoFocus onClick={() => answer(false)}>
            {t('permissions.refuser')}
          </Button>
          {/* Same weight as « Refuser »: neither answer is pushed (decision of 17 Dec 2026, design review of 1.1.22). */}
          <Button disabled={!armed} onClick={() => answer(true)}>
            {allowLabel(canRemember, remember)}
          </Button>
        </>
      }
    >
      {body && <p className="lu-popover-help">{body}</p>}
    </Popover>
  )
}

// ---------- Sign-in (HTTP authentication) ----------

/**
 * A server (401) or a proxy (407) asks for a login: the same popover as a permission (§ 10), with the two fields. Escape, a click outside or "Annuler"
 * refuses the request, Return in a field or "Se connecter" answers it. What is typed lives in this component and goes to the engine through
 * `answerAuth`: nothing is logged or stored. A proxy's sheet stands over a veiled window, centred on the page (`page`, its insets), and may be asked
 * to remember the login in memory until Lucium quits.
 */
export function AuthPrompt({ request, page }: { request: AuthRequest; page?: { left: number; right: number; top?: number } }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [remember, setRemember] = useState(false)
  const act = api()
  const text = authText(request)
  const cancel = () => act.answerAuth(request.id, null)
  const submit = () => act.answerAuth(request.id, { username, password, ...(request.rememberable && remember ? { remember: true } : {}) })
  useLeaveKey(cancel)
  // Return in a field answers, as in the other boxes; a key that confirms a composition (an accent, a kana) is not an answer.
  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    submit()
  }
  // A proxy is not a site: its own title. A site is named as in every request.
  const title = request.isProxy ? text.title : t('permissions.site-veut', { site: request.host, what: t('http-auth.vous-demander-un-identifiant') })
  // Over the veil the layer is the whole window: the sheet hangs from the top of the page area, in its middle.
  const left = page?.left ?? 0
  const anchor = request.isProxy ? { ...PERMISSION_ANCHOR, x: left + (window.innerWidth - left - (page?.right ?? 0) - PERMISSION_ANCHOR.width) / 2, y: (page?.top ?? 0) + PERMISSION_ANCHOR.y } : PERMISSION_ANCHOR
  const sheet = (
    <Popover
      anchor={anchor}
      side="bottom"
      align="center"
      wide
      icon="key"
      tile
      title={request.isProxy ? title : siteTitle(title, request.host)}
      onClose={cancel}
      foot={
        <>
          <Button onClick={cancel}>{t('confirm-box.annuler')}</Button>
          <Button variant="primary" onClick={submit}>
            {t('panels.se-connecter')}
          </Button>
        </>
      }
    >
      <p className="lu-popover-help">{text.message}</p>
      <Field label={t('panels.nom-d-utilisateur')} name="username" data-autofocus="" autoComplete="off" spellCheck={false} value={username} maxLength={512} onChange={setUsername} onKeyDown={onEnter} />
      <div className="auth-password">
        <Field label={t('panels.mot-de-passe')} name="password" type={shown ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={password} maxLength={512} onChange={setPassword} onKeyDown={onEnter} />
        <button type="button" className="auth-eye" aria-pressed={shown} title={t('panels.afficher-le-mot-de-passe')} aria-label={t('panels.afficher-le-mot-de-passe')} onClick={() => setShown(!shown)}>
          <UiIcon name={shown ? 'eye-off' : 'eye'} />
        </button>
      </div>
      {request.rememberable && <Checkbox label={t('http-auth.se-souvenir-jusqu-a-la-fermeture')} checked={remember} onChange={setRemember} />}
      {text.warning && <Banner gravity="attention">{text.warning}</Banner>}
    </Popover>
  )
  return request.isProxy ? <div className="auth-veil">{sheet}</div> : sheet
}

// ---------- Box of a page's alert(), confirm() and prompt() ----------

/**
 * The box of a page's `alert()`, `confirm()` or `prompt()` (§ 4.8): the dialog of the interface, « {site} demande : » above the text of the page, who asks
 * being the host from the address the browser holds, never the page's text. The text is shown as plain text, for `prompt()` a field with the default
 * value, then the answers, with the words of the web (« OK », « Annuler »). Return or "OK" answers (with the value for `prompt()`), Escape or
 * "Annuler" cancels. `alert()` has "OK" alone, which has the focus; Escape closes it too (the page gets nothing back either way). `confirm()` opens
 * with the focus on "OK", as the box of any browser. Once a page keeps asking, a box offers to stop it; ticked, it counts for either answer. What
 * is typed goes to the page and is kept nowhere. Closing the panel gives the keyboard back to the page (browser-overlay.ts).
 */
export function PromptDialog({ request }: { request: DialogRequest }) {
  const withField = request.kind === 'prompt'
  const [value, setValue] = useState(request.defaultValue)
  const [suppress, setSuppress] = useState(false)
  // The default value is selected the moment the field takes the focus, not after: a key pressed right away replaces it.
  const selected = useRef(false)
  const act = api()
  const answer = (typed: string | null) => act.answerDialog(request.id, { value: typed, suppress: request.offerSuppress && suppress })
  // OK: the text of the field for prompt(); for the two others, any string (only null is a cancel).
  const accept = () => answer(withField ? value : '')

  // Escape belongs to the box while it is open, wherever the focus is.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopImmediatePropagation()
      act.answerDialog(request.id, { value: null, suppress: request.offerSuppress && suppress })
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [act, request.id, request.offerSuppress, suppress])

  const from = promptTitle(request.host)
  return (
    <div
      className="page-dialog"
      data-page-dialog={request.kind}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        // A key held down since before the box opened (the Return that sent a form of the page, say) repeats into it: only a new press answers.
        // Taken from the key itself, the repeat presses no button either (a button is pressed on the character that follows the key).
        if (e.repeat) return e.preventDefault()
        // Return in the field answers; on a button it presses that button. A key that confirms a composition (an accent, a kana) is not an answer.
        if (e.nativeEvent.isComposing || (e.target as HTMLElement).tagName === 'BUTTON') return
        e.preventDefault()
        accept()
      }}
    >
      {/* The text of the page is the question, and is the title; with no text (an `alert()` of nothing) the line of who asks stands in its place. */}
      <Dialog gravity="info" from={request.message ? from : undefined} title={request.message || from} cancelLabel={request.kind === 'alert' ? undefined : t('confirm-box.annuler')} confirmLabel={t('page-dialog.ok')} onCancel={() => answer(null)} onConfirm={accept}>
        {withField && (
          <Field
            label={request.message || from}
            hideLabel
            name="value"
            type="text"
            data-autofocus=""
            autoComplete="off"
            spellCheck={false}
            value={value}
            maxLength={PROMPT_VALUE_MAX}
            onFocus={(e) => {
              if (selected.current) return
              selected.current = true
              e.currentTarget.select()
            }}
            onChange={setValue}
          />
        )}
        {request.offerSuppress && <Checkbox label={safeDialogsMessage()} checked={suppress} onChange={setSuppress} />}
      </Dialog>
    </div>
  )
}

// ---------- Tweak editor ----------

// The editor lives in BoostEditor.tsx; the overlay host imports it from here with the other panels.
export { BoostEditor } from './BoostEditor'
import { t, tp } from '@shared/i18n'
import { iconSource } from '@shared/site-icon'
import { SizedIcon } from './ui/SizedIcon'

// ---------- Glance ----------

type Rect = { x: number; y: number; width: number; height: number }

/** The glyphs of the header's buttons (16 px grid, 1.5 px stroke). */
const PEEK_ICON = { back: 'back', forward: 'forward', reload: 'reload', stop: 'close', copy: 'copy', done: 'check', split: 'split' } as const

function PeekIcon({ name, size = 14 }: { name: string; size?: number }) {
  return <SizedIcon name={name} size={size} />
}

/**
 * Glance: the page under the card is dimmed (44 % black, sidebar left alone) and the card has a 40 px header, in the colours of the
 * window's appearance and with an edge of the colour of the space: back, forward and reload (stop while it loads), the page's icon, title and
 * address, then the actions written out: "Ouvrir en onglet ⌘↩", "Vue scindée", "Fermer Échap". The previewed page itself is a native view
 * placed right below the header, inside the edge, over this layer.
 */
export function PeekHeader({ rect, stage }: { rect: Rect; stage?: Rect }) {
  const snapshot = useSnapshot()
  const peek = snapshot?.peek
  const platform = platformOf(snapshot?.platform)
  const [copied, showCopied] = useTransient(false, COPIED_MS)
  const systemDark = useSystemDark()
  const act = api()

  // Escape closes the preview wherever the focus is in this layer; ⌘↩ (Ctrl+Enter away from macOS) opens the page in a tab, as the header says.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') api().peekAction('close')
      else if (isPeekOpenKey({ key: e.key, meta: e.metaKey, shift: e.shiftKey, alt: e.altKey, control: e.ctrlKey }, platform)) {
        e.preventDefault()
        api().peekAction('open-in-tab')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [platform])

  const address = peek ? peekAddress(peek.url) : ''
  // The site first, drawn so that its registrable domain is never cut, and plain http written out: the header is where one reads whose page this is.
  const site = peekAddressParts(peek?.url ?? '')
  // The main process writes the clipboard: it removes the tracking parameters when the setting asks for it, as for every other copied address.
  const copy = () => {
    if (!peek) return
    act.peekAction('copy-address')
    showCopied(true)
  }
  // The scrim covers the page card; without it (an older request) the whole window is dimmed.
  const scrim: React.CSSProperties = stage ? { left: stage.x, top: stage.y, width: stage.width, height: stage.height } : { inset: 0, borderRadius: 0 }
  // Back and forward only appear once the engine reports the history of the previewed page.
  const navigable = peek?.canGoBack !== undefined
  // The window's appearance and the hue of the space the preview was opened over: the card follows both.
  const tab = snapshot ? activeTab(snapshot.state) : undefined
  const space = snapshot?.state.spaces.find((s) => s.id === (tab?.spaceId ?? snapshot.state.activeSpaceId))
  const dark = space ? resolveAppearance(space.theme, systemDark) === 'dark' : true
  const hue = space ? themeHue(space.theme) : 222
  const loading = peek?.loading === true
  const title = peek?.title ?? ''
  const stopOrReload = loading ? 'stop' : 'reload'
  const reloadLabel = loading ? t('peek.arreter-le-chargement') : t('sidebar.recharger')

  return (
    <div className="pk-host" onMouseDown={(e) => e.target === e.currentTarget && act.peekAction('close')}>
      <div className="pk-scrim" style={scrim} />
      <div
        className={`pk-card lu ${dark ? 'dark' : 'light'}`}
        role="dialog"
        aria-modal="true"
        aria-label={t('peek.coup-d-oeil-title', { title: title || address })}
        style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, '--pk-accent': peekAccent(hue, dark), '--pk-on-accent': peekOnAccent(hue, dark), '--pk-hue': hue } as React.CSSProperties}
      >
        <div className="pk-head" style={{ height: PEEK_HEADER_HEIGHT }}>
          {navigable && (
            <div className="pk-nav">
              <button className="pk-nav-btn" title={t('toolbar.precedent')} aria-label={t('toolbar.precedent')} disabled={!peek?.canGoBack} onClick={() => act.peekAction('back')}>
                <PeekIcon name={PEEK_ICON.back} />
              </button>
              <button className="pk-nav-btn" title={t('toolbar.suivant')} aria-label={t('toolbar.suivant')} disabled={!peek?.canGoForward} onClick={() => act.peekAction('forward')}>
                <PeekIcon name={PEEK_ICON.forward} />
              </button>
              <button className="pk-nav-btn" title={reloadLabel} aria-label={reloadLabel} onClick={() => act.peekAction(stopOrReload)}>
                <PeekIcon name={PEEK_ICON[stopOrReload]} />
              </button>
            </div>
          )}
          <div className="pk-id" title={peek?.url}>
            {iconSource(peek?.faviconUrl) ? <img className="pk-fav" src={iconSource(peek?.faviconUrl)} alt="" draggable={false} /> : <span className="pk-fav fallback" aria-hidden="true">{(title || address || '?').charAt(0).toUpperCase()}</span>}
            <span className="pk-txt">
              <span className="pk-ttl">{title}</span>
              <span className="pk-addr">
                {site.insecure && <span className="pk-insecure">{t('toolbar.non-securise')}</span>}
                {site.host !== '' && <HostText host={site.host} className="pk-site" />}
                <span className="pk-rest">{site.rest}</span>
              </span>
            </span>
            <button className="pk-copy" title={copied ? t('panels.adresse-copiee') : t('panels.copier-l-adresse')} aria-label={copied ? t('panels.adresse-copiee') : t('panels.copier-l-adresse')} onClick={copy}>
              <PeekIcon name={copied ? PEEK_ICON.done : PEEK_ICON.copy} />
            </button>
          </div>
          <button className="pk-btn split" title={t('ctx.ouvrir-en-vue-scindee')} aria-label={t('ctx.ouvrir-en-vue-scindee')} onClick={() => act.peekAction('open-in-split')}>
            <PeekIcon name={PEEK_ICON.split} />
            <span className="pk-btn-label">{t('peek.vue-scindee')}</span>
          </button>
          <button className="pk-btn primary" aria-keyshortcuts={platform === 'darwin' ? PEEK_OPEN_KEYS.mac : PEEK_OPEN_KEYS.other} onClick={() => act.peekAction('open-in-tab')}>
            {t('peek.ouvrir-en-onglet')}
          </button>
          <kbd className="pk-key" aria-hidden="true">{commandPress('↩', platform)}</kbd>
          <button className="pk-btn quiet close" title={t('panels.fermer-l-apercu-echap')} aria-label={t('panels.fermer-l-apercu-echap')} onClick={() => act.peekAction('close')}>
            <PeekIcon name="close" />
          </button>
          <span className={`pk-progress ${loading ? 'on' : ''}`} aria-hidden="true" />
        </div>
      </div>
    </div>
  )
}

// ---------- Archive ----------

const archiveSources = (): Array<[ArchiveSource | 'all', string]> => [['all', t('history-days.tout')], ['auto', t('menu.automatique')], ['manual', t('panels.manuel')], ['little', t('panels.little-source')], ['sync', t('panels.sync-source')]]

/** The archive, on the template of the panels of a list (templates/ListPanel.tsx): a filter, the origin chips, the pages by day, "Fermer". */
export function ArchivePanel() {
  const snapshot = useSnapshot()
  const [filter, setFilter] = useState('')
  const [source, setSource] = useState<ArchiveSource | 'all'>('all')
  // « Vider l'archive… » asks once more, on the spot of the foot it stood on: « Annuler » takes its place (the second click of a double click lands on it).
  const [confirmClear, setConfirmClear] = useState(false)
  const act = api()
  if (!snapshot) return null
  const { archive, spaces, activeSpaceId } = snapshot.state
  const needle = filter.trim().toLowerCase()
  const bySource = source === 'all' ? archive : archive.filter((a) => (a.source ?? 'auto') === source)
  const shown = needle ? bySource.filter((a) => a.title.toLowerCase().includes(needle) || a.url.toLowerCase().includes(needle)) : bySource
  const buckets = archiveBuckets(shown, Date.now())
  // How long a tab of Today waits before it arrives here: the delay of the profile of the space on screen.
  const delayHours = profileArchiveHours(snapshot.state.settings, spaces.find((space) => space.id === activeSpaceId)?.profileId ?? 'default')
  const restore = (id: string) => {
    void act.dispatch({ type: 'archive/restore', id })
    act.closeOverlay()
  }

  return (
    <ListPanel
      title={t('menu.archive')}
      icon="archive"
      count={archive.length}
      search={{ value: filter, onChange: setFilter, label: t('panels.filtrer-l-archive'), onSubmit: () => shown[0] && restore(shown[0].id) }}
      // One origin at a time (handoff § 9): a segmented selector, which the arrows move and choose.
      filtersRole="radiogroup"
      filtersLabel={t('panels.origine-de-l-archive')}
      filters={archiveSources().map(([id, label]) => (
        <button key={id} type="button" role="radio" className="tk-chip" aria-checked={source === id} tabIndex={source === id ? 0 : -1} onClick={() => setSource(id)}>
          {label}
        </button>
      ))}
      footStart={
        archive.length === 0 ? undefined : confirmClear ? (
          <span className="archive-foot-start">
            <Button variant="text" dataAction="clear-cancel" onClick={() => setConfirmClear(false)}>
              {t('confirm-box.annuler')}
            </Button>
            <Button
              variant="danger"
              dataAction="clear-confirm"
              onClick={() => {
                setConfirmClear(false)
                void act.dispatch({ type: 'archive/clear' })
              }}
            >
              {t('sidebar.vider')}
            </Button>
          </span>
        ) : (
          <Button variant="text-danger" dataAction="clear" onClick={() => setConfirmClear(true)}>
            {t('panels.vider-l-archive')}
          </Button>
        )
      }
      onDone={() => act.closeOverlay()}
    >
      {confirmClear && <p className="tk-status" role="alert">{tp('app.onglets-archives-seront-oublies', archive.length)}</p>}
      {archive.length >= ARCHIVE_LIMIT && <p className="tk-status">{t('panels.archive-pleine', { count: ARCHIVE_LIMIT })}</p>}
      {archive.length === 0 && (
        <ListEmpty
          icon={<UiIcon name="archive" size={20} />}
          title={t('empty.archive.title')}
          hint={delayHours > 0 ? t('empty.archive.text', { delay: archiveDelayLabel(delayHours) }) : t('panels.rien-d-archive', { settingsPath: settingsPath('archive') })}
        />
      )}
      {archive.length > 0 && shown.length === 0 && <ListEmpty icon={<UiIcon name="search" size={20} />} title={t('manage-panels.aucun-resultat')} />}
      {buckets.map((bucket) => (
        <ListGroup key={bucket.id} title={bucket.label}>
          {bucket.items.map((item) => (
            <ListRow
              key={item.id}
              icon={(hostnameOf(item.url) || '?').charAt(0).toUpperCase()}
              title={item.title}
              meta={`${spaceGlyphOf(spaces.find((sp) => sp.id === item.spaceId))} ${hostnameOf(item.url)}`.trim()}
              hint={item.url}
              onOpen={() => restore(item.id)}
            />
          ))}
        </ListGroup>
      ))}
    </ListPanel>
  )
}

// ---------- Site control center ----------

// The popover lives in SitePanel.tsx; the overlay host imports it from here with the other panels.
export { SitePanel } from './SitePanel'

// ---------- Region capture ----------

/** The corners and sides of the zone, by their compass names (the classes of styles.css). */
const CAPTURE_HANDLES = ['at-nw', 'at-n', 'at-ne', 'at-e', 'at-se', 'at-s', 'at-sw', 'at-w']

/** The keys of the keyboard's way through a capture, as the system writes them, each with what it does. */
const captureKeys = (platform: PlatformId): Array<[string, string]> => [
  ['←→↑↓', t('panels.capture-deplacer')],
  [platform === 'darwin' ? '⇧' : t('platform.maj'), t('panels.capture-taille')],
  [platform === 'darwin' ? '↩' : t('platform.entree'), t('panels.capture-valider')],
  [t('peek.touche-echap'), t('panels.capture-annuler')]
]

/** Where the buttons of a chosen zone go: under it, above it when there is no room, else on the foot of the window; never past a side. */
export function captureActionsAt(zone: Zone, view: { width: number; height: number }): { left: number; top: number } {
  const bar = { width: 420, height: 40, gap: 8 }
  const below = zone.y + zone.height + bar.gap
  const above = zone.y - bar.gap - bar.height
  const top = below + bar.height <= view.height ? below : above >= bar.gap ? above : view.height - bar.height - bar.gap
  return { left: Math.max(bar.gap, Math.min(zone.x, view.width - bar.width - bar.gap)), top }
}

/**
 * Full-window crosshair: drag to choose what to capture, Escape to cancel. From the keyboard the arrows show a zone in the middle and move it,
 * Shift and the arrows size it, Return takes it (shared/capture-zone.ts); 2 and 3 take the whole page or what is on screen.
 */
/** `translate`: the zone is read and translated (« Traduire une zone… »), not captured. */
export function RegionCapture({ translate = false }: { translate?: boolean } = {}) {
  const [start, setStart] = useState<{ x: number; y: number } | null>(null)
  const [end, setEnd] = useState<{ x: number; y: number } | null>(null)
  const [zone, setZone] = useState<Zone | null>(null)
  const hintId = useId()
  const snapshot = useSnapshot()
  const platform = platformOf(snapshot?.platform)
  // « Annoter les captures »: every capture goes to the sheet, a zone as soon as it is drawn.
  const toSheet = snapshot?.state.settings.annotateCapture === true && !translate
  const act = api()
  const dragged =
    start && end
      ? { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) }
      : null
  const box = dragged ?? zone
  // The zone is chosen and waits for what to do with it (board B01).
  const chosen = !dragged && zone ? zone : null
  const take = (rect: Zone, then: CaptureThen): void => act.captureRegion(rect, then)
  const validate = (rect: Zone): void => (toSheet ? act.captureRegion(rect) : take(rect, 'copy'))
  const commandKey = commandPress('C', platform)
  return (
    <div
      className="capture-surface"
      tabIndex={0}
      role="dialog"
      aria-modal="true"
      aria-label={translate ? t('translate.zone-title') : t('panels.zone-a-capturer')}
      aria-describedby={hintId}
      ref={(el) => el?.focus()}
      onKeyDown={(e) => {
        // 1 zone (the default), 2 page entière, 3 fenêtre visible: the bar's modes.
        if (e.key === 'Escape') return act.closeOverlay()
        if (translate && e.key === 'Enter') {
          if (chosen) void act.translateText({ action: 'zone', rect: chosen })
          return
        }
        if (translate && (e.key === '2' || e.key === '3' || e.key.toLowerCase() === 'c')) return
        if (e.key === '2') return act.captureFullPage()
        if (e.key === '3') return act.captureVisible()
        if (e.key === 'Enter') {
          // On a button, Return presses that button.
          if (chosen && e.target === e.currentTarget) validate(chosen)
          return
        }
        if (chosen && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
          e.preventDefault()
          return take(chosen, 'copy')
        }
        // The first arrow shows the zone where it starts; the next ones move or size it.
        const next = zoneKey(zone, e.key, e.shiftKey, { width: window.innerWidth, height: window.innerHeight })
        if (!next) return
        e.preventDefault()
        setZone(next)
      }}
      onMouseDown={(e) => {
        setZone(null)
        setStart({ x: e.clientX, y: e.clientY })
        setEnd({ x: e.clientX, y: e.clientY })
      }}
      onMouseMove={(e) => start && setEnd({ x: e.clientX, y: e.clientY })}
      onMouseUp={() => {
        if (!dragged || dragged.width < 4 || dragged.height < 4) return act.closeOverlay()
        if (toSheet) return act.captureRegion(dragged)
        // Read at once: there is nothing to choose under a zone to translate.
        if (translate) return void act.translateText({ action: 'zone', rect: dragged })
        setZone(dragged)
        setStart(null)
        setEnd(null)
      }}
    >
      {!dragged && (
        <div className="lu capture-hint" onMouseDown={(e) => e.stopPropagation()} onMouseUp={(e) => e.stopPropagation()}>
          <UiIcon name="capture-area" />
          {/* The sentence, then each key in a capsule with its verb: the whole of it describes the dialog to a screen reader. */}
          <span id={hintId} className="capture-text">
            <span className="capture-lead">{translate ? t('translate.zone-hint') : t('panels.faites-glisser-pour-choisir-la-zone-a-capturer')}</span>
            {!translate && captureKeys(platform).map(([key, verb]) => (
              <span className="capture-key" key={verb}>
                <kbd>{key}</kbd> {verb}
              </span>
            ))}
          </span>
          {!translate && <><button type="button" className="lu lu-btn secondary capture-full" title={t('panels.capturer-toute-la-page-touche-2')} aria-keyshortcuts="2" onClick={() => act.captureFullPage()}>
            {t('panels.page-entiere')}
          </button>
          <button type="button" className="lu lu-btn secondary capture-full" title={t('panels.capturer-l-ecran-touche-3')} aria-keyshortcuts="3" onClick={() => act.captureVisible()}>
            {t('panels.fenetre-visible')}
          </button></>}
        </div>
      )}
      {box && (
        <div className="capture-box" style={{ left: box.x, top: box.y, width: box.width, height: box.height }}>
          {/* The size above the zone, on the left, and the eight marks of its corners and sides: drawn only, the zone is set by the drag or the arrows. */}
          <span className="capture-size" aria-hidden="true">
            {t('panels.capture-dimensions', { width: Math.round(box.width), height: Math.round(box.height) })}
          </span>
          {CAPTURE_HANDLES.map((at) => (
            <span key={at} className={`capture-handle ${at}`} aria-hidden="true" />
          ))}
        </div>
      )}
      {chosen && !translate && (
        <div className="lu capture-actions" style={captureActionsAt(chosen, { width: window.innerWidth, height: window.innerHeight })} onMouseDown={(e) => e.stopPropagation()} onMouseUp={(e) => e.stopPropagation()}>
          <button type="button" className="lu lu-btn primary" aria-keyshortcuts={ariaKeyShortcut('C', platform)} onClick={() => take(chosen, 'copy')}>
            <UiIcon name="copy" /> {t('cmd.copier')} <kbd>{commandKey}</kbd>
          </button>
          <button type="button" className="lu lu-btn secondary" onClick={() => take(chosen, 'annotate')}>
            <UiIcon name="annotate" /> {t('panels.capture-annoter')}
          </button>
          <button type="button" className="lu lu-btn secondary" onClick={() => take(chosen, 'save')}>
            {t('panels.capture-enregistrer')}
          </button>
          <button type="button" className="lu lu-btn secondary" onClick={() => act.closeOverlay()}>
            {t('panels.capture-abandon')}
          </button>
        </div>
      )}
    </div>
  )
}
