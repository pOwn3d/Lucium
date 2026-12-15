// The welcome of the very first launch, also Aide › Premier lancement…: a short sheet with the three things worth deciding at once. What to bring from
// another browser (its data is read on this Mac: the import sheet does the work, nothing is sent anywhere), light or dark, and whether
// Lucium opens the links of other applications. "Plus tard" closes it without a question. Every choice is applied as it is made.

import { useEffect, useState } from 'react'
import type { ImportSourceInfo } from '@shared/import-sources'
import type { Settings } from '@shared/model'
import { api, useSnapshot } from './api'
import { DISCOVER_REQUEST } from '@shared/discover'
import { t } from '@shared/i18n'
import { Button, Segmented } from './ui/controls'
import { Sheet } from './ui/surfaces'
import './welcome-sheet.css'

/** The browsers the sheet names: the ones people come from. The import sheet itself lists more. */
export const WELCOME_SOURCES = ['arc', 'chrome', 'safari', 'firefox'] as const

type Appearance = Settings['interfaceAppearance']
// The order of the segmented selector of the handoff (§ 11): « Automatique », « Clair », « Sombre ».
const APPEARANCES: ReadonlyArray<{ value: Appearance; label: () => string; hint: () => string }> = [
  { value: 'auto', label: () => t('menu.automatique'), hint: () => t('welcome.suit-le-mac') },
  { value: 'light', label: () => t('menu.clair'), hint: () => t('welcome.toujours-clair') },
  { value: 'dark', label: () => t('menu.sombre'), hint: () => t('welcome.toujours-sombre') }
]

interface ViewProps {
  /** The browsers found on this Mac, null while they are being looked for. */
  sources: ImportSourceInfo[] | null
  appearance: Appearance
  /** Whether Lucium already is the browser of the system, null while that is asked. */
  isDefault: boolean | null
  onImport: () => void
  onAppearance: (value: Appearance) => void
  onDefault: () => void
  onClose: () => void
  /** Opens « Découvrir Lucium »; without it (the sheet drawn alone) the sheet has no such button. */
  onDiscover?: () => void
}

/**
 * The sheet as it is drawn from what it is given (the container below fetches it). The sheet of 440 px of the first launch (design handoff § 11):
 * « Plus tard » at the left of the foot, « Découvrir » and the main button at the right; the look is the segmented selector, its words under it.
 */
export function WelcomeView({ sources, appearance, isDefault, onImport, onAppearance, onDefault, onClose, onDiscover }: ViewProps) {
  const found = (sources ?? []).filter((source) => (WELCOME_SOURCES as readonly string[]).includes(source.id) && source.found)
  const look = APPEARANCES.find((one) => one.value === appearance)
  return (
    <Sheet
      width={440}
      name="welcome"
      icon="sparkle"
      title={t('welcome.bienvenue-dans-lucium')}
      onCancel={onClose}
      footStart={
        <Button variant="text" onClick={onClose}>
          {t('welcome.plus-tard')}
        </Button>
      }
      actions={
        <>
          {onDiscover && <Button onClick={onDiscover}>{t('discover.lien-bienvenue')}</Button>}
          <Button variant="primary" onClick={onClose} autoFocus>
            {t('welcome.c-est-pret')}
          </Button>
        </>
      }
    >
      <div className="lu-sheet-form">
        <p id="welcome-lead">{t('welcome.reprenez-vos-donnees-d-un-autre-navigateur-ou')}</p>

        <section className="wc-block" aria-labelledby="welcome-data">
          <h3 id="welcome-data">{t('welcome.reprendre-vos-donnees')}</h3>
          <p role="status">{sources === null ? t('import-sheet.recherche-des-navigateurs') : found.length > 0 ? t('welcome.trouves-sur-ce-mac-names', { names: found.map((source) => source.name).join(', ') }) : t('welcome.aucun-autre-navigateur-trouve-sur-ce-mac')}</p>
          <span>
            <Button onClick={onImport}>{t('welcome.importer-mes-donnees')}</Button>
          </span>
          <p className="lu-help">{t('welcome.non-repris-mots-de-passe-et-cookies-vous-vous')}</p>
        </section>

        <section className="wc-block" aria-labelledby="welcome-look">
          <h3 id="welcome-look">{t('welcome.apparence')}</h3>
          <span>
            <Segmented<Appearance>
              label={t('welcome.apparence')}
              options={APPEARANCES.map((one) => ({ value: one.value, label: one.label() }))}
              value={appearance}
              onChange={onAppearance}
            />
          </span>
          {look && <p className="lu-help">{look.hint()}</p>}
        </section>

        <section className="wc-block" aria-labelledby="welcome-default">
          <h3 id="welcome-default">{t('welcome.navigateur-par-defaut')}</h3>
          {isDefault === true ? (
            <p role="status">{t('welcome.lucium-est-votre-navigateur-par-defaut')}</p>
          ) : (
            <span>
              <Button disabled={isDefault === null} onClick={onDefault}>
                {t('settings.definir-lucium-par-defaut')}
              </Button>
            </span>
          )}
        </section>

        <p className="lu-help">{t('welcome.aide-premier-lancement-rouvre-cette-feuille')}</p>
      </div>
    </Sheet>
  )
}

export function WelcomeSheet() {
  const act = api()
  const snapshot = useSnapshot()
  const [sources, setSources] = useState<ImportSourceInfo[] | null>(null)
  const [isDefault, setIsDefault] = useState<boolean | null>(null)

  useEffect(() => {
    let live = true
    act.importSources().then(
      (list) => live && setSources(list),
      (error: unknown) => {
        console.warn('[welcome] cannot list the browsers:', error)
        if (live) setSources([])
      }
    )
    const ask = (): void =>
      void act.defaultBrowser().then(
        (value) => live && setIsDefault(value === true),
        (error: unknown) => {
          console.warn('[welcome] cannot tell whether Lucium is the default browser:', error)
          if (live) setIsDefault(false)
        }
      )
    ask()
    // Windows leaves the choice to its own Settings: ask again when the user comes back from there.
    window.addEventListener('focus', ask)
    return () => {
      live = false
      window.removeEventListener('focus', ask)
    }
  }, [act])

  const setDefault = () => {
    setIsDefault(null)
    // One handler for both requests: the question asked after the change can fail too, and the button must not stay greyed.
    void act
      .setDefaultBrowser()
      .then(() => act.defaultBrowser())
      .then((value) => setIsDefault(value === true), (error: unknown) => {
        console.warn('[welcome] cannot make Lucium the default browser:', error)
        setIsDefault(false)
      })
  }

  return (
    <WelcomeView
      sources={sources}
      appearance={snapshot?.state.settings.interfaceAppearance ?? 'auto'}
      isDefault={isDefault}
      onImport={() => act.openOverlay({ panel: 'import' })}
      onAppearance={(interfaceAppearance) => void act.dispatch({ type: 'settings/update', patch: { interfaceAppearance } })}
      onDefault={setDefault}
      onClose={() => act.closeOverlay()}
      onDiscover={() => act.openOverlay(DISCOVER_REQUEST)}
    />
  )
}
