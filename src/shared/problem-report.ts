// « Signaler un problème… » (Aide): a report in plain text that the user reads before anything leaves the Mac. It is built here, from the numbers and names
// the main process hands over (main/shell/problem-report.ts); nothing is sent by Lucium: the sheet shows it, and « Copier » / « Enregistrer… » put it where the
// user chooses, to attach to a message of their own (the page of the site, the issues of the repository).
//
// What it holds: the version and the variant of Lucium, the engine, the system, the extensions (name and version), the features that are on (their ids in the
// catalogue of features.ts) the lines of the error log, which are redacted again here (a path keeps its file name, an address its host), and those of the journal the earlier launches kept
// (main/error-journal.ts: places in the code, no message). No page, no title,
// no setting other than the on/off of a feature, no secret. The lines of the log are the application's own words: one may name the host of a site (the
// origin a permission was refused for, the host of a feed that failed) and the internal id of a profile or of an extension. The person reads them before sending.
//
// It is bounded (`PROBLEM_REPORT_MAX`): the form of the community page takes one text of 20 000 characters and no file, so the report must fit in it with
// the person's own words. What gives way is said in the report: the extensions past their share are counted, and the oldest lines of the log are left out.

import { formatWhen, platformName, variantName, widevineText, type EngineHost } from './engine-status'
import { FEATURES, isFeatureOn } from './features'
import { t, tp, type Language } from './i18n'
import type { ExtensionInfo, OverlayRequest } from './ipc'
import { redactLogLine } from './log-redaction'
import type { Settings } from './model'

/** What the report is made from: every field is a version, a name of an extension, the on/off of a feature or a line of the log. */
export interface ProblemReportInput {
  now: number
  appVersion: string
  engine: { electron: string; chromium: string }
  variant: EngineHost['variant']
  /** The Widevine module's version when it is installed, else null. */
  widevine: string | null
  platform: string
  /** The version of the system (`process.getSystemVersion()`: "15.1.0"), '' when it cannot be said. */
  systemVersion: string
  arch: string
  /** Every copy of every extension, in every profile. */
  extensions: readonly Pick<ExtensionInfo, 'name' | 'version' | 'enabled'>[]
  settings: Settings
  /** The lines of the error log, oldest first. */
  log: readonly string[]
  /** The lines of the error journal the earlier launches left on the disk, oldest first. */
  kept: readonly string[]
}

/** The extensions listed in the report; the others are counted. */
export const EXTENSION_LINES_MAX = 60
/** A name or a version of an extension is cut here: it is text of the extension's manifest. */
export const EXTENSION_TEXT_MAX = 60
/**
 * The longest report: the form of the community page of the site takes 20 000 characters in its one text field (`maxlength` of the page, and the
 * server refuses more), and no file. What is left under that is for the words of the person who writes.
 */
export const PROBLEM_REPORT_MAX = 16_000
/** The share of the report the lines of the extensions may take: past it they are counted, so that the log keeps most of the room. */
export const EXTENSION_LINES_BUDGET = 1500
/** The share of the report the journal of the earlier launches may take. */
export const KEPT_LINES_BUDGET = 5000
/** A line of the list of features is cut where it reaches this width. */
const LIST_WIDTH = 88

/** One line of a manifest's text: no control character, no line break, no path or address, cut short. */
function plain(text: string): string {
  const line = redactLogLine(String(text).replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim())
  return line.length > EXTENSION_TEXT_MAX ? `${line.slice(0, EXTENSION_TEXT_MAX)}…` : line
}

/** The items of a list on lines of about `LIST_WIDTH` characters, each line indented. */
function wrapped(items: readonly string[]): string[] {
  const lines: string[] = []
  let line = ''
  for (const item of items) {
    const next = line === '' ? item : `${line}, ${item}`
    if (line !== '' && next.length > LIST_WIDTH) {
      lines.push(`  ${line},`)
      line = item
    } else {
      line = next
    }
  }
  if (line !== '') lines.push(`  ${line}`)
  return lines
}

/** The extensions of the report: one line each ("Name 1.2.3", "Name 1.2.3 (désactivée)"), the same copy in several profiles once. */
function extensionLines(extensions: ProblemReportInput['extensions']): string[] {
  if (extensions.length === 0) return [t('problem-report.extensions-aucune')]
  const lines = [...new Set(extensions.map((extension) => `${plain(extension.name)} ${plain(extension.version)}`.trim() + (extension.enabled ? '' : ` ${t('problem-report.desactivee')}`)))]
  const shown: string[] = []
  let used = 0
  for (const line of lines.slice(0, EXTENSION_LINES_MAX)) {
    used += line.length + 3
    if (used > EXTENSION_LINES_BUDGET) break
    shown.push(`  ${line}`)
  }
  return [t('problem-report.extensions-count', { count: lines.length }), ...shown, ...(lines.length > shown.length ? [`  ${t('problem-report.et-count-de-plus', { count: lines.length - shown.length })}`] : [])]
}

/**
 * The lines that fit in `room` characters under `head`, the newest kept (the oldest are the ones left out, and the report says how many): what just
 * happened is what a report is read for.
 */
