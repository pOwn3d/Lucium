// Settings for the battery saver (Outils et extensions), the pages watched and the summary by a local model (« Fonctions en option », FeaturesPage.tsx:
// the switches of the QR code, the reading aloud and the watching of pages are lines of that page), and for the mouse gestures (Clavier et souris).
// Every one is off by default and costs nothing while it is off. The autoscroll is drawn with the mouse gestures and the synchronized scrolling with the
// split view (SettingsCategories.tsx, TabsSettings.tsx).

import { useContext, useState, type ReactNode } from 'react'
import { OwnSubpageContext } from './settings-context'
import type { UiSnapshot } from '@shared/ipc'
import type { PageWatch, Settings } from '@shared/model'
import { cleanGestureActions, GESTURE_ACTIONS, GESTURE_STEP_INCREMENT, GESTURE_STEP_MAX, GESTURE_STEP_MIN, GESTURES, gestureChoice, gestureChoiceLabel, gestureShapeLabel, gesturesSummary, type GestureChoice } from '@shared/gestures'
import { PAGE_WATCH_MAX, pageWatchChoices, watchIntervalLabel, watchStatus } from '@shared/page-watch'
import { checkSleepHost } from '@shared/sleep'
import { Check, Group, Row, Subpage, SubpageEmpty, SubpageEntry } from './settings-parts'
import { Button } from './ui/controls'
import { Select } from './ui/Select'
import { api } from './api'
import { EmptyState } from './ui/surfaces'
import { NoExcludedSite } from './KeyExtSettings'
import { AISettings } from './AISettings'
import { t } from '@shared/i18n'
import { InputTabs } from './InputTabs'
import { gpuChoiceOffered, type GpuChoice } from '@shared/gpu-choice'
import { settingShown } from '@shared/settings-platform'
import { settingsPath } from '@shared/settings-path'

/** The six shapes in words, beside their arrows. */
const SHAPE_NAMES = {
  D: 'settings.geste-bas',
  U: 'settings.geste-haut',
  L: 'settings.geste-gauche',
  R: 'settings.geste-droite',
  DR: 'settings.geste-bas-droite',
  UL: 'settings.geste-haut-gauche'
} as const

interface Props {
  snapshot: UiSnapshot
  update: (patch: Partial<Settings>) => void
}

