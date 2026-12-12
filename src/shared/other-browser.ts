// "Open in another browser…": the address that may be handed to another application. Pure; the detection and the launch are in
// main/shell/other-browser.ts.

import { isWebAddress } from './state-clean'

/** Longest address handed over: Windows refuses a command line of more than 32 767 characters, the program's path included. */
export const OTHER_BROWSER_URL_MAX = 32_000

/**
 * The address as another browser receives it on its command line, or null when it must not get one: only http and https, re-serialized
 * (spaces and quotes percent-encoded) and without the name and password an address can carry, which every program of the machine could
 * read in the list of processes. A quote in the host name stays as it is after parsing: no real host has one, the address is refused.
 */
export function otherBrowserAddress(url: unknown): string | null {
  if (!isWebAddress(url, OTHER_BROWSER_URL_MAX)) return null
  const parsed = new URL(url)
  parsed.username = ''
  parsed.password = ''
  return parsed.href.length <= OTHER_BROWSER_URL_MAX && !/["\s]/.test(parsed.href) ? parsed.href : null
}
