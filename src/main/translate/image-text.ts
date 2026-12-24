// « Traduire le texte de l'image » / « Traduire une zone… » of one window: the picture is read on this machine by the system (main/ocr/), its lines are
// translated by the local engines, and the translation is laid over the picture where the page lets it. One picture at a time, held in memory only until
// the panel is left: neither the picture, its text nor its translation is kept, written or logged.

import { t, type Language } from '@shared/i18n'
import { imageShareScript, paintLinesScript, placeLines, readShare, removeLinesScript, showLinesScript, type Share } from '@shared/translate-image-script'
import { AUTO, TEXT_MAX_CHARS, type ImageTextView, type TextTranslation } from '@shared/translate-text'
import { OcrError, recognizeLines, type OcrLine, type OcrLineEngine } from '../ocr/recognize'

export interface ImageSource {
  /** Where on the viewport the picture is, or null when it cannot be told (the translation is then in the panel only). */
  frame: Share | null
  /** Runs a script in the translation world of the page. */
  run(code: string): Promise<unknown>
  picture(): Promise<Buffer | null>
}

export interface ImageTextDeps {
  engine(): OcrLineEngine
  language(): Language
  target(): string
  translate(text: string, from: string, to: string): Promise<TextTranslation>
}

/** The image the person right-clicked: where it is, in the page's translation world. Null when the page does not say. */
export async function imageFrame(run: (code: string) => Promise<unknown>, at: { x: number; y: number }): Promise<Share | null> {
  try {
    return readShare(await run(imageShareScript(at.x, at.y)))
  } catch (error) {
    console.warn('[translate] the page did not say where the image is:', error instanceof Error ? error.name : typeof error)
    return null
  }
}

interface Session {
  source: ImageSource
  lines: OcrLine[]
  view: ImageTextView
  done: Promise<void>
}

export class ImageTextTranslation {
  private session: Session | null = null

  constructor(private readonly deps: ImageTextDeps) {}

  /** Reads and translates a picture. The view answers when both are over (`view`). */
  start(source: ImageSource): void {
    this.hide()
    const session: Session = { source, lines: [], view: { state: 'reading', message: '', recognized: '', translation: null, target: this.deps.target(), overlaid: false }, done: Promise.resolve() }
    this.session = session
    session.done = this.read(session)
  }

  /** What the panel shows, once the work under way is over; null when no picture is held. */
  async view(): Promise<ImageTextView | null> {
    const session = this.session
    if (!session) return null
    await session.done
    return this.session === session ? session.view : null
  }

  /** Another pair chosen, or a model just installed: the text already read is translated again. */
  async translate(from: string, to: string): Promise<ImageTextView | null> {
    const session = this.session
    if (!session) return null
    await session.done
    if (this.session === session && session.view.state === 'ready') {
      session.done = this.turnInto(session, from, to)
      await session.done
    }
    return this.view()
  }

  /** « Traduit » / « Original »: the translation over the page, shown or hidden. */
  async show(translated: boolean): Promise<boolean> {
    const session = this.session
    if (!session?.view.overlaid) return false
    return (await this.run(session, showLinesScript(translated))) === true
  }

  /** The panel is left: what was laid over the page goes, and the picture is forgotten. */
  hide(): void {
    const session = this.session
    this.session = null
    if (session?.view.overlaid) void this.run(session, removeLinesScript())
  }

  private async run(session: Session, code: string): Promise<unknown> {
    try {
      return await session.source.run(code)
    } catch (error) {
      console.warn('[translate] the page did not answer the image translation:', error instanceof Error ? error.name : typeof error)
      return null
    }
  }

  private async read(session: Session): Promise<void> {
    try {
      const png = await session.source.picture()
      if (!png) throw new OcrError('unavailable')
      session.lines = await recognizeLines(png, this.deps.language(), this.deps.engine())
    } catch (error) {
      console.warn('[translate] the text of a picture was not read:', error instanceof Error ? error.message : typeof error)
      const kind = error instanceof OcrError ? error.kind : 'failed'
      const key = kind === 'too-large' ? 'browser.image-trop-grande' : kind === 'no-language' ? 'browser.image-sans-langue' : 'translate.image-failed'
      session.view = { ...session.view, state: 'failed', message: t(key) }
      return
    }
    if (session.lines.length === 0) {
      session.view = { ...session.view, state: 'empty' }
      return
    }
    session.view = { ...session.view, state: 'ready', recognized: session.lines.map((line) => line.text).join('\n').slice(0, TEXT_MAX_CHARS) }
    await this.turnInto(session, AUTO, session.view.target)
  }

  private async turnInto(session: Session, from: string, to: string): Promise<void> {
    const translation = await this.deps.translate(session.view.recognized, from, to)
    if (this.session !== session) return
    const painted = translation.ok ? await this.paint(session, translation.text.split('\n')) : false
    if (!painted && session.view.overlaid) await this.run(session, removeLinesScript())
    // Left while it was painted: nothing stays on the page.
    if (this.session !== session) {
      if (painted) await this.run(session, removeLinesScript())
      return
    }
    session.view = { ...session.view, translation, target: to, overlaid: painted }
  }

  /** Each translated line over the line it was read from; not at all when they cannot be matched one for one. */
  private async paint(session: Session, texts: readonly string[]): Promise<boolean> {
    const { frame } = session.source
    if (!frame || texts.length !== session.lines.length) return false
    const lines = session.lines.map((line, i) => ({ ...line, text: texts[i]! }))
    return (await this.run(session, paintLinesScript(placeLines(frame, lines)))) === true
  }
}
