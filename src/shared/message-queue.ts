// The messages of the interface (design handoff § 4.9): a short line at the bottom left of the page area, with an optional action. This is the rule of the queue
// alone, with no window and no DOM: one line of 60 characters at most, three stacked at most, the newest at the bottom, 5 s (8 s with an action).

import { toastDurationMs } from './toast'

/** The longest a message is: one line (§ 4.9). A longer text is a longer label to write, not a second line. */
export const MESSAGE_LINE_MAX = 60
/** How many messages are stacked: a fourth pushes the oldest out. */
export const MESSAGE_STACK_MAX = 3

export interface Message {
  id: number
  text: string
  /** The words of the button (« Annuler », « Voir »). A message with one stays longer (shared/toast.ts). */
  action?: string
  /** A failure is announced at once (`role="alert"`), the others politely (`role="status"`). */
  failure?: boolean
}

/** `text` on one line: the white space (a break included) becomes one space, and a text over the limit is cut with an ellipsis that counts in the limit. */
export function oneLine(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length <= MESSAGE_LINE_MAX ? line : `${line.slice(0, MESSAGE_LINE_MAX - 1).trimEnd()}…`
}

/**
 * The stack once `message` is added at the bottom. A message of an id already there replaces it where it stands (a job that goes on says how far it is),
 * and only the newest MESSAGE_STACK_MAX stay.
 */
export function pushMessage(stack: readonly Message[], message: Message): Message[] {
  const next = { ...message, text: oneLine(message.text) }
  const replaced = stack.some((one) => one.id === message.id)
  const all = replaced ? stack.map((one) => (one.id === message.id ? next : one)) : [...stack, next]
  return all.slice(-MESSAGE_STACK_MAX)
}

/** The stack without the message of `id` (its time ran out, or it was closed, or its action was taken). */
export function dismissMessage(stack: readonly Message[], id: number): Message[] {
  return stack.filter((one) => one.id !== id)
}

/** How long a message stays: 5 s, 8 s with an action. */
export function messageDurationMs(message: Pick<Message, 'action'>): number {
  return toastDurationMs(message.action !== undefined)
}
