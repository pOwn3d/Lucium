// Which tools a page carries, from the settings and the site it is on: the one place that decides (Browser.toolsFor asks it). All off costs
// one comparison per setting and hands back the shared frozen "none", so that a page with nothing to carry is compared by identity.

import { isCopyUnblocked } from './copy-unblock'
import { isSiteExcluded } from './sleep'
import { cleanGestureStep, GESTURE_STEP, gesturesOn } from './gestures'
import type { Settings } from './model'
import { NO_PAGE_TOOLS, type PageTools } from './page-tools'
import { vimKeysOn } from './vim-keys'

type ToolSettings = Pick<Settings, 'autoScroll' | 'mouseGestures' | 'mouseGestureExcludedHosts' | 'mouseGestureStep' | 'scrollSync' | 'rememberScroll' | 'vimKeys' | 'vimKeysExcludedHosts' | 'siteCopyUnblock' | 'videoPill' | 'videoPillHiddenSites'>

/** Whether any tool may be wanted by some page at all (the settings alone): when not, no page is looked at. */
export const anyToolWanted = (settings: ToolSettings): boolean => settings.autoScroll || settings.mouseGestures || settings.scrollSync || settings.rememberScroll || settings.vimKeys || settings.siteCopyUnblock.length > 0 || settings.videoPill

/**
 * The tools of a page at `url`: what the settings switched on, minus the gestures and the Vim keys on a site that is left out of them.
 * `scrollSyncCarried` is whether the page is a pane of a split view that scrolls together (decided by the window, not by a setting).
 * `mayRemember` is false for a private tab or a private window: where it scrolled is never kept.
 * `privateTab` is true for a private tab of a normal window: the choices of the sites are not its own. A private window has a list of its own.
 */
export function pageToolsFor(settings: ToolSettings, url: string, scrollSyncCarried: boolean, mayRemember = true, privateTab = false, inReadLater = false): PageTools {
  // A page of « Lire plus tard » reports how far it is read, through the tool of the scroll memory (never in a private tab: `mayRemember`).
  const follows = inReadLater && mayRemember
  if (!anyToolWanted(settings) && !follows) return NO_PAGE_TOOLS
  const mouseGestures = gesturesOn(settings.mouseGestures, settings.mouseGestureExcludedHosts, url)
  const step = cleanGestureStep(settings.mouseGestureStep)
  return {
    ...(mouseGestures && step !== GESTURE_STEP ? { gestureStep: step } : {}),
    autoScroll: settings.autoScroll,
    mouseGestures,
    scrollSync: settings.scrollSync && scrollSyncCarried,
    vimKeys: vimKeysOn(settings.vimKeys, settings.vimKeysExcludedHosts, url),
    scrollMemory: (settings.rememberScroll || inReadLater) && mayRemember && /^https?:/.test(url),
    copyUnblock: !privateTab && isCopyUnblocked(settings.siteCopyUnblock, url),
    // Never in a private tab or window (`mayRemember` is false there).
    videoPill: settings.videoPill && mayRemember && /^(https?|file):/.test(url) && !isSiteExcluded(url, settings.videoPillHiddenSites)
  }
}
