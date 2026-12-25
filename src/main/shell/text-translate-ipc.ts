// The IPC of « Traduire du texte… » (its own small window) and of the panel of an image or a zone: one channel, every request checked
// (shared/translate-text.ts), the translation by the controller of this window, and only while the function is on.

import type { WebContents } from 'electron'
import { getLanguage, t } from '@shared/i18n'
import { Channel } from '@shared/ipc'
import { targetLanguage } from '@shared/translate-local'
import { parseTextTranslateRequest, type TextTranslateReply, type TextTranslation } from '@shared/translate-text'
import { settingsPath } from '@shared/settings-path'
import type { TranslateController } from '../translate/controller'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import type { ScopedIpc } from './ipc-scope'
import { textWindow } from './text-translate-window'

export function registerTextTranslateIpc(
  ipcMain: ScopedIpc,
  guard: (sender: WebContents, channel: string) => boolean,
  browser: Browser,
  store: StateStore,
  translator: () => TranslateController
): void {
  const off = (): TextTranslation => ({ ok: false, message: t('translate.msg-off', { settingsPath: settingsPath('translate') }) })
  ipcMain.handle(Channel.translateText, async (e, raw: unknown): Promise<TextTranslateReply> => {
    if (!guard(e.sender, Channel.translateText)) return null
    const request = parseTextTranslateRequest(raw)
    if (!request) {
      console.warn('[translate] a text request the interface may not make was refused')
      return null
    }
    if (!store.get().settings.translateLocal) return off()
    switch (request.action) {
      case 'text':
        return translator().translateText(request.text, request.from, request.to)
      case 'install':
        // The window is served by the controller of the main window, which writes: a private window installs nothing, whoever serves it.
        if (textWindow()?.fromPrivate(e.sender.id)) return { ok: false, message: t('translate.msg-private') }
        // Through English when the pair has no model of its own: the pairs the translation said were missing are asked of it again, never of the interface.
        return translator().installPairs(await missingPairs(translator(), request.from, request.to))
      case 'cancel-install':
        translator().cancelInstall()
        return { ok: true }
      case 'context':
        return textWindow()?.context(e.sender.id, targetLanguage(store.get().settings, getLanguage())) ?? null
      case 'replace':
        return textWindow()?.replace(e.sender.id, request.text) ?? { ok: false }
      case 'pin':
        return { ok: textWindow()?.pin(e.sender.id, request.on) ?? false }
      case 'languages':
        browser.openOverlay({ panel: 'settings', pane: 'tools' })
        return { ok: true }
      case 'open-window':
        browser.closeOverlay()
        textWindow()?.open('', null, browser.isPrivate(), store.get().activeSpaceId)
        return { ok: true }
      case 'zone':
        browser.closeOverlay()
        return { ok: browser.translateZone(request.rect) }
      case 'another-zone':
        browser.openOverlay({ panel: 'capture', translate: true })
        return { ok: true }
      case 'image':
        return browser.imageTextView()
      case 'image-translate':
        return browser.translateImageText(request.from, request.to)
      case 'image-show':
        return { ok: await browser.showImageTranslation(request.translated) }
      case 'image-close':
        browser.closeOverlay()
        return { ok: true }
    }
  })
}

/** The pairs « Installer » downloads for `from` → `to`: the ones a translation of that pair says are missing, else the pair itself. */
async function missingPairs(translator: TranslateController, from: string, to: string): Promise<Array<[string, string]>> {
  const tried = await translator.translateText('.', from, to)
  return !tried.ok && tried.missing ? tried.missing : [[from, to]]
}
