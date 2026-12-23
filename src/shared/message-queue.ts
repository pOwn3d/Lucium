// The messages of the interface (design handoff § 4.9): a short line at the middle of the foot of the page area, with an optional action. This is the rule of the queue
// alone, with no window and no DOM: one line of 60 characters at most, three stacked at most, the newest at the bottom, 3 s for a confirmation, 5 s else (10 s with an action).

import type { ToastState } from './ipc'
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
  /** It only confirms what was done: a check before the words, nothing to press, and it goes by itself sooner. */
  done?: boolean
  /** A second button after the first (« Ouvrir la liste » beside « Annuler »). */
  second?: string
  /** The second action is the cross itself: named by its words, and there is no other (« Ne plus me le dire »). */
  secondAsCross?: boolean
  /** A job that goes on: a thin line at the foot of the message says how far it is. */
  progress?: { done: number; total: number }
  /** The whole text, when `text` was cut to one line: the message is named by it, so that a screen reader says everything. */
  full?: string
  /** A notice with something to read and something to press (board B15): `text` is its title, `body` the lines under it, drawn as a card. */
  body?: string
  /** The notice warns: amber, with the sign of a warning. */
  attention?: boolean
  /** The words are never cut: they break onto lines. */
  whole?: boolean
  /** Where this card stands among those that wait their turn. */
  waiting?: { current: number; total: number }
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
  const text = oneLine(message.text)
  const whole = message.text.replace(/\s+/g, ' ').trim()
  const next: Message = { ...message, text, ...(text !== whole ? { full: whole } : {}) }
  const replaced = stack.some((one) => one.id === message.id)
  const all = replaced ? stack.map((one) => (one.id === message.id ? next : one)) : [...stack, next]
  return all.slice(-MESSAGE_STACK_MAX)
}

/** The stack without the message of `id` (its time ran out, or it was closed, or its action was taken). */
export function dismissMessage(stack: readonly Message[], id: number): Message[] {
  return stack.filter((one) => one.id !== id)
}

/** How long a message stays: 5 s, 10 s with an action. */
export function messageDurationMs(message: Pick<Message, 'action'>): number {
  return toastDurationMs(message.action !== undefined)
}

/** A notice to read and answer (a second line and a button, no job under way) is a card; a job that goes on stays a line at the foot. */
export const isCardNotice = (toast: Pick<ToastState, 'detail' | 'action' | 'progress'>): boolean => toast.detail !== undefined && toast.action !== undefined && toast.progress === undefined

/**
 * The message that says what the notice of the shell says (`ToastState`): its words and, after a dot, its second line (the phase of a long job), the buttons it
 * carries, and how far the job is. The shell keeps the clock and the actions; this is only what the view draws (§ 4.9, SPEC § 19.11).
 */
export function toastMessage(toast: ToastState): Message {
  return {
    id: toast.id,
    ...(isCardNotice(toast) ? { text: toast.message, body: toast.detail } : { text: toast.detail ? `${toast.message} · ${toast.detail}` : toast.message }),
    ...(toast.action ? { action: toast.action } : {}),
    ...(toast.secondAction ? { second: toast.secondAction } : {}),
    ...(toast.secondAsCross ? { secondAsCross: true } : {}),
    ...(toast.done ? { done: true } : {}),
    ...(toast.attention ? { attention: true } : {}),
    ...(toast.whole ? { whole: true } : {}),
    ...(toast.waiting ? { waiting: toast.waiting } : {}),
    ...(toast.progress ? { progress: { ...toast.progress } } : {})
  }
}
