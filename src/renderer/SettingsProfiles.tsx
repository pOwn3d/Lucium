// The Profiles pane (Settings): the list of profiles, each with its spaces and its named buttons, then the settings and the data of the picked one. The rows a profile keeps on
// its own (the engine, the archive delay, the download folder, the clearing of its data) are those of CurrentProfileSettings.tsx, drawn here for the
// profile picked in the list; the categories draw them for the profile of the space on screen.

import { useContext, useEffect, useState } from 'react'
import { ProfilePickContext } from './ProfileSelector'
import { eraseFailureText } from '@shared/history-scope'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { PROFILE_NAME_LIMIT, knownProfiles, planProfileCreation, profileLabel, profileLabels, profileRecordsHistory, validateProfileName } from '@shared/profiles'
import { finishPurge, purgePrompt, startPurge } from '@shared/profile-purge'
import { proxyOfProfile } from '@shared/proxy'
import { api } from './api'
import { ProxyEditor } from './ProxyEditor'
import { ArcDialog } from './ArcDialog'
import { ArchiveRow, ClearDataRow, DownloadDirRow, EngineRows, profileEditor } from './CurrentProfileSettings'
import { actionName } from './action-name'
import { Check, Dialog, Group, Row } from './settings-parts'
import { Select } from './ui/Select'
import { t, tp } from '@shared/i18n'
import { settingsPaneLabel } from '@shared/settings-catalog'

interface PaneProps {
  snapshot: UiSnapshot
  update: (patch: Partial<Settings>) => void
}

/** Creating a profile, in two steps: a name, then the spaces that will use the profile. */
function NewProfileDialog({ snapshot, onClose, onCreated }: { snapshot: UiSnapshot; onClose: () => void; onCreated: (id: string) => void }) {
  const { state } = snapshot
  const [step, setStep] = useState<'name' | 'spaces'>('name')
  const [name, setName] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  /** Why « Créer le profil » did nothing, when its request failed. */
  const [failure, setFailure] = useState('')
  const problem = name === '' ? null : validateProfileName(name, profileLabels(state))
  const canContinue = name !== '' && problem === null

  const create = () => {
    const plan = planProfileCreation(state, name, chosen)
    if (!plan.ok) return setStep('name')
    setFailure('')
    // Sent in their order (the name, then the spaces). The box closes on the new profile once they are done; a failure leaves it open and says so.
    Promise.all(plan.actions.map((action) => api().dispatch(action))).then(
      () => onCreated(plan.id),
      (error: unknown) => {
        console.warn('[profiles] the profile could not be created:', error)
        setFailure(t('settings-profiles.profil-non-cree'))
      }
    )
  }

  if (step === 'name') {
    return (
      <Dialog
        key="name"
        title={t('settings-profiles.creer-un-profil')}
        onClose={onClose}
        actions={
          <>
            <button className="button" onClick={onClose}>
              {t('settings-profiles.annuler')}
            </button>
            <button className="button primary" disabled={!canContinue} onClick={() => setStep('spaces')}>
              {t('settings-profiles.continuer')}
            </button>
          </>
        }
      >
        <label className="dialog-field">
          {t('settings-profiles.comment-voulez-vous-appeler-ce-profil')}
          <input
            className="field"
            placeholder={t('settings-profiles.nom-du-profil')}
            maxLength={PROFILE_NAME_LIMIT}
            aria-invalid={problem !== null}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && canContinue && setStep('spaces')}
          />
        </label>
        {problem && (
          <p className="dialog-error" role="alert">
            {problem}
          </p>
        )}
      </Dialog>
    )
  }

  return (
    <Dialog
      key="spaces"
      title={t('settings-profiles.profil-label', { label: name.trim() })}
      onClose={onClose}
      actions={
        <>
          <button className="button" onClick={() => setStep('name')}>
            {t('settings-profiles.retour')}
          </button>
          <button className="button primary" onClick={create}>
            {t('settings-profiles.creer-le-profil')}
          </button>
        </>
      }
    >
      <div className="dialog-field">{t('settings-profiles.quels-espaces-doivent-utiliser-ce-profil')}</div>
      <div className="dialog-spaces" role="group" aria-label={t('settings-profiles.espaces-du-profil')}>
        {state.spaces.map((space) => (
          <label key={space.id} className="dialog-space">
            <input type="checkbox" checked={chosen.includes(space.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, space.id] : chosen.filter((id) => id !== space.id))} />
            <span>
              {space.emoji} {space.name}
            </span>
            <span className="muted">{profileLabel(state.settings, space.profileId)}</span>
          </label>
        ))}
      </div>
      {failure && (
        <p className="dialog-error" role="alert">
          {failure}
        </p>
      )}
      <p className="dialog-note">{t('settings-profiles.chaque-profil-a-ses-propres-donnees')}</p>
    </Dialog>
  )
}

