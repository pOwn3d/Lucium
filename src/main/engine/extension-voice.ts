// chrome.tts and chrome.fontSettings.getFontList. A worker of an extension has neither speech nor fonts: both are asked of a page Lucium makes
// for the occasion, never shown, in a session of its own that holds nothing and reaches no server, and closed as soon as it has answered. Only
// the voices of the computer are used. The queue of what is to be said is here, one utterance in the page at a time.

import { BrowserWindow, session } from 'electron'
import { fontList, isFinalTtsEvent, ttsVoices, TTS_EVENT_TYPES, type SpeakRequest, type SystemVoice } from '@shared/extension-small-apis'

/** What the queue and the font list need of the page: run a script of ours in it, hear what it reports, close it. */
export interface HelperPage {
  run(script: string): Promise<unknown>
  onMessage(listener: (message: string) => void): void
  onGone(listener: () => void): void
  close(): void
}

const HELPER_ADDRESS = 'https://extension-helper.invalid/'
const MARK = 'lucium-tts:'
/** More than this waiting to be said is a loop of an extension, not a text to read. */
export const TTS_QUEUE_MAX = 100

export async function openHelperPage(): Promise<HelperPage> {
  const own = session.fromPartition('lucium-extension-helper', { cache: false })
  // Every request of this session is answered here with an empty page: nothing leaves the computer through it.
  if (!own.protocol.isProtocolHandled('https')) own.protocol.handle('https', () => new Response('<!doctype html><meta charset="utf-8">', { headers: { 'content-type': 'text/html' } }))
  own.setPermissionCheckHandler((_contents, permission) => (permission as string) === 'local-fonts')
  own.setPermissionRequestHandler((_contents, permission, answer) => answer((permission as string) === 'local-fonts'))
  const window = new BrowserWindow({ show: false, width: 100, height: 100, skipTaskbar: true, webPreferences: { session: own, sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false } })
  const contents = window.webContents
  contents.on('will-navigate', (event) => event.preventDefault())
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  try {
    await window.loadURL(HELPER_ADDRESS)
  } catch (error) {
    window.destroy()
    throw error
  }
  return {
    run: (script) => contents.executeJavaScript(script, true),
    onMessage: (listener) => void contents.on('console-message', (event) => listener(event.message)),
    onGone: (listener) => void contents.once('render-process-gone', listener),
    close: () => {
      if (!window.isDestroyed()) window.destroy()
    }
  }
}

const VOICES_SCRIPT = `new Promise((resolve) => {
  const read = () => speechSynthesis.getVoices().map((v) => ({ name: v.name, lang: v.lang, localService: v.localService }))
  if (read().length > 0) return resolve(read())
  speechSynthesis.addEventListener('voiceschanged', () => resolve(read()), { once: true })
  setTimeout(() => resolve(read()), 2000)
})`

const FONTS_SCRIPT = `queryLocalFonts().then((faces) => faces.map((face) => face.family))`

/** The text and the options go in as JSON: nothing an extension wrote is ever read as code. */
export const sayScript = (key: number, request: SpeakRequest): string => `(async () => {
  const job = ${JSON.stringify({ key, ...request })}
  const voices = await ${VOICES_SCRIPT}
  const local = voices.length > 0 ? speechSynthesis.getVoices().filter((v) => v.localService) : []
  const tell = (type, more) => console.log('${MARK}' + JSON.stringify({ key: job.key, type, ...more }))
  const wanted = job.voiceName ? local.find((v) => v.name === job.voiceName)
    : job.lang ? local.find((v) => v.lang === job.lang) || local.find((v) => v.lang.split('-')[0] === job.lang.split('-')[0])
    : local.find((v) => v.default) || local[0]
  if (!wanted) return tell('error', { errorMessage: 'No voice of this computer matches.' })
  const utterance = new SpeechSynthesisUtterance(job.text)
  utterance.voice = wanted
  utterance.lang = wanted.lang
  for (const name of ['rate', 'pitch', 'volume']) if (typeof job[name] === 'number') utterance[name] = job[name]
  utterance.onstart = () => tell('start', { charIndex: 0 })
  utterance.onend = () => tell('end', { charIndex: job.text.length })
  utterance.onerror = (event) => tell('error', { errorMessage: String(event.error) })
  utterance.onboundary = (event) => tell(event.name === 'sentence' ? 'sentence' : 'word', { charIndex: event.charIndex, length: event.charLength })
  // Kept by the window: an utterance nothing holds can be collected before its end, which is then never told.
  window.held = utterance
  speechSynthesis.speak(utterance)
})()`

/** Who spoke, and the number its own context gave the utterance, to hear what becomes of it (`undefined`: it did not ask). */
export interface Speaker {
  profileId: string
  extensionId: string
  utteranceId?: string
}

interface Job extends Speaker {
  key: number
  request: SpeakRequest
  paused: boolean
}

export class ExtensionVoice {
  private page: Promise<HelperPage> | null = null
  /** The readings of voices and fonts under way: the page stays open for them. */
  private reading = 0
  private current: Job | null = null
  private queue: Job[] = []
  private next = 0
  private paused = false

  constructor(
    private readonly deps: {
      open: () => Promise<HelperPage>
      tell: (speaker: Speaker, event: Record<string, unknown>) => void
      warn: (...args: unknown[]) => void
    }
  ) {}

