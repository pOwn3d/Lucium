// The "detach" pill on a video (setting `videoPopoutBadge`, a page tool: shared/page-tools.ts). It shows while the pointer is on the video
// that the floating window would take, and a click asks the application for that window. The script runs in the isolated world of the tools,
// in the main frame only. The page's styles do not reach it: its host is reset with `!important`, put in the top layer, and what is drawn is
// inside a closed shadow root. The page can remove the host, but it cannot click for the user: only a real event is heard.

import palette from '../../renderer/palette.css?raw'
import { toolPreamble, type ToolScripts } from '@shared/page-tools'
import { t } from '@shared/i18n'
import { MEDIA_WALK, VIDEO_CAN_FLOAT } from './media-scripts'

/** A smaller video is a thumbnail or a preview: no pill on it. In CSS pixels. */
export const POPOUT_MIN_WIDTH = 200
export const POPOUT_MIN_HEIGHT = 120
/** The videos of the page are looked for again at most this often while the pointer moves. */
export const POPOUT_LOOK_EVERY_MS = 500

/** A colour of the fixed palette: the page has no stylesheet of ours to take it from. */
function fixedColour(name: string): string {
  const value = new RegExp(`--fixed-${name}:\\s*([^;]+);`).exec(palette)?.[1]
  if (value === undefined) throw new Error(`palette.css has no --fixed-${name}`)
  return value
}

function installScript(nonce: string): string {
  const host = { all: 'initial', position: 'fixed', right: 'auto', bottom: 'auto', margin: '0', padding: '0', border: '0', background: 'transparent', overflow: 'visible', width: 'max-content', height: 'max-content', display: 'block', visibility: 'visible', opacity: '1', 'pointer-events': 'auto', transform: 'translateX(-100%)', filter: 'none', 'clip-path': 'none', 'z-index': '2147483647' }
  const button = { all: 'initial', display: 'block', cursor: 'pointer', padding: '6px 12px', 'border-radius': '999px', font: '600 12px/16px system-ui, sans-serif', 'white-space': 'nowrap', background: fixedColour('060627'), color: fixedColour('ffffff'), border: `1px solid ${fixedColour('ffffff-60')}` }
  return `(function () {
  'use strict';
  ${toolPreamble(nonce)}
  if (tools.videoPopout) return;
  const find = () => { ${MEDIA_WALK}
    return all.filter((v) => ${VIDEO_CAN_FLOAT('v')}).sort((a, b) => Number(a.paused) - Number(b.paused) || b.videoWidth * b.videoHeight - a.videoWidth * a.videoHeight)[0] };
  const style = (element, values) => { for (const name in values) element.style.setProperty(name, values[name], 'important') };
  let pill = null;
  let video = null;
  let looked = -Infinity;
  const hide = () => { if (pill) { pill.remove(); pill = null; } };
  const make = () => {
    const element = document.createElement('div');
    const root = element.attachShadow({ mode: 'closed' });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = ${JSON.stringify(t('video-popout.detacher'))};
    style(button, ${JSON.stringify(button)});
    // The click is Lucium's: the player under the pill does not take it for a click on the video.
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'dblclick']) button.addEventListener(type, (event) => event.stopPropagation());
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      event.preventDefault();
      if (!event.isTrusted) return;
      hide();
      report({ tool: 'popout' });
    });
    root.appendChild(button);
    style(element, ${JSON.stringify(host)});
    element.setAttribute('popover', 'manual');
    return element;
  };
  const onMove = (event) => {
    if (document.pictureInPictureElement) return hide();
    const now = performance.now();
    if (now - looked >= ${POPOUT_LOOK_EVERY_MS}) { looked = now; video = find(); }
    if (!video || !video.isConnected) return hide();
    const box = video.getBoundingClientRect();
    if (box.width < ${POPOUT_MIN_WIDTH} || box.height < ${POPOUT_MIN_HEIGHT} || event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) return hide();
    if (!pill) pill = make();
    pill.style.setProperty('left', (Math.min(box.right, innerWidth) - 8) + 'px', 'important');
    pill.style.setProperty('top', (Math.max(box.top, 0) + 8) + 'px', 'important');
    if (!pill.isConnected) {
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
