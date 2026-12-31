// Rows of the application and of what the window shows of the page chrome: the default browser (« Pour commencer »), the updates (« À propos et mises à
// jour »), and in « Mon Lucium » the group « Interface » (`InterfaceSettings`: light or dark, the size, what helps to read). A row that « Pour commencer » draws again is a component of its own here, drawn in both places.

import type { Density, Shape } from '@shared/density'
import { Segmented } from './ui/controls'
import { AccentRow } from './AccentRow'
import { useEffect, useState } from 'react'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { uiScaleSteps } from '@shared/ui-scale'
import { autoUpdateKey, autoUpdateOn } from '@shared/platform'
import { api } from './api'
import { FeatureSwitch } from './FeaturesSettings'
import { MIN_FONT_SIZES } from '@shared/min-font-size'
import { PageFontRows } from './PageFontRows'
import { Check, Choice, Group, ROW_ICONS, Row, RowIcon, type DrawsRows } from './settings-parts'
import { t } from '@shared/i18n'

interface PaneProps {
  snapshot: UiSnapshot
  update: (patch: Partial<Settings>) => void
}

/**
 * Whether Lucium is the browser of the system, and the button that makes it so (« Pour commencer » › Votre navigateur). The system is asked once the row
 * is drawn; until it answers, the row says nothing of it.
 */
export function DefaultBrowserRow() {
  // undefined: not asked yet; null: the system gave no answer to trust.
  const [isDefault, setIsDefault] = useState<boolean | null | undefined>(undefined)
  // What is said when Lucium could not be made the default browser.
  const [defaultNote, setDefaultNote] = useState('')
  useEffect(() => {
    let live = true
    const ask = (): void =>
      void api()
        .defaultBrowser()
        .then((value) => live && setIsDefault(value))
        // The answer stays unknown: the row says so and offers the button anyway, and the log says why.
        .catch((error: unknown) => {
          console.warn('[settings] whether Lucium is the default browser could not be read:', error)
          if (live) setIsDefault(null)
        })
    ask()
    // Windows leaves the choice to its own Settings: ask again when the user comes back from there.
    window.addEventListener('focus', ask)
    return () => {
      live = false
      window.removeEventListener('focus', ask)
    }
  }, [])

  const makeDefault = () => {
    setDefaultNote('')
    void api()
      .setDefaultBrowser()
      .then((outcome) => {
        if (outcome === 'failed') setDefaultNote(t('general-settings.navigateur-par-defaut-echec'))
        else if (outcome === 'failed-appimage') setDefaultNote(t('app.appimage-pas-navigateur-par-defaut'))
        else if (outcome === 'system-settings') setDefaultNote(t('general-settings.navigateur-par-defaut-parametres'))
        return api().defaultBrowser().then(setIsDefault)
      })
      .catch((error: unknown) => {
        console.error('[settings] Lucium could not be made the default browser:', error)
        setDefaultNote(t('general-settings.navigateur-par-defaut-echec'))
      })
  }

  const hint = isDefault === undefined ? undefined : isDefault === null ? t('settings.navigateur-par-defaut-inconnu') : isDefault ? t('settings.home-lucium-est-par-defaut') : t('settings.lucium-n-est-pas-votre-navigateur-par')
  return (
    <>
      <Row label={t('settings.home-navigateur-par-defaut')} hint={hint} searchKey="defaultBrowser">
        {(isDefault === false || isDefault === null) && (
          <button className="button" onClick={makeDefault}>
            {t('settings.definir-lucium-par-defaut')}
          </button>
        )}
      </Row>
      {/* A row of its own under the button: a sentence in the control column would squeeze the label (seen on Windows). It goes once Lucium is the default. */}
      {defaultNote !== '' && isDefault !== true && (
        <div className="pref-row pref-message" role="status" data-role="default-browser-note">
          {defaultNote}
        </div>
      )}
    </>
  )
}

/**
 * The updates (« À propos et mises à jour »): the automatic check (on macOS; on Windows and Linux its own switch, off by default; on a Linux copy that is neither an AppImage nor a .deb, a sentence
 * instead), the test channel of a build that carries one, the news after an update.
 */
