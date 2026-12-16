// Refusing a cookie banner: the consent platforms Lucium knows, and what it does to their banner in a page. The rules are Lucium's own and
// ship with the application: no filter list, downloaded or pasted, can add one or name a button to click.
//
// Guards before a click, all of them: the button is one of the refusal buttons of a known platform, INSIDE that platform's banner; its
// words are exactly one of the refusals listed here; clicking it neither follows a link nor sends a form; the site's own style sheets do not
// hide it. Anything in doubt is left alone and the banner stays hidden by the blocker's style sheet. A platform that already holds an answer
// is never touched. A platform that keeps no trace of the answer is not listed: a refusal could overwrite what the user chose by hand.
//
// Imports nothing: it is bundled into the page guard, which runs in every page.

/** What became of the banner of a page: refused for the user, only hidden, or left as the site already held an answer. */
export type BannerState = 'refused' | 'hidden' | 'answered'

export const BANNER_STATES: readonly BannerState[] = ['refused', 'hidden', 'answered']

export const isBannerState = (value: unknown): value is BannerState => (BANNER_STATES as readonly unknown[]).includes(value)

/** What the page guard does with the banner: refuse it, only say it is there, or forget the answer so the site asks again. */
export type BannerTask = 'refuse' | 'hide' | 'forget'

export const isBannerTask = (value: unknown): value is BannerTask => value === 'refuse' || value === 'hide' || value === 'forget'

/** Where a platform records the answer it was given. `includes` narrows a record that also exists before the answer. */
interface AnswerRecord {
  cookie?: string
  storage?: string
  includes?: string
  /** The record is written in base64: `includes` is read in what it encodes. */
  base64?: boolean
}

// Didomi writes its token on the first visit, with the identity of the visitor only: the choices enter it with the answer.
const didomiToken: readonly AnswerRecord[] = ['"purposes', '"vendors'].flatMap((includes) => [
  { cookie: 'didomi_token', includes, base64: true },
  { storage: 'didomi_token', includes, base64: true }
])

interface CmpRule {
  id: string
  /** The element whose presence says the banner is there. */
  banner: readonly string[]
  /** Its refusal buttons, on the first screen only: Lucium never walks into a settings panel. */
  refuse: readonly string[]
  records: readonly AnswerRecord[]
  /** The element whose open shadow root holds both. */
  shadowHost?: string
}

