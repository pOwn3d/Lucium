// « Copier l’image » and « Enregistrer… » of the QR sheet (renderer/QrPanel.tsx). The interface says which of the two, and nothing else: the address is
// the one of the sheet the window holds open, and the picture is drawn here.

import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, clipboard, ClipboardItem, dialog, nativeImage, type BrowserWindow, type NativeImage } from 'electron'
import { encodeQr, qrPixels } from '@shared/qr'
import { t } from '@shared/i18n'
import type { Browser } from './browser'

/** The host of the address, as a part of a file name; nothing of the path, which may hold a secret. */
function fileNameOf(address: string): string {
  const host = URL.canParse(address) ? new URL(address).hostname.replace(/[^a-z0-9.-]/gi, '') : ''
  return `${t('qr-panel.nom-du-fichier')}${host ? ` ${host}` : ''}.png`
}

export async function runQrImage(browser: Pick<Browser, 'currentOverlay' | 'showToast'>, win: BrowserWindow, action: unknown): Promise<void> {
  if (action !== 'copy' && action !== 'save') return
  const shown = browser.currentOverlay()
  if (shown?.panel !== 'qr') return
  const code = encodeQr(shown.text)
  if ('error' in code) return
  try {
    const { side, data } = qrPixels(code)
    const picture: NativeImage = nativeImage.createFromBitmap(Buffer.from(data), { width: side, height: side })
    if (action === 'copy') {
      await clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(picture.toPNG())], { type: 'image/png' }) })])
      browser.showToast(t('qr-panel.image-copiee'))
      return
    }
    const chosen = await dialog.showSaveDialog(win, { defaultPath: join(app.getPath('downloads'), fileNameOf(shown.text)), filters: [{ name: 'PNG', extensions: ['png'] }] })
    if (chosen.canceled || !chosen.filePath) return
    await writeFile(chosen.filePath, picture.toPNG())
    browser.showToast(t('qr-panel.image-enregistree'))
  } catch (error) {
    console.error('[qr] the picture could not be copied or saved:', error instanceof Error ? error.message : String(error))
    browser.showToast(t('qr-panel.image-echec'))
  }
}