/** The mouse gestures: the switch, what each shape does, and the sites where they are off. `children`: more rows of the group (the autoscroll, drawn by the category). */
export function MouseGesturesSettings({ snapshot, update, children }: Props & { children?: ReactNode }) {
  const { settings } = snapshot.state
  const hosts = settings.mouseGestureExcludedHosts
  const [draft, setDraft] = useState('')
  const verdict = draft.trim() === '' ? null : checkSleepHost(draft, hosts)
  const add = () => {
    if (!verdict || !('host' in verdict)) return
    update({ mouseGestureExcludedHosts: [...hosts, verdict.host] })
    setDraft('')
  }
  return (
    <>
      <Group
        title={t('settings.section-souris')}
        more={settings.mouseGestures ? t('web-tools-settings.maintenez-le-bouton-droit-deplacez-la', { gestures: gesturesSummary(settings.mouseGestureActions) }) : undefined}
      >
        <Check
          settingKey="mouseGestures"
          wholeHint
          label={t('web-tools-settings.gestes-de-souris')}
          // What the right button does now stands in the row it is about: how to draw a gesture, or that the menu always opens.
          hint={`${t('web-tools-settings.un-geste-du-bouton-droit-pour-reculer')} ${t(settings.mouseGestures ? 'web-tools-settings.maintenez-le-bouton-droit-tracez-le-geste' : 'web-tools-settings.desactive-le-clic-droit-ouvre-toujours-le')}`}
          more={t('web-tools-settings.certains-sites-utilisent-le-clic-droit-eux', { settingsPath: settingsPath('mouseGestureSites') })}
          checked={settings.mouseGestures}
          onChange={(mouseGestures) => update({ mouseGestures })}
        />
        {settings.mouseGestures && (
          <Row settingKey="mouseGestureStep" label={t('web-tools-settings.longueur-minimale-d-un-trait')} hint={t('web-tools-settings.plus-court-le-geste-est-plus-sensible')}>
            <input
              type="range"
              className="ui-scale-slider"
              aria-label={t('web-tools-settings.longueur-minimale-d-un-trait')}
              min={GESTURE_STEP_MIN}
              max={GESTURE_STEP_MAX}
              step={GESTURE_STEP_INCREMENT}
              value={settings.mouseGestureStep}
              onChange={(e) => update({ mouseGestureStep: Number(e.target.value) })}
            />
            <span className="ui-scale-value" aria-live="polite">
              {t('web-tools-settings.n-px', { n: settings.mouseGestureStep })}
            </span>
          </Row>
        )}
        {settings.mouseGestures && <SubpageEntry id="gestureshapes" snapshot={snapshot} />}
        {children}
        {/* The sites left out of the gestures and of the Vim keys: one subpage, while either is on. */}
        {(settings.mouseGestures || settings.vimKeys) && <SubpageEntry id="siteexclusions" snapshot={snapshot} />}
      </Group>
      {!settings.mouseGestures && (
        <SubpageEmpty id="gestureshapes" icon="sliders" title={t('settings.empty-gestures-title')} text={t('settings.empty-gestures-text')}
          action={<Button onClick={() => update({ mouseGestures: true })}>{t('settings.empty-gestures-action')}</Button>} />
      )}
      {!settings.mouseGestures && !settings.vimKeys && (
        <SubpageEmpty id="siteexclusions" icon="globe" title={t('settings.empty-siteexclusions-title')} text={t('settings.empty-siteexclusions-text')}
          action={
            <div className="lu-empty-actions">
              <Button onClick={() => update({ mouseGestures: true })}>{t('settings.empty-gestures-action')}</Button>
              <Button onClick={() => update({ vimKeys: true })}>{t('settings.empty-siteexclusions-vim')}</Button>
            </div>
          } />
      )}
      {settings.mouseGestures && (
        <Subpage id="gestureshapes">
          <InputTabs current="gestureshapes" />
          <Group footnote={t('settings.gestes-note')} keys={['mouseGestureActions']} title={t('settings.sub-gestureshapes')}>
            {Object.keys(GESTURES).map((shape) => (
              <Row key={shape} label={t('settings.geste-nomme', { arrows: gestureShapeLabel(shape), name: t(SHAPE_NAMES[shape as keyof typeof SHAPE_NAMES]) })}>
                <Select<GestureChoice>
                  className="pop"
                  label={t('web-tools-settings.action-du-geste', { shape: gestureShapeLabel(shape) })}
                  value={gestureChoice(shape, settings.mouseGestureActions)}
                  options={[...GESTURE_ACTIONS, 'none' as const].map((choice) => ({ value: choice, label: gestureChoiceLabel(choice) }))}
                  onChange={(choice) => update({ mouseGestureActions: cleanGestureActions({ ...settings.mouseGestureActions, [shape]: choice }) })}
                />
              </Row>
            ))}
          </Group>
        </Subpage>
      )}
      {settings.mouseGestures && (
        <Subpage id="siteexclusions">
        <Group keys={['mouseGestureExcludedHosts']} title={t('web-tools-settings.sites-sans-gestes-de-souris')} footnote={t('web-tools-settings.un-site-de-la-liste-couvre-aussi-ses-sous')}>
          {hosts.map((host) => (
            <Row key={host} label={<code>{host}</code>}>
              <button className="link-button remove" onClick={() => update({ mouseGestureExcludedHosts: hosts.filter((h) => h !== host) })} aria-label={t('settings.retirer-name', { name: host })}>
                {t('settings.retirer')}
              </button>
            </Row>
          ))}
          <div className="pref-row pref-form">
            <input
              className="field"
              placeholder={t('settings.site-or-subdomains')}
              aria-label={t('web-tools-settings.site-sans-gestes-de-souris')}
              aria-invalid={verdict !== null && 'error' in verdict}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && add()}
            />
            <button className="button" disabled={!verdict || 'error' in verdict} onClick={add}>
              {t('settings.ajouter')}
            </button>
          </div>
          {verdict && 'error' in verdict && (
            <div className="pref-row pref-message pref-error" role="alert">
              {verdict.error}
            </div>
          )}
          {hosts.length === 0 && <NoExcludedSite text={t('settings.no-site-gestures-text')} />}
        </Group>
        </Subpage>
      )}
    </>
  )
}