export function UpdatesSettings({ snapshot, update }: PaneProps) {
  const { settings } = snapshot.state
  return (
    <Group title={t('settings.section-mises-a-jour')}>
      {snapshot.updatesByStore === true ? (
        // The Store updates this copy: no switch, as there is no look to switch on.
        <div className="pref-row pref-message" role="status" data-role="updates-by-store">
          {t('settings.cette-version-vient-du-microsoft-store')}
        </div>
      ) : snapshot.updatesByHand === true ? (
        // A Linux copy that is neither an AppImage nor a .deb (a run from the sources) reads no update address and installs nothing: a switch for a check that reads nothing would only mislead. The row says how an update is made instead.
        <div className="pref-row pref-message" role="status" data-role="updates-by-hand">
          {t('settings.cette-version-ne-se-met-pas-a-jour-toute-seule')}
        </div>
      ) : autoUpdateKey(snapshot.platform) === 'windowsAutoUpdate' ? (
        // Windows and Linux have a switch of their own, off by default for everyone: `autoUpdate` (on in every profile of the 1.1.5, never chosen) commands nothing there. The help says what is sent.
        <Check
          settingKey="windowsAutoUpdate"
          label={t('features.rechercher-les-mises-a-jour-automatiquement')}
          hint={t(snapshot.platform === 'win32' ? 'settings.windows-recherche-automatique-eteinte-par-defaut' : 'settings.linux-recherche-automatique-eteinte-par-defaut')}
          more={t(snapshot.platform === 'win32' ? 'settings.windows-recherche-automatique-ce-qui-est-envoye' : 'settings.linux-recherche-automatique-ce-qui-est-envoye')}
          checked={settings.windowsAutoUpdate}
          onChange={(windowsAutoUpdate) => update({ windowsAutoUpdate })}
        />
      ) : (
        <Check
          settingKey="autoUpdate"
          label={t('features.rechercher-les-mises-a-jour-automatiquement')}
          hint={t('settings.lucium-verifie-chaque-jour-s-il-existe-une')} more={t('settings.lucium-cherche-une-nouvelle-version-au')}
          checked={settings.autoUpdate}
          onChange={(autoUpdate) => update({ autoUpdate })}
        />
      )}
      {/* Where Lucium installs the update itself: not the Store, not a package, not a copy with no update path. Off by default. */}
      {snapshot.updatesByPackage !== true && snapshot.updatesByHand !== true && snapshot.updatesByStore !== true && (
        <Check
          sub
          settingKey="autoInstallUpdates"
          label={t('settings.installer-les-mises-a-jour-sans-clic')}
          hint={t('settings.installer-les-mises-a-jour-sans-clic-aide')}
          disabled={!autoUpdateOn(settings, snapshot.platform)}
          checked={settings.autoInstallUpdates}
          onChange={(autoInstallUpdates) => update({ autoInstallUpdates })}
        />
      )}
      {/* The choice exists only in a build that carries a test address: the setting picks between the two sealed addresses, never names one. */}
      {snapshot.updateTestChannel === true && (
        <Check
          settingKey="updateChannel"
          label={t('settings.recevoir-les-versions-de-test')}
          hint={t('settings.les-versions-de-test-arrivent-avant-la-version')}
          checked={settings.updateChannel === 'test'}
          onChange={(test) => update({ updateChannel: test ? 'test' : 'stable' })}
        />
      )}
      <FeatureSwitch id="whats-new" snapshot={snapshot} update={update} />
      {/* Where Lucium installs the update itself (macOS, Windows, an AppImage). A .deb is installed by the package manager: a sentence says no copy is made. A copy with no update path has the sentence above. */}
      {snapshot.updatesByPackage === true && (
        <div className="pref-row pref-message" role="status" data-role="no-profile-copy">
          {t('settings.pas-de-copie-du-profil-avec-le-paquet-deb')}
        </div>
      )}
      {snapshot.updatesByPackage !== true && snapshot.updatesByHand !== true && snapshot.updatesByStore !== true && (
        <Check
          settingKey="profileCopyBeforeUpdate"
          label={t('settings.copier-le-profil-avant-une-mise-a-jour')}
          hint={t('settings.une-copie-datee-de-vos-donnees-reste-sur-ce-mac')}
          more={t('settings.copie-du-profil-ou-et-comment-restaurer')}
          checked={settings.profileCopyBeforeUpdate}
          onChange={(profileCopyBeforeUpdate) => update({ profileCopyBeforeUpdate })}
        />
      )}
    </Group>
  )
}

