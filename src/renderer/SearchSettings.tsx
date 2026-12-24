// Settings › Recherche (`SearchSettings`): the search engine of the profile on screen (each profile has its own: CurrentProfileSettings.tsx), then where
// the propositions of the command bar come from. Settings › Barre de commandes (`CommandBarSettings`): the size and the shape of the command bar's card,
// the quick searches (the "!" keywords, the calculator, the search engines pages offer), the regular-expression search in a page, the keyword of a
// site, and the keywords of the extensions. These rows used to be in the box "Réglages de la recherche" of the Profiles pane.

import { useState } from 'react'
import { BUILTIN_BANGS } from '@shared/bangs'
import type { UiSnapshot } from '@shared/ipc'
import { COMMAND_BAR_SHAPES, COMMAND_BAR_SIZES, COMMAND_BAR_WIDTH_PERCENT_MAX, COMMAND_BAR_WIDTH_PERCENT_MIN, COMMAND_BAR_WIDTH_PERCENT_STEP, SEARCH_ENGINES, type CommandBarShape, type CommandBarSize, type Settings, type SiteSearch } from '@shared/model'
import { activeProfileId } from '@shared/profiles'
import { restoreDefaultSiteSearches, sameSiteSearches, groupSiteSearches, planSiteShortcuts, siteSearchProblemText, SITE_SEARCHES_MAX } from '@shared/site-search'
import { ArcDialog } from './ArcDialog'
import { EngineRows } from './CurrentProfileSettings'
import { OmniboxKeywordSettings } from './KeyExtSettings'
import { Check, Group, Row, Subpage, SubpageEntry, type DrawsRows } from './settings-parts'
import { Select } from './ui/Select'
import { Segmented } from './ui/controls'
import { t, tp } from '@shared/i18n'

interface PaneProps {
  snapshot: UiSnapshot
  update: (patch: Partial<Settings>) => void
}

/** Where the slider of the width stands while no share is chosen (« Auto » is 46 %, the nearest step is 45). */
const BAR_WIDTH_PERCENT_START = 45

/**
 * « Rétablir les recherches par défaut », under the list of the searches of a site: after a question, the default searches that are not in the list come
 * back at its end (`restoreDefaultSiteSearches`); the user's own stay. « Annuler » in the line that follows gives the list of before, while the list is still
 * the one the restore made. Grey when nothing is missing.
 */
export function DefaultSiteSearches({ list, update }: { list: readonly SiteSearch[]; update: (patch: Partial<Settings>) => void }) {
  const [asking, setAsking] = useState(false)
  const [done, setDone] = useState<{ before: SiteSearch[]; after: SiteSearch[]; added: number } | null>(null)
  const plan = restoreDefaultSiteSearches(list)
  const restore = () => {
    setAsking(false)
    if (plan.added === 0) return
    setDone({ before: [...list], after: plan.list, added: plan.added })
    update({ siteSearches: plan.list })
  }
  const undo = done && sameSiteSearches(list, done.after) ? done : null
  return (
    <>
      <Row label={plan.added > 0 ? tp('search-settings.recherches-par-defaut-manquantes', plan.added) : list.length >= SITE_SEARCHES_MAX ? siteSearchProblemText('full') : t('search-settings.recherches-par-defaut-toutes-la')}>
        <button className="button" disabled={plan.added === 0} onClick={() => setAsking(true)}>
          {t('search-settings.retablir-les-recherches-par-defaut')}
        </button>
      </Row>
      {undo && (
        <div className="pref-row pref-message" role="status">
          {tp('search-settings.recherches-par-defaut-retablies', undo.added)}{' '}
          <button
            className="link-button"
            onClick={() => {
              update({ siteSearches: undo.before })
              setDone(null)
            }}
          >
            {t('settings.annuler')}
          </button>
        </div>
      )}
      {asking && (
        <ArcDialog
          title={t('search-settings.retablir-les-recherches-par-defaut-titre')}
          message={tp('search-settings.retablir-les-recherches-par-defaut-message', plan.added)}
          danger={false}
          confirmLabel={t('search-settings.retablir')}
          onCancel={() => setAsking(false)}
          onConfirm={restore}
        />
      )}
    </>
  )
}