function WatchRow({ watch, update, all, now }: { watch: PageWatch; update: Props['update']; all: readonly PageWatch[]; now: number }) {
  const host = URL.canParse(watch.url) ? new URL(watch.url).host : watch.url
  const offered = pageWatchChoices()
  const choices = offered.some(([minutes]) => minutes === watch.minutes) ? offered : [...offered,[watch.minutes, t('web-tools-settings.toutes-les-interval', { interval: watchIntervalLabel(watch.minutes) })] as [number, string]]
  return (
    <Row label={watch.title} hint={`${host}${watch.selector ? ` · ${t('web-tools-settings.une-zone-de-la-page')}` : ''} · ${watchStatus(watch, now)}`}>
      <Select<number>
        className="pop"
        label={t('web-tools-settings.frequence-de-la-surveillance-de-title', { title: watch.title })}
        value={watch.minutes}
        options={choices.map(([minutes, text]) => ({ value: minutes, label: text }))}
        onChange={(minutes) => update({ pageWatches: all.map((w) => (w.id === watch.id ? { ...w, minutes } : w)) })}
      />
      <button className="link-button" onClick={() => update({ pageWatches: all.filter((w) => w.id !== watch.id) })} aria-label={t('web-tools-settings.ne-plus-surveiller-title', { title: watch.title })}>
        {t('settings.arreter-surveillance')}
      </button>
    </Row>
  )
}

/** « Performances » (Outils et extensions): saving energy, and how the pages are drawn. The switches of the web tools are lines of « Fonctions en option ». */
export function WebToolsSettings({ snapshot, update }: Props) {
  const { settings } = snapshot.state
  return (
    <Group title={t('web-tools-settings.performances')} footnote={t('web-tools-settings.ces-outils-sont-facultatifs-tous-sont')}>
      <Check
        settingKey="batterySaver"
        label={t('menu.mode-economie-de-batterie')}
        hint={t('web-tools-settings.a-20-de-batterie-ou-moins-ou-a-la-demande')} more={t('web-tools-settings.quand-la-batterie-est-a-20-ou-moins-ou-a')}
        checked={settings.batterySaver}
        onChange={(batterySaver) => update({ batterySaver })}
      />
      {/* macOS saves energy by itself, whatever Lucium's mode says. */}
      {(settings.batterySaver || snapshot.platform === 'darwin') && (
        <Check
          settingKey="saverStillVideo"
          label={t('web-tools-settings.image-fixe-en-economie')}
          hint={t('web-tools-settings.image-fixe-en-economie-aide')}
          checked={settings.saverStillVideo}
          onChange={(saverStillVideo) => update({ saverStillVideo })}
        />
      )}
      <Check
        settingKey="softwareDrawing"
        label={t('web-tools-settings.dessiner-sans-carte-graphique')}
        hint={t('web-tools-settings.dessiner-sans-carte-graphique-aide')}
        checked={settings.softwareDrawing}
        onChange={(softwareDrawing) => update({ softwareDrawing })}
      />
      {/* A single card leaves nothing to choose; a choice already made stays, so that it can be taken back. */}
      {settingShown('gpuChoice', snapshot.platform) && gpuChoiceOffered(snapshot.platform, snapshot.engine?.arch) && !(snapshot.singleGraphicsCard && settings.gpuChoice === 'auto') && (
        <Row
          settingKey="gpuChoice"
          className={settings.softwareDrawing ? 'pref-off' : undefined}
          label={t('web-tools-settings.carte-graphique')}
          hint={t(settings.softwareDrawing ? 'web-tools-settings.carte-graphique-sans-effet' : 'web-tools-settings.carte-graphique-aide')}
        >
          <Select<GpuChoice>
            className="pop"
            label={t('web-tools-settings.carte-graphique')}
            value={settings.gpuChoice}
            disabled={settings.softwareDrawing}
            options={[
              { value: 'auto', label: t('menu.automatique') },
              { value: 'low-power', label: t('web-tools-settings.carte-graphique-econome') },
              { value: 'high-performance', label: t('web-tools-settings.carte-graphique-performante') }
            ]}
            onChange={(gpuChoice) => update({ gpuChoice })}
          />
        </Row>
      )}
      {snapshot.graphicsRestartPending && (
        <div className="pref-row web-tools-restart" role="status">
          <span className="pref-label">{t('web-tools-settings.relance-necessaire')}</span>
          <Button variant="primary" dataAction="restart" onClick={() => api().restartForGraphics()}>
            {t('rendering.relancer-lucium')}
          </Button>
        </div>
      )}
    </Group>
  )
}

