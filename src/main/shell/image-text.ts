// The wiring of « Copy Text from Image » (main/ocr/) to Electron: the clipboard, and the engine of this system.

import { app, clipboard, ClipboardItem } from 'electron'
import { getLanguage } from '@shared/i18n'
import { isBuiltApp } from '../runtime'
import { copyImageText, grabImage, type OcrClipboard } from '../ocr/copy-image-text'
import { macOcrEngine, macOcrLineEngine, ocrHelperPath, windowsOcrEngine, windowsOcrLineEngine } from '../ocr/engines'
import type { OcrLineEngine } from '../ocr/recognize'

const systemClipboard: OcrClipboard<ClipboardItem> = {
  read: () => clipboard.read(),
  write: (items) => clipboard.write(items),
  make: (forms) => new ClipboardItem(forms),
  writeText: (text) => clipboard.writeText(text),
  clear: () => clipboard.clear()
}

const macHelper = (): string => ocrHelperPath({ built: isBuiltApp(), resourcesPath: process.resourcesPath, appPath: app.getAppPath() })

export const systemLineEngine = (): OcrLineEngine => (process.platform === 'win32' ? windowsOcrLineEngine() : macOcrLineEngine(macHelper()))

/** The image right-clicked, taken as Chromium copies it, the clipboard put back as it was. */
export const imageOfClick = (copyImage: () => void): Promise<Buffer> => grabImage({ copyImage, clipboard: systemClipboard })

export function copyTextOfImage(copyImage: () => void, say: (message: string, copied?: true) => void, reading?: () => void): void {
  const engine = process.platform === 'win32' ? windowsOcrEngine() : macOcrEngine(macHelper())
  void copyImageText({ copyImage, clipboard: systemClipboard, engine, language: getLanguage(), say, ...(reading ? { reading } : {}) })
}
