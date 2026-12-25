// The picker of what to share, as the main process keeps it: the questions that wait for the sheet, and the two channels the sheet talks through. The interface
// is not trusted, so each test below is a way a message could be wrong: a question that is not asked, one that is answered twice, a source that was not offered,
// a sound that was not offered, pictures asked again, a sender that is not the window's interface.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShareChoice } from '@shared/display-media'
import { Channel } from '@shared/ipc'
import { PERMISSION_ARM_MS } from '@shared/permissions'
import type { ShareAnswer } from '../engine/port-page-events'
import { registerSharePickerIpc, ShareQuestions, SHARE_THUMBNAIL_IDS_MAX } from './share-picker'

const CHOICES: ShareChoice[] = [
  { id: 'screen:1:0', kind: 'screen', label: 'Écran entier' },
  { id: 'window:5:0', kind: 'window', label: 'Notes' }
]
const ASK = { site: 'meet.example', choices: CHOICES, initialId: 'screen:1:0', lastId: null, audioKinds: ['screen' as const] }

/** A question of the page `p1`, and what it resolved with. */
function ask(options: { platform?: string; audioRequested?: boolean; thumbnails?: (ids: string[]) => Promise<Record<string, string>>; choices?: ShareChoice[]; pageId?: string; early?: boolean } = {}) {
  const questions = new ShareQuestions()
  const answers: Array<ShareAnswer | null> = []
  const request = questions.add(options.pageId ?? 'p1', { ...ASK, choices: options.choices ?? CHOICES }, { platform: options.platform ?? 'win32', audioRequested: options.audioRequested ?? true, thumbnails: options.thumbnails ?? (async () => ({})), resolve: (a) => void answers.push(a) })
  // The sheet answers once it has been open for PERMISSION_ARM_MS: the tests below answer after that, but for the ones that ask for `early`.
  if (!options.early) vi.advanceTimersByTime(PERMISSION_ARM_MS)
  return { questions, request, answers }
}

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }))
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the answer of the sheet', () => {
  it('gives the page the source picked, once', () => {
    const { questions, request, answers } = ask()
    expect(questions.answer(request.id, 'window:5:0', false)).toBe(true)
    expect(questions.answer(request.id, 'screen:1:0', false)).toBe(false)
    expect(answers).toEqual([{ id: 'window:5:0', audio: false }])
  })

  it('ignores a question it does not wait for: another id, no id, an id that is not text', () => {
    const { questions, answers } = ask()
    for (const id of ['share-99', '', undefined, null, 7, {}]) expect(questions.answer(id, 'screen:1:0', false)).toBe(false)
    expect(answers).toEqual([])
  })

  it('ignores a source that was not offered, and keeps the question open for the next answer', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { questions, request, answers } = ask()
    for (const picked of ['window:999:0', 'screen:2:0', '', undefined, null, 5, ['screen:1:0'], { id: 'screen:1:0' }]) expect(questions.answer(request.id, picked, false)).toBe(false)
    expect(answers).toEqual([])
    expect(questions.has(request.id)).toBe(true)
    expect(warn).toHaveBeenCalled()
    expect(questions.answer(request.id, 'screen:1:0', false)).toBe(true)
    expect(answers).toEqual([{ id: 'screen:1:0', audio: false }])
  })

  it('keeps the sound only for a display, when the page asked and the system gives it, and the answer says exactly true', () => {
    const withAudio = (platform: string, audioRequested: boolean, picked: string, audio: unknown): boolean | undefined => {
      const { questions, request, answers } = ask({ platform, audioRequested })
      questions.answer(request.id, picked, audio)
      return answers[0]?.audio
    }
    expect(withAudio('win32', true, 'screen:1:0', true)).toBe(true)
    expect(withAudio('win32', true, 'window:5:0', true)).toBe(false)
    expect(withAudio('win32', false, 'screen:1:0', true)).toBe(false)
    expect(withAudio('darwin', true, 'screen:1:0', true)).toBe(false)
    expect(withAudio('linux', true, 'screen:1:0', true)).toBe(false)
    for (const odd of ['true', 1, {}, null, undefined]) expect(withAudio('win32', true, 'screen:1:0', odd)).toBe(false)
  })
})

describe('the wait before the sheet answers', () => {
  it('ignores an answer that comes before PERMISSION_ARM_MS and keeps the question open', () => {
    const { questions, request, answers } = ask({ early: true })
    expect(questions.answer(request.id, 'screen:1:0', false)).toBe(false)
    vi.advanceTimersByTime(PERMISSION_ARM_MS - 1)
    expect(questions.answer(request.id, 'screen:1:0', false)).toBe(false)
    expect(answers).toEqual([])
    expect(questions.has(request.id)).toBe(true)
    vi.advanceTimersByTime(1)
    expect(questions.answer(request.id, 'window:5:0', false)).toBe(true)
    expect(answers).toEqual([{ id: 'window:5:0', audio: false }])
  })

  it('refuses at once, even during the wait', () => {
    const { questions, request, answers } = ask({ early: true })
    questions.cancel(request.id)
    expect(answers).toEqual([null])
  })
})

