// What the weekly check of the most installed extensions decides: has each one a background that stays up, and was each one tried at all?
// Pure (the engine is handed in): read by startup.mjs and its test.

/**
 * Waits for the background of an extension, then looks a second time: a worker whose script throws at the top is listed for the moment it
 * is evaluated, and then goes away. `look` says whether the background is listed AND answers as the extension.
 * @param {() => Promise<boolean>} look
 * @param {{ sleep: (ms: number) => Promise<unknown>, limit?: number, every?: number, hold?: number }} timing
 */
export async function staysUp(look, { sleep, limit = 45_000, every = 1000, hold = 5000 }) {
  for (let waited = 0; waited <= limit; waited += every) {
    if (await look()) {
      await sleep(hold)
      if (await look()) return true
    }
    await sleep(every)
  }
  return false
}

/**
 * Whether a background answered as the extension: its own id, or the refusal LavaMoat puts on `chrome` once the extension's own code has locked
 * it (MetaMask): that code ran, and nothing more can be read there.
 * @param {{ value?: unknown, error?: string }} seen what `chrome.runtime.id` gave
 * @param {string} id
 */
export function answeredAs(seen, id) {
  return seen.value === id || /LavaMoat - property "chrome" of globalThis is inaccessible/.test(seen.error ?? '')
}

/**
 * One line per extension of the list that is not proven to start; none means the check passes. An extension the store did not give, or one
 * the engine never tried, is a failure too: nothing was proven about it.
 * @param {{ id: string, name: string }[]} wanted
 * @param {{ id: string, failed?: string }[]} downloaded
 * @param {Record<string, { started: boolean, error?: string }>} results
 */
export function problems(wanted, downloaded, results) {
  if (wanted.length === 0) return ['the list of extensions is empty: nothing was checked']
  return wanted.flatMap(({ id, name }) => {
    const entry = downloaded.find((one) => one.id === id)
    if (!entry || entry.failed) return [`${name}: not downloaded from the store (${entry?.failed ?? 'no answer'})`]
    const result = results[id]
    if (!result) return [`${name}: not tried`]
    return result.started ? [] : [`${name}: does not start${result.error ? ` (${result.error})` : ''}`]
  })
}