/**
 * The pages watched, on the subpage « Pages surveillées », whose row follows the line of « Surveiller des pages » in « Fonctions en option »: drawn while
 * the watching is on.
 */
export function PageWatchesSettings({ snapshot, update }: Props) {
  const { settings } = snapshot.state
  const own = useContext(OwnSubpageContext)
  const watchCurrent = snapshot.private ? null : <Button onClick={() => api().watchCurrentPage()}>{t('settings.surveiller-la-page-actuelle')}</Button>
  if (!settings.pageWatch) {
    return (
      <SubpageEmpty id="pagewatches" icon="watch" title={t('settings.empty-pagewatches-title')} text={t('settings.empty-pagewatches-text')}
        action={<Button onClick={() => update({ pageWatch: true })}>{t('settings.empty-pagewatches-action')}</Button>} />
    )
  }
  if (settings.pageWatches.length === 0 && own) {
    return (
      <Subpage id="pagewatches">
        <Group keys={['pageWatches']} title={t('web-tools-settings.pages-surveillees')}>
          <EmptyState icon="watch" title={t('settings.aucune-page-surveillee-titre')} action={watchCurrent}>
            {t('web-tools-settings.aucune-page-surveillee-ouvrez-en-une-puis')}
          </EmptyState>
        </Group>
      </Subpage>
    )
  }
  return (
    <Subpage id="pagewatches">
    <Group keys={['pageWatches']} title={t('web-tools-settings.pages-surveillees')} footnote={t('web-tools-settings.au-plus-page-watch-max-pages-chacune-relue', { PAGE_WATCH_MAX })} more={t('web-tools-settings.au-plus-page-watch-max-pages-une-lecture-a-la', { PAGE_WATCH_MAX })}>
      {settings.pageWatches.length === 0 && (
        <div className="pref-row pref-message" role="status">
          {t('web-tools-settings.aucune-page-surveillee-ouvrez-en-une-puis')} {watchCurrent}
        </div>
      )}
      {settings.pageWatches.map((watch) => (
        <WatchRow key={watch.id} watch={watch} update={update} all={settings.pageWatches} now={Date.now()} />
      ))}
    </Group>
    </Subpage>
  )
}

/** The page summary by a local model (« Fonctions en option »): its switch, the configuration of Ollama, and where the text of a page goes. */
export function SummarySettings({ snapshot, update }: Props) {
  return (
    <Group keys={['ollamaConfig', 'aiSummary']} title={t('ollama-settings.title')}>
      <AISettings settings={snapshot.state.settings} update={update} />
    </Group>
  )
}
