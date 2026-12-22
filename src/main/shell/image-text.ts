// The wiring of « Copy Text from Image » (main/ocr/) to Electron: the clipboard, and the engine of this system.

import { app, clipboard, ClipboardItem } from 'electron'
import { getLanguage } from '@shared/i18n'
import { isBuiltApp } from '../runtime'
import { copyImageText, type OcrClipboard } from '../ocr/copy-image-text'
import { macOcrEngine, ocrHelperPath, windowsOcrEngine } from '../ocr/engines'

const systemClipboard: OcrClipboard<ClipboardItem> = {
  read: () => clipboard.read(),
  write: (items) => clipboard.write(items),
  make: (forms) => new ClipboardItem(forms),
  writeText: (text) => clipboard.writeText(text),
  clear: () => clipboard.clear()
}

export function copyTextOfImage(copyImage: () => void, say: (message: string, copied?: true) => void, reading?: () => void): void {
  const engine = process.platform === 'win32' ? windowsOcrEngine() : macOcrEngine(ocrHelperPath({ built: isBuiltApp(), resourcesPath: process.resourcesPath, appPath: app.getAppPath() }))
  void copyImageText({ copyImage, clipboard: systemClipboard, engine, language: getLanguage(), say, ...(reading ? { reading } : {}) })
}
