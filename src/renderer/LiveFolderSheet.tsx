import { useEffect, useState } from 'react'
import { GITHUB_WHATS, GITLAB_DEFAULT_HOST, LIVE_FOLDERS_MAX, LIVE_INTERVAL_MS, gitlabSource, isLiveFolder, parseLiveSource, type GithubWhat, type GitlabMode, type LiveSource } from '@shared/live-folders'
import { LIVE_TOKEN_MAX, isLiveToken } from '@shared/live-token'
import type { UiSnapshot } from '@shared/ipc'
import { NAME_MAX } from '@shared/state-clean'
import { api, useSnapshot } from './api'
import { Button, Field } from './ui/controls'
import { Select } from './ui/Select'
import { Sheet } from './ui/surfaces'
import './bookmarks.css'
import { t } from '@shared/i18n'

const INTERVAL_MINUTES = Math.round(LIVE_INTERVAL_MS / 60_000)

/** What a source is called in the field: the address of a feed, `owner/name` for a repository (a GitLab has fields of its own). */
const sourceText = (source: LiveSource): string => (source.kind === 'feed' ? source.url : source.kind === 'github' ? source.repo : '')

/** What the sheet follows: a feed or a GitHub repository (the one field that reads its address), or the merge requests of a GitLab (its own fields). */
type Kind = 'auto' | 'gitlab'

/**
 * The sheet of a live folder (setting `liveFolders`): the address of a feed (RSS, Atom) or a public GitHub repository, or the merge requests of a
 * GitLab (a host, then a public project or "mine" with a personal access token), and a name. It makes the folder, or, opened from the menu of a live
 * folder (`folderId`), changes its source and its name. Nothing is asked of the network from here: the first look is made by the scheduler of the main
 * process, a moment after the folder exists. The token is typed here, handed once to the main process (which seals it in the keychain), and never read
 * back: the field stays empty, and the sheet only knows whether one is kept for the host.
 */
export function LiveFolderSheet({ folderId }: { folderId?: string }) {
  // Waits for the first snapshot: the fields start from the source and the name of the folder, which no render before it knows.
  const snapshot = useSnapshot()
  if (!snapshot) return null
  return <LiveFolderForm snapshot={snapshot} folderId={folderId} />
}

