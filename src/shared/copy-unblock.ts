// « Copy, paste and right click » of a site: on a site the person listed, the page can no longer cancel them. Off by default, never turned on by
// Lucium itself. The host rules are those of the JavaScript switch of a site (its exact host: a subdomain is another site, so nothing reaches
// further than the site the person chose); the script is an in-page tool (page-tools.ts), run in an isolated world of the main frame.

import { toolPreamble, type ToolScripts } from './page-tools'
import { cleanSiteJavascriptOff, isJavascriptOff, setJavascriptOff } from './site-javascript'

export const cleanSiteCopyUnblock = cleanSiteJavascriptOff
export const isCopyUnblocked = isJavascriptOff
export const withCopyUnblock = setJavascriptOff

/**
 * Makes the text of the page selectable again. The engine inserts it with the tool: a `<style>` written by the script would be refused by a strict
 * Content-Security-Policy. The id selectors in `:is()` give the rule a weight a page's own `!important` rule rarely beats.
 */
export const COPY_UNBLOCK_CSS = ':is(*, #lucium-copy#unblock) { -webkit-user-select: text !important; user-select: text !important; }'

// The listeners sit on the window, in the capture phase: they hear an event before the handlers of the document and of its elements, and before the
// window listeners a page adds later. They never cancel anything: they stop the event there, so the browser does what it does by default. A listener
// the page put on the window in the capture phase before the tool came still runs first.
// The right button only stops going further (`stopPropagation`): the mouse gestures listen on the same window, in the same world.
const installScript = (nonce: string): string => `(function () {
  ${toolPreamble(nonce)}
  if (tools.copyUnblock) return;
  const stop = (event) => event.stopImmediatePropagation();
  const rightButton = (event) => { if (event.button === 2) event.stopPropagation(); };
  const paste = (event) => { if (String(event.inputType).startsWith('insertFromPaste')) event.stopImmediatePropagation(); };
  const shortcut = (event) => {
    const key = String(event.key).toLowerCase();
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    if (key === 'v' || (!event.shiftKey && (key === 'a' || key === 'c' || key === 'x'))) event.stopImmediatePropagation();
  };
  const listeners = [['contextmenu', stop], ['selectstart', stop], ['copy', stop], ['cut', stop], ['paste', stop], ['beforeinput', paste], ['keydown', shortcut], ['mousedown', rightButton], ['mouseup', rightButton]];
  for (const [type, listener] of listeners) addEventListener(type, listener, true);
  tools.copyUnblock = {
    off() {
      for (const [type, listener] of listeners) removeEventListener(type, listener, true);
    }
  };
})()`

export const COPY_UNBLOCK_SCRIPTS: ToolScripts = {
  install: installScript,
  uninstall: `(function () { const tools = self.__lucium_tools; if (!tools || !tools.copyUnblock) return; try { tools.copyUnblock.off() } finally { delete tools.copyUnblock } })()`
}
