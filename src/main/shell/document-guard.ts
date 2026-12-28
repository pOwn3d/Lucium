// The Tweaks and the user scripts are chosen from the address kept for a tab. The document that receives them may be another one: the kept
// address does not follow a tab of the web that lands on a page of an extension, and `executeJavaScript` waits for the loading to stop,
// so a script asked for on one document can run in the next. What a script gets there are the rights of that document (`chrome.*` on the
// page of an extension), so the document itself is asked, at the moment the script runs.

import { compileFunction } from 'node:vm'
import { urlHostname } from '@shared/url'

const webHost = (url: string): string => (/^https?:/i.test(url) ? urlHostname(url) : '')

/** Whether the document at `documentUrl` is a web page of the host of `siteUrl`, the address a script or a stylesheet was chosen for. */
export function isDocumentOf(siteUrl: string, documentUrl: string): boolean {
  const host = webHost(siteUrl)
  return host !== '' && webHost(documentUrl) === host
}

/** The fields of a sign-in or of a payment. */
const SECRET_FIELDS = 'input[type=password], input[autocomplete*="cc-"]'

/** A script that asked for strict mode keeps it: its directive would be lost inside the block of the guard. */
const STRICT_DIRECTIVE = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*(['"])use strict\1/

/**
 * `code` as it may be handed to a page: it does nothing in a document that is not a web page of the host of `siteUrl`. `source` is what the
 * person wrote (and `code` wraps): it has to be a whole program of its own, or its braces could close the block of the guard and leave the
 * rest outside. Throws the `SyntaxError` of the engine otherwise. Parsed only, never run here.
 */
export function guardedScript(siteUrl: string, source: string, code: string = source, { noSecretFields = false } = {}): string {
  compileFunction(source)
  const host = JSON.stringify(webHost(siteUrl))
  const strict = STRICT_DIRECTIVE.test(source) ? "'use strict';\n" : ''
  return `${strict}if ((location.protocol === 'https:' || location.protocol === 'http:') && location.hostname === ${host}${noSecretFields ? ` && !document.querySelector(${JSON.stringify(SECRET_FIELDS)})` : ''}) {
${code}
}`
}
