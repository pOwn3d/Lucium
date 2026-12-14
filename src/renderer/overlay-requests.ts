// The panels the main process asks the layer for. It sends one as soon as the page has loaded (the sheet of a first launch, after a moment), and a
// message sent to a document that does not listen yet is lost: on a slow machine the interface can still be mounting. So the document listens from
// the moment its script runs, and the layer is handed the last request it missed when it mounts.

import type { OverlayRequest } from '@shared/ipc'
import { api } from './api'

type Listener = (request: OverlayRequest | null) => void

/** The last request heard before the layer followed them (`null`: the panel was closed), and `undefined` when there is none. */
let missed: OverlayRequest | null | undefined
let stopKeeping: (() => void) | null = null

/** Called by the script of the document, before anything is mounted. */
export function keepEarlyRequests(): void {
  missed = undefined
  stopKeeping = api().onShowOverlay((request) => {
    missed = request
  })
}

/** Follows the requests, starting with the one that came too early. Answers the way to stop. */
export function followRequests(listener: Listener): () => void {
  const stop = api().onShowOverlay(listener)
  stopKeeping?.()
  stopKeeping = null
  if (missed !== undefined) listener(missed)
  missed = undefined
  return stop
}