export const CMP_RULES: readonly CmpRule[] = [
  { id: 'onetrust', banner: ['#onetrust-banner-sdk'], refuse: ['#onetrust-reject-all-handler', '#onetrust-banner-sdk .onetrust-close-btn-handler'], records: [{ cookie: 'OptanonAlertBoxClosed' }] },
  { id: 'cookiebot', banner: ['#CybotCookiebotDialog'], refuse: ['#CybotCookiebotDialogBodyButtonDecline', '#CybotCookiebotDialogBodyLevelButtonLevelOptinDeclineAll'], records: [{ cookie: 'CookieConsent' }] },
  { id: 'didomi', banner: ['#didomi-popup', '#didomi-notice'], refuse: ['#didomi-notice-disagree-button', '.didomi-continue-without-agreeing'], records: [...didomiToken, { cookie: 'euconsent-v2' }] },
  { id: 'usercentrics', banner: ['[data-testid="uc-default-wall"]', '[data-testid="uc-default-banner"]', '[data-testid="uc-container"]'], refuse: ['[data-testid="uc-deny-all-button"]'], records: [{ storage: 'uc_user_interaction', includes: 'true' }], shadowHost: '#usercentrics-root' },
  { id: 'quantcast', banner: ['.qc-cmp2-container'], refuse: ['.qc-cmp2-summary-buttons button[mode="secondary"]'], records: [{ cookie: 'euconsent-v2' }] },
  { id: 'funding-choices', banner: ['.fc-consent-root'], refuse: ['.fc-consent-root .fc-cta-do-not-consent'], records: [{ cookie: 'FCCDCF' }] },
  { id: 'osano', banner: ['.osano-cm-dialog'], refuse: ['.osano-cm-denyAll', '.osano-cm-deny'], records: [{ storage: 'osano_consentmanager' }] },
  { id: 'cookieyes', banner: ['.cky-consent-container'], refuse: ['.cky-consent-container .cky-btn-reject'], records: [{ cookie: 'cookieyes-consent', includes: 'action:yes' }] },
  { id: 'complianz', banner: ['.cmplz-cookiebanner'], refuse: ['.cmplz-cookiebanner .cmplz-deny'], records: [{ cookie: 'cmplz_banner-status', includes: 'dismissed' }] },
  { id: 'cookieconsent', banner: ['.cc-window'], refuse: ['.cc-window .cc-deny'], records: [{ cookie: 'cookieconsent_status' }] },
  { id: 'tarteaucitron', banner: ['#tarteaucitronAlertBig'], refuse: ['#tarteaucitronAllDenied2'], records: [{ cookie: 'tarteaucitron', includes: '=true' }, { cookie: 'tarteaucitron', includes: '=false' }] },
  { id: 'klaro', banner: ['.klaro .cookie-notice', '.klaro .cookie-modal'], refuse: ['.klaro .cn-decline'], records: [{ cookie: 'klaro' }, { storage: 'klaro' }] },
  { id: 'iubenda', banner: ['#iubenda-cs-banner'], refuse: ['.iubenda-cs-reject-btn'], records: [{ cookie: '_iub_cs-' }] },
  { id: 'trustarc', banner: ['#truste-consent-track'], refuse: ['#truste-consent-required'], records: [{ cookie: 'notice_preferences' }] },
  { id: 'cookiefirst', banner: ['.cookiefirst-root'], refuse: ['[data-cookiefirst-action="reject"]'], records: [{ storage: 'cookiefirst-consent' }] },
  { id: 'cookie-script', banner: ['#cookiescript_injected'], refuse: ['#cookiescript_reject'], records: [{ cookie: 'CookieScriptConsent', includes: 'action' }] },
  { id: 'consentmanager', banner: ['#cmpbox'], refuse: ['#cmpbox .cmpboxbtnno', '#cmpwelcomebtnno a'], records: [{ cookie: '__cmpconsent' }] },
  { id: 'cookie-law-info', banner: ['#cookie-law-info-bar'], refuse: ['#cookie_action_close_header_reject', '#wt-cli-reject-btn'], records: [{ cookie: 'viewed_cookie_policy' }] },
  { id: 'axeptio', banner: ['#axeptio_overlay'], refuse: ['#axeptio_btn_dismiss'], records: [{ cookie: 'axeptio_authorized_vendors' }] }
]

/**
 * The hosts that serve the banners above. In « Refuser pour moi » the banner lists no longer cancel their requests: a banner that never
 * loads records no refusal. The ad and tracker lists still apply to them.
 */
export const REFUSABLE_CMP_HOSTS: readonly string[] = [
  'cookielaw.org', 'onetrust.com', 'cookiebot.com', 'cookiebot.eu', 'didomi.io', 'privacy-center.org', 'usercentrics.eu', 'consensu.org',
  'quantcast.com', 'fundingchoicesmessages.google.com', 'osano.com', 'cdn-cookieyes.com', 'iubenda.com', 'trustarc.com', 'cookiefirst.com',
  'cookie-script.com', 'consentmanager.net', 'axept.io'
]

// ---------- the words of a button ----------

/**
 * The only labels Lucium clicks, written without accents. The whole label must be one of them: a list of what is safe, not a guess about what
 * the words mean, so that « Refuser et s’abonner » or any wording nobody has read here leaves the banner hidden.
 */
