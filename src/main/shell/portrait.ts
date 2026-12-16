import { BrowserWindow, nativeImage } from 'electron'
import { portraitLayout, portraitScript } from '@shared/portrait'

const DRAW_TIMEOUT_MS = 8000
const PNG_URL = 'data:image/png;base64,'

/**
 * Sets a capture on the portrait canvas (see shared/portrait.ts) and answers the PNG of the result, or null for an empty capture.
 * The canvas is drawn by a blank page in a window that is never shown: its size is the canvas's, whatever the size of the screen.
 */
export async function renderPortrait(png: Buffer, color: string | null): Promise<Buffer | null> {
  const layout = portraitLayout(nativeImage.createFromBuffer(png).getSize())
  if (!layout) return null
  const window = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: false, webviewTag: false } })
  let timer: NodeJS.Timeout | undefined
  try {
    const late = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('the portrait was never drawn')), DRAW_TIMEOUT_MS)
    })
    const draw = async (): Promise<unknown> => {
      await window.loadURL('about:blank')
      return window.webContents.executeJavaScript(portraitScript(`${PNG_URL}${png.toString('base64')}`, layout, color))
    }
    const drawn = await Promise.race([draw(), late])
    if (typeof drawn !== 'string' || !drawn.startsWith(PNG_URL)) throw new Error('the portrait is not a PNG')
    return Buffer.from(drawn.slice(PNG_URL.length), 'base64')
  } finally {
    clearTimeout(timer)
    window.destroy()
  }
}
