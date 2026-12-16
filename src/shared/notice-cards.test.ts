import { describe, expect, it } from 'vitest'
import { EMPTY_CARD_RING, NOTICE_CARDS_MAX, addCard, cardPosition, currentCard, nextCard, removeCard, type CardRing } from './notice-cards'

interface Card { id: number; message: string; detail?: string }
const card = (id: number, message = `m${id}`): Card => ({ id, message, detail: 'd' })
const ring = (...ids: number[]): CardRing<Card> => ids.reduce<CardRing<Card>>((r, id) => addCard(r, card(id)), EMPTY_CARD_RING)
const ids = (r: CardRing<Card>): number[] => r.cards.map((one) => one.id)

describe('the cards that wait their turn', () => {
  it('keeps the first on screen while others join, and counts them', () => {
    expect(currentCard(ring(1, 2))?.id).toBe(1)
    expect(cardPosition(ring(1))).toBeUndefined()
    expect(cardPosition(ring(1, 2))).toEqual({ current: 1, total: 2 })
  })

  it('does not count twice a notice that says the same thing', () => {
    const again = addCard(ring(1, 2), card(3, 'm1'))
    expect(ids(again)).toEqual([3, 2])
  })

  it('turns round, and loses none', () => {
    const turned = nextCard(ring(1, 2))
    expect(cardPosition(turned)).toEqual({ current: 2, total: 2 })
    expect(currentCard(nextCard(turned))?.id).toBe(1)
    expect(ids(turned)).toEqual([1, 2])
  })

  it('gives the place of a card that goes to the one that followed', () => {
    expect(currentCard(removeCard(ring(1, 2, 3), 1))?.id).toBe(2)
    expect(currentCard(removeCard(nextCard(ring(1, 2)), 2))?.id).toBe(1)
    expect(currentCard(removeCard(nextCard(ring(1, 2, 3)), 1))?.id).toBe(2)
    expect(currentCard(removeCard(ring(1), 1))).toBeUndefined()
  })

  it('stops at the limit and never takes the card on screen away', () => {
    let full = ring(...Array.from({ length: NOTICE_CARDS_MAX }, (_, i) => i + 1))
    full = addCard(full, card(100))
    expect(full.cards).toHaveLength(NOTICE_CARDS_MAX)
    expect(currentCard(full)?.id).toBe(1)
    const last = { ...ring(1, 2, 3, 4, 5), index: 4 }
    expect(currentCard(addCard(last, card(100)))?.id).toBe(5)
  })
})
