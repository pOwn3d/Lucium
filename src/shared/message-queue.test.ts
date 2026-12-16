import { describe, expect, it } from 'vitest'
import { dismissMessage, MESSAGE_LINE_MAX, MESSAGE_STACK_MAX, messageDurationMs, oneLine, pushMessage, toastMessage, type Message } from './message-queue'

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
  it('is five seconds, ten with an action', () => {
    expect(messageDurationMs(say(1))).toBe(5000)
    expect(messageDurationMs(say(1, 'x', { action: 'Annuler' }))).toBe(10_000)
  })
})

describe('the message of a notice of the shell', () => {
  it('says its words, joined to their second line, and carries both buttons and the progress', () => {
    const message = toastMessage({ id: 4, message: 'Actualisation', detail: '3 sur 9', action: 'Arrêter', secondAction: 'Voir', durationMs: 8000, progress: { done: 3, total: 9 } })
    expect(message).toEqual({ id: 4, text: 'Actualisation · 3 sur 9', action: 'Arrêter', second: 'Voir', progress: { done: 3, total: 9 } })
  })

  it('keeps the second action as the cross when the notice says so, and nothing it does not have', () => {
    expect(toastMessage({ id: 5, message: 'Rendu sans carte graphique', action: 'Relancer', secondAction: 'Ne plus me le dire', secondAsCross: true, durationMs: 30000 })).toEqual({
      id: 5,
      text: 'Rendu sans carte graphique',
      action: 'Relancer',
      second: 'Ne plus me le dire',
      secondAsCross: true
    })
    expect(toastMessage({ id: 6, message: 'Copié', durationMs: 5000 })).toEqual({ id: 6, text: 'Copié' })
  })

  it('is cut to one line by the stack, and keeps the whole sentence for the screen reader', () => {
    const long = 'a'.repeat(MESSAGE_LINE_MAX + 20)
    const [shown] = pushMessage([], toastMessage({ id: 7, message: long, durationMs: 5000 }))
    expect(shown!.text).toHaveLength(MESSAGE_LINE_MAX)
    expect(shown!.full).toBe(long)
    expect(pushMessage([], say(8, 'Copié'))[0]!.full).toBeUndefined()
  })
})

describe('a notice drawn as a card (board B15)', () => {
  it('has a title, lines and a button; without either, or while a job goes on, it stays a line at the foot', () => {
    const base = { id: 1, message: 'Titre', durationMs: 5000 }
    expect(toastMessage({ ...base, detail: 'Deux lignes', action: 'Voir' })).toMatchObject({ text: 'Titre', body: 'Deux lignes' })
    expect(toastMessage({ ...base, detail: 'Deux lignes' }).body).toBeUndefined()
    expect(toastMessage({ ...base, action: 'Voir' }).body).toBeUndefined()
    expect(toastMessage({ ...base, detail: '3 sur 9', action: 'Arrêter', progress: { done: 3, total: 9 } }).body).toBeUndefined()
  })
})