function LiveFolderForm({ snapshot, folderId }: { snapshot: UiSnapshot; folderId?: string }) {
  const existing = snapshot.state.folders.find((f) => f.id === folderId && f.live)
  const [text, setText] = useState(() => (existing?.live ? sourceText(existing.live.source) : ''))
  const [what, setWhat] = useState<GithubWhat>(() => (existing?.live?.source.kind === 'github' ? existing.live.source.what : 'releases'))
  const [name, setName] = useState(() => existing?.name ?? '')
  const held = existing?.live?.source.kind === 'gitlab' ? existing.live.source : null
  const [kind, setKind] = useState<Kind>(() => (held ? 'gitlab' : 'auto'))
  const [host, setHost] = useState(() => held?.host ?? GITLAB_DEFAULT_HOST)
  const [mode, setMode] = useState<GitlabMode>(() => held?.mode ?? 'project')
  const [project, setProject] = useState(() => (held?.mode === 'project' ? held.project : ''))
  const [token, setToken] = useState('')
  const [stored, setStored] = useState(false)
  const [tokenProblem, setTokenProblem] = useState<string | null>(null)
  const act = api()

  const liveCount = snapshot.state.folders.filter(isLiveFolder).length
  const full = existing === undefined && liveCount >= LIVE_FOLDERS_MAX
  const parsed = kind === 'auto' ? parseLiveSource(text, what) : null
  const gitlab = kind === 'gitlab' ? gitlabSource(host, mode, project) : null
  const source: LiveSource | null = kind === 'gitlab' ? gitlab : parsed?.kind === 'github' ? { ...parsed, what } : parsed
  const typed = kind === 'gitlab' ? host.trim() !== '' || project.trim() !== '' : text.trim() !== ''
  // The token matters for "mine" only: the host it is for, and whether the one typed (or already kept) is enough to look.
  const tokenHost = gitlab?.mode === 'mine' ? gitlab.host : null
  const typedToken = token.trim()
  const tokenBad = tokenHost !== null && typedToken !== '' && !isLiveToken(typedToken)
  const tokenMissing = tokenHost !== null && typedToken === '' && !stored
  useEffect(() => {
    setStored(false)
    if (tokenHost === null) return
    let current = true
    void act.liveToken({ op: 'has', host: tokenHost }).then((reply) => {
      if (current) setStored(reply.ok && reply.stored)
    })
    return () => {
      current = false
    }
  }, [tokenHost, act])
  const ready = source !== null && !full && !tokenBad && !tokenMissing
  const submit = async () => {
    if (!source || !ready) return
    // The token goes first: a folder that could not keep it is not made (it would only say "no token" at its first look).
    if (tokenHost !== null && typedToken !== '') {
      const reply = await act.liveToken({ op: 'set', host: tokenHost, token: typedToken })
      if (!reply.ok) {
        setTokenProblem(reply.error === 'unavailable' ? t('live-folder-sheet.jeton-non-garde-indisponible') : t('live-folder-sheet.jeton-non-garde'))
        return
      }
      setToken('')
    }
    if (existing) void act.dispatch({ type: 'livefolder/edit', id: existing.id, source, name })
    else void act.dispatch({ type: 'livefolder/create', source, name, spaceId: snapshot.state.activeSpaceId })
    act.closeOverlay()
  }
  const removeToken = async () => {
    if (tokenHost === null) return
    const reply = await act.liveToken({ op: 'clear', host: tokenHost })
    setStored(!(reply.ok && !reply.stored))
  }
  const onText = (value: string) => {
    setText(value)
    // A GitHub address names what to follow by its page (/issues, /pull…): the choice follows it.
    const next = parseLiveSource(value, what)
    if (next?.kind === 'github') setWhat(next.what)
  }

  const title = existing ? t('live-folder-sheet.source-du-dossier-en-direct') : t('live-folder-sheet.nouveau-dossier-en-direct')
  return (
    <Sheet
      width={640}
      name="livefolder"
      icon="rss"
      title={title}
      actions={
        <>
          <Button onClick={() => act.closeOverlay()}>{t('confirm-box.annuler')}</Button>
          <Button variant="primary" type="submit" dataAction="submit" disabled={!ready}>
            {existing ? t('templates.enregistrer') : t('live-folder-sheet.creer-le-dossier')}
          </Button>
        </>
      }
      onCancel={() => act.closeOverlay()}
      onSubmit={() => void submit()}
    >
      <div className="livefolder">
        <div className="inline-select">
          <span id="livefolder-kind-label">{t('live-folder-sheet.type-de-source')}</span>
          <Select<Kind>
            labelledBy="livefolder-kind-label"
            dataField="kind"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'auto', label: t('live-folder-sheet.type-flux-ou-github') },
              { value: 'gitlab', label: t('live-folder-sheet.type-gitlab') }
            ]}
          />
        </div>
        {kind === 'auto' && <Field label={t('live-folder-sheet.flux-rss-ou-atom-ou-depot-github-public')} data-field="source" data-autofocus spellCheck={false} placeholder={t('live-folder-sheet.exemple-de-saisie')} value={text} onChange={onText} />}
        {kind === 'gitlab' && (
          <>
            <Field label={t('live-folder-sheet.hote-gitlab')} data-field="gitlab-host" data-autofocus spellCheck={false} autoComplete="off" placeholder={t('live-folder-sheet.hote-gitlab-exemple')} value={host} onChange={setHost} />
            <div className="inline-select">
              <span id="livefolder-gitlab-mode-label">{t('live-folder-sheet.gitlab-demandes')}</span>
              <Select<GitlabMode>
                labelledBy="livefolder-gitlab-mode-label"
                dataField="gitlab-mode"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'project', label: t('live-folder-sheet.gitlab-projet-public') },
                  { value: 'mine', label: t('live-folder-sheet.gitlab-mes-demandes') }
                ]}
              />
            </div>
            {mode === 'project' && <Field label={t('live-folder-sheet.projet-gitlab')} data-field="gitlab-project" spellCheck={false} autoComplete="off" placeholder={t('live-folder-sheet.projet-gitlab-exemple')} value={project} onChange={setProject} />}
            {mode === 'mine' && (
              <>
                {/* Never filled in and never shown again: the token is handed over once and sealed by the keychain of this Mac. */}
                <Field label={t('live-folder-sheet.jeton-gitlab')} type="password" data-field="gitlab-token" spellCheck={false} autoComplete="off" maxLength={LIVE_TOKEN_MAX} value={token} onChange={setToken} />
                {stored && (
                  <div className="inline-select" data-token-kept>
                    <span>{t('live-folder-sheet.jeton-gitlab-enregistre')}</span>
                    <Button onClick={() => void removeToken()}>{t('live-folder-sheet.retirer-le-jeton')}</Button>
                  </div>
                )}
                {tokenBad && <p className="livefolder-problem" role="alert">{t('live-folder-sheet.jeton-gitlab-invalide')}</p>}
                {tokenMissing && typed && <p className="livefolder-problem" role="alert">{t('live-folder-sheet.jeton-gitlab-requis')}</p>}
              </>
            )}
          </>
        )}
        {source?.kind === 'github' && (
          // A div, not a label: a click on a row of the list would bubble to a label and press the button again, which reopens the list.
          <div className="inline-select">
            <span id="livefolder-what-label">{t('live-folder-sheet.suivre')}</span>
            <Select<GithubWhat> labelledBy="livefolder-what-label" dataField="what" value={what} onChange={setWhat} options={GITHUB_WHATS.map((w) => ({ value: w.what, label: w.label }))} />
          </div>
        )}
        <Field label={t('live-folder-sheet.nom-du-dossier-facultatif')} data-field="name" maxLength={NAME_MAX} placeholder={t('live-folder-sheet.celui-de-la-source-si-vous-ne-dites-rien')} value={name} onChange={setName} />
        {typed && !source && <p className="livefolder-problem" role="alert">{kind === 'gitlab' ? t('live-folder-sheet.gitlab-invalide') : t('live-folder-sheet.ni-adresse-ni-depot')}</p>}
        {tokenProblem !== null && <p className="livefolder-problem" role="alert">{tokenProblem}</p>}
        {full && <p className="livefolder-problem" role="alert">{t('live-folder-sheet.trop-de-dossiers', { max: LIVE_FOLDERS_MAX })}</p>}
        <p className="livefolder-note">
          {source?.kind !== 'gitlab'
            ? t('live-folder-sheet.sans-compte-ni-cookie-toutes-les-minutes', { minutes: INTERVAL_MINUTES })
            : source.mode === 'mine'
              ? t('live-folder-sheet.note-gitlab-jeton', { minutes: INTERVAL_MINUTES })
              : t('live-folder-sheet.note-gitlab-public', { minutes: INTERVAL_MINUTES })}
        </p>
      </div>
    </Sheet>
  )
}
