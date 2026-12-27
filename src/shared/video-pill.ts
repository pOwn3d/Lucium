// The pill « Fenêtre flottante » shown over a video under the pointer (setting `videoPill`). A page tool (page-tools.ts): a script in an isolated
// world of the main frame, so a video in a frame of another site gets none, and it is drawn in a closed shadow root the site cannot read. It is put
// in the page only while it shows, stays out of the tab order and of screen readers (the keyboard has Page › Picture in Picture), and only a real
// click of the person is heard. A private tab or window never gets the tool (page-tools-for.ts).

import { toolPreamble, type ToolScripts } from './page-tools'

/** What the pill's rule reads of a video. */
export interface PillVideoFacts {
  /** Its box on the page, in CSS pixels. */
  width: number
  height: number
  /** Seconds; NaN while unknown, Infinity for a live stream. */
  duration: number
  /** False when the page can tell the video has no sound; null when it cannot tell. */
  audio: boolean | null
  fullscreen: boolean
  /** False when it has nothing to float (ended, or no frame yet): the window would take another video. */
  ready: boolean
}

export type PillSize = 'normal' | 'compact'

/**
 * Whether a video gets the pill, and which: none in full screen, under 200 × 112, for a video without sound or shorter than 45 s (decorative
 * loops) or with nothing to float; compact under 320 × 180. Self-contained: the page script carries this function's source.
 */
export function videoPillSize(video: PillVideoFacts): PillSize | null {
  if (video.fullscreen || !video.ready || video.audio === false || !(video.duration >= 45)) return null
  if (video.width < 200 || video.height < 112) return null
  return video.width >= 320 && video.height >= 180 ? 'normal' : 'compact'
}

/** The pill keeps this long after the pointer left the video, and its tooltip waits this long over it. */
export const PILL_HIDE_MS = 1500
export const PILL_TIP_MS = 600

/** The colours of the pill: its ground is a video, not the theme. The same values as `--fixed-video-pill-*` in renderer/palette.css (a test holds them). */
export const PILL_COLORS = { ground: 'rgba(0, 0, 0, 0.72)', hover: 'rgba(0, 0, 0, 0.9)', border: 'rgba(255, 255, 255, 0.22)', text: '#ffffff' } as const

export interface PillTexts {
  label: string
  help: string
  hideSite: string
  hide: string
  /** The attribute that names the video of the pill for the floating window (media-scripts.ts, FLOAT_MARK). */
  mark: string
}

const css = `
  .pill, .tip, .menu { position: fixed; z-index: 2147483647; box-sizing: border-box; transform: translateX(-50%); color: ${PILL_COLORS.text};
    background: ${PILL_COLORS.ground}; border: 1px solid ${PILL_COLORS.border}; font: 600 12px/1.2 system-ui, -apple-system, "Segoe UI", sans-serif;
    user-select: none; white-space: nowrap; animation: in 120ms ease-out; }
  .pill { display: flex; align-items: center; justify-content: center; gap: 6px; height: 28px; min-width: 36px; padding: 0 9px; border-radius: 14px; cursor: pointer; }
  .pill.compact { height: 24px; min-width: 28px; padding: 0 5px; }
  .pill:hover { background: ${PILL_COLORS.hover}; }
  .pill span { display: none; }
  .pill.normal:hover span { display: inline; }
  .pill svg { width: 16px; height: 16px; flex: none; }
  .tip { padding: 6px 9px; border-radius: 7px; background: ${PILL_COLORS.hover}; font-weight: 500; pointer-events: none; }
  .menu { display: flex; flex-direction: column; padding: 4px; border-radius: 9px; background: ${PILL_COLORS.hover}; }
  .menu div { padding: 6px 10px; border-radius: 6px; font-weight: 500; cursor: pointer; }
  .menu div:hover { background: ${PILL_COLORS.border}; }
  @keyframes in { from { opacity: 0 } }
  @media (prefers-reduced-motion: reduce) { .pill, .tip, .menu { animation: none } }
`