/** The names of the sizes and of the shapes of the command bar's card, as the menus show them (the order is that of the lists of the model). */
const BAR_SIZE_NAME: Record<CommandBarSize, () => string> = {
  s: () => t('search-settings.petite-s'),
  m: () => t('search-settings.moyenne-m'),
  l: () => t('search-settings.grande-l'),
  xl: () => t('search-settings.tres-grande-xl'),
  xxl: () => t('search-settings.immense-xxl')
}
const BAR_SHAPE_NAME: Record<CommandBarShape, () => string> = {
  balanced: () => t('search-settings.equilibree'),
  wide: () => t('search-settings.large'),
  tall: () => t('search-settings.haute')
}

const SAME_ENGINE = ''
const OTHER_ENGINE = '__other__'

/** The engine of private and guest windows: the one of the other windows (the default) or one of the list; an address typed in the settings file is kept and shown as « Personnalisé ». */
function PrivateEngineRow({ settings, update }: { settings: Settings; update: (patch: Partial<Settings>) => void }) {
  const own = settings.privateSearchUrlTemplate
  const value = own === SAME_ENGINE ? SAME_ENGINE : (SEARCH_ENGINES.find((e) => e.url === own)?.name ?? OTHER_ENGINE)
  return (
    <Row settingKey="privateSearchUrlTemplate" label={t('settings-profiles.moteur-des-fenetres-privees')} hint={t('settings-profiles.ce-moteur-ne-sert-que-dans-les-fenetres-privees-et-invite')}>
      <Select
        className="pop"
        label={t('settings-profiles.moteur-des-fenetres-privees')}
        value={value}
        options={[
          { value: SAME_ENGINE, label: t('settings-profiles.comme-les-autres-fenetres') },
          ...SEARCH_ENGINES.map((e) => ({ value: e.name, label: e.name })),
          ...(value === OTHER_ENGINE ? [{ value: OTHER_ENGINE, label: t('menu.personnalise') }] : [])
        ]}
        onChange={(chosen) => {
          if (chosen === OTHER_ENGINE) return
          update({ privateSearchUrlTemplate: chosen === SAME_ENGINE ? '' : SEARCH_ENGINES.find((x) => x.name === chosen)!.url })
        }}
      />
    </Row>
  )
}

// What the group around it counts (settings-parts.tsx, `DrawsRows`).
;(PrivateEngineRow as DrawsRows).rows = ['privateSearchUrlTemplate']

export function SearchSettings({ snapshot, update }: PaneProps) {
  const { settings } = snapshot.state
  return (
    <>
      {/* The page also holds the size, the shape and the width of the command bar (CommandBarSettings, below): the card draws the bar as they set it. */}
      <Group id="engine" title={t('settings-profiles.moteur-de-recherche')}>
        <EngineRows snapshot={snapshot} update={update} profileId={activeProfileId(snapshot.state)} place="category" />
        <PrivateEngineRow settings={settings} update={update} />
      </Group>

      {/* What the command bar and the find bar do with what is typed. Each line is a switch; the defaults keep the usual behaviour of the bar, except where a line says otherwise. */}
      <Group title={t('settings-profiles.propositions-de-la-barre-de-commandes')}>
        <Check settingKey="suggestHistory" label={t('settings-profiles.pages-de-l-historique')} checked={settings.suggestHistory} onChange={(suggestHistory) => update({ suggestHistory })} />
        <Check settingKey="suggestTabs" label={t('settings-profiles.onglets-ouverts')} checked={settings.suggestTabs} onChange={(suggestTabs) => update({ suggestTabs })} />
        <Check settingKey="goToOpenTab" label={t('settings-profiles.aller-a-l-onglet-deja-ouvert')} checked={settings.goToOpenTab} onChange={(goToOpenTab) => update({ goToOpenTab })} hint={t('settings-profiles.entree-va-a-l-onglet-deja-ouvert-plutot-que')} more={t('settings-profiles.dans-la-barre-ouverte-par-nouvel-onglet-entree-va-a')} />
        <Check settingKey="suggestArchive" label={t('settings-profiles.onglets-archives')} checked={settings.suggestArchive} onChange={(suggestArchive) => update({ suggestArchive })} />
        <Check settingKey="suggestReadLater" label={t('settings-profiles.pages-a-lire-plus-tard')} checked={settings.suggestReadLater} onChange={(suggestReadLater) => update({ suggestReadLater })} />
      </Group>
    </>
  )
}

