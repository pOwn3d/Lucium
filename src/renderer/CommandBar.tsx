import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Marked, PageTextMeta } from './PageContentResults'
import type { PageMatch } from '@shared/page-index'
import { gotoTabCommand } from '@shared/little-picker'
import { actionToDispatch, bookmarkCandidates, BAR_WIDTH, barBoxFor, barLayout, candidateDispatches, candidateHint, candidatePreview, keyParts, completedRow, footReminders, groupCandidates, withPageText, groupStarts, groupTitle, BAR_FILTERS, hasPreview, inScope, littleCandidates, littleGroupStarts, newTabOf, nextBarFilter, omniboxFor, omniboxRowFor, rowSpaceName, typedStaysPrivate, inlineCompletion, rankCandidates, resultAtEdge, scopeSiteFor, splitScope, suggestionQuery, usageKey, shortEmptyList, nothingOfYours, withPrivateCommands, windowSidebarChangeOf, type BarScope, type Candidate, type FootReminder } from '@shared/command-bar'
import { DISCOVER_REQUEST } from '@shared/discover'
import type { OmniboxAnswer } from '@shared/omnibox'
import type { CommandBarMode } from '@shared/ipc'
import { commandHeld } from '@shared/keybindings'
import { ariaKeyShortcut, commandPress, formatAcceleratorFor, platformOf } from '@shared/platform'
import type { HistoryEntry, SiteSearch } from '@shared/model'
import { copyableUrl } from '@shared/copy-url'
import { displayAddress } from '@shared/internal-page'
import { activeTab } from '@shared/sidebar'
import { splitPartnerFor } from '@shared/split-partner'
import { activeProfileId } from '@shared/profiles'
import { privateEntryButtons } from '@shared/private-window'
import { listedInPrivateMode, opensAsAddress, rowAddress, opensPrivately, privatePageOf, privatePress, privatePreview, refusedInPrivate } from '@shared/command-bar-private'
import { useCardScheme } from './card-scheme'
import { PrivateModeButton, PrivateModeStrip } from './CommandBarPrivate'
import { useSeenOnClose } from './useSeenOnClose'
import { hostOf, isNonWebAddress } from '@shared/url'
import { api, useSnapshot } from './api'
import { BarClipboardButtons, BarNotice, barNoticeText } from './BarClipboard'
import { copyFromBar, noticeClock, pasteToBar, type BarClipNotice } from './bar-clipboard'
import { useHeldSelection } from './command-bar-held'
import { ACTION_ICON_NAMES } from '@shared/command-action-icons'
import { Icon } from './ui/Icon'
import { ICONS } from './command-icons'
import { CommandPreview } from './CommandPreview'
import { t, tp } from '@shared/i18n'
import './command-bar.css'
import { Banner } from './ui/surfaces'
// The tokens of the new interface (`.lu` on the card gives it the new surface, accent and focus).
import './ui/ui.css'
import { iconSource } from '@shared/site-icon'
import { ACTION_NOTICE_MS } from '@shared/toast'
import { useActionNotice } from './notice-hold'
import { SizedIcon } from './ui/SizedIcon'

const HISTORY_DEBOUNCE_MS = 60
const SUGGEST_DEBOUNCE_MS = 140
/** The recent pages listed in "Historique" while nothing is typed. */
const HISTORY_RECENT = 8
const BOOKMARKS_SHOWN = 12

/**
 * The favicon of a line. A site whose icon cannot be loaded (a local address that does not answer, a damaged file) is not drawn as a broken image, in the
 * line and in the preview that reuses it: the line icon of its kind stands in. The failure is of that address, so another line is not affected.
 */
export function ResultFavicon({ src, fallback }: { src: string; fallback: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null)
  // The picture is the copy the main process keeps of the icon, never the site's address (shared/site-icon.ts).
  const source = iconSource(src)
  if (failed === src || !source) return <>{fallback}</>
  return <img className="result-favicon" src={source} alt="" draggable={false} onError={() => setFailed(src)} />
}

/** Puts the focus in the field and, when the bar opens on some text (an address), selects it whole; an empty field is only focused. */
export function focusBarField(field: Pick<HTMLInputElement, 'focus' | 'select'> | null, initial: string): void {
  if (!field) return
  field.focus()
  if (initial !== '') field.select()
}

/** What leads a result line: a favicon, the emoji of a space in a rounded tile, or a line icon of its kind. */
function lead(c: Candidate): ReactNode {
  if ((c.kind === 'tab' || c.kind === 'readlater' || c.kind === 'bookmark') && c.faviconUrl) return <ResultFavicon src={c.faviconUrl} fallback={ICONS[c.kind]} />
  if (c.kind === 'space' || c.kind === 'move' || c.kind === 'workview') return <span className="space-tile" aria-hidden="true">{c.emoji}</span>
  if (c.kind === 'open' && c.search) return ICONS.suggestion
  // Every command has the icon of its own (SPEC § 19.8), not the bolt of them all.
  if (c.kind === 'action') return <Icon name={ACTION_ICON_NAMES[c.action]} />
  return ICONS[c.kind]
}

/** The bar asks the same thing whatever it is for (a search or an address). */
const placeholder = (): string => t('cmd.rechercher-ou-saisir-une-adresse')

/** The key drawn in the white square of the highlighted row: an arrow to go somewhere, the return key to run. */
const KEY_ARROW = (
  <SizedIcon name="chevron-right" size={14} />
)
const KEY_RETURN = (
  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M13 3v5a2 2 0 0 1-2 2H3M6 7l-3 3 3 3" />
  </svg>
)
/** No text selected in the field (a completion still selected counts as typed text the person did not select). */
const nothingSelected = (field: HTMLInputElement): boolean => field.selectionStart === field.selectionEnd || field.classList.contains('completing')
const goesSomewhere = (c: Candidate) => c.kind === 'tab' || c.kind === 'space' || c.kind === 'archived' || c.kind === 'workview'

/**
 * The command bar. In a mini window (`little`: that window's id) it is the whole window, in its first state: results are
 * pages and searches only, a choice is sent to the window (which grows to hold the page) and Escape closes the window.
 */
/** The wait after the last letter before the text of the pages is searched: it reads far more than the history does. */
const PAGE_TEXT_DELAY_MS = 200

