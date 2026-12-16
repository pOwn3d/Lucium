// The card notices that wait their turn (board B15): one is on screen, « 1 sur 2 · Message suivant » walks the others, and none is lost to the next one.
// Kept in memory only, never written: a notice of a private window goes with its window.

/** The most cards kept: beyond it the oldest of those that are not on screen goes. */
export const NOTICE_CARDS_MAX = 5

/** The cards in the order they came, and the one on screen. */
export interface CardRing<T> {
  readonly cards: readonly T[]
  readonly index: number
}

interface Card {
  id: number
  message: string
  detail?: string
}

export const EMPTY_CARD_RING: CardRing<never> = { cards: [], index: 0 }

export const currentCard = <T>(ring: CardRing<T>): T | undefined => ring.cards[ring.index]

/** The ring with `card` at the end; a card that says the same thing is replaced where it stands, so that a notice said twice is not counted twice. */
export function addCard<T extends Card>(ring: CardRing<T>, card: T): CardRing<T> {
  const same = ring.cards.findIndex((one) => one.message === card.message && one.detail === card.detail)
  if (same >= 0) return { ...ring, cards: ring.cards.map((one, i) => (i === same ? card : one)) }
  const cards = [...ring.cards, card]
  if (cards.length <= NOTICE_CARDS_MAX) return { ...ring, cards }
  const oldest = ring.index === 0 ? 1 : 0
  cards.splice(oldest, 1)
  return { cards, index: oldest < ring.index ? ring.index - 1 : ring.index }
}

/** The ring without the card of `id`: when it was on screen, the one that followed takes its place. */
export function removeCard<T extends Card>(ring: CardRing<T>, id: number): CardRing<T> {
  const at = ring.cards.findIndex((one) => one.id === id)
  if (at < 0) return ring
  const cards = ring.cards.filter((_, i) => i !== at)
  const index = at < ring.index ? ring.index - 1 : ring.index
  return { cards, index: index < cards.length ? index : 0 }
}

/** The ring turned to the following card, round to the first after the last. */
export const nextCard = <T>(ring: CardRing<T>): CardRing<T> => ({ ...ring, index: ring.cards.length === 0 ? 0 : (ring.index + 1) % ring.cards.length })

/** « 2 sur 3 » for the card on screen; nothing to say when it is alone. */
export function cardPosition<T>(ring: CardRing<T>): { current: number; total: number } | undefined {
  return ring.cards.length > 1 ? { current: ring.index + 1, total: ring.cards.length } : undefined
}
