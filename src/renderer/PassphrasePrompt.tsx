// The passphrase panel: the main process asks for the phrase of a sealed file (an export being restored, the file of another Mac), or for the one that
// will seal a file. It is the dialog of the questions (ui/surfaces.tsx) with one field. Escape or "Annuler" gives up, Return answers. What is typed lives in this component and goes to the main process through
// `answerPassphrase`: it is not kept, logged or stored.

import { useState } from 'react'
import { PASSPHRASE_MAX_LENGTH, type PassphraseRequest } from '@shared/ipc'
import { PASSPHRASE_MIN, passphraseState } from '@shared/ui-logic'
import { api } from './api'
import { t } from '@shared/i18n'
import { Button, PassphraseFields, Segmented } from './ui/controls'
import { Banner, Sheet, TiledDialog } from './ui/surfaces'
import './ask-sheet.css'

type Seal = 'sealed' | 'plain'

/**
 * « Exporter cet espace… » in one sheet (design handoff § 12.3), in place of a native question then a panel for the phrase: what the file holds, « Chiffré » or
 * « Sans chiffrement », the phrase twice (with its gauge and its rules) when sealed and the warning that goes with it, « Annuler » and « Exporter… », which
 * stays off until the phrases are right. It answers the phrase, an empty text for the file without encryption, or null; the file picker of the system follows.
 */
function SealSheet({ request }: { request: PassphraseRequest }) {
  const act = api()
  const [seal, setSeal] = useState<Seal>('sealed')
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const sealed = seal === 'sealed'
  const ready = !sealed || passphraseState(first, second).ready
  const answer = (value: string | null) => {
    act.answerPassphrase(request.id, value)
    // Whatever the answer, the phrase does not stay in the page.
    setFirst('')
    setSecond('')
  }
  return (
    <Sheet
      width={420}
      name="export-space"
      icon="archive"
      title={request.title}
      onCancel={() => answer(null)}
      actions={
        <>
          <Button onClick={() => answer(null)}>{t('passphrase-prompt.annuler')}</Button>
          <Button type="submit" variant="primary" disabled={!ready} onClick={() => answer(sealed ? first : '')}>
            {t('space-transfer.exporter')}
          </Button>
        </>
      }
    >
      <div className="lu-sheet-form">
        <p>{request.message}</p>
        <Segmented<Seal>
          label={t('space-transfer.chiffrement-du-fichier')}
          options={[
            { value: 'sealed', label: t('space-transfer.chiffre') },
            { value: 'plain', label: t('space-transfer.sans-chiffrement') }
          ]}
          value={seal}
          onChange={setSeal}
        />
        {sealed && (
          <>
            <PassphraseFields
              first={first}
              second={second}
              onFirst={setFirst}
              onSecond={setSecond}
              maxLength={PASSPHRASE_MAX_LENGTH}
              labels={{
                first: t('space-transfer.phrase-secrete'),
                second: t('lock-settings.la-meme-encore-une-fois'),
                gauge: t('lock-settings.force-de-la-phrase'),
                rule: t('lock-settings.regle-longueur', { min: PASSPHRASE_MIN }),
                same: t('lock-settings.phrases-identiques'),
                different: t('lock-settings.phrases-differentes')
              }}
            />
            <Banner gravity="attention">{t('space-transfer.sans-cette-phrase-le-fichier-ne-s-ouvre-plus')}</Banner>
          </>
        )}
      </div>
    </Sheet>
  )
}

export function PassphrasePrompt({ request }: { request: PassphraseRequest }) {
  return request.seal ? <SealSheet request={request} /> : <PhrasePrompt request={request} />
}

/** The dialog that asks for one phrase: to open a sealed file, or (with `minimum`) to choose the one that will seal a file, its length counted under the field. */
function PhrasePrompt({ request }: { request: PassphraseRequest }) {
  const [passphrase, setPassphrase] = useState('')
  const act = api()
  const answer = (value: string | null) => {
    act.answerPassphrase(request.id, value)
    setPassphrase('')
  }
  // Counted as the main process counts it (normalised, by character).
  const length = [...passphrase.normalize('NFKC')].length
  const ready = length >= (request.minimum ?? 1)
  const accept = () => {
    if (ready) answer(passphrase)
  }

  return (
    <TiledDialog
      name="passphrase"
      className="passphrase-prompt"
      tone="question"
      icon="lock"
      title={request.title}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          answer(null)
        } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
          event.preventDefault()
          accept()
        }
      }}
      foot={
        <>
          <Button dataAction="cancel" onClick={() => answer(null)}>
            {t('passphrase-prompt.annuler')}
          </Button>
          <Button dataAction="confirm" variant="primary" disabled={!ready} onClick={accept}>
            {t('passphrase-prompt.ouvrir')}
          </Button>
        </>
      }
    >
      <p>{request.message}</p>
      {request.problem && (
        <p className="passphrase-problem" role="alert">
          {request.problem}
        </p>
      )}
      <input
        className="passphrase-field"
        name="passphrase"
        type="password"
        data-autofocus=""
        aria-label={t('passphrase-prompt.phrase-secrete')}
        placeholder={t('passphrase-prompt.phrase-secrete')}
        autoComplete="off"
        spellCheck={false}
        value={passphrase}
        maxLength={PASSPHRASE_MAX_LENGTH}
        onChange={(e) => setPassphrase(e.target.value)}
      />
      {request.minimum !== undefined && <p className="passphrase-count">{t('passphrase-prompt.compteur', { count: length, min: request.minimum })}</p>}
    </TiledDialog>
  )
}