export function CommandBar({ mode, initial, little, page }: { mode: CommandBarMode; initial: string; little?: { id: string }; page?: { left: number; right: number } }) {
  const scheme = useCardScheme()
  const snapshot = useSnapshot()
  const [query, setQuery] = useState(initial)
  // The width of the window the card lives in, for the width given as a share of it (it follows a resize while the bar is open).
  const [windowWidth, setWindowWidth] = useState(() => window.innerWidth)
  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const [selected, setSelected] = useState(0)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [suggestions, setSuggestions] = useState<string[]>([])
  // The pages found by their text for the words typed (`words` says which, so that lines of an earlier text are never shown under another).
  const [pageText, setPageText] = useState<{ words: string; matches: PageMatch[] } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  // After a deletion the bar stops completing, as a browser's address field does, until the next letter typed.
  const [typing, setTyping] = useState(true)
  // A site search the text is scoped to ("yt" + space or Tab makes a pill); Backspace on an empty field removes it.
  const [scope, setScope] = useState<SiteSearch | null>(null)
  // The bar narrowed to one genre by a chip (the letters `>`, `@`, `*`, `^` typed first do the same, see `splitScope`).
  const [chipScope, setChipScope] = useState<BarScope | null>(null)
  // Whether the highlighted line was chosen with the arrows (or Home and End), not left there by what is typed. ⇧⌫ forgets a page of the history only
  // then: with Shift still held while a fault is corrected, the key is the field's and takes a letter away, whatever the first line is.
  const [picked, setPicked] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  // The « Privé » mode, and the last thing said about it (a screen reader hears it; a refusal is on screen too). Never remembered: the bar starts without it.
  const [privateWanted, setPrivateWanted] = useState(false)
  const [privateSaid, setPrivateSaid] = useState<'on' | 'off' | 'refused' | null>(null)
  // « Tout voir » was chosen: the list shown before anything is typed is the whole one.
  const [showAll, setShowAll] = useState(false)
  // A page picked for the right pane that no tab can be opened for: the bar stays open and says so, as it does for a private line.
  const [splitRefused, setSplitRefused] = useState(false)
  // What the copy and the paste last did, for a moment (bar-clipboard.ts); the clock that takes it away stops with the bar.
  const [clip, setClip] = useState<BarClipNotice | null>(null)
  const clock = useRef<ReturnType<typeof noticeClock> | null>(null)
  clock.current ??= noticeClock(setClip)
  useEffect(() => () => clock.current?.stop(), [])
  // The page ⇧⌫ just forgot, and the profile whose history it was in, while « Annuler » is offered (a row of the bar, and ⌘Z).
  const [forgotten, setForgotten] = useState<{ url: string; profileId: string } | null>(null)
  const undoNotice = useActionNotice(forgotten, () => setForgotten(null))
  // With the history switched off (Settings › Profils › Réglages de la recherche) the bar never asks for it.
  const wantHistory = snapshot ? snapshot.state.settings.suggestHistory : true
  // The genre the bar is narrowed to, and the text that is looked for: without the `>` or `@` that named the genre. The Mini-fenêtre has no genres.
  const typed = little ? { scope: null, text: query } : splitScope(query, snapshot ? snapshot.state.settings.siteSearches.map((site) => site.keyword) : [])
  const barScope: BarScope | null = typed.scope ?? chipScope
  const lookFor = typed.scope ? typed.text : query
  // Where private tabs are allowed, in a normal window. Not in a Mini-fenêtre (no such row) nor in the bar of a split view.
  const canPrivate = !little && mode !== 'split' && snapshot !== null && privateEntryButtons(snapshot.state.settings, snapshot.private === true).tab
  const privateOn = canPrivate && privateWanted
  // The address of a private tab opened the bar: the button says the tab is private (the state is read from the tab, not from a switch of the bar).
  const overPrivateTab = canPrivate && mode === 'current' && snapshot !== null && activeTab(snapshot.state)?.private === true

  useEffect(() => {
    setQuery(initial)
    setSelected(0)
    setPicked(false)
    setPrivateWanted(false)
    setPrivateSaid(null)
    setShowAll(false)
  }, [initial, mode])
  // The field is drawn once the state has come (below, `if (!snapshot) return null`): the focus and the selection wait for it, so an address
  // the bar opens on (the page on screen) is selected whole, ready for ⌘C or to be replaced by ⌘V.
  const drawn = snapshot !== null
  useEffect(() => {
    if (!drawn) return
    const frame = requestAnimationFrame(() => focusBarField(input.current, initial))
    return () => cancelAnimationFrame(frame)
  }, [initial, mode, drawn])

  /**
   * Asks the main process for the pages of the history that match `text`, and keeps them while `wanted` still holds. A request that fails is said
   * in the bar and written to the console (the name of the error only: its message may carry what was typed); the list is emptied, never left
   * with the lines of another text.
   */
  const readHistory = useCallback(
    (text: string, wanted: () => boolean = () => true): Promise<void> =>
      api()
        .searchHistory(text)
        .then(
          (entries) => {
            if (wanted()) setHistory(entries)
          },
          (error: unknown) => {
            console.warn('[command bar] the history could not be read:', error instanceof Error ? error.name : typeof error)
            if (!wanted()) return
            setHistory([])
            clock.current?.say({ kind: 'problem', message: t('cmd.historique-illisible') })
          }
        ),
    []
  )
  /**
   * ⇧⌫ on a page of the history chosen with the arrows: it is forgotten, the bar says so and offers « Annuler » for a few seconds, and the list is read
   * again without it. The profile is named: the page leaves, and comes back to, the history it was listed from, whatever space is on screen by then.
   */
  const forgetPage = (url: string): void => {
    if (!snapshot) return
    const text = lookFor
    const profileId = activeProfileId(snapshot.state)
    void api()
      .forgetHistory(url, profileId, true)
      .then(
        () => {
          setForgotten({ url, profileId })
          // The lines found by their text lose the page too (« Annuler » brings it back to the history, not its text).
          setPageText((found) => found && { ...found, matches: found.matches.filter((match) => match.url !== url) })
          return readHistory(text)
        },
        (error: unknown) => {
          console.warn('[command bar] the page could not be forgotten:', error instanceof Error ? error.name : typeof error)
          clock.current?.say({ kind: 'problem', message: t('cmd.oubli-impossible') })
        }
      )
  }

  /** « Annuler » (the button of the row, or ⌘Z): the page goes back in the history as it was, and the list is read again with it. */
  const undoForget = (): void => {
    const page = forgotten
    if (!page) return
    const text = lookFor
    setForgotten(null)
    const failed = (reason: string): void => {
      console.warn('[command bar] the page could not be put back in the history:', reason)
      clock.current?.say({ kind: 'problem', message: t('cmd.remise-impossible') })
    }
    void api()
      .putBackHistory(page.url, page.profileId)
      .then(
        (back) => {
          // The main process no longer has the page (the time was up, or the history was erased meanwhile): said, never left as if it had worked.
          if (back !== true) return failed('refused')
          clock.current?.say({ kind: 'told', message: t('cmd.page-remise-dans-l-historique') })
          return readHistory(text)
        },
        (error: unknown) => failed(error instanceof Error ? error.name : typeof error)
      )
  }

  // History lives in the main process: ask for matches, ignoring answers to outdated queries.
  useEffect(() => {
    if (!wantHistory) {
      setHistory([])
      return
    }
    let stale = false
    const timer = setTimeout(() => {
      void readHistory(lookFor, () => !stale)
    }, HISTORY_DEBOUNCE_MS)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [lookFor, wantHistory, readHistory])

  // In a private window and over a private tab, what is typed is not sent to the search engine (the main process refuses it as well).
  const staysPrivate = privateOn || (snapshot ? typedStaysPrivate(snapshot.state, snapshot.private === true) : true)
  // The system the keys of the bar are drawn for, and the one whose main modifier (Command or Ctrl) the keys of the bar read.
  const platform = platformOf(snapshot?.platform)
  // What is typed for the keyword of an extension is that extension's, not the search engine's (the mini window's bar offers it no row).
  const toExtension = !little && snapshot !== null && omniboxFor(query, snapshot.state, snapshot.extensions) !== null
  // Web suggestions come from the search engine: ask only for text that is not a URL, and drop outdated answers.
  useEffect(() => {
    let stale = false
    // Nothing goes to the search engine inside a genre, nor while the text is for the search of a site (`suggestionQuery`).
    const text = suggestionQuery(query, { staysPrivate, genre: barScope, siteSearch: scope !== null, omnibox: toExtension })
    if (text === null) {
      setSuggestions([])
      return
    }
    const timer = setTimeout(() => {
      void api()
        .suggest(text)
        .then(
          (list) => {
            if (!stale) setSuggestions(list)
          },
          (error: unknown) => {
            // Suggestions are a convenience: without them the bar keeps its other lines. The name of the error only: its message may carry what was typed.
            console.warn('[command bar] the suggestions could not be asked for:', error instanceof Error ? error.name : typeof error)
            if (!stale) setSuggestions([])
          }
        )
    }, SUGGEST_DEBOUNCE_MS)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query, barScope, staysPrivate, scope, toExtension])


  // The extension whose keyword is typed is asked for its suggestions. Never from a private window or over a private tab, nor inside a genre.
  const asked = snapshot && !little && !scope && barScope === null && !staysPrivate ? omniboxRowFor(query, snapshot.state, snapshot.extensions) : null
  const askedExtension = asked?.extensionId ?? null
  const askedText = asked?.text ?? ''
  const [proposed, setProposed] = useState<({ extensionId: string } & OmniboxAnswer) | null>(null)
  useEffect(() => {
    if (askedExtension === null) return
    let stale = false
    const timer = setTimeout(() => {
      void api()
        .omniboxInput({ extensionId: askedExtension, text: askedText })
        .then(
          (answer) => {
            if (!stale) setProposed({ extensionId: askedExtension, ...answer })
          },
          (error: unknown) => console.warn('[command bar] the extension could not be asked for suggestions:', error instanceof Error ? error.name : typeof error)
        )
    }, SUGGEST_DEBOUNCE_MS)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [askedExtension, askedText])
  // Leaving the keyword (or the bar) is told to the extension; after Enter there is nothing left to tell.
  useEffect(() => {
    if (askedExtension === null) return
    return () => {
      setProposed(null)
      api().omniboxCancel()
    }
  }, [askedExtension])

  // The text of the pages: asked from three letters, in the whole bar or in « Historique », never from a private window or for a private line.
  const words = lookFor.trim()
  const textProfile = snapshot ? activeProfileId(snapshot.state) : ''
  const searchesText = snapshot !== null && snapshot.state.settings.pageContentIndex && wantHistory && snapshot.private !== true && !privateOn && !little && !scope && (barScope === null || barScope === 'history') && words.length >= 3
  useEffect(() => {
    if (!searchesText) return
    let stale = false
    // Wider than what is shown: a page the list already has by its title is left out of these lines.
    const timer = setTimeout(() => {
      api()
        .searchPageContent(words, textProfile, { limit: 12 })
        .then(
          (matches) => { if (!stale) setPageText({ words, matches }) },
          // The name of the error only: its message may carry what was typed.
          (error: unknown) => console.warn('[command bar] the text of the pages could not be searched:', error instanceof Error ? error.name : typeof error)
        )
    }, PAGE_TEXT_DELAY_MS)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [searchesText, words, textProfile])

  const ranked = useMemo(() => {
    if (!snapshot) return []
    if (little && !scope) return littleCandidates(query, snapshot.state, history, suggestions)
    if (scope) {
      const text = query.trim()
      return text ? [{ kind: 'open', id: 'scope', label: text, detail: scope.name, url: scope.url.replace('%s', encodeURIComponent(text)), search: true } satisfies Candidate] : []
    }
    // A bar opened for a new tab (⌘T, new window, split view) opens a new tab with what is typed; the open tabs follow in the list (setting `goToOpenTab` brings back the switch to an open tab).
    const found = rankCandidates(lookFor, snapshot.state, history, suggestions, snapshot.extensions, { private: snapshot.private === true, windows: snapshot.windows, platform, newTab: privateOn || mode === 'new' || mode === 'split', ...(snapshot.windowSidebar ? { windowSidebar: snapshot.windowSidebar } : {}), ...(proposed && !privateOn ? { omnibox: proposed } : {}) })
    if (barScope === null) {
      if (lookFor.trim() === '') return showAll || little ? found : shortEmptyList(found)
      const window = !little && mode !== 'split' && snapshot.private !== true
      return withPrivateCommands(found, lookFor, { window: window && !privateOn, mode: canPrivate })
    }
    // Narrowed to a genre: its lines only. The history has no line of its own while nothing is typed (the ranking lists it only for a text), so the recent pages are the list.
    if (barScope === 'history' && lookFor.trim() === '') return history.slice(0, HISTORY_RECENT).map((h): Candidate => ({ kind: 'history', id: `history:${h.url}`, label: h.title || h.url, detail: t('cmd.history-host', { host: hostOf(h.url) }), url: h.url }))
    // The bookmarks have the room of a list of their own, not the four lines they get among the other genres.
    if (barScope === 'bookmarks') return bookmarkCandidates(lookFor, snapshot.state, snapshot.private === true, BOOKMARKS_SHOWN)
    return inScope(found, barScope)
  }, [snapshot, query, lookFor, barScope, history, suggestions, scope, little, mode, platform, privateOn, proposed, showAll, canPrivate])
  const offered = useMemo(() => (privateOn ? ranked.filter(listedInPrivateMode) : ranked), [privateOn, ranked])
  // Narrowed to a genre, no letters are completed: the field holds a prefix and a search, not an address.
  const completion = typing && barScope === null ? inlineCompletion(query, offered) : null
  // The address on screen is what Enter opens: when the field shows a completed address and the first row would search for the letters typed, a row for the address leads.
  const completed = useMemo(() => completedRow(offered, completion), [offered, completion])
  // The lines of one genre together, under its title, the genre of the best line first (so the line Enter opens is still the first). The mini window groups in its own way.
  const candidates = useMemo(() => {
    const all = completed ? [completed, ...offered] : offered
    if (little) return all
    const grouped = groupCandidates(all)
    return searchesText && pageText?.words === words ? withPageText(grouped, pageText.matches, words) : grouped
  }, [completed, offered, little, searchesText, pageText, words])
  // The titles of the groups: those of the mini window's bar (open tabs, suggestions), or the genres of the bar of the main window.
  const groups = useMemo(() => (little ? (scope ? candidates.map(() => null) : littleGroupStarts(candidates)) : groupStarts(candidates)), [little, scope, candidates])
  // The mini window keeps its « Suggestions » title before anything is typed, with one line that says why it is empty.
  const noSuggestionYet = little && !scope && query.trim() === '' && !groups.some((group) => group === 'suggestions' || group === 'history')
  // Where the page the mini window opens will go: the space the main window is on (the one ⌘O opens it in).
  const targetSpace = snapshot?.state.spaces.find((s) => s.id === snapshot.state.activeSpaceId) ?? snapshot?.state.spaces[0]
  // The list shows five rows: the arrows must bring the highlighted one into view.
  useEffect(() => {
    list.current?.querySelector(`#cb-option-${selected}`)?.scrollIntoView({ block: 'nearest' })
  }, [selected, candidates])
  useHeldSelection(candidates.map((c) => c.id), selected, setSelected, picked, JSON.stringify([barScope, scope?.keyword, query]))
  const tail = completion ? completion.slice(query.length) : ''
  // The completed part of the address stays selected, so the next letter replaces it.
  useLayoutEffect(() => {
    const field = input.current
    if (tail && field && document.activeElement === field) field.setSelectionRange(query.length, query.length + tail.length)
  }, [query, tail])
  // The note of the suggestions, a banner at the head of the bar (mockup P10). Said once (mockup N11): closing a bar that asked for suggestions under it marks it read, as « Compris » does.
  const suggestionsNote = !!snapshot && query.trim() !== '' && !scope && !staysPrivate && snapshot.state.settings.searchSuggestions && !snapshot.state.settings.suggestionsNoticeSeen
  const markNoteSeen = (): void => void api().dispatch({ type: 'settings/update', patch: { suggestionsNoticeSeen: true } })
  useSeenOnClose(suggestionsNote && suggestionQuery(query, { staysPrivate, genre: barScope, siteSearch: scope !== null, omnibox: toExtension }) !== null, markNoteSeen)

  if (!snapshot) return null
  const enterScope = (keyword: string): boolean => {
    const site = scopeSiteFor(keyword, snapshot.state)
    if (!site) return false
    setScope(site)
    setQuery('')
    setSelected(0)
    return true
  }

  /** A filter of the row, or ⇥ on the field. « Tout » is no genre. What was typed stays, without the mark of a genre that started it; the field keeps the focus. */
  const chooseFilter = (next: BarScope | null): void => {
    setChipScope(next)
    setQuery(lookFor)
    setSelected(0)
    setPicked(false)
    input.current?.focus()
  }

  const acceptSiteSearch = (c: Candidate | undefined): boolean => {
    if (c?.kind !== 'site-search') return false
    return enterScope(c.keyword)
  }

  // A private tab for this address or these words. The main process checks the setting and the window again.
  // The main process refuses it as well; here the bar stays open and says why (each term of ⇧↩ is judged).
  const submitPrivately = (input: string, instant = false) => ((instant ? input.split(',') : [input]).some(isNonWebAddress) ? setPrivateSaid('refused') : api().submitUrl(input, mode, instant, true))
  // The bar of a mini window sends what was chosen to that window; everywhere else it goes to the browser.
  const go = (input: string) => (little ? api().littleAction(little.id, `go:${input}`) : privateOn ? submitPrivately(input) : api().submitUrl(input, mode))
  const dismiss = () => (little ? api().littleAction(little.id, 'close') : api().closeOverlay())
  // The address « Copier l'adresse » takes: the whole one of the page the bar is over (⌘L), as « Copier l'URL » gives it. None for another bar or a page with no address.
  const pageUrl = !little && mode === 'current' ? activeTab(snapshot.state)?.url : undefined
  const pageAddress = pageUrl ? copyableUrl(pageUrl, snapshot.state.settings.stripCopiedLinks) : null
  // « Coller et aller »: the clipboard is read now, on the click, and its text goes where ↩ would send it typed.
  const pasteAndGo = (): void => {
    void pasteToBar(api()).then((result) => ('notice' in result ? clock.current?.say(result.notice) : void go(result.text)))
  }

  /**
   * An open tab picked for the right pane (the bar opened for « Vue scindée »): a plain tab of this space is paired as it is; a pinned one, a favourite's page,
   * one of another space or one already in a split view is opened again as a copy in this space, and the original stays where it is (shared/split-partner.ts).
   * Never silent: a page with no address to copy is said on the bar, which stays open.
   */
  const pickRightPane = (tabId: string, copyOnly: boolean): void => {
    const act = api()
    const how = splitPartnerFor(snapshot.state, activeTab(snapshot.state)?.id, tabId, copyOnly)
    if (how.how === 'none') return setSplitRefused(true)
    if (how.how === 'copy') return act.submitUrl(how.url, 'split')
    const first = activeTab(snapshot.state)
    if (first) void act.dispatch({ type: 'split/create', tabId: first.id, withTabId: how.tabId })
    act.closeOverlay()
  }

  const run = (c: Candidate | undefined) => {
    if (!c) return
    const act = api()
    // In private mode a line with a page opens in a private tab, and nothing of the choice is kept (no `commandbar/used`, no entry restored or marked read).
    // A page that cannot be private is refused: the cases below would open it in an ordinary tab and keep the choice.
    if (privateOn && c.kind !== 'tab' && refusedInPrivate(c, snapshot.state)) return setPrivateSaid('refused')
    if (privateOn && opensPrivately(c, snapshot.state)) return submitPrivately(privatePageOf(c, snapshot.state)!)
    switch (c.kind) {
      case 'more':
        setShowAll(true)
        setSelected(0)
        return
      case 'open':
      case 'history':
        // Remember the pick: pages chosen often rank higher next time.
        if (!little) void act.dispatch({ type: 'commandbar/used', key: usageKey(c.url) })
        return go(c.url)
      case 'suggestion':
        return go(c.query)
      case 'site-search':
        acceptSiteSearch(c)
        return
      case 'calc':
      case 'convert':
        // The answer goes to the clipboard (the main process checks that it is a number) and the bar closes.
        act.copyCalcResult(c.copy)
        break
      case 'extension':
        // Main closes the bar first, then clicks the icon so the popup opens over the page.
        return act.activateExtension(c.extensionId)
      case 'window':
        // Main closes the bar, then brings the window to the front.
        return act.goToWindow(c.windowId)
      case 'omnibox':
        // Main closes the bar, then tells the extension: where the page opens depends on what the bar was opened for.
        return act.omniboxEnter({ extensionId: c.extensionId, text: c.text, disposition: mode === 'current' ? 'currentTab' : 'newForegroundTab' })
      case 'extpage':
        // As for a pane of Settings: the bar goes first, or closing the window would hand the focus back to the page.
        act.closeOverlay()
        return act.openOverlay({ panel: 'extensions', target: c.target })
      case 'pane':
        // The bar goes before the Settings window opens, or closing it would hand the focus back to the page.
        act.closeOverlay()
        return act.openOverlay({ panel: 'settings', pane: c.pane, ...(c.anchor ? { anchor: c.anchor } : {}) })
      case 'internal':
        // A row that says there is no such page has nothing to open: the bar stays, with the sentence on screen.
        if (!c.request) return
        // As for a pane: the Settings window opens after the bar has gone. A panel takes the place of the bar.
        if (c.request.panel === 'settings') act.closeOverlay()
        return act.openOverlay(c.request)
      case 'tab':
        // The mini window has no tabs of its own: the main window goes to the tab, and this window (which has no page yet) goes away.
        if (little) return act.littleAction(little.id, gotoTabCommand(c.tabId))
        if (mode === 'split') return pickRightPane(c.tabId, false)
        if (!privateOn) void act.dispatch({ type: 'commandbar/used', key: usageKey(c.url) })
        void act.dispatch({ type: 'tab/select', id: c.tabId })
        break
      case 'archived':
        void act.dispatch({ type: 'archive/restore', id: c.archivedId })
        break
      case 'readlater':
        void act.dispatch({ type: 'readlater/open', id: c.readLaterId })
        break
      case 'bookmark':
        void act.dispatch({ type: 'bookmark/open', id: c.bookmarkId })
        break
      case 'webpanel':
        // The main process closes the bar, then docks the site beside the page.
        return act.webPanel({ op: 'open', panelId: c.panelId })
      case 'session':
        // The reducer opens the pages; the main process says how many came back.
        for (const action of candidateDispatches(c)) void act.dispatch(action)
        break
      case 'container': {
        const actions = candidateDispatches(c)
        if (c.mode === 'new') {
          // The blank tab in the container is made first; then the bar is put over it again to type where it goes (as for a private tab).
          void Promise.all(actions.map((action) => act.dispatch(action))).then(() => act.openOverlay({ panel: 'commandbar', mode: 'current', initial: '' }))
          return
        }
        for (const action of actions) void act.dispatch(action)
        break
      }
      case 'workview':
        // The reducer opens the view, or shows it again; the main process opens a window first for a view that opens in one.
        for (const action of candidateDispatches(c)) void act.dispatch(action)
        break
      case 'space':
      case 'move':
        // Sent in order: a tab is moved to the space before it is pinned there.
        for (const action of candidateDispatches(c)) void act.dispatch(action)
        break
      case 'action': {
        // The same bar, in "Onglets" mode: the new request takes the place of this one (no closeOverlay: it would close the one that replaces it).
        if (c.action === 'search-tabs') return act.openOverlay({ panel: 'commandbar', mode: 'tabs', initial: '' })
        // The overview of the tabs takes the place of the bar the same way.
        if (c.action === 'tab-grid') return act.openOverlay({ panel: 'tabgrid' })
        if (c.action === 'archive') return act.openOverlay({ panel: 'archive' })
        if (c.action === 'capture-region') return act.openOverlay({ panel: 'capture' })
        if (c.action === 'translate-zone') return act.openOverlay({ panel: 'capture', translate: true })
        if (c.action === 'translate-text') return void act.translateText({ action: 'open-window' })
        // As the File menu does: the main process closes the bar first, so that the page is what is captured, not the bar over it.
        if (c.action === 'capture-full') return act.captureFullPage()
        if (c.action === 'capture') return act.captureVisible()
        if (c.action === 'site-info') return act.openOverlay({ panel: 'site' })
        // As ⇧⌘C on a line: the bar stays and says the copy was made.
        if (c.action === 'copy-address') {
          if (c.url) copyRowAddress(c.url)
          return
        }
        // As the button of the head: the bar goes when the address is sent, and stays to say why nothing was.
        if (c.action === 'paste-and-go') return pasteAndGo()
        if (c.action === 'open-private-window') {
          if (c.url) openPrivateWindow(c.url)
          return
        }
        if (c.action === 'private-mode') {
          setQuery('')
          return setPrivateMode(true)
        }
        if (c.action === 'create-shortcut' && c.url) return act.openOverlay({ panel: 'shortcut', url: c.url, title: hostOf(c.url) })
        if (c.action === 'clear-site-data') return act.openOverlay({ panel: 'sitedata' })
        if (c.action === 'clear-site-cache') {
          act.closeOverlay()
          return act.nav('purge')
        }
        if (c.action === 'export-markdown' || c.action === 'save-markdown') {
          // The main process closes the bar and gives the page the keyboard before its picker opens (or the save starts).
          act.markdownExport(c.action === 'save-markdown' ? 'save' : 'pick')
          break
        }
        if (c.action === 'sessions') return act.openOverlay({ panel: 'sessions' })
        if (c.action === 'save-session') return act.openOverlay({ panel: 'sessions', focus: 'save' })
        if (c.action === 'clear-site-now') {
          act.clearSiteNow()
          break
        }
        if (c.action === 'clear-everything' || c.action === 'new-identity') {
          act.clearEverything(c.action === 'new-identity' ? 'identity' : 'everything')
          break
        }
        if (c.action === 'reload-all') {
          act.reloadAllTabs()
          break
        }
        if (c.action === 'recent-notices') return act.openOverlay({ panel: 'notices' })
        if (c.action === 'discover') return act.openOverlay(DISCOVER_REQUEST)
        if (c.action === 'web-panel-add') {
          act.webPanel({ op: 'add' })
          break
        }
        if (c.action === 'web-panel-close') {
          act.webPanel({ op: 'close' })
          break
        }
        if (c.action === 'name-window') return act.openOverlay({ panel: 'windowname' })
        // The sidebar of this window (window-sidebar.ts): the main process keeps it; the bar only closes.
        const sidebarChange = windowSidebarChangeOf(c.action)
        if (sidebarChange) {
          act.windowSidebar(sidebarChange)
          break
        }
        if (c.action === 'aside-space') {
          // The main process closes the bar and asks before it closes the pages of the space.
          act.asideSpace()
          break
        }
        // The shell shows the file dialog or the sheet, and says how it went in a toast: the bar only closes.
        if (c.action === 'import-boost' || c.action === 'paste-boost') {
          void act.boostShare({ kind: c.action === 'import-boost' ? 'import-file' : 'import-link' }).catch((error: unknown) => console.error('[boost] sharing failed:', error))
          break
        }
        if (c.action === 'import-theme' || c.action === 'export-theme') {
          void act.themeCode({ kind: c.action === 'import-theme' ? 'import-file' : 'export-file', spaceId: snapshot.state.activeSpaceId }).catch((error: unknown) => console.error('[theme] sharing failed:', error))
          break
        }
        if (c.action === 'web-store') {
          act.openWebStore()
          break
        }
        if (c.action === 'lock-now') {
          // The lock screen replaces the window: the bar goes first.
          act.closeOverlay()
          void act.lockConfigure({ op: 'lock-now' })
          break
        }
        if (c.action === 'auto-reload') {
          const tab = activeTab(snapshot.state)
          if (tab) return act.openOverlay({ panel: 'autoreload', tabId: tab.id })
        }
        if (c.action === 'phone-preview') {
          const tab = activeTab(snapshot.state)
          if (tab) act.togglePhonePreview(tab.id)
          break
        }
        if (c.action === 'find') return act.openOverlay({ panel: 'find' })
        if (c.action === 'downloads') return act.openOverlay({ panel: 'downloads' })
        if (c.action === 'file-library') return act.openOverlay({ panel: 'filelibrary' })
        if (c.action === 'read-later-list') return act.openOverlay({ panel: 'readlater' })
        if (c.action === 'bookmarks-list') return act.openOverlay({ panel: 'bookmarks' })
        if (c.action === 'live-folder-new') return act.openOverlay({ panel: 'livefolder' })
        // The main process opens the panel in place of the bar (no closeOverlay: it would close the panel that replaces it).
        if (c.action === 'notes' || c.action === 'new-note') {
          void act.notes(c.action === 'new-note' ? { kind: 'open', compose: true } : { kind: 'open' }).catch((error: unknown) => console.error('[notes] the panel could not be asked for:', error instanceof Error ? error.message : typeof error))
          return
        }
        // "note <text>": the main process makes the note, tied to the page on screen, and says so in a notice; the bar only closes.
        if (c.action === 'jot-note' && c.text !== undefined) {
          void act.notes({ kind: 'jot', text: c.text }).catch((error: unknown) => console.error('[notes] the note could not be asked for:', error instanceof Error ? error.message : typeof error))
          break
        }
        if (c.action === 'open-as-app') {
          // The main process opens the window of the site; the bar only closes.
          act.openAsApp()
          break
        }
        if (c.action === 'cookie-manager') return act.openOverlay({ panel: 'cookies' })
        if (c.action === 'passwords') return act.openOverlay({ panel: 'passwords' })
        if (c.action === 'fill-password') {
          // The bar goes first, so that the page has the focus when it is filled; the main process says by a notice when it cannot.
          act.closeOverlay()
          void act.passwords({ kind: 'fill-active' }).catch((error: unknown) => console.error('[passwords] the fill could not be asked for:', error instanceof Error ? error.name : typeof error))
          return
        }
        if (c.action === 'new-private-tab') {
          // The main process opens the tab and puts the bar over it again, to type where it goes.
          act.newPrivateTab()
          break
        }
        if (c.action === 'settings' || c.action === 'edit-shortcuts') {
          act.closeOverlay()
          return act.openOverlay(c.action === 'settings' ? { panel: 'settings' } : { panel: 'settings', pane: 'keyboard', anchor: 'shortcuts' })
        }
        if (c.action === 'edit-theme') return act.openOverlay({ panel: 'theme', spaceId: snapshot.state.activeSpaceId })
        if (c.action === 'edit-space') return act.openOverlay({ panel: 'space', spaceId: snapshot.state.activeSpaceId })
        if (c.action === 'new-space') return act.openOverlay({ panel: 'spacecreate' })
        if (c.action === 'history-text') return act.openOverlay({ panel: 'history', find: c.text ?? '' })
        const action = actionToDispatch(c.action, snapshot.state)
        if (action) void act.dispatch(action)
        break
      }
    }
    act.closeOverlay()
  }

  /** ⌘↩: the page of a line (a tab, a page of the history, an address or a search) in a new tab. A line with no page does what ↩ does. */
  const openInNewTab = (c: Candidate) => {
    // In the bar of a split view ⌘↩ and « Ouvrir ici » on a tab make a copy of it for the right pane.
    if (mode === 'split' && c.kind === 'tab') return pickRightPane(c.tabId, true)
    if (privateOn) {
      if (refusedInPrivate(c, snapshot.state)) return setPrivateSaid('refused')
      const page = privatePageOf(c, snapshot.state)
      return page === null ? run(c) : submitPrivately(page)
    }
    const target = snapshot ? newTabOf(c, snapshot.state) : { how: 'run' as const }
    if (target.how === 'run') return run(c)
    if (c.kind === 'open' || c.kind === 'history') void api().dispatch({ type: 'commandbar/used', key: usageKey(c.url) })
    if (target.how === 'submit') return api().submitUrl(target.url, 'new')
    // The line of a private tab: its page opens in another private tab, never in an ordinary one.
    void api().dispatch({ type: 'tab/open', url: target.url, private: true })
    api().closeOverlay()
  }

  /** The typed address in a new private window: the bar goes first. */
  const openPrivateWindow = (url: string): void => {
    api().closeOverlay()
    api().newPrivateWindow(url)
  }

  /** ⇧⌘C: the address of the line, as "Copier l'URL" gives it. The bar stays, and says it as « Copier » does. */
  const copyRowAddress = (address: string) => {
    void copyFromBar(api(), '', copyableUrl(address, snapshot.state.settings.stripCopiedLinks)).then((notice) => clock.current?.say(notice))
  }

  /** ⇧⌘↩: the page of the line (or the words typed, before any line has come) in a private tab. With no page, nothing opens and the bar says it. */
  const openPrivately = (c: Candidate | undefined) => {
    const page = c ? privatePageOf(c, snapshot.state) : barScope === null && query.trim() ? query : null
    if (page === null) return setPrivateSaid('refused')
    return submitPrivately(page)
  }

  const setPrivateMode = (on: boolean) => {
    setPrivateWanted(on)
    setPrivateSaid(on ? 'on' : 'off')
    setSelected(0)
    setPicked(false)
    input.current?.focus()
  }

  // The address « Ouvrir dans une fenêtre privée » (⌥↵) would open, while that line is listed.
  const privateWindowLine = candidates.find((c) => c.kind === 'action' && c.action === 'open-private-window')
  const privateWindowAddress = privateWindowLine?.kind === 'action' ? (privateWindowLine.url ?? null) : null

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (privateSaid === 'refused') setPrivateSaid(null)
    if (splitRefused) setSplitRefused(false)
    if (e.key === 'Escape') dismiss()
    // ⌘Z while « Annuler » is offered takes the forgetting back; at any other time the key is the field's (it undoes what was typed).
    else if (forgotten && e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) undoForget()
    else if ((e.key === 'Backspace' || e.key === 'Delete') && e.shiftKey) {
      // ⇧⌫ forgets the highlighted page of the history, once that line was chosen with the arrows; else the key is the field's.
      const c = candidates[selected]
      if (!picked || c?.kind !== 'history') return
      forgetPage(c.url)
    } else if (e.key === 'Backspace' && scope && query === '') setScope(null)
    // A genre chosen by its chip is let go of with Backspace on the empty field, as the pill of a site search is.
    else if (e.key === 'Backspace' && chipScope && query === '') setChipScope(null)
    else if (e.key === 'Backspace' && privateOn && query === '') setPrivateMode(false)
    else if (e.key === 'ArrowDown') {
      setSelected((s) => Math.min(s + 1, candidates.length - 1))
      setPicked(true)
    } else if (e.key === 'ArrowUp') {
      setSelected((s) => Math.max(s - 1, 0))
      setPicked(true)
    } else if (e.key === 'Tab') {
      // Tab completes a site search keyword: prefer the highlighted one, else the first on offer. With none to complete, ⇥ goes to the next filter of the
      // row (« Tout », the tabs, the bookmarks, the history, the actions: design handoff § 7). Shift+Tab always goes back: it completed a keyword too, so
      // the focus could not leave the field backwards while a site search was on offer. The Mini-fenêtre has no filters, nor has the search of a site: there
      // the key keeps its own job and the focus goes on.
      if (e.shiftKey) return
      if (!acceptSiteSearch(candidates[selected]) && !acceptSiteSearch(candidates.find((c) => c.kind === 'site-search'))) {
        if (little || scope) return
        chooseFilter(nextBarFilter(barScope))
      }
    } else if (e.key.toLowerCase() === 'c' && e.shiftKey && commandHeld(e, platform) && !e.altKey && !(e.metaKey && e.ctrlKey)) {
      // On a line with no address the press is left alone: the menu's "Copy Address" (the tab on screen) still answers it.
      const address = candidates[selected] ? rowAddress(candidates[selected]!, snapshot.state) : null
      if (address === null) return
      copyRowAddress(address)
    } else if (e.key === 'Enter' && e.shiftKey && commandHeld(e, platform) && canPrivate) {
      // Before ⇧↩ and ⌘↩, which would both take this press and open an ordinary tab.
      openPrivately(candidates[selected])
    } else if (e.key === 'Enter' && e.shiftKey && query.trim() && !scope && !little && barScope === null) {
      // ⇧↩: the first result of the search, not the results page; commas open several.
      if (privateOn) submitPrivately(query, true)
      else api().submitUrl(query, mode, true)
    } else if (e.key === 'Enter' && e.altKey && privateWindowAddress !== null) {
      openPrivateWindow(privateWindowAddress)
    } else if (e.key === 'Enter' && commandHeld(e, platform) && little) {
      // ⌘↩ in a mini window: the page goes to the main window.
      const c = candidates[selected]
      const address = c?.kind === 'open' || c?.kind === 'history' ? c.url : c?.kind === 'suggestion' ? c.query : c ? null : query.trim() || null
      if (address === null) return run(c)
      api().littleAction(little.id, `main:${address}`)
    } else if (e.key === 'c' && commandHeld(e, platform) && !e.shiftKey && !e.altKey) {
      // ⌘C with nothing selected in the field: the address of the line, else of the page the bar is over. With the whole address of that page
      // selected (⌘L), it is that address, cleaned as « Copier l'URL » gives it. Any other selection stays the field's.
      const field = e.currentTarget as HTMLInputElement
      const wholePage = field.selectionStart === 0 && field.selectionEnd === field.value.length && !!pageUrl && (field.value === pageUrl || field.value === displayAddress(pageUrl))
      const address = nothingSelected(field) ? (currentAddress ?? pageAddress) : wholePage ? pageAddress : null
      if (address === null) return
      copyRowAddress(address)
    } else if (e.key === 'Enter' && commandHeld(e, platform) && !little && candidates[selected]) {
      // ⌘↩ (Ctrl+Enter away from macOS): the page of the line in a new tab, whatever Enter does on it.
      openInNewTab(candidates[selected]!)
    } else if (e.key === 'Enter') {
      // Enter on raw text must always navigate, even before the candidate list has caught up. Inside `>` or `@` there is no raw text to send (`@abc` is not an address); a genre of bookmarks or history that finds nothing searches as typed.
      if (candidates[selected]) run(candidates[selected])
      else if (query.trim() && (barScope === null || ((barScope === 'bookmarks' || barScope === 'history') && lookFor.trim()))) go(query)
    } else if (e.key === 'Home' || e.key === 'End') {
      // The first or the last result, once the caret is at that end of the text; before that the key moves the caret, as in any field.
      const to = resultAtEdge(e.key, e, e.currentTarget as HTMLInputElement, candidates.length)
      if (to === null) return
      setSelected(to)
      setPicked(true)
    } else return
    e.preventDefault()
  }

  const current = candidates[selected]
  // The column of the preview is drawn only for a calculation or a page (`hasPreview`); the mini window fills its own window and has none.
  const barLook = barLayout(candidates.length, !!little, hasPreview(current))
  // The width, the height of the list and the preview column, which the style sheet reads; the size chosen in the settings zooms the text and the rows.
  // « Auto » is 46 % of the page area, and the column is drawn only when the card is 900 px or more (SPEC § 19.8): the width does not depend on the column, so the card does not jump.
  const box = barBoxFor(snapshot.state.settings.commandBarSize, snapshot.state.settings.commandBarShape, snapshot.state.settings.commandBarWidthPercent, windowWidth - (page?.left ?? 0) - (page?.right ?? 0))
  const layout = { ...barLook, preview: barLook.preview && box.preview }
  const plainPreview = !little && layout.preview && current ? candidatePreview(current, { state: snapshot.state, runtime: snapshot.runtime, history, now: Date.now(), mode, picked, platform }) : null
  const preview = plainPreview && current && canPrivate ? privatePreview(plainPreview, current, snapshot.state, privateOn, platform) : plainPreview
  const currentAddress = current ? rowAddress(current, snapshot.state) : null
  // An open tab of another space: its row offers the copy of ⌘↩ as a button, so that going to it (which changes space) is not the only thing seen.
  const elsewhere = (c: Candidate | undefined): boolean =>
    !little && c?.kind === 'tab' && opensAsAddress(c.url) && snapshot.state.tabs.find((x) => x.id === c.tabId)?.spaceId !== snapshot.state.activeSpaceId
  // Whether ↩ on the highlighted line makes a private tab: its hint, its key cap and the foot say so.
  const privateRow = (c: Candidate | undefined): boolean => privateOn && !!c && opensPrivately(c, snapshot.state)
  // A calculation says what ↵ does with its answer (« ↵ copier 87 »): the key is in the words, so no key cap follows.
  const copies = (c: Candidate): boolean => c.kind === 'calc' || c.kind === 'convert'
  const hintOf = (c: Candidate): string => (privateRow(c) ? t('cmd.ouvrir-en-prive') : c.kind === 'calc' || c.kind === 'convert' ? t('cmd.copier-valeur', { value: c.copy }) : candidateHint(c))
  // The filters of the row, in the order of `BAR_FILTERS` (« Tout », then the genres); the genre the bar is narrowed to is the one pressed.
  const FILTER_LABEL: Record<BarScope, string> = { tabs: t('cmd.filtre-onglets'), bookmarks: t('cmd.filtre-signets'), history: t('cmd.filtre-historique'), commands: t('cmd.filtre-commandes') }
  const openTabs = snapshot.state.settings.suggestTabs ? snapshot.state.tabs.length : 0
  const filters = BAR_FILTERS.map((id) => ({ id, label: id === null ? t('cmd.filtre-tout') : FILTER_LABEL[id], count: id === 'tabs' ? openTabs : 0 }))
  // An address typed in full opens a new tab with Enter; the tab already on it is the next line.
  const addressWithTab = candidates[0]?.kind === 'open' && candidates[0].search !== true && candidates.some((c) => c.kind === 'tab')
  // A page or an address shows its two actions on its own line, when they differ: over the page on screen, ↵ goes there and ⌘↵ opens a new tab.
  const rowActions = (c: Candidate | undefined): boolean => !little && mode === 'current' && !privateOn && (c?.kind === 'history' || (c?.kind === 'open' && c.search !== true))
  // The three reminders of the foot (design handoff § 7), for the highlighted line.
  const reminders = footReminders({ split: mode === 'split', privateLine: privateRow(current) || (privateOn && !current), addressWithTab, elsewhere: elsewhere(current), onTab: current?.kind === 'tab' && opensAsAddress(current.url), newTab: current?.kind !== 'tab', rowActions: rowActions(current) })
  const REMINDER: Record<FootReminder, { keys: string; text: string }> = {
    open: { keys: '↵', text: t('cmd.pied-ouvrir') },
    'open-right': { keys: '↵', text: t('cmd.pied-ouvrir-a-droite') },
    'open-here': { keys: commandPress('↵', platform), text: t('cmd.pied-ouvrir-ici') },
    'open-copy': { keys: commandPress('↵', platform), text: t('cmd.pied-copie-ici') },
    'open-private': { keys: '↵', text: t('cmd.pied-ouvrir-en-prive') },
    'join-tab': { keys: '↓ ↵', text: t('cmd.pied-rejoindre-l-onglet-deja-ouvert') },
    'new-tab': { keys: addressWithTab ? '↵' : commandPress('↵', platform), text: t('cmd.pied-nouvel-onglet') },
    'next-filter': { keys: '⇥', text: t('cmd.pied-filtre-suivant') },
    'copy-address': { keys: commandPress('C', platform), text: t('cmd.pied-adresse-a-copier') },
    close: { keys: t('cmd.echap'), text: t('cmd.pied-fermer') }
  }

  return (
    <div
      className={`palette lu ${layout.width === BAR_WIDTH.field ? 'cb-field' : ''} ${layout.preview ? 'cb-wide' : ''} ${mode === 'split' ? 'cb-split' : ''} ${little ? 'cb-little' : ''} ${!little && box.scale !== 1 ? 'cb-scaled' : ''} ${privateOn ? 'cb-priv' : ''}`}
      role="dialog"
      aria-label={t('cmd.barre-de-commandes')}
      // The card is opaque on the surface of the tokens (design handoff § 7), read in the scheme of the window. A mini window has the colours of its own window.
      style={little ? undefined : ({ colorScheme: scheme, '--cb-width': `${box.width}px`, '--cb-list': `${box.list}px`, '--cb-preview': `${box.previewWidth}px`, '--cb-scale': box.scale, '--cb-page-l': `${page?.left ?? 0}px`, '--cb-page-r': `${page?.right ?? 0}px` } as React.CSSProperties)}
    >
      {/* The mini window says where the page it opens will go: "Mini-fenêtre · 💼 Travail" (the space the main window is on, which ⌘O opens it in). */}
      {little && targetSpace && (
        <div className="palette-title" aria-hidden="true">
          {t('littlearc.titre-avec-espace', { space: `${targetSpace.emoji} ${targetSpace.name}`.trim() })}
        </div>
      )}
      {/* A bar opened for a split view says where the page will open, as the mini window's title does. */}
      {mode === 'split' && !little && (
        <div className="cb-strip">
          <span>{t('cmd.vue-scindee-volet-de-droite')}</span>
          <button type="button" className="cb-strip-close" aria-label={t('cmd.annuler-echap')} title={t('cmd.annuler-echap')} onMouseDown={(e) => e.preventDefault()} onClick={dismiss}>
            <SizedIcon name="close" size={10} />
          </button>
        </div>
      )}
      {privateOn && <PrivateModeStrip onLeave={() => setPrivateMode(false)} />}
      {/* Always in the card, so that what is written in it is announced. */}
      {canPrivate && (
        <span className="cb-count cb-private-said" role="status">
          {privateSaid === 'on' ? t('cmd.prive-active') : privateSaid === 'off' ? t('cmd.prive-desactive') : privateSaid === 'refused' ? t('cmd.prive-ligne-impossible') : ''}
        </span>
      )}
      <div className="palette-head">
        <span className="palette-search">{completion ? ICONS.open : ICONS.suggestion}</span>
        {scope && (
          <span className="scope-pill" title={t('cmd.retour-arriere-pour-retirer-la-recherche')}>
            {scope.name}
            <button aria-label={t('cmd.retirer-la-recherche-dans-ce-site')} title={t('cmd.retirer-la-recherche-dans-ce-site')} onClick={() => setScope(null)}>
              <Icon name="close" />
            </button>
          </span>
        )}
        <input
          ref={input}
          className={tail ? 'palette-input completing' : 'palette-input'}
          value={query + tail}
          placeholder={scope ? t('cmd.search-on', { name: scope.name }) : privateOn ? t('cmd.prive-invite') : mode === 'split' && !little ? t('cmd.quelle-page-a-droite') : placeholder()}
          // A combobox: the arrows move through the results, and the one chosen is what a screen reader reads (the focus stays in the field).
          role="combobox"
          aria-label={scope ? t('cmd.search-on', { name: scope.name }) : privateOn ? t('cmd.prive-champ') : t('cmd.adresse-ou-recherche')}
          aria-autocomplete="list"
          aria-expanded={candidates.length > 0}
          aria-controls="cb-results"
          aria-activedescendant={candidates[selected] ? `cb-option-${selected}` : undefined}
          spellCheck={false}
          autoFocus
          onChange={(e) => {
            setTyping(!(e.nativeEvent as InputEvent).inputType?.startsWith('delete'))
            const keyword = !scope && /^\S+ $/.test(e.target.value) ? e.target.value.trim() : null
            setPicked(false)
            if (privateSaid === 'refused') setPrivateSaid(null)
            if (splitRefused) setSplitRefused(false)
            if (keyword && enterScope(keyword)) return
            setQuery(e.target.value)
            setSelected(0)
          }}
          onKeyDown={onKeyDown}
        />
        {little && targetSpace && (
          <span className="cb-space-pill" aria-hidden="true">{`${targetSpace.emoji} ${targetSpace.name}`.trim()}</span>
        )}
        {little ? (
          <button className="palette-close" title={t('cmd.fermer-la-fenetre-echap')} aria-label={t('cmd.fermer-la-fenetre-echap')} onClick={dismiss}>
            <SizedIcon name="close" size={10} />
          </button>
        ) : (
          <BarClipboardButtons notice={clip} onPasteAndGo={pasteAndGo} />
        )}
      </div>
      {!little && (
        <div className={overPrivateTab || privateOn ? 'cb-chips has-private' : 'cb-chips'}>
          {/* The filters, as plain text buttons: « Tout », then the genres. `>`, `@`, `*` and `^` (or the words `@bookmarks`, `@history`) may also be typed first, `#` is the tag of a bookmark, and ⇥ goes to the next one. */}
          <div className="cb-genres" role="group" aria-label={t('cmd.filtrer-par-type')}>
            {filters.map(({ id, label, count }) => (
              <button key={id ?? 'all'} type="button" aria-pressed={barScope === id} onMouseDown={(e) => e.preventDefault()} onClick={() => chooseFilter(id)}>
                {label}
                {count > 0 && <span className="cb-n">{` · ${count}`}</span>}
              </button>
            ))}
          </div>
          {(overPrivateTab || privateOn) && <PrivateModeButton on={privateOn} onToggle={() => setPrivateMode(!privateOn)} keys={privatePress(platform)} tab={overPrivateTab} />}
          {/* What the bar says of what it just did: shown for a problem, said for the rest. */}
          <BarNotice notice={clip} />
        </div>
      )}
      {/* The bar of a mini window asks the search engine for suggestions too (above), so it says so as well, once, at the head of what it lists. Not where nothing is asked. */}
      {suggestionsNote && (
        <Banner
          gravity="info"
          className="palette-note"
          actions={
            <>
              <button type="button" onClick={() => api().openOverlay({ panel: 'settings', pane: 'profiles' })}>
                {t('cmd.reglages')}
              </button>
              <button type="button" className="quiet" onClick={markNoteSeen}>
                {t('cmd.compris')}
              </button>
            </>
          }
        >
          {t('cmd.nous-interrogeons-votre-moteur-de-recherche')}
        </Banner>
      )}
      <div className="cb-body">
        {/* The mini window has no row of filters, whose live region says the notices of the bar: it says them here. Not on screen. */}
        {little && (
          <span className="cb-count" role="status">
            {barNoticeText(clip)}
          </span>
        )}
        {/* How many lines the list has, said when it changes: the list is drawn without a word to a screen reader, whose focus stays in the field. Not on screen. */}
        <span className="cb-count" role="status">
          {!little && !scope && barScope === null && nothingOfYours(lookFor, candidates) ? `${tp('cmd.count-resultats', candidates.length)} ${t('cmd.rien-chez-vous')}` : tp('cmd.count-resultats', candidates.length)}
        </span>
        {(candidates.length > 0 || noSuggestionYet) && (
          <ul className="results" ref={list} id="cb-results" role="listbox" aria-label={t('cmd.resultats')}>
            {/* No hover effect: the highlight follows the arrows and the click, never the pointer. */}
            {candidates.map((c, i) => {
              const group = groups[i]
              // The mini window names the space once, in its title; the main bar writes it on a tab of another space only, by its name (`rowSpaceName`).
              const where = little ? null : rowSpaceName(c, snapshot.state)
              return (
                <Fragment key={c.id}>
                  {/* "Onglets ouverts" / "Suggestions" in the mini window's bar, the genres ("Onglets ouverts", "Signets", "Historique"…) in the main one: the title before the first row of each. */}
                  {group && (
                    <li className="group-title" role="presentation" aria-hidden="true">
                      {little ? (group === 'tabs' ? (targetSpace ? t('littlearc.onglets-ouverts-espace', { space: targetSpace.name }) : t('littlearc.onglets-ouverts')) : group === 'history' ? t('cmd.groupe-historique') : t('littlearc.suggestions')) : groupTitle(group as Parameters<typeof groupTitle>[0], lookFor)}
                      {group === 'pagetext' && <span className="ts-n">{t('page-text.sur-ce-mac')}</span>}
                    </li>
                  )}
                  <li
                    id={`cb-option-${i}`}
                    role="option"
                    aria-selected={i === selected}
                    className={i === selected ? 'selected' : ''}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      run(c)
                    }}
                  >
                    <span className="kind">{lead(c)}</span>
                    {c.kind === 'history' && c.found ? (
                      <span className="pt-block">
                        <span className="pt-title">{c.label}</span>
                        <span className="pt-snippet"><Marked text={c.found.snippet} marks={c.found.marks} /></span>
                        <PageTextMeta match={c.found} spaces={snapshot.state.spaces} />
                      </span>
                    ) : (
                      <span className="label">{c.label}</span>
                    )}
                    {c.detail && <span className="detail">{c.detail}</span>}
                    {/* The shortcut of a command, in keys at the right of its line (SPEC § 19.8), never in the text. */}
                    {/* On the highlighted line ↵ takes their place (mockup N10). */}
                    {c.kind === 'action' && c.keys && (little || i !== selected) && (
                      <span className="row-keys" aria-hidden="true">
                        {keyParts(c.keys).map((key, k) => (
                          <kbd key={k}>{key}</kbd>
                        ))}
                      </span>
                    )}
                    {/* The space of a tab that is not in the one on screen: its name in the tertiary text, no emoji (design handoff § 7). */}
                    {where && <span className="where">{where}</span>}
                    {/* The mini window keeps the word of what Enter does on every tab row; the main bar says it on the highlighted row only (the hint and the key below). */}
                    {c.kind === 'tab' && little && (
                      <span className="chip">
                        {candidateHint(c)}
                        {i === selected && !elsewhere(c) && (
                          <span className="keycap" aria-hidden="true">
                            {KEY_RETURN}
                          </span>
                        )}
                      </span>
                    )}
                    {i === selected && !(little && c.kind === 'tab') && hintOf(c) && <span className="hint">{hintOf(c)}</span>}
                    {i === selected && rowActions(c) && (
                      <span className="cb-row-actions" aria-hidden="true">
                        {t('cmd.pied-ouvrir-action')} <kbd>↵</kbd> {t('cmd.action-nouvel-onglet')} <kbd>{commandPress('↵', platform)}</kbd>
                      </span>
                    )}
                    {c.kind === 'action' && c.action === 'open-private-window' && i !== selected && (
                      <span className="row-keys" aria-hidden="true">
                        <kbd>{formatAcceleratorFor('Alt+Return', platform)}</kbd>
                      </span>
                    )}
                    {elsewhere(c) && (
                      // The row goes to the tab on mouse down: the button keeps the press for itself. One stop of Tab, on the highlighted row.
                      <button
                        type="button"
                        className="cb-open-here"
                        tabIndex={i === selected ? 0 : -1}
                        title={i === selected ? `${t('cmd.ouvrir-ici')} (${commandPress('↵', platform)})` : undefined}
                        aria-keyshortcuts={i === selected ? ariaKeyShortcut('Enter', platform) : undefined}
                        onMouseDown={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                        }}
                        onClick={() => openInNewTab(c)}
                      >
                        {t('cmd.ouvrir-ici')}
                      </button>
                    )}
                    {/* The row with the button has no room for the key drawn after it: the title keeps it, and the foot says the keys. */}
                    {i === selected && !elsewhere(c) && !rowActions(c) && !copies(c) && (
                      <span className="keycap" aria-hidden="true">
                        {little && goesSomewhere(c) && !privateRow(c) ? KEY_ARROW : KEY_RETURN}
                      </span>
                    )}
                  </li>
                </Fragment>
              )
            })}
  {!little && !scope && barScope === null && nothingOfYours(lookFor, candidates) && (
              <>
                <li className="group-title" role="presentation" aria-hidden="true">
                  {t('cmd.dans-lucium')}
                </li>
                <li className="cb-nothing" role="presentation">
                  <SizedIcon name="info" size={12} />
                  {t('cmd.rien-chez-vous')}
                </li>
              </>
            )}
  {noSuggestionYet && (
              <>
                <li className="group-title" role="presentation" aria-hidden="true">
                  {t('littlearc.suggestions')}
                </li>
                <li className="cb-little-empty" role="presentation">
                  {t('littlearc.tapez-pour-voir-des-suggestions')}
                </li>
              </>
            )}
          </ul>
        )}
        {preview && current && (
          <aside className="cb-preview" aria-label={t('cmd.apercu-de-la-ligne-selectionnee')}>
            <CommandPreview key={current.id} preview={preview} onRun={(what) => (what === 'open-copy' ? openInNewTab(current) : currentAddress !== null && copyRowAddress(currentAddress))} lead={preview.faviconUrl ? <ResultFavicon src={preview.faviconUrl} fallback={lead(current)} /> : lead(current)} />
          </aside>
        )}
      </div>
      {/* The same sentence as the live region above, for the eyes only. */}
      {privateSaid === 'refused' && (
        <div className="cb-refused" aria-hidden="true">
          {t('cmd.prive-ligne-impossible')}
        </div>
      )}
      {splitRefused && (
        <div className="cb-refused" role="status">
          {t('cmd.scission-impossible')}
        </div>
      )}
      {/* A page was just forgotten with ⇧⌫: said (to a screen reader too), with the way back for ACTION_NOTICE_MS (held while the pointer is on it). The button takes no focus from the field. */}
      {forgotten && (
        <div className="ts-undo cb-undo" role="status" aria-live="polite" key={forgotten.url} style={{ '--notice-ms': `${ACTION_NOTICE_MS}ms` } as CSSProperties} {...undoNotice.props}>
          <b>{t('cmd.page-oubliee')}</b>
          <span className="ts-undo-spacer" />
          <kbd aria-hidden="true">{commandPress('Z', platform)}</kbd>
          <button type="button" aria-keyshortcuts={ariaKeyShortcut('Z', platform)} onMouseDown={(e) => e.preventDefault()} onClick={undoForget}>
            {t('cmd.annuler')}
          </button>
        </div>
      )}
      {little && (
        <div className="cb-foot">
          <span>
            <kbd>↵</kbd> {t('cmd.pied-ouvrir-ici')}
          </span>
          <span>
            <kbd>{commandPress('↵', platform)}</kbd> {t('cmd.pied-ouvrir-dans-la-fenetre')}
          </span>
          <span>
            <kbd>{t('cmd.echap')}</kbd> {t('cmd.pied-fermer')}
          </span>
        </div>
      )}
      {!little && (
        <div className="cb-foot">
          {/* Three reminders at most, for the highlighted line (`footReminders`): « ↵ ouvrir · ⌘↵ nouvel onglet · ⇥ filtre suivant ». The other keys work all the same and are on the sheet of the shortcuts. */}
          {reminders.map((id) => (
            <span key={id}>
              <kbd>{REMINDER[id].keys}</kbd>
              {` ${REMINDER[id].text}`}
            </span>
          ))}
          <span className="cb-foot-spacer" />
          <button type="button" className="cb-foot-link" onMouseDown={(e) => e.preventDefault()} onClick={() => { api().closeOverlay(); api().openOverlay({ panel: 'settings', pane: 'keyboard', anchor: 'shortcuts' }) }}>
            {t('cmd.tous-les-raccourcis')}
          </button>
        </div>
      )}
    </div>
  )
}