/** The size of the interface: in Mon Lucium › Interface, and again on « Pour commencer » (`mirror`). Steps, plus the size in force when it is none of them. */
export function UiScaleRow({ snapshot, update, mirror }: PaneProps & { mirror?: boolean }) {
  const { settings } = snapshot.state
  return (
    <Row settingKey="uiScale" mirror={mirror} label={t('settings.taille-de-l-interface')} hint={t('settings.agrandit-la-barre-laterale-la-barre-d-outils')} more={t('settings.agrandit-la-barre-laterale-la-barre-d')}>
      <Segmented<string>
        label={t('settings.taille-de-l-interface')}
        value={String(settings.uiScale)}
        options={uiScaleSteps(settings.uiScale).map((n) => ({ value: String(n), label: t('resources.pourcent', { n }) }))}
        onChange={(value) => update({ uiScale: Number(value) })}
      />
    </Row>
  )
}
;(UiScaleRow as DrawsRows).rows = ['uiScale']

/** Density and shape of the interface (shared/density.ts), in Mon Lucium › Interface. */
export function DensityShapeRows({ snapshot, update }: PaneProps) {
  const { settings } = snapshot.state
  return (
    <>
      <Row settingKey="density" label={t('settings.densite')} hint={t('settings.densite-aide')}>
        <Segmented<Density>
          label={t('settings.densite')}
          value={settings.density}
          options={[
            { value: 'compact', label: t('settings.densite-compacte') },
            { value: 'standard', label: t('settings.densite-standard') },
            { value: 'airy', label: t('settings.densite-aeree') }
          ]}
          onChange={(density) => update({ density })}
        />
      </Row>
      <Row settingKey="shape" label={t('settings.forme-interface')} hint={t('settings.forme-interface-aide')}>
        <Segmented<Shape>
          label={t('settings.forme-interface')}
          value={settings.shape}
          options={[
            { value: 'round', label: t('settings.forme-arrondie') },
            { value: 'sharp', label: t('settings.forme-nette') }
          ]}
          onChange={(shape) => update({ shape })}
        />
      </Row>
    </>
  )
}
;(DensityShapeRows as DrawsRows).rows = ['density', 'shape']

/** Light, dark or the system's, for Lucium: in Mon Lucium › Interface, and again on « Pour commencer » (`mirror`). */
export function InterfaceAppearanceRow({ snapshot, update, mirror }: PaneProps & { mirror?: boolean }) {
  const { settings } = snapshot.state
  return (
    <Row settingKey="interfaceAppearance" mirror={mirror} label={t('settings.apparence')} hint={t('settings.clair-sombre-ou-comme-le-mac-pour-les')} more={t('settings.clair-sombre-ou-celle-du-systeme-pour-les')}>
      <Segmented<Settings['interfaceAppearance']>
        label={t('settings.apparence')}
        value={settings.interfaceAppearance}
        options={[
          { value: 'auto', label: t('theme-panel.auto'), name: t('menu.automatique') },
          { value: 'light', label: t('menu.clair') },
          { value: 'dark', label: t('menu.sombre') }
        ]}
        onChange={(interfaceAppearance) => update({ interfaceAppearance })}
      />
    </Row>
  )
}
;(InterfaceAppearanceRow as DrawsRows).rows = ['interfaceAppearance']

/** Whether the system asks for `query` now (a media query of the preferences of the system); false where there is no window to ask (the static render of a test). */
function useSystemAsks(query: string): boolean {
  const [asks, setAsks] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const list = window.matchMedia(query)
    const listen = () => setAsks(list.matches)
    list.addEventListener('change', listen)
    return () => list.removeEventListener('change', listen)
  }, [query])
  return asks
}

/**
 * Mon Lucium › Interface: the look of Lucium (light or dark, the size) at the top; in « Plus de réglages », what helps to see and to read (the
 * smallest text of the pages, and three switches that force what the system may already ask for, its value named in the hint since a forced switch does not
 * show it: a switch asks for more, never for less than the system), then the previews of the tabs, the zoom mark and the whole address in the toolbar.
 */
