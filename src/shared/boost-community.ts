// A Tweak that comes from the community (a file dropped in the settings, opened by a double click, taken from a gallery): what is shown
// before it is installed, and the one rule of how it is installed. The reading itself is `parseBoostFile(text, 'community')`
// (shared/boost-share.ts: no script, stylesheet and settings only, no address in the CSS, one site, a named `about` block).
//
//   - It comes in switched off. Whatever the file or the caller says, the reducer (`boost/import` with the community profile) starts it
//     disabled: the person reads it whole, then turns it on (the switch of the import sheet, off by default, or the list of Tweaks).
//   - It is shown whole. The preview holds the entire stylesheet, never an excerpt: a file of the community is at most `COMMUNITY_CSS_MAX`
//     characters, so that a person can read all of it before it touches a page.
//   - A site that holds money, mail, health or a password (the static list of boost-sensitive-sites.ts), or a Tweak aimed at too many sites, is said
//     before the import: a stylesheet can hide or imitate what a page shows.
// Pure rules, no Electron: the sheet that shows the preview is the settings window's (renderer/CommunityImportSheet.tsx).

import { composeBoostCss } from './boost'
import { isBroadTweakTarget, isSensitiveHost } from './boost-sensitive-sites'
import { COMMUNITY_FILE_MAX_BYTES, describeSharedBoost, invisibleWarnings, shareRefusalMessage, type ShareRefusal, type SharedBoost } from './boost-share'
import { t } from './i18n'

/** Who made a community Tweak and under what licence: the three fields the community profile requires. */
export interface CommunityAbout {
  description: string
  author: string
  license: string
}

/** A site a community Tweak changes (it also changes the subdomains), and whether it is one of the sensitive ones. */
export interface CommunityTarget {
  host: string
  sensitive: boolean
}

/** Why the sheet warns before the import: a sensitive site is aimed at, or the Tweak aims at every site or at more than the limit. `null`: no reason. */
export type CommunityCaution = 'sensitive' | 'broad' | null

/** What the person is shown before a community Tweak is installed. Data first: the sheet that draws it is not this file's. */
export interface CommunityPreview {
  name: string
  about: CommunityAbout
  /** The sites the Tweak changes (and all their subdomains). Today a file names one; the sheet folds a longer list. */
  targets: CommunityTarget[]
  /** What it changes in a page, one line per thing (the stylesheet, the hidden elements, the zoom, the font, the colours…). */
  changes: string[]
  /** The whole stylesheet, as it will be applied. Never cut. */
  css: string
  cssLines: number
  /** What the preview of the sheet applies to its sample page: the stylesheet and the settings (colours, font, case, hidden elements) as one sheet. */
  previewCss: string
  caution: CommunityCaution
  /** What to read twice (invisible characters). */
  warnings: string[]
  /** It is installed switched off: a fact of the rule above, here so that a sheet cannot show the opposite. */
  startsEnabled: false
}

/** The preview of a file, with the digest of the text it was made from: the install is asked with that digest, and refused if the file changed since. */
export interface CommunityRead {
  preview: CommunityPreview
  digest: string
}

/** The sites the import sheet names before it folds the rest behind « Afficher les {n} autres ». */
export const COMMUNITY_SITES_SHOWN = 5

/** The part of a list of sites that is drawn and the part that is folded. */
export function foldTargets<T>(targets: readonly T[], shown: number = COMMUNITY_SITES_SHOWN): { shown: T[]; folded: T[] } {
  return { shown: targets.slice(0, shown), folded: targets.slice(shown) }
}

const lineCount = (text: string): number => (text.trim() === '' ? 0 : text.replace(/\n$/, '').split('\n').length)

/** Why the sheet warns for these sites: one of them is sensitive (named first), else the list is the whole web (`*`) or longer than the limit. */
export function communityCaution(targets: readonly CommunityTarget[]): CommunityCaution {
  if (targets.some((target) => target.sensitive)) return 'sensitive'
  return isBroadTweakTarget(targets.map((target) => target.host)) ? 'broad' : null
}

/**
 * The preview of a Tweak read with the community profile; `null` when it does not hold what that profile requires (a script, a stylesheet over
 * the limit, a missing `about` block): the caller then installs nothing, and a Tweak that was not read with the right profile is never shown as one that was.
 */
export function communityPreview(boost: SharedBoost): CommunityPreview | null {
  const about = boost.about
  if (!about || about.description === undefined || about.author === undefined || about.license === undefined) return null
  if (boost.js !== '') return null
  const targets = [{ host: boost.host, sensitive: isSensitiveHost(boost.host) }]
  const caution = communityCaution(targets)
  return {
    name: boost.name,
    about: { description: about.description, author: about.author, license: about.license },
    targets,
    changes: describeSharedBoost(boost, 'never'),
    css: boost.css,
    cssLines: lineCount(boost.css),
    previewCss: composeBoostCss(boost),
    caution,
    warnings: invisibleWarnings(boost, false),
    startsEnabled: false
  }
}

/** « Fichier trop lourd (200 Ko au plus) »: the file is over what a community file may weigh. */
export const communityTooLargeMessage = (): string => t('communityimport.fichier-trop-lourd-size-ko-au-plus', { size: Math.round(COMMUNITY_FILE_MAX_BYTES / 1024) })

/**
 * The sentence of the banner under the drop zone: one of the three the designer wrote (not a Lucium Tweak, too heavy, a script or an address) when the
 * file is one of those, else the precise reason of the reader (a site too wide, an invisible character, a missing author).
 */
export function communityRefusalMessage(refusal: ShareRefusal): string {
  switch (refusal.reason) {
    case 'empty':
    case 'not-json':
    case 'not-a-share':
      return t('communityimport.ce-fichier-n-est-pas-une-retouche-lucium')
    case 'too-large':
      return communityTooLargeMessage()
    default:
      return shareRefusalMessage(refusal)
  }
}

/** The words of the sample page the import sheet draws the Tweak on (the sheet gives them in the language of the window). */
export interface CommunitySampleText {
  title: string
  text: string
  link: string
  button: string
}

const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)

/**
 * The page of the « Avant / Après » preview: a few plain elements (a title, a paragraph, a link, a button) with the Tweak's stylesheet laid over them, or
 * not. It is drawn in a sandboxed frame without script (the frame has no `allow-scripts`, and this page forbids everything but its own inline style),
 * so that what the community's CSS does stays in the frame. Colours are the system's own, which follow the light or dark scheme. `css` is `''` for « Avant ».
 */
export function communitySampleDocument(css: string, sample: CommunitySampleText): string {
  // `</style` in the file's text would end the element the text sits in: it is written so that it cannot.
  const contained = css.replace(/<\/(style)/gi, '<\\/$1')
  return [
    '<!doctype html><html><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`,
    '<style>:root{color-scheme:light dark}body{margin:0;padding:12px 14px;font:13px/1.5 system-ui,sans-serif;background:Canvas;color:CanvasText}h1{margin:0 0 6px;font-size:16px}p{margin:0 0 8px}a{color:LinkText}button{font:inherit;padding:3px 10px}</style>',
    `<style>${contained}</style></head>`,
    `<body><h1>${escapeHtml(sample.title)}</h1><p>${escapeHtml(sample.text)}</p><p><a href="#">${escapeHtml(sample.link)}</a> <button type="button">${escapeHtml(sample.button)}</button></p></body></html>`
  ].join('')
}
