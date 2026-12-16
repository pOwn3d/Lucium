// Refusing a cookie banner: the consent platforms Lucium knows, and what it does to their banner in a page. The rules are Lucium's own and
// ship with the application: no filter list, downloaded or pasted, can add one or name a button to click.
//
// Two guards stand before a click: the button is one of the refusal buttons of a known platform, AND its words say a refusal. Anything
// else is left alone and the banner stays hidden by the blocker's style sheet. A platform that already holds an answer is never touched.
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
}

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
  { id: 'didomi', banner: ['#didomi-popup', '#didomi-notice'], refuse: ['#didomi-notice-disagree-button', '.didomi-continue-without-agreeing'], records: [{ cookie: 'didomi_token' }, { storage: 'didomi_token' }] },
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
  { id: 'termly', banner: ['#termly-code-snippet-support'], refuse: ['[data-tid="banner-decline"]'], records: [] },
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
  'cookie-script.com', 'termly.io', 'consentmanager.net', 'axept.io'
]

// ---------- the words of a button ----------

/** Longer than this is a paragraph, not the label of a button. */
const LABEL_MAX = 80

// Written without accents: the label is stripped of them before it is read.
const REFUSAL: readonly RegExp[] = [
  /\b(reject|refuse|decline|deny|disagree)\b/,
  /\b(do not|don't) (accept|agree|consent|allow)\b/,
  /\bcontinue without (accepting|agreeing|consent)/,
  /\b(only|just) (the )?(strictly )?(necessary|essential|required)\b/,
  /\b(necessary|essential|required)( cookies)? only\b/,
  /\b(refuser|refuse|rejeter)\b|continuer sans accepter|je n'accepte pas|^non,? merci$/,
  /(uniquement|seulement).*(necessaires|essentiels)|(necessaires|essentiels) (uniquement|seulement)/,
  /\b(rechazar|rechazo|denegar)\b|continuar sin aceptar|(solo|unicamente).*(necesarias|esenciales)/,
  /\b(ablehnen|verweigern)\b|nur (notwendige|erforderliche|essenzielle)|weiter ohne (zustimmung|akzeptieren)/,
  /\b(rifiuta|rifiuto)\b|continua senza accettare|solo.*necessari/,
  /\b(weigeren|afwijzen)\b|alleen noodzakelijke/,
  /\b(rejeitar|recusar)\b|\bodrzuc/
]

// A label that also offers to accept everything, or that opens a choice instead of making it.
const DOUBT: readonly RegExp[] = [
  /(accept|allow|agree to) all|tout accepter|accepter tout|aceptar tod|alle (akzeptieren|zulassen)|accetta tutt|alles accepteren|aceitar tud/,
  /settings|preferences|manage|options|choices|learn more|customi[sz]e|parametr|gerer|personnalis|reglages|choix|en savoir|configur|ajustes|einstellungen|impostazioni|instellingen/
]

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}+/gu, '').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase()

/** Whether these words are a plain refusal. Anything in doubt is not: the banner is then only hidden. */
export function saysRefusal(label: string): boolean {
  const words = plain(label)
  if (words === '' || words.length > LABEL_MAX || DOUBT.some((pattern) => pattern.test(words))) return false
  return REFUSAL.some((pattern) => pattern.test(words))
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

function answered(rule: CmpRule, page: BannerPage): boolean {
  const cookies = cookiePairs(page.cookies())
  return rule.records.some((record) => {
    if (record.storage !== undefined) {
      const value = page.stored(record.storage)
      return value !== null && value.includes(record.includes ?? '')
    }
    return cookies.some(([name, value]) => name.startsWith(record.cookie!) && value.includes(record.includes ?? ''))
  })
}

/** Closed by the page itself (not by the blocker's style sheet, which writes nothing on the element). */
function closedByPage(element: Element): boolean {
  for (let node: Element | null = element; node; node = node.parentElement) {
    const style = (node as HTMLElement).style
    if (node.hasAttribute('hidden') || style?.display === 'none' || style?.visibility === 'hidden') return true
  }
  return false
}

const rootOf = (rule: CmpRule, document: Document): Document | ShadowRoot | null => (rule.shadowHost ? (document.querySelector(rule.shadowHost)?.shadowRoot ?? null) : document)

function open(rule: CmpRule, document: Document): boolean {
  const root = rootOf(rule, document)
  return !!root && rule.banner.some((selector) => [...root.querySelectorAll(selector)].some((element) => element.isConnected && !closedByPage(element)))
}

/** A link that leads somewhere else is not a button of a banner. */
function leadsAway(element: Element): boolean {
  if (element.tagName !== 'A') return false
  const href = (element.getAttribute('href') ?? '').trim()
  return href !== '' && !href.startsWith('#') && !href.toLowerCase().startsWith('javascript:')
}

function refusalButton(rule: CmpRule, document: Document): HTMLElement | null {
  const root = rootOf(rule, document)
  if (!root) return null
  for (const selector of rule.refuse) {
    for (const element of root.querySelectorAll<HTMLElement>(selector)) {
      const label = element.textContent?.trim() || element.getAttribute('aria-label') || element.getAttribute('value') || ''
      if (!closedByPage(element) && !leadsAway(element) && !element.hasAttribute('disabled') && saysRefusal(label)) return element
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