const REFUSALS: ReadonlySet<string> = new Set([
  // English
  'reject', 'reject all', 'reject cookies', 'reject all cookies', 'refuse', 'refuse all', 'refuse cookies', 'refuse all cookies', 'decline', 'decline all',
  'decline cookies', 'decline all cookies', 'deny', 'deny all', 'deny cookies', 'disagree', 'i disagree', 'do not accept', "don't accept",
  'continue without accepting', 'continue without agreeing', 'only necessary', 'necessary only', 'only necessary cookies', 'necessary cookies only',
  'use necessary cookies only', 'only essential cookies', 'essential cookies only', 'essential only', 'strictly necessary only',
  'reject non-essential', 'reject non-essential cookies', 'reject optional cookies', 'reject additional cookies',
  // French
  'refuser', 'tout refuser', 'refuser tout', 'refuser les cookies', 'refuser tous les cookies', 'refuser et fermer', 'tout refuser et fermer', 'je refuse',
  'continuer sans accepter', "je n'accepte pas", 'non merci', 'non, merci', 'rejeter', 'tout rejeter', 'uniquement les cookies necessaires',
  'cookies necessaires uniquement', 'necessaires uniquement', 'uniquement les cookies essentiels', 'cookies essentiels uniquement',
  // Spanish
  'rechazar', 'rechazar todo', 'rechazar todas', 'rechazar cookies', 'rechazar todas las cookies', 'rechazar y cerrar', 'denegar',
  'continuar sin aceptar', 'solo cookies necesarias', 'solo necesarias', 'solo las necesarias',
  // German
  'ablehnen', 'alle ablehnen', 'alles ablehnen', 'verweigern', 'nur notwendige', 'nur notwendige cookies', 'nur erforderliche',
  'nur erforderliche cookies', 'nur essenzielle cookies', 'weiter ohne zustimmung', 'ohne zustimmung fortfahren', 'weiter ohne akzeptieren',
  // Italian
  'rifiuta', 'rifiuta tutto', 'rifiuta tutti', 'rifiuto', 'continua senza accettare', 'solo cookie necessari', 'solo necessari',
  // Dutch
  'weigeren', 'alles weigeren', 'alle weigeren', 'afwijzen', 'alles afwijzen', 'alleen noodzakelijke cookies',
  // Portuguese
  'rejeitar', 'rejeitar tudo', 'rejeitar todos', 'recusar', 'recusar tudo', 'recusar todos',
  // Polish
  'odrzuc', 'odrzuc wszystkie', 'odrzuc wszystko'
])

// Lower case, no accents, one space; the arrows, crosses and full stops a button adds around its words are not part of them.
const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^[\s→>›»✕×.!]+|[\s→>›»✕×.!]+$/g, '')
    .toLowerCase()

/** Whether these words are one of the listed refusals. Anything else is not: the banner is then only hidden. */
export function saysRefusal(label: string): boolean {
  return REFUSALS.has(plain(label))
}

/** Every label the button carries says a refusal: what is written on it, and what it is called for a screen reader. */
function labelledRefusal(element: Element): boolean {
  const written = element.tagName === 'INPUT' ? element.getAttribute('value') : element.textContent
  const named = element.getAttribute('aria-label')
  return saysRefusal(written ?? '') && (!named?.trim() || saysRefusal(named))
}

// ---------- the page ----------

/** What the refusal needs of a page. */
export interface BannerPage {
  document: Document
  /** The cookies readable by the document, `name=value; …`. */
  cookies(): string
  stored(key: string): string | null
  /** Removes a cookie (every name starting with it) or a storage entry. */
  forgetCookie(name: string): void
  forgetStored(key: string): void
  later(run: () => void, ms: number): void
}

const cookiePairs = (cookies: string): Array<[string, string]> =>
  cookies.split(';').map((pair) => {
    const at = pair.indexOf('=')
    const name = (at < 0 ? pair : pair.slice(0, at)).trim()
    let value = at < 0 ? '' : pair.slice(at + 1).trim()
    try {
      value = decodeURIComponent(value)
    } catch {
      // A value that is not URL-encoded is read as it is.
    }
    return [name, value]
  })

function holds(record: AnswerRecord, value: string): boolean {
  let text = value
  if (record.base64) {
    try {
      text = atob(value)
    } catch (error) {
      // A record Lucium cannot read may hold the user's answer: it counts as one.
      console.debug('[lucium] the record of a cookie answer cannot be read:', record.cookie ?? record.storage, error instanceof Error ? error.message : String(error))
      return true
    }
  }
  return text.includes(record.includes ?? '')
}

