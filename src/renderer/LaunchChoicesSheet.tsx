// The two questions of a new profile (main/shell/launch-sheets.ts), asked before anything they command leaves the machine: protected videos (the DRM
// build asks Google for Widevine) and the updates of the extensions. Both switches are off. Closing the sheet is no answer: it comes back at the next
// launch. The first-launch guide follows the answer, at once or after the restart the videos need.

import { useState } from 'react'
import { t } from '@shared/i18n'
import type { Settings } from '@shared/model'
import { api, useSnapshot } from './api'
import { Button, Switch } from './ui/controls'
import { Sheet } from './ui/surfaces'
import './launch-choices.css'

function Question({ title, text, note, checked, onChange }: { title: string; text: string; note: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <section className="lc-question">
      <div className="lc-head">
        <h3>{title}</h3>
        <Switch label={title} checked={checked} onChange={onChange} />
      </div>
      <p>{text}</p>
      <p className="lu-help">{note}</p>
    </section>
  )
}

export function LaunchChoicesSheet() {
  const act = api()
  const snapshot = useSnapshot()
  // A switch left alone is `null`: it shows the setting, and writes nothing.
  const [videos, setVideos] = useState<boolean | null>(null)
  const [updates, setUpdates] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  if (!snapshot) return null
  const { settings } = snapshot.state
  /** Only a build that has the module asks about protected videos. */
  const module = snapshot.protectedVideos
  const video = videos ?? settings.protectedVideos
  const update = updates ?? settings.webStoreUpdates !== 'manual'
  // This launch started with the module or without it: another choice than that one needs a restart.
  const restart = module !== undefined && (video === settings.protectedVideos) === (module.restartPending === true)

  const answer = async () => {
    setBusy(true)
    setProblem('')
    const patch: Partial<Settings> = restart ? { firstRunStep: 'guide' } : { firstRunStep: 'done', firstLaunchDone: true }
    if (videos !== null && module) patch.protectedVideos = videos
    if (updates !== null) patch.webStoreUpdates = updates ? 'daily' : 'manual'
    try {
      await act.dispatch({ type: 'settings/update', patch })
    } catch (error) {
      console.warn('[launch-choices] the answer could not be recorded:', error)
      setProblem(t('first-launch.choix-non-enregistres'))
      setBusy(false)
      return
    }
    if (!restart) return act.openOverlay({ panel: 'firstlaunch' })
    // The button comes back: a restart can be refused (an update waits), and says so in the window.
    setBusy(false)
    act.restartForGraphics()
  }

  return (
    <Sheet
      width={440}
      name="launch-choices"
      title={t(module ? 'launch-choices.titre-deux' : 'launch-choices.titre-un')}
      onCancel={() => act.closeOverlay()}
      actions={
        <Button variant="primary" autoFocus busy={busy} onClick={() => void answer()}>
          {t(restart ? 'launch-choices.relancer' : 'first-launch.continuer')}
        </Button>
      }
    >
      <div className="lc-form">
        <p className="lc-lead">{t('launch-choices.rien-ne-part')}</p>
        {module && <Question title={t('launch-choices.videos')} text={t('launch-choices.videos-texte')} note={t('launch-choices.videos-note')} checked={video} onChange={setVideos} />}
        <Question title={t('launch-choices.extensions')} text={t('launch-choices.extensions-texte')} note={t('launch-choices.extensions-note')} checked={update} onChange={setUpdates} />
        <p className="lu-help">{t('launch-choices.changer-d-avis')}</p>
        {problem && (
          <p className="lc-problem" role="alert">
            {problem}
          </p>
        )}
      </div>
    </Sheet>
  )
}
