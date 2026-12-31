// Settings › Navigation, its links: where the links of other apps open (the preset « Liens venus d’autres applications », at the top of the group
// « Liens »), the mini window (the links from other apps, the delay before a forgotten one is archived, ⌥⌘-click), Glance, where a link opens in the
// background, and the routes that send a link from another app to a space. The two ways other programs hand Lucium a page (a site as an application,
// the lucium:// addresses) are features to add, in « Fonctions en option ».

import { useEffect, useState } from 'react'
import type { UiSnapshot } from '@shared/ipc'
import type { LinkRoute, Settings } from '@shared/model'
import { routeTargetLabel } from '@shared/sessions'
import { acceleratorKeys, effectiveAccelerator, formatAccelerator } from '@shared/keybindings'
import { pageShortcut, pageToggleShortcut } from '@shared/page-annotate'
import { platformOf } from '@shared/platform'
import { settingShown } from '@shared/settings-platform'
import { LinksPresetRow } from './CategoryRows'
import { LittleArcSettings } from './LittleArcSettings'
import { Check, Choice, Group, Place, Row, Subpage, SubpageEntry, type DrawsRows } from './settings-parts'
import { Select } from './ui/Select'
import { Segmented } from './ui/controls'
import { t } from '@shared/i18n'
import { isMailHandlerTemplate } from '@shared/mail-handler'

// Functions, not constants: the words are read when the pane is drawn, in the language of the moment.
// The row names the action (close and archive the forgotten mini windows): each delay reads "After …", as the archive of the tabs does.
const littleChoices = (): Array<[number, string]> => [[0, t('settings.jamais')], [1, t('settings.apres-1-heure')], [6, t('settings.apres-6-heures')], [12, t('settings.apres-12-heures')], [24, t('settings.apres-1-jour')], [168, t('settings.apres-7-jours')]]

interface PaneProps {
  snapshot: UiSnapshot
  update: (patch: Partial<Settings>) => void
}

/**
 * "Air Traffic Control": which space a site opens in when a link comes from another app. The rules, each with « Retirer », and the form that adds one:
 * on the subpage « Diriger les liens venus d’autres applications vers un espace » (it was a box over the window before).
 */