describe('a question that ends without an answer', () => {
  it('refuses the share when it is cancelled, once, and an answer that comes after changes nothing', () => {
    const { questions, request, answers } = ask()
    questions.cancel(request.id)
    questions.cancel(request.id)
    expect(questions.answer(request.id, 'screen:1:0', false)).toBe(false)
    expect(answers).toEqual([null])
  })

  it('refuses the shares of a page that is gone, and only its own', () => {
    const questions = new ShareQuestions()
    const answers: Array<[string, ShareAnswer | null]> = []
    const options = (page: string) => ({ platform: 'win32', audioRequested: false, thumbnails: async () => ({}), resolve: (a: ShareAnswer | null) => void answers.push([page, a]) })
    const gone = questions.add('p1', ASK, options('p1'))
    const kept = questions.add('p2', ASK, options('p2'))
    expect(questions.cancelOf('p1')).toEqual([gone.id])
    expect(answers).toEqual([['p1', null]])
    expect(questions.has(kept.id)).toBe(true)
    questions.cancelAll()
    expect(answers).toEqual([['p1', null], ['p2', null]])
  })
})

describe('the pictures', () => {
  it('draws only the sources that were offered, for a question that waits, and at most the limit', async () => {
    const drawn = vi.fn(async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, `data:${id}`])))
    const many: ShareChoice[] = Array.from({ length: SHARE_THUMBNAIL_IDS_MAX + 10 }, (_, i) => ({ id: `window:${i}:0`, kind: 'window', label: `W${i}` }))
    const { questions, request } = ask({ thumbnails: drawn, choices: many })
    const asked = ['window:1:0', 'window:99999:0', 7, ...many.map((c) => c.id)]
    const got = await questions.thumbnails(request.id, asked)
    expect(drawn).toHaveBeenCalledTimes(1)
    const ids = drawn.mock.calls[0]![0]
    expect(ids).toHaveLength(SHARE_THUMBNAIL_IDS_MAX)
    expect(ids).not.toContain('window:99999:0')
    expect(Object.keys(got)).toHaveLength(SHARE_THUMBNAIL_IDS_MAX)
  })

  it('draws nothing for a question that is not asked, a request that is not a list, and a list of nothing offered', async () => {
    const drawn = vi.fn(async () => ({}))
    const { questions, request } = ask({ thumbnails: drawn })
    expect(await questions.thumbnails('share-99', ['screen:1:0'])).toEqual({})
    expect(await questions.thumbnails(7, ['screen:1:0'])).toEqual({})
    expect(await questions.thumbnails(request.id, 'screen:1:0')).toEqual({})
    expect(drawn).not.toHaveBeenCalled()
    expect(await questions.thumbnails(request.id, ['window:404:0'])).toEqual({})
    expect(drawn).not.toHaveBeenCalled()
  })

  it('draws once: a second request does not capture again', async () => {
    const drawn = vi.fn(async () => ({ 'screen:1:0': 'data:image/jpeg;base64,AA' }))
    const { questions, request } = ask({ thumbnails: drawn })
    expect(await questions.thumbnails(request.id, ['screen:1:0'])).toEqual({ 'screen:1:0': 'data:image/jpeg;base64,AA' })
    expect(await questions.thumbnails(request.id, ['screen:1:0'])).toEqual({})
    expect(drawn).toHaveBeenCalledTimes(1)
  })

  it('says in the log, without any title, that the system could not draw them, and gives none', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { questions, request } = ask({ thumbnails: async () => Promise.reject(new Error('capture refused')) })
    expect(await questions.thumbnails(request.id, ['window:5:0'])).toEqual({})
    expect(warn).toHaveBeenCalledWith('[share-picker] the previews could not be drawn:', 'capture refused')
    expect(JSON.stringify(warn.mock.calls)).not.toContain('Notes')
  })

  it('gives none when the share was answered while they were drawn', async () => {
    let release: (pictures: Record<string, string>) => void = () => {}
    const { questions, request } = ask({ thumbnails: () => new Promise((resolve) => (release = resolve)) })
    const pending = questions.thumbnails(request.id, ['screen:1:0'])
    questions.cancel(request.id)
    release({ 'screen:1:0': 'data:x' })
    expect(await pending).toEqual({})
  })
})

describe('the channels of the sheet', () => {
  function wired(trusted: boolean) {
    const handlers = new Map<string, (event: { sender: object }, ...args: unknown[]) => unknown>()
    const ipc = { on: (channel: string, listener: never) => void handlers.set(channel, listener), handle: (channel: string, listener: never) => void handlers.set(channel, listener) }
    const host = { answerShare: vi.fn(), shareThumbnails: vi.fn(async () => ({ 'screen:1:0': 'data:x' })) }
    registerSharePickerIpc(ipc, () => trusted, host)
    return { host, call: (channel: string, ...args: unknown[]) => handlers.get(channel)!({ sender: {} }, ...args) }
  }

  it('hands the answer and the request for pictures to the window, as the interface sent them', async () => {
    const { host, call } = wired(true)
    call(Channel.answerShare, 'share-1', 'screen:1:0', true)
    expect(host.answerShare).toHaveBeenCalledWith('share-1', 'screen:1:0', true)
    expect(await call(Channel.shareThumbnails, 'share-1', ['screen:1:0'])).toEqual({ 'screen:1:0': 'data:x' })
    expect(host.shareThumbnails).toHaveBeenCalledWith('share-1', ['screen:1:0'])
  })

  it('ignores a sender that is not an interface of the window, for both channels', async () => {
    const { host, call } = wired(false)
    call(Channel.answerShare, 'share-1', 'screen:1:0', true)
    expect(await call(Channel.shareThumbnails, 'share-1', ['screen:1:0'])).toEqual({})
    expect(host.answerShare).not.toHaveBeenCalled()
    expect(host.shareThumbnails).not.toHaveBeenCalled()
  })
})