export function InterfaceSettings({ snapshot, update }: PaneProps) {
  const { settings } = snapshot.state
  const motion = useSystemAsks('(prefers-reduced-motion: reduce)')
  const contrast = useSystemAsks('(prefers-contrast: more)')
  const transparency = useSystemAsks('(prefers-reduced-transparency: reduce)')
  const says = (asked: boolean): string => (asked ? t('settings.le-systeme-le-demande') : t('settings.le-systeme-ne-le-demande-pas'))
  return (
    <Group title={t('settings.section-interface')} notePlacement="more" footnote={t('settings.un-reglage-coche-s-ajoute-a-ce-que-demande-le')}>
      <InterfaceAppearanceRow snapshot={snapshot} update={update} />
      <AccentRow snapshot={snapshot} update={update} />
      <UiScaleRow snapshot={snapshot} update={update} />
      <DensityShapeRows snapshot={snapshot} update={update} />
      <Row settingKey="minimumFontSize" label={t('settings.taille-minimale-du-texte-des-pages')} hint={t('settings.aucun-texte-de-page-n-est-dessine-plus-petit')} more={t('settings.les-onglets-deja-ouverts-gardent-la-taille-qu-ils')}>
        <Choice
          value={settings.minimumFontSize}
          choices={MIN_FONT_SIZES.map((px): [number, string] => [px, px === 0 ? t('settings.minimum-desactive') : t('settings.minimum-px', { px })])}
          onChange={(minimumFontSize) => update({ minimumFontSize })}
          label={t('settings.taille-minimale-du-texte-des-pages')}
        />
      </Row>
      <PageFontRows settings={settings} update={update} />
      <Check
        settingKey="forceReduceMotion"
        label={t('settings.toujours-reduire-les-animations')}
        hint={`${t('settings.arrete-les-animations-et-les-transitions-de-l')} ${says(motion)}`}
        checked={settings.forceReduceMotion}
        onChange={(forceReduceMotion) => update({ forceReduceMotion })}
      />
      <Check
        settingKey="forceHighContrast"
        label={t('settings.toujours-augmenter-le-contraste')}
        hint={`${t('settings.les-textes-gris-passent-en-gris-fonce-et-les')} ${says(contrast)}`}
        checked={settings.forceHighContrast}
        onChange={(forceHighContrast) => update({ forceHighContrast })}
      />
      <Check
        settingKey="forceReduceTransparency"
        label={t('settings.toujours-reduire-la-transparence')}
        hint={`${t('settings.les-panneaux-et-les-menus-flottants-deviennent')} ${says(transparency)}`}
        checked={settings.forceReduceTransparency}
        onChange={(forceReduceTransparency) => update({ forceReduceTransparency })}
      />
      <Check
        settingKey="hoverCards"
        label={t('settings.afficher-les-apercus-au-survol-des-onglets')}
        hint={t('settings.la-carte-d-un-onglet-survole-montre-son')} more={t('settings.survolez-un-onglet-de-la-barre-laterale-une')}
        checked={settings.hoverCards}
        onChange={(hoverCards) => update({ hoverCards })}
      />
      <Check
        settingKey="showZoomIndicator"
        label={t('settings.afficher-le-niveau-de-zoom-dans-la-barre-d')}
        hint={t('settings.une-petite-marque-125-apparait-quand-la')}
        checked={settings.showZoomIndicator}
        onChange={(showZoomIndicator) => update({ showZoomIndicator })}
      />
      <Check
        settingKey="fullUrlInToolbar"
        icon={<RowIcon color="red">{ROW_ICONS.url}</RowIcon>}
        label={t('settings.afficher-l-adresse-complete-quand-la-barre')}
        hint={t('settings.affiche-toute-l-adresse-plutot-que-le-nom-du')}
        more={t('settings.reglage-de-la-fenetre-principale')}
        checked={settings.fullUrlInToolbar}
        onChange={(fullUrlInToolbar) => update({ fullUrlInToolbar })}
      />
    </Group>
  )
}