function answered(rule: CmpRule, page: BannerPage): boolean {
  const cookies = cookiePairs(page.cookies())
  return rule.records.some((record) => {
    if (record.storage !== undefined) {
      const value = page.stored(record.storage)
      return value !== null && holds(record, value)
    }
    return cookies.some(([name, value]) => name.startsWith(record.cookie!) && holds(record, value))
  })
}

/** The parent, out of a shadow tree through its host: a click travels that way too. */
const above = (node: Element): Element | null => node.parentElement ?? (node.getRootNode?.() as ShadowRoot | undefined)?.host ?? null

/** Closed by the page itself (not by the blocker's style sheet, which writes nothing on the element). */
function closedByPage(element: Element): boolean {
  for (let node: Element | null = element; node; node = above(node)) {
    const style = (node as HTMLElement).style
    if (node.hasAttribute('hidden') || style?.display === 'none' || style?.visibility === 'hidden') return true
  }
  return false
}

/** What a rule styles: a nested one is written from the rule around it, which `&` stands for. */
const nested = (selector: string, outer: string | undefined): string =>
  outer === undefined ? selector : selector.includes('&') ? selector.replaceAll('&', `:is(${outer})`) : `:is(${outer}) ${selector}`

/** Whether a rule of these sheets gives the element `display: none`. The blocker's own sheet is not among them: an injected one is not listed. */
function ruleHides(element: Element, rules: ArrayLike<CSSRule>, view: Window | null, outer?: string): boolean {
  for (const rule of Array.from(rules)) {
    const { selectorText, style, media, styleSheet, cssRules } = rule as CSSStyleRule & CSSMediaRule & CSSImportRule
    if (media && view?.matchMedia && !view.matchMedia(media.mediaText || 'all').matches) continue
    if (styleSheet) {
      if (sheetHides(element, styleSheet, view)) return true
      continue
    }
    // Declarations nested under an at-rule have no selector of their own: they style what the rule around them styles.
    const selector = selectorText === undefined ? outer : nested(selectorText, outer)
    if (selector !== undefined && style?.getPropertyValue('display') === 'none' && !inlineWins(element, style) && matches(element, selector)) return true
    if (cssRules && ruleHides(element, cssRules, view, selector)) return true
  }
  return false
}

/** An inline `display` wins over a plain rule: that is how many platforms show a banner their sheet hides. */
const inlineWins = (element: Element, style: CSSStyleDeclaration): boolean => Boolean((element as HTMLElement).style?.display) && style.getPropertyPriority('display') !== 'important'

function matches(element: Element, selector: string): boolean {
  try {
    return element.matches(selector)
  } catch (error) {
    // A selector this engine cannot match against an element (a pseudo-element) styles no element.
    console.debug('[lucium] a selector of the page cannot be matched:', selector, error instanceof Error ? error.message : String(error))
    return false
  }
}

function sheetHides(element: Element, sheet: CSSStyleSheet, view: Window | null): boolean {
  let rules: CSSRuleList
  try {
    rules = sheet.cssRules
  } catch (error) {
    // A sheet of another origin cannot be read: what it hides is not known here.
    console.debug('[lucium] a style sheet of the page cannot be read:', error instanceof Error ? error.message : String(error))
    return false
  }
  return ruleHides(element, rules, view)
}

/** Not shown by the site's own styles: a click would answer a banner the site never put on screen. */
function hiddenByStyle(element: Element, document: Document): boolean {
  const view = document.defaultView
  for (let node: Element | null = element; node; node = above(node)) {
    // The blocker only sets `display`, so these two still say what the site did.
    const computed = view?.getComputedStyle?.(node)
    if (computed?.visibility === 'hidden' || (computed?.opacity !== undefined && computed.opacity !== '' && Number(computed.opacity) === 0)) return true
    const root = (node.getRootNode?.() ?? document) as Document | ShadowRoot
    const sheets = [...Array.from(root.styleSheets ?? []), ...(root.adoptedStyleSheets ?? [])]
    if (sheets.some((sheet) => !sheet.disabled && sheetHides(node, sheet, view))) return true
  }
  return false
}

const rootOf = (rule: CmpRule, document: Document): Document | ShadowRoot | null => (rule.shadowHost ? (document.querySelector(rule.shadowHost)?.shadowRoot ?? null) : document)