export function videoPillScript(nonce: string, texts: PillTexts): string {
  return `(function () {
  'use strict';
  ${toolPreamble(nonce)}
  if (tools.videoPill) return;
  const sizeOf = ${videoPillSize.toString()};
  const texts = ${JSON.stringify(texts)};
  let at = null, host = null, root = null, video = null, pill = null, tip = null, menu = null, dismissed = null, hideTimer = 0, tipTimer = 0;
  const el = (name, className, text) => { const node = document.createElement(name); if (className) node.className = className; if (text) node.textContent = text; return node; };
  const audioOf = (v) => {
    if (v.srcObject && v.srcObject.getAudioTracks) return v.srcObject.getAudioTracks().length > 0;
    if (v.audioTracks) return v.audioTracks.length > 0;
    let played = 0;
    for (let i = 0; i < v.played.length; i++) played += v.played.end(i) - v.played.start(i);
    return typeof v.webkitAudioDecodedByteCount === 'number' && !v.mediaKeys && played >= 1 ? v.webkitAudioDecodedByteCount > 0 : null;
  };
  const size = (v) => {
    const box = v.getBoundingClientRect();
    return sizeOf({ width: box.width, height: box.height, duration: v.duration, audio: audioOf(v), fullscreen: !!document.fullscreenElement, ready: !v.ended && v.readyState > 2 });
  };
  const inside = (node, x, y) => { const box = node.getBoundingClientRect(); return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom; };
  const hide = () => {
    clearTimeout(hideTimer); clearTimeout(tipTimer);
    hideTimer = 0;
    if (host) host.remove();
    host = root = video = pill = tip = menu = null;
  };
  const dropTip = () => { clearTimeout(tipTimer); if (tip) tip.remove(); tip = null; };
  const place = () => {
    const box = video.getBoundingClientRect();
    at = box;
    const compact = pill.className.includes('compact');
    const top = box.top + (compact ? 6 : 10);
    for (const node of [pill, tip, menu]) if (node) node.style.left = (box.left + box.width / 2) + 'px';
    pill.style.top = top + 'px';
    for (const node of [tip, menu]) if (node) node.style.top = (top + (compact ? 30 : 34)) + 'px';
  };
  const icon = () => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    for (const [x, y, width, height, fill] of [['1.5', '2.5', '13', '11', 'none'], ['8', '8', '5', '4', 'currentColor']]) {
      const rect = document.createElementNS(ns, 'rect');
      for (const [name, value] of [['x', x], ['y', y], ['width', width], ['height', height], ['rx', '1.5'], ['fill', fill], ['stroke', 'currentColor'], ['stroke-width', '1.3']]) rect.setAttribute(name, value);
      svg.appendChild(rect);
    }
    return svg;
  };
  const heard = (node, type, run) => node.addEventListener(type, (event) => {
    event.preventDefault(); event.stopPropagation();
    if (event.isTrusted) run();
  });
  const float = () => {
    for (const other of document.getElementsByTagName('video')) other.removeAttribute(texts.mark);
    video.setAttribute(texts.mark, '');
    report({ tool: 'pill', action: 'float' });
    hide();
  };
  const openMenu = () => {
    dropTip();
    if (menu) return;
    menu = el('div', 'menu');
    // A local file has no site to hide the pill on: that line is not offered there.
    for (const [text, action] of [[texts.hideSite, 'hide-site'], [texts.hide, 'hide']].filter((entry) => entry[1] !== 'hide-site' || location.hostname)) {
      const item = el('div', '', text);
      heard(item, 'click', () => { report({ tool: 'pill', action }); dismissed = video; hide(); });
      menu.appendChild(item);
    }
    root.appendChild(menu);
    place();
  };
  const show = (next, kind) => {
    clearTimeout(hideTimer);
    hideTimer = 0;
    if (video === next && pill && pill.className === 'pill ' + kind) return place();
    hide();
    video = next;
    host = el('div');
    host.setAttribute('aria-hidden', 'true');
    // The host is an element of the page: no rule of the site may hide it, move it, stretch the layout with it or leave it invisible but clickable.
    host.setAttribute('style', 'all: initial !important; display: block !important; position: fixed !important; top: 0 !important; left: 0 !important; width: 0 !important; height: 0 !important; z-index: 2147483647 !important');
    root = host.attachShadow({ mode: 'closed' });
    const style = el('style', '', ${JSON.stringify(css)});
    pill = el('div', 'pill ' + kind);
    pill.append(icon(), el('span', '', texts.label));
    heard(pill, 'click', float);
    heard(pill, 'contextmenu', openMenu);
    pill.addEventListener('mouseenter', () => {
      tipTimer = setTimeout(() => {
        if (!root || menu) return;
        // A compact pill has no room for its label: the tooltip says it instead.
        tip = el('div', 'tip', kind === 'compact' ? texts.label : texts.help);
        root.appendChild(tip);
        place();
      }, ${PILL_TIP_MS});
    });
    pill.addEventListener('mouseleave', dropTip);
    root.append(style, pill);
    document.documentElement.appendChild(host);
    place();
  };
  const leave = () => { if (host && !menu && !hideTimer) hideTimer = setTimeout(hide, ${PILL_HIDE_MS}); };
  const move = (event) => {
    if (!event.isTrusted) return;
    const path = event.composedPath();
    if (host && path.includes(host)) { clearTimeout(hideTimer); hideTimer = 0; return; }
    const x = event.clientX, y = event.clientY;
    const found = path.find((node) => node.tagName === 'VIDEO') || Array.from(document.getElementsByTagName('video')).find((v) => inside(v, x, y));
    if (dismissed && dismissed !== found) dismissed = null;
    const kind = found && found !== dismissed && getComputedStyle(found).visibility !== 'hidden' ? size(found) : null;
    if (kind) show(found, kind);
    else leave();
  };
  const key = (event) => { if (event.key === 'Escape' && host) { dismissed = video; hide(); } };
  // Any box of the page that scrolls is heard (a live chat scrolls all the time): the pill goes only when its video moved under it.
  const scrolled = () => {
    if (!host) return;
    const box = video.getBoundingClientRect();
    if (!video.isConnected || box.left !== at.left || box.top !== at.top) hide();
  };
  const outside = (event) => { if (menu && !event.composedPath().includes(host)) hide(); };
  const listeners = [[window, 'mousemove', move], [window, 'keydown', key], [window, 'mousedown', outside], [window, 'scroll', scrolled], [document, 'fullscreenchange', hide], [document.documentElement, 'mouseleave', leave]];
  for (const [target, type, run] of listeners) target.addEventListener(type, run, true);
  tools.videoPill = { stop() {
    hide();
    for (const [target, type, run] of listeners) target.removeEventListener(type, run, true);
    delete tools.videoPill;
  } };
})()`
}

const UNINSTALL = `(function () { const tools = self.__lucium_tools; if (tools && tools.videoPill) tools.videoPill.stop(); })()`

/** The tool, with its texts read when it is put in a page (the language of that moment). */
export const videoPillScripts = (texts: () => PillTexts): ToolScripts => ({ install: (nonce) => videoPillScript(nonce, texts()), uninstall: UNINSTALL })
