// The "detach" pill on a video (setting `videoPopoutBadge`, a page tool: shared/page-tools.ts). It shows while the pointer is on the video
// that the floating window would take, and a click asks the application for that window. The script runs in the isolated world of the tools,
// in the main frame only.
//
// The host of the pill is in the page's document, so the page can reach it, and a real click it was tricked into would still be a real
// event (clickjacking). Three things stand against that. The host is drawn by `!important` `:host` rules in a closed shadow root, which win
// over the page's stylesheets and over the style attribute it rewrites. A click counts only while the pill is still where the script put it,
// in the top layer, and the browser has been saying for POPOUT_STILL_MS that all of it is painted with nothing over it
// (IntersectionObserver `trackVisibility`, made for this). A keyboard click does not count. The page can still remove or cover the pill:
// it then does nothing.

import palette from '../../renderer/palette.css?raw'
import { toolPreamble, type ToolScripts } from '@shared/page-tools'
import { t } from '@shared/i18n'
import { MEDIA_WALK, VIDEO_CAN_FLOAT } from './media-scripts'

/** A smaller video is a thumbnail or a preview: no pill on it. In CSS pixels. */
export const POPOUT_MIN_WIDTH = 200
export const POPOUT_MIN_HEIGHT = 120
/** The videos of the page are looked for again at most this often while the pointer moves. */
export const POPOUT_LOOK_EVERY_MS = 500
/** A click counts once the pill has been fully visible, at one place, for this long: the user has seen what they click. */
export const POPOUT_STILL_MS = 500
/** Drawn taller than this (it is 30), the pill was magnified by the page (`zoom` on its root reaches the top layer): no click counts. */
export const POPOUT_MAX_DRAWN_HEIGHT = 48

/** A colour of the fixed palette: the page has no stylesheet of ours to take it from. */
function fixedColour(name: string): string {
  const value = new RegExp(`--fixed-${name}:\\s*([^;]+);`).exec(palette)?.[1]
  if (value === undefined) throw new Error(`palette.css has no --fixed-${name}`)
  return value
}

function installScript(nonce: string): string {
  // `all` first: every property the page could set on the host (opacity, scale, mask, clip-path…) is back to its initial value. A flex box,
  // so that the page's ::first-line and ::first-letter cannot repaint the label.
  const host = { all: 'initial', display: 'flex', position: 'fixed', right: 'auto', bottom: 'auto', margin: '0', padding: '0', border: '0', overflow: 'visible', width: 'max-content', height: 'max-content', transform: 'translateX(-100%)', 'z-index': '2147483647' }
  const hostRules = Object.entries(host).map(([name, value]) => `${name}:${value}!important;`).join('')
  const button = { all: 'initial', display: 'block', cursor: 'pointer', padding: '6px 12px', 'border-radius': '999px', font: '600 12px/16px system-ui, sans-serif', 'white-space': 'nowrap', background: fixedColour('060627'), color: fixedColour('ffffff'), border: `1px solid ${fixedColour('ffffff-60')}` }
  return `(function () {
  'use strict';
  ${toolPreamble(nonce)}
  if (tools.videoPopout) return;
  const shows = (v) => v.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const find = () => { ${MEDIA_WALK}
    return all.filter((v) => ${VIDEO_CAN_FLOAT('v')} && shows(v)).sort((a, b) => Number(a.paused) - Number(b.paused) || b.videoWidth * b.videoHeight - a.videoWidth * a.videoHeight)[0] };
  const style = (element, values) => { for (const name in values) element.style.setProperty(name, values[name], 'important') };
  let pill = null;
  let video = null;
  let looked = -Infinity;
  let sheet = null;
  let observer = null;
  // Since when the browser says the button is fully visible (null: it is not, or nothing was said), and since when the pill is where it is.
  let seenSince = null;
  let movedAt = 0;
  let place = '';
  const read = (entries) => { for (const entry of entries) { if (!entry.isVisible) seenSince = null; else if (seenSince === null) seenSince = entry.time } };
  const hide = () => {
    if (!pill) return;
    observer.disconnect();
    pill.remove();
    pill = null;
  };
  // Whether the user has had the pill under their eyes, as drawn, long enough for this click to be meant.
  const meant = (at, button) => {
    read(observer.takeRecords());
    return button.getBoundingClientRect().height <= ${POPOUT_MAX_DRAWN_HEIGHT} && pill.parentNode === document.documentElement && pill.matches(':popover-open') && seenSince !== null && at - Math.max(seenSince, movedAt) >= ${POPOUT_STILL_MS};
  };
  const make = () => {
    const element = document.createElement('div');
    const root = element.attachShadow({ mode: 'closed' });
    const button = document.createElement('button');
    button.type = 'button';
    button.tabIndex = -1;
    button.textContent = ${JSON.stringify(t('video-popout.detacher'))};
    style(button, ${JSON.stringify(button)});
    // The click is Lucium's: the player under the pill does not take it for a click on the video.
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'dblclick']) button.addEventListener(type, (event) => event.stopPropagation());
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      event.preventDefault();
      // detail 0: Enter or Space, which say nothing of where the user was looking.
      if (!event.isTrusted || event.detail === 0 || !pill) return;
      if (!meant(event.timeStamp, button)) return console.warn('[lucium] click on the detach pill ignored: it was hidden, covered, moved, magnified or just shown');
      hide();
      report({ tool: 'popout' });
    });
    root.appendChild(button);
    sheet = new CSSStyleSheet();
    root.adoptedStyleSheets = [sheet];
    element.setAttribute('popover', 'manual');
    observer = new IntersectionObserver(read, { threshold: [1], trackVisibility: true, delay: 100 });
    observer.observe(button);
    place = '';
    return element;
  };
  const onMove = (event) => {
    if (document.pictureInPictureElement) return hide();
    const now = performance.now();
    if (now - looked >= ${POPOUT_LOOK_EVERY_MS}) { looked = now; video = find(); }
    if (!video || !video.isConnected || !shows(video)) return hide();
    const box = video.getBoundingClientRect();
    if (box.width < ${POPOUT_MIN_WIDTH} || box.height < ${POPOUT_MIN_HEIGHT} || event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) return hide();
    if (!pill) pill = make();
    const at = 'left:' + (Math.min(box.right, innerWidth) - 8) + 'px!important;top:' + (Math.max(box.top, 0) + 8) + 'px!important;';
    if (at !== place) {
      place = at;
      movedAt = performance.now();
      sheet.replaceSync(':host{' + ${JSON.stringify(hostRules)} + at + '}:host::before,:host::after{content:none!important;display:none!important}');
    }
    if (!pill.isConnected) {
      seenSince = null;
      document.documentElement.appendChild(pill);
      try { pill.showPopover(); } catch (error) { console.warn('[lucium] the detach pill could not be put above the page: ' + (error && error.message)); }
    }
  };
  addEventListener('pointermove', onMove, { passive: true, capture: true });
  addEventListener('scroll', hide, { passive: true, capture: true });
  document.documentElement.addEventListener('pointerleave', hide);
  tools.videoPopout = {
    off() {
      hide();
      removeEventListener('pointermove', onMove, { capture: true });
      removeEventListener('scroll', hide, { capture: true });
      document.documentElement.removeEventListener('pointerleave', hide);
    }
  };
})()`
}

export const VIDEO_POPOUT_SCRIPTS: ToolScripts = {
  install: installScript,
  uninstall: `(function () { const tools = self.__lucium_tools; if (!tools || !tools.videoPopout) return; try { tools.videoPopout.off() } finally { delete tools.videoPopout } })()`
}