export function LinkRoutes({ snapshot, update }: PaneProps) {
  const { settings, spaces } = snapshot.state
  const [route, setRoute] = useState<LinkRoute>({ host: '', spaceId: '' })
  const valid = /^[a-z0-9.-]+\.[a-z]{2,}$|^localhost$/i.test(route.host.trim()) && route.spaceId !== ''
  const add = () => {
    if (!valid) return
    const host = route.host.trim().toLowerCase().replace(/^www\./, '')
    update({ linkRoutes: [...settings.linkRoutes.filter((x) => x.host !== host), { host, spaceId: route.spaceId }] })
    setRoute({ host: '', spaceId: '' })
  }
  return (
    <Group keys={['linkRoutes']} title={t('settings.choisissez-ou-les-liens-s-ouvrent-dans')} footnote={t('settings.sans-regle-pour-son-site-le-lien-s-ouvre')} more={t('settings.un-lien-ouvert-depuis-une-autre-app-mail')}>
      {settings.linkRoutes.length === 0 && <div className="pref-row pref-message">{t('settings.aucune-regle')}</div>}
      {settings.linkRoutes.map((r) => (
        <Row
          key={r.host}
          label={
            <>
              <code>{r.host}</code> → {routeTargetLabel(snapshot.state, r.spaceId)}
            </>
          }
        >
          <button className="link-button remove" aria-label={t('settings.retirer-name', { name: r.host })} onClick={() => update({ linkRoutes: settings.linkRoutes.filter((x) => x.host !== r.host) })}>
            {t('settings.retirer')}
          </button>
        </Row>
      ))}
      {/* The form stands for the rules (a search that names them, « espaces » or « liens », finds it as it found the row that opened the box before). */}
      <div className="pref-row pref-form" data-setting="linkRoutes">
        <input className="field" placeholder={t('settings.site-ex-github-com')} aria-label={t('settings.site')} value={route.host} onChange={(e) => setRoute({ ...route, host: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <Select<string>
          label={t('settings.espace')}
          value={route.spaceId}
          options={[{ value: '', label: t('settings.espace-2') }, ...spaces.map((sp) => ({ value: sp.id, label: `${sp.emoji} ${sp.name}` }))]}
          onChange={(spaceId) => setRoute({ ...route, spaceId })}
        />
        <button className="button" disabled={!valid} onClick={add}>
          {t('settings.ajouter')}
        </button>
      </div>
    </Group>
  )
}

/** The text of a row of a system-wide shortcut, with the Wayland caution after it. */
const withCaution = (hint: string, muted: boolean | undefined): string => (muted ? `${hint} ${t('settings.shortcut-wayland')}` : hint)

/** ⌥⌘N, the mini window from any application: in Clavier et souris › Raccourcis dans toutes les applications. */
export function LittleShortcutRow({ snapshot, update }: PaneProps) {
  const { settings } = snapshot.state
  const platform = platformOf(snapshot.platform)
  const accelerator = effectiveAccelerator('newLittleArc', settings.keyBindings, platform)
  const muted = settings.littleArcShortcut && !snapshot.littleShortcutTaken && snapshot.globalShortcutUncertain
  return (
    <Check
      settingKey="littleArcShortcut"
      label={t('settings.raccourci-de-la-mini-fenetre-dans-toutes-les-applications')}
      hint={accelerator ? withCaution(t(snapshot.littleShortcutTaken ? 'settings.little-shortcut-taken' : 'settings.little-shortcut-on', { shortcut: accelerator ? formatAccelerator(accelerator, platform) : '' }), muted) : t('settings.la-commande-nouvelle-mini-fenetre-n-a-pas-de-raccourci')}
      shortcut={acceleratorKeys(accelerator, platform)}
      checked={settings.littleArcShortcut}
      disabled={!accelerator}
      onChange={(littleArcShortcut) => update({ littleArcShortcut })}
    />
  )
}
;(LittleShortcutRow as DrawsRows).rows = ['littleArcShortcut']

/** ⌥⌘M, the page annotation from any application: under the row of the mini window. */
export function AnnotateShortcutRow({ snapshot, update }: PaneProps) {
  const muted = snapshot.state.settings.annotateGlobalShortcut && !snapshot.annotateGlobalTaken && snapshot.globalShortcutUncertain
  return (
    <Check
      settingKey="annotateGlobalShortcut"
      label={t('settings.annoter-depuis-toute-application')}
      hint={withCaution(t(snapshot.annotateGlobalTaken ? 'settings.annotate-shortcut-taken' : 'settings.m-annote-la-page-meme-depuis-une-autre'), muted)}
      more={t('settings.annoter-depuis-toute-application-aide')}
      shortcut={acceleratorKeys(pageToggleShortcut(platformOf(snapshot.platform)), platformOf(snapshot.platform))}
      checked={snapshot.state.settings.annotateGlobalShortcut}
      onChange={(annotateGlobalShortcut) => update({ annotateGlobalShortcut })}
    />
  )
}
;(AnnotateShortcutRow as DrawsRows).rows = ['annotateGlobalShortcut']

/** ⌥⌘P, drawing or passing the clicks while a window is shared: macOS only, as the passage itself. */
export function ShareModeShortcutRow({ snapshot, update }: PaneProps) {
  const platform = platformOf(snapshot.platform)
  if (!settingShown('shareModeShortcut', snapshot.platform)) return null
  return (
    <Check
      settingKey="shareModeShortcut"
      label={t('settings.dessin-ou-passage')}
      hint={t('settings.dessin-ou-passage-aide')}
      shortcut={acceleratorKeys(pageShortcut(platform), platform)}
      checked={snapshot.state.settings.shareModeShortcut}
      onChange={(shareModeShortcut) => update({ shareModeShortcut })}
    />
  )
}
;(ShareModeShortcutRow as DrawsRows).rows = ['shareModeShortcut']

/**
 * The web mail service of the `mailto:` links (shared/mail-handler.ts): the switch, and the address the user gives. What is typed is kept only when it is
 * usable (or empty), so the saved value never is a half-typed address; a text that is not usable is said under the field and leaves the saved one as it was.
 */
function MailServiceRows({ settings, update }: { settings: Settings; update: (patch: Partial<Settings>) => void }) {
  const saved = settings.mailtoWebHandlerUrl
  const [draft, setDraft] = useState(saved)
  // A way back to the default (« Rétablir ») or a change from elsewhere shows in the field.
  useEffect(() => setDraft(saved), [saved])
  const refused = draft.trim() !== '' && !isMailHandlerTemplate(draft.trim())
  return (
    <>
      <Check
        settingKey="mailtoWebHandler"
        label={t('settings.mailto-service-ouvrir')}
        hint={t('settings.mailto-service-ouvrir-aide')}
        more={t('settings.mailto-service-ouvrir-plus')}
        checked={settings.mailtoWebHandler}
        onChange={(mailtoWebHandler) => update({ mailtoWebHandler })}
      />
      <Row settingKey="mailtoWebHandlerUrl" label={t('settings.mailto-service-adresse')} hint={t('settings.mailto-service-adresse-aide')}>
        <input
          className="field"
          type="url"
          spellCheck={false}
          placeholder={t('settings.mailto-service-adresse-exemple')}
          aria-label={t('settings.mailto-service-adresse')}
          aria-invalid={refused}
          value={draft}
          onChange={(e) => {
            const typed = e.target.value
            setDraft(typed)
            const value = typed.trim()
            if (value === '' || isMailHandlerTemplate(value)) update({ mailtoWebHandlerUrl: value })
          }}
        />
      </Row>
      {refused && (
        <div className="pref-row pref-message" role="alert">
          {t('settings.mailto-service-adresse-refusee')}
        </div>
      )}
    </>
  )
}

// The rows the component draws, for the test of the structure and the search of the settings.
;(MailServiceRows as DrawsRows).rows = ['mailtoWebHandler', 'mailtoWebHandlerUrl']

export function LinksSettings({ snapshot, update }: PaneProps) {
  const { settings } = snapshot.state
  return (
    <div className="pane-links">
      {/* The mini window and what introduces it wait in « Plus de réglages »: where the links of other applications open is the preset of « Liens », below. */}
      <Place at="more">
        <p className="links-text" style={{ marginTop: 24 }}>
          {t('settings.la-mini-fenetre-est-une-fenetre-lucium-plus')}
        </p>
      </Place>
      <Group id="links" title={t('little-arc-settings.mini-fenetre')}>
        <Row settingKey="littleArcArchiveHours" label={t('settings.fermer-et-archiver-les-mini-fenetres-oubliees')} className="popup-row">
          <Choice className="pop" label={t('settings.fermer-et-archiver-les-mini-fenetres-oubliees')} value={settings.littleArcArchiveHours} choices={littleChoices()} onChange={(littleArcArchiveHours) => update({ littleArcArchiveHours })} />
        </Row>
      </Group>

      <LittleArcSettings snapshot={snapshot} update={update} />

      {/* What introduces the Peek goes with its rows, in « Plus de réglages ». */}
      <Place at="more">
        <div className="pref-sep" />
        <p className="links-text" style={{ marginTop: 24 }}>
          {t('settings.le-coup-d-oeil-affiche-un-lien-par-dessus-la-page')}
        </p>
      </Place>
      <Group title={t('settings.section-coup-d-oeil')}>
        <Check settingKey="peekWithShift" label={t('settings.coup-d-oeil-avec-maj-clic-sur-un-lien')} hint={t('features.previsualise-le-lien-dans-un-panneau-plutot-que')} checked={settings.peekWithShift} onChange={(peekWithShift) => update({ peekWithShift })} />
        <Check settingKey="peekOnExternalLinks" label={t('settings.coup-d-oeil-pour-les-liens-vers-d-autres-sites')} hint={t('settings.seulement-pour-les-liens-qui-ouvrent-un-nouvel-onglet')} checked={settings.peekOnExternalLinks} onChange={(peekOnExternalLinks) => update({ peekOnExternalLinks })} />
      </Group>

      {/* The preset at the top; the switch of the links of other apps waits under the same title, in « Plus de réglages » (the one of the links that
          open a new tab, the other setting it writes, is the first option of the mini window, which the note of that group names). */}
      <Group title={t('settings.section-liens')}>
        <LinksPresetRow snapshot={snapshot} update={update} />
        <Row
          settingKey="modifiedClickBackground"
          label={t('settings.ouvrir-en-arriere-plan-les-liens-ouverts')}
          hint={t(settings.modifiedClickBackground ? 'settings.active-nouvel-onglet-arriere-plan' : 'settings.desactive-l-onglet-s-ouvre-au-premier-plan')}
        >
          <Segmented<'behind' | 'front'>
            label={t('settings.ouvrir-en-arriere-plan-les-liens-ouverts')}
            value={settings.modifiedClickBackground ? 'behind' : 'front'}
            options={[{ value: 'behind', label: t('settings.en-arriere-plan') }, { value: 'front', label: t('settings.au-premier-plan') }]}
            onChange={(where) => update({ modifiedClickBackground: where === 'behind' })}
          />
        </Row>
        {/* The switch alone: the preset row stands for its setting, so this row leaves it the key and keeps its dot and its « Rétablir ». */}
        <Check
          placement="more"
          changeKeys={['externalLinksInLittleArc']}
          label={t('settings.les-liens-d-autres-apps-s-ouvrent-dans')}
          checked={settings.externalLinksInLittleArc}
          onChange={(externalLinksInLittleArc) => update({ externalLinksInLittleArc })}
        />
        <Check
          settingKey="blankLinkBackground"
          label={t('settings.ouvrir-en-arriere-plan-les-liens-qui-s')}
          hint={t('settings.un-lien-prevu-pour-un-nouvel-onglet-s-ouvre')}
          more={t('settings.par-defaut-lucium-les-ouvre-au-premier')}
          checked={settings.blankLinkBackground}
          onChange={(blankLinkBackground) => update({ blankLinkBackground })}
        />
        <MailServiceRows settings={settings} update={update} />
        <SubpageEntry id="linkroutes" snapshot={snapshot} />
      </Group>
      <Subpage id="linkroutes">
        <LinkRoutes snapshot={snapshot} update={update} />
      </Subpage>
    </div>
  )
}