/** Renaming a profile: the name of a profile, never the names of its spaces. */
function RenameProfileDialog({ snapshot, profileId, onClose }: { snapshot: UiSnapshot; profileId: string; onClose: () => void }) {
  const { settings } = snapshot.state
  const [name, setName] = useState(profileLabel(settings, profileId))
  const trimmed = name.trim()
  const unchanged = trimmed === profileLabel(settings, profileId)
  const problem = trimmed === '' || unchanged ? null : validateProfileName(trimmed, profileLabels(snapshot.state, profileId))
  const canSave = trimmed !== '' && !unchanged && problem === null
  const save = () => {
    if (!canSave) return
    void api().dispatch({ type: 'settings/update', patch: { profileNames: { ...settings.profileNames, [profileId]: trimmed } } })
    onClose()
  }
  return (
    <Dialog
      title={t('settings-profiles.renommer-votre-profil')}
      onClose={onClose}
      actions={
        <>
          <button className="button" onClick={onClose}>
            {t('settings-profiles.annuler')}
          </button>
          <button className="button primary" disabled={!canSave} onClick={save}>
            {t('settings-profiles.renommer')}
          </button>
        </>
      }
    >
      <label className="dialog-field">
        {t('settings-profiles.nom-du-profil')}
        {/* Named by its label: a name of its own carried the technical identifier of the profile, which a screen reader then read. */}
        <input className="field" maxLength={PROFILE_NAME_LIMIT} aria-invalid={problem !== null} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
      </label>
      {problem && (
        <p className="dialog-error" role="alert">
          {problem}
        </p>
      )}
      <p className="dialog-note">{t('settings-profiles.cela-ne-change-pas-le-nom-des-espaces-associes')}</p>
    </Dialog>
  )
}

/** "Nettoyer": the unused profiles are named, with what goes with them, before any of it is erased. */
function PurgeDialog({ names, onCancel, onConfirm }: { names: string[]; onCancel: () => void; onConfirm: () => void }) {
  const prompt = purgePrompt(names)
  return <ArcDialog title={prompt.title} message={prompt.message} items={prompt.items} confirmLabel={prompt.confirm} cancelLabel={t('confirm-box.annuler')} onCancel={onCancel} onConfirm={onConfirm} />
}

/** Deleting a profile that spaces use: they are moved first to the profile picked here, then it is deleted. */
function MoveSpacesDialog({ snapshot, profileId, onCancel, onConfirm }: { snapshot: UiSnapshot; profileId: string; onCancel: () => void; onConfirm: (target: string) => void }) {
  const { settings } = snapshot.state
  const others = knownProfiles(snapshot.state).filter((id) => id !== profileId)
  const [target, setTarget] = useState('default')
  return (
    <Dialog
      title={t('settings-profiles.supprimer-le-profil-label', { label: profileLabel(settings, profileId) })}
      onClose={onCancel}
      actions={
        <>
          <button className="button" onClick={onCancel}>
            {t('settings-profiles.annuler')}
          </button>
          <button className="button danger" onClick={() => onConfirm(target)}>
            {t('settings-profiles.supprimer-le-profil')}
          </button>
        </>
      }
    >
      <div className="dialog-field">
        {t('settings-profiles.ou-ranger-les-espaces')}
        <Select<string> label={t('settings-profiles.ou-ranger-les-espaces')} value={target} options={others.map((id) => ({ value: id, label: profileLabel(settings, id) }))} onChange={setTarget} />
      </div>
      <p className="dialog-note">{t('settings-profiles.ses-cookies-connexions-seront-effaces')}</p>
    </Dialog>
  )
}

