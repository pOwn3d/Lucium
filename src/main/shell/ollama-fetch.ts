// How a request of the page summary leaves the application (shared/ollama.ts decides where it may go: this computer, and nowhere else).

import { net } from 'electron'
import { isOllamaAddress, type Fetcher } from '@shared/ollama'

/**
 * The fetch of the page summary, by Electron's net.fetch. Without `credentials: 'omit'`, it would send the cookies and the HTTP credentials of the
 * session of the application along. The last door before the network: an address of another computer is refused here too, whoever asks, and no
 * redirect is followed (the server cannot name another target).
 */
export const ollamaFetch: Fetcher = async (url, init) => {
  if (!isOllamaAddress(url)) throw new Error('the address of Ollama is not one of this computer')
  return net.fetch(url, { ...init, credentials: 'omit', redirect: 'error' })
}