/** Settings › Barre de commandes: the card of the bar, the quick searches, the search in the page, the keyword of a site, the keywords of the extensions. */
export function CommandBarSettings({ snapshot, update }: PaneProps) {
  const { settings } = snapshot.state
  const [draft, setDraft] = useState({ keyword: '', name: '', url: '' })
  // Said under the form while the button is grey: the user had to guess that the address needed `%s`.
  // A full list is said before anything is typed.
  // The keyword field takes several keywords, separated by commas: one search each, with the same name and address.
  const plan = planSiteShortcuts(draft, settings.siteSearches)
  const untouched = draft.keyword === '' && draft.name === '' && draft.url === ''
  const problem = untouched && plan.problem !== 'full' ? null : plan.problem
  const valid = plan.problem === null
  const add = () => {
    if (!valid) return
    update({ siteSearches: [...settings.siteSearches, ...plan.entries] })
    setDraft({ keyword: '', name: '', url: '' })
  }

  return (
    <>
      {/* The card of the bar, at the size and in the shape one wants: the bar reads them when it opens (shared/command-bar.ts, `barBox`) and never goes beyond the window. */}
      <Group title={t('search-settings.apparence-de-la-barre-de-commandes')}>
        <Row settingKey="commandBarSize" label={t('search-settings.taille')} hint={t('search-settings.agrandit-ou-reduit-la-barre-de-commandes')} more={t('search-settings.hint-taille')}>
          {/* The letters alone are drawn; a screen reader says « Petite », « Moyenne »… (SPEC § 19.8). */}
          <Segmented<CommandBarSize>
            label={t('search-settings.taille-de-la-barre-de-commandes')}
            value={settings.commandBarSize}
            options={COMMAND_BAR_SIZES.map((size) => ({ value: size, label: size.toUpperCase(), name: BAR_SIZE_NAME[size]() }))}
            onChange={(commandBarSize) => update({ commandBarSize })}
          />
        </Row>
        {/* « Auto » (46 % of the page area) or a share of it; « Rétablir » has its own place beside the label, the value its own 56 px cell, so that nothing moves. */}
        <Row resetBeside settingKey="commandBarWidthPercent" label={t('search-settings.largeur-en-pourcentage')} hint={t('search-settings.hint-largeur-pourcentage')} more={t('search-settings.more-largeur-pourcentage')}>
          <input
            type="range"
            className="ui-scale-slider"
            aria-label={t('search-settings.largeur-en-pourcentage')}
            min={COMMAND_BAR_WIDTH_PERCENT_MIN}
            max={COMMAND_BAR_WIDTH_PERCENT_MAX}
            step={COMMAND_BAR_WIDTH_PERCENT_STEP}
            value={settings.commandBarWidthPercent || BAR_WIDTH_PERCENT_START}
            onChange={(e) => update({ commandBarWidthPercent: Number(e.target.value) })}
          />
          <span className="ui-scale-value bar-width-value" aria-live="polite">
            {settings.commandBarWidthPercent === 0 ? t('search-settings.largeur-selon-la-taille') : t('resources.pourcent', { n: settings.commandBarWidthPercent })}
          </span>
        </Row>
        <Row settingKey="commandBarShape" label={t('search-settings.forme')} hint={t('search-settings.hint-forme')}>
          <Select<CommandBarShape>
            className="pop"
            label={t('search-settings.forme-de-la-barre-de-commandes')}
            value={settings.commandBarShape}
            options={COMMAND_BAR_SHAPES.map((shape) => ({ value: shape, label: BAR_SHAPE_NAME[shape]() }))}
            onChange={(commandBarShape) => update({ commandBarShape })}
          />
        </Row>
        <SubpageEntry id="sitesearches" snapshot={snapshot} isNew />
      </Group>

      <Group title={t('settings-profiles.recherche-rapide')} footnote={t('search-settings.lucium-connait-deja-des-mots-cles-comme-w')} more={t('search-settings.builtin-bangs', { list: BUILTIN_BANGS.map((b) => `!${b.keyword} ${b.name}`).join(' · ') })}>
        <Check settingKey="searchBangs" label={t('settings-profiles.mots-cles-avec-w-planete')} checked={settings.searchBangs} onChange={(searchBangs) => update({ searchBangs })} hint={t('search-settings.w-planete-cherche-dans-wikipedia-w-seul')} more={t('search-settings.info-bangs')} />
        <Check settingKey="commandBarCalc" label={t('settings-profiles.calculatrice-12-3-4')} checked={settings.commandBarCalc} onChange={(commandBarCalc) => update({ commandBarCalc })} hint={t('search-settings.un-calcul-tape-dans-la-barre-de-commandes')} more={t('search-settings.info-calc')} />
        <Check settingKey="searchDiscovery" label={t('settings-profiles.proposer-d-ajouter-la-recherche-d-un-site')} checked={settings.searchDiscovery} onChange={(searchDiscovery) => update({ searchDiscovery })} hint={t('search-settings.quand-un-site-a-sa-propre-recherche-une')} more={t('search-settings.info-discovery')} />
      </Group>

      <Subpage id="sitesearches">
      <Group title={t('search-settings.recherche-dans-un-site')} keys={['siteSearches']} footnote={t('settings-profiles.tapez-le-mot-cle-seul-pour-ouvrir-le-site-ou')} more={t('settings-profiles.recherche-dans-un-site-tapez-le-mot-cle-puis')}>
        {settings.siteSearches.length === 0 && <div className="pref-row pref-message">{t('settings-profiles.aucune-recherche')}</div>}
        {groupSiteSearches(settings.siteSearches).map((search) => (
          <Row
            key={search.keywords[0]}
            label={
              <>
                {search.keywords.map((keyword) => (
                  <code key={keyword} className="keyword-chip">
                    {keyword}
                  </code>
                ))}
                {search.name}
              </>
            }
          >
            <button className="link-button" aria-label={t('settings.retirer-name', { name: search.name })} onClick={() => update({ siteSearches: settings.siteSearches.filter((x) => !search.keywords.includes(x.keyword)) })}>
              {t('settings.retirer')}
            </button>
          </Row>
        ))}
        <div className="pref-row pref-form">
          <input className="field narrow" placeholder={t('search-settings.mot-cle')} aria-label={t('settings-profiles.mot-cle')} value={draft.keyword} onChange={(e) => setDraft({ ...draft, keyword: e.target.value })} />
          <input className="field narrow" placeholder={t('search-settings.nom')} aria-label={t('settings-profiles.nom')} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input className="field" placeholder={t('search-settings.adresse')} aria-label={t('settings-profiles.adresse')} value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button className="button" disabled={!valid} onClick={add}>
            {t('settings.ajouter')}
          </button>
        </div>
        <div className="pref-row pref-message" role="status">
          {problem ? siteSearchProblemText(problem) : t('settings-profiles.raccourci-aide')}
        </div>
        <DefaultSiteSearches list={settings.siteSearches} update={update} />
      </Group>
      </Subpage>

      <OmniboxKeywordSettings snapshot={snapshot} update={update} />
    </>
  )
}