export function ProfilesPane({ snapshot, update, goTo }: PaneProps & { goTo: (target: string) => void }) {
  const { settings, spaces } = snapshot.state
  const ids = knownProfiles(snapshot.state)
  const picked = useContext(ProfilePickContext)
  const [selected, setSelected] = useState('default')
  useEffect(() => {
    if (picked) setSelected(picked.id)
  }, [picked])
  const [dialog, setDialog] = useState<{ kind: 'create' } | { kind: 'rename' | 'delete'; id: string } | null>(null)
  const [message, setMessage] = useState('')
  // The unused profiles "Nettoyer" found, while the box that asks whether to erase them is open: nothing is erased before its confirmation.
  const [purging, setPurging] = useState<string[] | null>(null)
  const setProfile = profileEditor(snapshot, update)

  const id = ids.includes(selected) ? selected : 'default'
  const own = settings.profiles[id] ?? {}
  const inherits = id !== 'default'
  const label = profileLabel(settings, id)
  const spacesOf = (profile: string) => spaces.filter((s) => s.profileId === profile)

  const remove = async (profile: string, target?: string) => {
    // Read before the main process forgets it.
    const name = profileLabel(settings, profile)
    setDialog(null)
    setSelected('default')
    setMessage('')
    // A space put aside waits for its profile: the deletion would be refused, so nothing is moved first.
    if (snapshot.state.sessions.some((session) => session.space?.space.profileId === profile)) {
      setMessage(t('settings-profiles.espace-de-cote'))
      return
    }
    // The main process turns the hand over down without an error while one of these spaces is locked, and the deletion would then fail on a raw one.
    if (spacesOf(profile).some((space) => snapshot.lock?.lockedSpaces.includes(space.id))) {
      setMessage(t('lock.deverrouillez-l-espace-d-abord'))
      return
    }
    try {
      // Before the erase, in one step: the spaces, and with them the favourites and the work views, which would otherwise go with the profile.
      if (spacesOf(profile).length > 0) await api().dispatch({ type: 'profile/hand-over', id: profile, into: target ?? 'default' })
    } catch (error) {
      console.warn('[profiles] the spaces could not be moved:', error)
      setMessage(t('settings-profiles.espaces-non-deplaces'))
      return
    }
    // The main process erases everything, then forgets the name and retires the id (shared/profile-retire.ts). The profile stays listed if its data
    // could not all be erased: the message says why.
    await api()
      .deleteProfile(profile)
      .then(
        () => setMessage(t('settings-profiles.profil-supprime', { label: name })),
        (error: unknown) => setMessage(eraseFailureText(error))
      )
  }

  return (
    <>
      <div data-setting="profileNames profiles">
        <Group title={t('settings-profiles.vos-profils')} footnote={t('settings-profiles.liste-note')}>
          <div className="profile-list" role="group" aria-label={t('settings.pane-profiles')}>
            {ids.map((profile) => {
              const used = spacesOf(profile)
              const name = profileLabel(settings, profile)
              return (
                <div key={profile} className="pref-row profile-row">
                  {/* The name picks the profile whose settings are shown below. */}
                  <button type="button" className={profile === id ? 'profile-pick current' : 'profile-pick'} aria-pressed={profile === id} onClick={() => setSelected(profile)}>
                    <span className="profile-avatar" aria-hidden="true">
                      {[...name][0]?.toUpperCase()}
                    </span>
                    <span className="profile-name">
                      {name}
                      <span className="pref-hint">{used.length === 0 ? t('settings-profiles.aucun-espace') : tp('settings-profiles.espaces-noms', used.length, { names: used.map((s) => s.name).join(', ') })}</span>
                    </span>
                  </button>
                  <button type="button" className="button" aria-label={actionName(t('settings-profiles.renommer-action'), name)} onClick={() => setDialog({ kind: 'rename', id: profile })}>
                    {t('settings-profiles.renommer-action')}
                  </button>
                  {profile !== 'default' && (
                    <button type="button" className="button" aria-label={actionName(t('settings-profiles.supprimer-action'), name)} onClick={() => setDialog({ kind: 'delete', id: profile })}>
                      {t('settings-profiles.supprimer-action')}
                    </button>
                  )}
                </div>
              )
            })}
            <div className="pref-row">
              <button type="button" className="button" onClick={() => setDialog({ kind: 'create' })}>
                {t('settings-profiles.nouveau-profil')}
              </button>
            </div>
          </div>
        </Group>
      </div>

      <div className="profile-details" role="group" aria-label={t('settings-profiles.profil-label', { label })}>
        <Group title={t('settings-profiles.reglages-du-profil', { label })}>
          <p className="pref-row pref-message profile-scope">{t('settings-profiles.ces-valeurs-pour-ce-profil')}</p>
          <EngineRows key={`engine-${id}`} snapshot={snapshot} update={update} profileId={id} place="profiles" />
          <ArchiveRow key={`archive-${id}`} snapshot={snapshot} update={update} profileId={id} place="profiles" />
          <DownloadDirRow snapshot={snapshot} update={update} profileId={id} place="profiles" />
          <Check
            label={t('settings-profiles.garder-l-historique-de-ce-profil')}
            info={t('settings-profiles.garder-l-historique-de-ce-profil-info')}
            hint={inherits && own.historyOff === undefined ? t('settings-profiles.comme-le-profil-par-defaut') : undefined}
            // Said in the affirmative, as the same setting is on its page (« Garder l’historique des pages visitées »): on while the history is kept, which is
            // the stored setting `historyOff` turned around.
            checked={profileRecordsHistory(settings, id)}
            onChange={(keep) => setProfile(id, { historyOff: !keep })}
          />
          {inherits && own.historyOff !== undefined && (
            <Row label="">
              <button className="link-button pref-inherit" onClick={() => setProfile(id, { historyOff: undefined })}>
                {t('settings-profiles.comme-le-defaut')}
              </button>
            </Row>
          )}
          {settings.proxyEnabled ? (
            <>
              <ProxyEditor key={id} name={label} value={proxyOfProfile(settings, id)} onChange={(proxy) => setProfile(id, { proxy })} />
              {inherits && own.proxy !== undefined && (
                <Row label="">
                  <button className="link-button pref-inherit" onClick={() => setProfile(id, { proxy: undefined })}>
                    {t('settings-profiles.comme-le-defaut')}
                  </button>
                </Row>
              )}
            </>
          ) : (
            // No control while the proxy is off: a row that leads to its setting, with its value.
            <Row label={t('settings-profiles.proxy')} hint={t('settings-profiles.proxy-celui-de', { page: settingsPaneLabel('protection') })}>
              <button type="button" className="link-button" aria-label={actionName(t('settings-profiles.proxy-reglage-general'), t('settings-profiles.proxy'))} onClick={() => goTo('protection/network')}>
                {t('settings-profiles.proxy-reglage-general')}
              </button>
            </Row>
          )}
        </Group>

        <Group title={t('settings-profiles.donnees-de-ce-profil')}>
          <ClearDataRow key={`clear-${id}`} snapshot={snapshot} profileId={id} place="profiles" />
          <Row label={t('settings-profiles.effacer-les-donnees-des-profils-inutilises')} hint={t('settings-profiles.les-donnees-d-un-profil-inutilise-restent')} searchKey="purgeProfiles">
            <button
              className="button"
              onClick={() => {
                setMessage('')
                void startPurge(api(), { ask: setPurging, say: setMessage })
              }}
            >
              {t('settings-profiles.nettoyer')}
            </button>
          </Row>
          {message && (
            <div className="pref-row pref-message" role="status">
              {message}
            </div>
          )}
        </Group>
      </div>

      {dialog?.kind === 'create' && (
        <NewProfileDialog
          snapshot={snapshot}
          onClose={() => setDialog(null)}
          onCreated={(created) => {
            setSelected(created)
            setDialog(null)
          }}
        />
      )}
      {dialog?.kind === 'rename' && <RenameProfileDialog snapshot={snapshot} profileId={dialog.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' &&
        (spacesOf(dialog.id).length > 0 ? (
          <MoveSpacesDialog snapshot={snapshot} profileId={dialog.id} onCancel={() => setDialog(null)} onConfirm={(target) => void remove(dialog.id, target)} />
        ) : (
          <ArcDialog title={t('settings-profiles.supprimer-le-profil-label', { label: profileLabel(settings, dialog.id) })} message={t('settings-profiles.ses-cookies-connexions-seront-effaces')} cancelLabel={t('settings-profiles.annuler')} confirmLabel={t('settings-profiles.supprimer-le-profil')} onCancel={() => setDialog(null)} onConfirm={() => void remove(dialog.id)} />
        ))}
      {purging !== null && (
        <PurgeDialog
          names={purging.map((profile) => profileLabel(settings, profile))}
          onCancel={() => setPurging(null)}
          onConfirm={() => {
            setPurging(null)
            void finishPurge(api(), purging, { say: setMessage })
          }}
        />
      )}
    </>
  )
}
