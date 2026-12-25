// « Installer l'allemand → français ? »: what a translation without a model offers, in the text window and in the panel of an image. The one click that
// downloads (the list of the pair's files, then the files): the main process says which pairs are missing.

import { useState } from 'react'
import { t } from '@shared/i18n'
import { languageName, languagePhrase } from '@shared/translate-quick'
import { api } from './api'

export function TranslateInstall({ from, to, onInstalled, onClose }: { from: string; to: string; onInstalled: () => void; onClose?: () => void }) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const install = async (): Promise<void> => {
    setBusy(true)
    setProblem('')
    try {
      const reply = (await api().translateText({ action: 'install', from, to })) as { ok: boolean; message?: string } | null
      if (reply?.ok) return onInstalled()
      setProblem(reply?.message ?? t('translate.unavailable'))
    } catch (error) {
      console.warn('[translate] the language could not be installed:', error)
      setProblem(t('translate.unavailable'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="tt-install" aria-labelledby="tt-install-title">
      <h2 id="tt-install-title">{t('translate.text-install-title', { from: languagePhrase(from, 'the'), to: languageName(to) })}</h2>
      <p>{t('translate.text-install-body')}</p>
      <p className="tt-problem" role="status">
        {busy ? t('translate.text-installing') : problem}
      </p>
      <div className="tt-actions">
        <button type="button" className="tk-btn quiet" onClick={() => void api().translateText({ action: 'languages' })}>
          {t('translate.text-languages')}
        </button>
        <button
          type="button"
          className="tk-btn"
          onClick={() => {
            if (busy) void api().translateText({ action: 'cancel-install' })
            else onClose?.()
          }}
          disabled={!busy && !onClose}
        >
          {t('translate.text-cancel')}
        </button>
        <button type="button" className="tk-btn primary" disabled={busy} onClick={() => void install()}>
          {t('translate.text-install')}
        </button>
      </div>
    </section>
  )
}