  async fonts(): Promise<Array<{ fontId: string; displayName: string }>> {
    return fontList(await this.read(FONTS_SCRIPT))
  }

  async voices(): Promise<unknown[]> {
    return ttsVoices((await this.read(VOICES_SCRIPT)) as SystemVoice[])
  }

  speak(speaker: Speaker, request: SpeakRequest): void {
    const unknown = request.requiredEventTypes.filter((type) => !(TTS_EVENT_TYPES as readonly string[]).includes(type))
    // No voice here reports these: as on the platform, a request that requires them finds no voice.
    if (unknown.length > 0) {
      this.report({ ...speaker, key: ++this.next, request, paused: false }, 'error', { errorMessage: 'No voice of this computer matches.' })
      return
    }
    if (!request.enqueue) this.stop()
    if (this.queue.length >= TTS_QUEUE_MAX) throw new Error('Too many utterances are waiting to be spoken.')
    this.queue.push({ ...speaker, key: ++this.next, request, paused: false })
    this.pump()
  }

  stop(): void {
    const current = this.current
    const waiting = this.queue.splice(0)
    this.current = null
    this.paused = false
    if (current) {
      this.report(current, 'interrupted')
      this.command('speechSynthesis.cancel()')
    }
    for (const job of waiting) this.report(job, 'cancelled')
    this.release()
  }

  /** An extension that left (switched off, removed) says nothing more. */
  forget(extensionId: string, profileId?: string): void {
    const its = (job: Job): boolean => job.extensionId === extensionId && (profileId === undefined || job.profileId === profileId)
    this.queue = this.queue.filter((job) => !its(job))
    if (this.current && its(this.current)) {
      this.current = null
      this.paused = false
      this.command('speechSynthesis.cancel()')
      this.pump()
    }
    this.release()
  }

  pause(): void {
    if (this.paused) return
    this.paused = true
    if (!this.current) return
    this.command('speechSynthesis.pause()')
    this.report(this.current, 'pause')
  }

  resume(): void {
    if (!this.paused) return
    this.paused = false
    if (!this.current) return this.pump()
    this.command('speechSynthesis.resume()')
    this.report(this.current, 'resume')
  }

  isSpeaking(): boolean {
    return this.current !== null
  }

  private report(job: Job, type: string, more: Record<string, unknown> = {}): void {
    if (job.utteranceId === undefined) return
    const { desiredEventTypes } = job.request
    // The last event always goes: the context lets its listener go on it.
    const wanted = desiredEventTypes.length === 0 || desiredEventTypes.includes(type)
    if (!wanted && !isFinalTtsEvent(type)) return
    this.deps.tell(job, { type, ...more, isFinalEvent: isFinalTtsEvent(type), ...(wanted ? {} : { silent: true }) })
  }

  private pump(): void {
    if (this.current || this.paused) return
    const job = this.queue.shift()
    if (!job) return this.release()
    this.current = job
    this.open()
      .then((page) => (this.current === job ? page.run(sayScript(job.key, job.request)) : undefined))
      .catch((error: unknown) => {
        this.deps.warn(`[tts] an utterance of ${job.extensionId} could not be spoken:`, error)
        this.ended(job, 'error', { errorMessage: 'The text could not be spoken.' })
      })
  }

  private ended(job: Job, type: string, more: Record<string, unknown>): void {
    if (this.current !== job) return
    this.current = null
    this.report(job, type, more)
    this.pump()
  }

  private heard(message: string): void {
    if (!message.startsWith(MARK)) return
    const { key, type, ...more } = JSON.parse(message.slice(MARK.length)) as { key: number; type: string } & Record<string, unknown>
    const job = this.current
    if (!job || job.key !== key) return
    if (isFinalTtsEvent(type)) this.ended(job, type, more)
    else this.report(job, type, more)
  }

  private open(): Promise<HelperPage> {
    if (this.page) return this.page
    const page = this.deps.open().then((opened) => {
      opened.onMessage((message) => this.heard(message))
      opened.onGone(() => {
        if (this.page !== page) return
        this.deps.warn('[tts] the page that speaks for the extensions is gone')
        opened.close()
        this.page = null
        if (this.current) this.ended(this.current, 'error', { errorMessage: 'The text could not be spoken.' })
      })
      return opened
    })
    this.page = page
    // A page that could not be made is not kept: the next request tries again.
    page.catch(() => {
      if (this.page === page) this.page = null
    })
    return page
  }

  private async read(script: string): Promise<unknown> {
    this.reading++
    try {
      return await (await this.open()).run(script)
    } finally {
      this.reading--
      this.release()
    }
  }

  private command(script: string): void {
    this.page?.then((page) => page.run(script)).catch((error: unknown) => this.deps.warn(`[tts] ${script} failed:`, error))
  }

  /** Nothing left to say or to read: the page is closed, a window nobody sees must not stay. */
  private release(): void {
    const page = this.page
    if (!page || this.current || this.queue.length > 0 || this.reading > 0) return
    this.page = null
    // After the commands already queued on the same page (a cancel).
    page.then((opened) => queueMicrotask(() => opened.close())).catch((error: unknown) => this.deps.warn('[tts] there is no page to close:', error))
  }
}
