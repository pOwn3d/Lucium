// A Tweak that comes from the community (a file dropped in the settings, opened by a double click, taken from a gallery): what is shown
// before it is installed, and the one rule of how it is installed. The reading itself is `parseBoostFile(text, 'community')`
// (shared/boost-share.ts: no script, stylesheet and settings only, no address in the CSS, one site, a named `about` block).
//
//   - It comes in switched off. Whatever the file or the caller says, the reducer (`boost/import` with the community profile) starts it
//     disabled: the person reads it whole, then turns it on from the list of Tweaks of the site.
//   - It is shown whole. The preview holds the entire stylesheet, never an excerpt: a file of the community is at most `COMMUNITY_CSS_MAX`
//     characters, so that a person can read all of it before it touches a page.
// Pure rules, no Electron: the sheet that shows the preview and the dialogs are the shell's (main/shell/boost-share.ts).

import { describeSharedBoost, invisibleWarnings, type SharedBoost } from './boost-share'
import { t, tp } from './i18n'

/** Who made a community Tweak and under what licence: the three fields the community profile requires. */
export interface CommunityAbout {
  description: string
  author: string
  license: string
}

/** What the person is shown before a community Tweak is installed. Data first: the sheet that draws it is not this file's. */
export interface CommunityPreview {
  name: string
  about: CommunityAbout
  /** The sites the Tweak changes: the one it names, and all of its subdomains. */
  sites: { host: string; subdomains: true }
  /** What it changes in a page, one line per thing (the stylesheet, the hidden elements, the zoom, the font, the colours…). */
  changes: string[]
  /** The whole stylesheet, as it will be applied. Never cut. */
  css: string
  cssLines: number
  /** What to read twice (invisible characters). */
  warnings: string[]
  /** It is installed switched off: a fact of the rule above, here so that a sheet cannot show the opposite. */
  startsEnabled: false
}

const lineCount = (text: string): number => (text.trim() === '' ? 0 : text.replace(/\n$/, '').split('\n').length)

/**
 * The preview of a Tweak read with the community profile; `null` when it does not hold what that profile requires (a script, a stylesheet over
 * the limit, a missing `about` block): the caller then installs nothing, and a Tweak that was not read with the right profile is never shown as one that was.
 */
export function communityPreview(boost: SharedBoost): CommunityPreview | null {
  const about = boost.about
  if (!about || about.description === undefined || about.author === undefined || about.license === undefined) return null
  if (boost.js !== '') return null
  return {
    name: boost.name,
    about: { description: about.description, author: about.author, license: about.license },
    sites: { host: boost.host, subdomains: true },
    changes: describeSharedBoost(boost, 'never'),
    css: boost.css,
    cssLines: lineCount(boost.css),
    warnings: invisibleWarnings(boost, false),
    startsEnabled: false
  }
}

/** The preview as a text, for a sheet that has no layout of its own (a message box): the site, the author, what changes, the whole stylesheet. */
export function communityPreviewText(preview: CommunityPreview): string {
  const parts = [
    t('boostshare.site-host-et-ses-sous-domaines', { host: preview.sites.host }),
    t('boostshare.communaute-auteur-author-licence-license', { author: preview.about.author, license: preview.about.license }),
    preview.about.description,
    '',
    t('boostshare.ce-que-contient-cette-retouche'),
    ...preview.changes.map((line) => `• ${line}`)
  ]
  if (preview.css.trim() !== '') parts.push('', t('boostshare.communaute-css-en-entier-size', { size: tp('extpage.count-lignes', preview.cssLines) }), preview.css)
  if (preview.warnings.length > 0) parts.push('', ...preview.warnings)
  parts.push('', t('boostshare.ce-fichier-ne-declenche-aucune-requete-le-css-est'), t('boostshare.communaute-installee-desactivee-a-activer-apres-lecture'))
  return parts.join('\n')
}