function newestLines(lines: readonly string[], head: string, room: number): string[] {
  // The line that says how many were left out is counted before it is known to be needed: the report must fit either way.
  let left = room - head.length - tp('problem-report.journal-lignes-anciennes-omises', lines.length).length - 4
  const kept: string[] = []
  for (let i = lines.length - 1; i >= 0 && left > 3; i--) {
    const line = redactLogLine(lines[i]!)
    const whole = line.length + 3 <= left
    // A line that does not fit ends the list; only the newest one is cut instead, so that a report never comes without its last error.
    if (!whole && kept.length > 0) break
    const cut = whole ? line : `${line.slice(0, left - 4)}…`
    kept.unshift(`  ${cut}`)
    left -= cut.length + 3
  }
  const omitted = lines.length - kept.length
  return [head, ...(omitted > 0 ? [`  ${tp('problem-report.journal-lignes-anciennes-omises', omitted)}`] : []), ...kept]
}

/** The journal of the earlier launches (nothing when there is none), then the lines of this one, in `room` characters. */
function logLines(log: readonly string[], kept: readonly string[], room: number): string[] {
  const earlier = kept.length === 0 ? [] : [...newestLines(kept, tp('problem-report.journal-garde-count-lignes', kept.length), Math.min(room, KEPT_LINES_BUDGET)), '']
  const used = earlier.reduce((sum, line) => sum + line.length + 1, 0)
  return [...earlier, ...(log.length === 0 ? [t('problem-report.journal-vide')] : newestLines(log, tp('problem-report.journal-count-lignes', log.length), room - used))]
}

/** The report, as plain text. */
export function buildProblemReport(input: ProblemReportInput): string {
  const on = FEATURES.filter((feature) => isFeatureOn(input.settings, feature.id)).map((feature) => feature.id)
  const system = [platformName(input.platform), input.systemVersion].filter((part) => part !== '').join(' ')
  const head = [
    t('problem-report.rapport-pour-le-support-date', { date: formatWhen(input.now) }),
    t('problem-report.prepare-sur-ce-mac'),
    '',
    t('engine-status.versions-line', { app: input.appVersion || '?', electron: input.engine.electron, chromium: input.engine.chromium, variant: variantName(input.variant) }),
    t('engine-status.widevine-line', { state: widevineText(input.widevine) }),
    `${system} · ${input.arch}`,
    '',
    ...extensionLines(input.extensions),
    '',
    on.length === 0 ? t('problem-report.fonctions-aucune') : t('problem-report.fonctions-count', { count: on.length }),
    ...wrapped(on),
    ''
  ].join('\n')
  return [head, ...logLines(input.log, input.kept, PROBLEM_REPORT_MAX - head.length - 1)].join('\n')
}

/** The longest text a person adds under « Ce qui s’est passé »: with the report (`PROBLEM_REPORT_MAX`), it still fits the 20 000 of the form. */
export const PROBLEM_WORDS_MAX = 3000

/** The words as they came from the field, or null when they are no text or too long to have come from it. */
export function problemWords(raw: unknown): string | null {
  return typeof raw === 'string' && raw.length <= PROBLEM_WORDS_MAX ? raw.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '').trim() : null
}

/**
 * The report with what the person wrote, under its two first lines (the title and « nothing was sent »). What is read on screen, copied and saved is
 * this one text. Their words are theirs: they are not redacted.
 */
export function reportWithWords(report: string, words: string): string {
  const own = problemWords(words) ?? ''
  if (own === '') return report
  const gap = report.indexOf('\n\n')
  const at = gap < 0 ? report.length : gap
  return `${report.slice(0, at)}\n\n${t('problem-report.ce-qui-s-est-passe')}\n${own}${report.slice(at)}`
}

/** The size the sheet says beside the report. */
export function reportSize(text: string): { lines: number; bytes: number } {
  return { lines: text === '' ? 0 : text.split('\n').length, bytes: new TextEncoder().encode(text).length }
}

/** The sheet, as Aide › Signaler un problème… asks for it. The interface cannot ask for it (main/shell/ipc.ts `validOverlay`), and a private window does not open it. */
export const PROBLEM_REPORT_REQUEST: OverlayRequest = { panel: 'problemreport' }

/** `lucium-rapport-2026-11-07.txt`: the name the save dialog proposes, with the date of the day on this Mac. */
export function reportFileName(now: number): string {
  const day = new Date(now)
  const two = (n: number): string => String(n).padStart(2, '0')
  return `lucium-rapport-${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}.txt`
}

/**
 * The page of the site where a request is made without a GitHub account (SUPPORT.md): the community page, in the language of the interface. The address is
 * here and nowhere else; the interface asks for « the page of the site » (`Channel.openProblemSite`) and never sends an address.
 */
const COMMUNITY_PAGE_EN = 'https://lucium.app/en/community/'
export const PROBLEM_SITE_URLS: Readonly<Record<Language, string>> = {
  fr: 'https://lucium.app/communaute/',
  en: COMMUNITY_PAGE_EN,
  // No Spanish page on the site yet: the English one.
  es: COMMUNITY_PAGE_EN
}

/** The answer of « Enregistrer… »: where the report went (the file name only), that the user gave up, or why it could not be written. */
export type ProblemReportSave = { status: 'saved'; file: string } | { status: 'canceled' } | { status: 'failed'; message: string }

/** What the sheet is made from while the main process prepares the report. */
export type ProblemReportView = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; text: string }
