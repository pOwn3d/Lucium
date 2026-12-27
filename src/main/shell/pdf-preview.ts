// The preview of the print sheet: the PDF of the page, drawn by the PDF viewer of Chromium in a view of its own that is laid over the sheet. Its
// session is kept in memory and answers every request itself: the PDF is served from memory, nothing is written to disk and nothing leaves the computer.

import { session, WebContentsView, type View } from 'electron'

/** A view that shows a PDF held in memory. Whoever asked for it places it and destroys it. */
export interface PdfPreview {
  view: View
  show(pdf: Uint8Array, options: { grayscale: boolean }): Promise<void>
  /** Escape pressed while the preview has the keyboard. */
  onEscape(listener: () => void): void
  destroy(): void
}

const PARTITION = 'lucium-print-preview'
const HOST = 'https://print-preview.invalid/'
const GRAYSCALE = 'html { filter: grayscale(1) }'

/** The PDF each preview shows, by its address. */
const documents = new Map<string, Uint8Array>()
let made = 0

function previewSession(): Electron.Session {
  const own = session.fromPartition(PARTITION, { cache: false })
  if (!own.protocol.isProtocolHandled('https')) {
    const refused = (): Response => new Response('', { status: 404 })
    own.protocol.handle('https', (request) => {
      const pdf = documents.get(request.url.split('#')[0]!)
      return pdf ? new Response(new Uint8Array(pdf), { headers: { 'content-type': 'application/pdf' } }) : refused()
    })
    own.protocol.handle('http', refused)
    own.setPermissionCheckHandler(() => false)
    own.setPermissionRequestHandler((_contents, _permission, answer) => answer(false))
  }
  return own
}

export function createPdfPreview(): PdfPreview {
  const view = new WebContentsView({ webPreferences: { session: previewSession(), sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: false, webviewTag: false, plugins: true, spellcheck: false } })
  const contents = view.webContents
  // A link of the PDF goes nowhere: the preview only shows.
  contents.on('will-navigate', (event) => event.preventDefault())
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  const name = `${HOST}${++made}`
  let shown = ''
  let loads = 0
  return {
    view,
    async show(pdf, { grayscale }) {
      // A new address each time: the viewer would keep what it has under the same one.
      const address = `${name}-${++loads}.pdf`
      documents.delete(shown)
      documents.set(address, pdf)
      shown = address
      await contents.loadURL(`${address}#toolbar=0&view=FitH`)
      if (grayscale) await contents.insertCSS(GRAYSCALE)
    },
    onEscape(listener) {
      contents.on('before-input-event', (event, input) => {
        if (input.type !== 'keyDown' || input.key !== 'Escape') return
        event.preventDefault()
        listener()
      })
    },
    destroy() {
      documents.delete(shown)
      if (!contents.isDestroyed()) contents.close()
    }
  }
}