/** The banners of a platform the page has not closed. */
function openBanners(rule: CmpRule, document: Document): Element[] {
  const root = rootOf(rule, document)
  if (!root) return []
  return rule.banner.flatMap((selector) => [...root.querySelectorAll(selector)].filter((element) => element.isConnected && !closedByPage(element)))
}

const open = (rule: CmpRule, document: Document): boolean => openBanners(rule, document).length > 0

/** An `href` that stays on the page. */
const STAYS = /^(#|javascript:\s*(void\s*\(\s*0\s*\))?\s*;?)$/i

/** An empty `href` reloads the page, and « # » is read from the `<base>` of the document, which may be elsewhere. */
const stays = (link: Element, href: string): boolean => STAYS.test(href) && !(href === '#' && link.ownerDocument.querySelector('base[href]'))

/**
 * Whether a click could do more than answer the banner: follow a link (the button or anything around it), send or reset a form, or activate
 * the control of a `<label>`.
 */
function actsElsewhere(element: Element): boolean {
  for (let node: Element | null = element; node; node = above(node)) {
    // The link of an SVG drawing is written in lower case.
    const tag = node.tagName.toUpperCase()
    if (tag === 'LABEL') return true
    if (tag === 'A' || tag === 'AREA') {
      const href = node.getAttribute('href') ?? node.getAttribute('xlink:href')
      if (href !== null && (node !== element || !stays(node, href.trim()))) return true
    }
    if ((tag === 'BUTTON' || tag === 'INPUT') && (node.getAttribute('type') ?? '').toLowerCase() !== 'button' && (node.hasAttribute('form') || node.closest('form'))) return true
  }
  return false
}

function refusalButton(rule: CmpRule, document: Document): HTMLElement | null {
  for (const banner of openBanners(rule, document)) {
    for (const selector of rule.refuse) {
      // Searched in the banner only: the same id or class elsewhere in the page is not the platform's button.
      for (const element of banner.querySelectorAll<HTMLElement>(selector)) {
        if (closedByPage(element) || element.hasAttribute('disabled') || actsElsewhere(element)) continue
        if (labelledRefusal(element) && !hiddenByStyle(element, document)) return element
      }
    }
  }
  return null
}

/** Looks for a banner this often: quickly while the page loads, then now and then, then no more. */
const LOOKS_MS: readonly number[] = [...Array<number>(12).fill(250), ...Array<number>(12).fill(1000)]
/** Looks left to a banner that shows no refusal button yet, and to the platform to take the click. */
const BUTTON_LOOKS = 4
const SETTLE_MS = 800

/** Forgets the recorded answers, so that the platform asks again when its script reads them (the page guard runs before it). */
export function forgetAnswers(page: BannerPage): void {
  for (const rule of CMP_RULES) {
    for (const record of rule.records) {
      if (record.cookie !== undefined) page.forgetCookie(record.cookie)
      else if (record.storage !== undefined) page.forgetStored(record.storage)
    }
  }
}

/** Watches the page for a known banner and deals with it once. `report` is told what happened; nothing is told when no banner shows. */
export function watchBanner(page: BannerPage, task: 'refuse' | 'hide', report: (state: BannerState) => void): void {
  let look = 0
  let seen = 0
  const next = (): void => {
    const wait = LOOKS_MS[look++]
    if (wait !== undefined) page.later(tick, wait)
  }
  const tick = (): void => {
    const rule = CMP_RULES.find((candidate) => open(candidate, page.document))
    if (!rule) return next()
    // The site already holds an answer: whatever is on screen, Lucium does not give another.
    if (answered(rule, page)) return report('answered')
    if (task === 'hide') return report('hidden')
    const button = refusalButton(rule, page.document)
    if (!button) {
      // A platform may draw its buttons after its frame.
      if (++seen < BUTTON_LOOKS) return next()
      return report('hidden')
    }
    button.click()
    page.later(() => report(answered(rule, page) || !open(rule, page.document) ? 'refused' : 'hidden'), SETTLE_MS)
  }
  next()
}
