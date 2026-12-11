import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ BrowserWindow: class {}, session: {} }))

const { ExtensionVoice, sayScript, TTS_QUEUE_MAX } = await import('./extension-voice')
const { parseSpeak } = await import('@shared/extension-small-apis')

function rig(open?: () => Promise<never>) {
  let hear: (message: string) => void = () => {}
  const page = { run: vi.fn(async (_script: string): Promise<unknown> => undefined), onMessage: (listener: (message: string) => void) => void (hear = listener), onGone: () => {}, close: vi.fn() }
  const told: Array<[string | undefined, string]> = []
  const warn = vi.fn()
  const voice = new ExtensionVoice({ open: open ?? (async () => page), tell: (speaker, event) => void told.push([speaker.utteranceId, event['type'] as string]), warn })
  const say = (id: string, options: object = {}) => voice.speak({ profileId: 'default', extensionId: 'x', utteranceId: id }, parseSpeak('text', options))
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
  const report = (key: number, type: string) => hear(`lucium-tts:${JSON.stringify({ key, type })}`)
  return { voice, page, told, warn, say, settle, report }
}

describe('the speech of the extensions', () => {
  it('interrupts what is said, and cancels what waits, unless asked to wait', async () => {
    const { voice, told, say, settle } = rig()
    say('1')
    say('2', { enqueue: true })
    await settle()
    say('3')
    expect(told).toEqual([['1', 'interrupted'], ['2', 'cancelled']])
    expect(voice.isSpeaking()).toBe(true)
  })

  it('says one utterance after the other, and closes its page once there is nothing left', async () => {
    const { voice, page, told, say, settle, report } = rig()
    say('1')
    say('2', { enqueue: true })
    await settle()
    report(1, 'end')
    await settle()
    expect(page.close).not.toHaveBeenCalled()
    report(2, 'end')
    await settle()
    expect(told).toEqual([['1', 'end'], ['2', 'end']])
    expect(voice.isSpeaking()).toBe(false)
    expect(page.close).toHaveBeenCalledTimes(1)
  })

  it('says why when the page that speaks cannot be made', async () => {
    const { told, warn, say, settle } = rig(() => Promise.reject(new Error('no window')))
    say('1')
    await settle()
    expect(told).toEqual([['1', 'error']])
    expect(warn).toHaveBeenCalled()
  })

  it('stops an extension that left, and bounds what waits', async () => {
    const { voice, say, settle } = rig()
    say('0')
    for (let i = 0; i < TTS_QUEUE_MAX; i++) say(String(i), { enqueue: true })
    expect(() => say('too many', { enqueue: true })).toThrow('Too many utterances')
    voice.forget('x')
    await settle()
    expect(voice.isSpeaking()).toBe(false)
  })

  it('puts the text in the script as data', () => {
    const text = '");alert(1);//`${x} '
    const script = sayScript(1, parseSpeak(text, {}))
    const job = /const job = ([\s\S]*?)\n  const voices/.exec(script)![1]!
    expect(JSON.parse(job).text).toBe(text)
  })
})
