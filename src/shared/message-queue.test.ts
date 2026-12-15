import { describe, expect, it } from 'vitest'
import { dismissMessage, MESSAGE_LINE_MAX, MESSAGE_STACK_MAX, messageDurationMs, oneLine, pushMessage, type Message } from './message-queue'

const say = (id: number, text = `message ${id}`, more: Partial<Message> = {}): Message => ({ id, text, ...more })

describe('the line of a message', () => {
  it('keeps a text of sixty characters as it is, and cuts a longer one to sixty with an ellipsis', () => {
    const sixty = 'a'.repeat(MESSAGE_LINE_MAX)
    expect(oneLine(sixty)).toBe(sixty)
    const cut = oneLine('a'.repeat(MESSAGE_LINE_MAX + 20))
    expect(cut).toHaveLength(MESSAGE_LINE_MAX)
    expect(cut.endsWith('…')).toBe(true)
  })

  it('is one line: a break or a run of spaces becomes one space', () => {
    expect(oneLine('  Onglet archivé\n  \tà la fin ')).toBe('Onglet archivé à la fin')
  })
})

describe('the stack of messages', () => {
  it('puts the newest at the bottom and keeps three at most, the oldest leaving first', () => {
    let stack: Message[] = []
    for (let id = 1; id <= MESSAGE_STACK_MAX + 1; id++) stack = pushMessage(stack, say(id))
    expect(stack.map((one) => one.id)).toEqual([2, 3, 4])
  })

  it('replaces a message of the same id where it stands, without pushing another out', () => {
    const full = [say(1), say(2), say(3)]
    const next = pushMessage(full, say(2, 'Actualisation : 4 sur 9'))
    expect(next.map((one) => one.id)).toEqual([1, 2, 3])
    expect(next[1]!.text).toBe('Actualisation : 4 sur 9')
  })

  it('draws every text on one line', () => {
    expect(pushMessage([], say(1, 'x'.repeat(200)))[0]!.text).toHaveLength(MESSAGE_LINE_MAX)
  })

  it('lets go of the message that was closed, and of none other', () => {
    expect(dismissMessage([say(1), say(2)], 1).map((one) => one.id)).toEqual([2])
    expect(dismissMessage([say(1)], 9)).toHaveLength(1)
  })
})

describe('the time of a message', () => {
  it('is five seconds, eight with an action', () => {
    expect(messageDurationMs(say(1))).toBe(5000)
    expect(messageDurationMs(say(1, 'x', { action: 'Annuler' }))).toBe(8000)
  })
})
