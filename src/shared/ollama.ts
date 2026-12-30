import { LENGTH_CHARS, summaryPrompt, type SummaryLength } from './summary-prompt'
// The page summary by Ollama, on this computer only: every request goes to a loopback address (`isOllamaAddress`) and to nothing else, neither
// another computer of the local network nor a public host. It is the second principle of GOVERNANCE.md: the model « is asked only at an address of
// that computer ».
// Ollama API: https://github.com/ollama/ollama/blob/main/docs/api.md

/** The way a request leaves the application: the main process passes Electron's net.fetch, which uses the proxy and the DNS of the session. */
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

export interface OllamaConfig {
  enabled: boolean
  url: string
  model: string
  /** The most tokens a summary may take (`num_predict`): a ceiling under the one of each length (LENGTH_TOKENS). */
  maxTokens: number
  temperature: number
}

/** The bounds of the numbers of the configuration: what the settings offer, and what a request sends (a NaN or an Infinity would be `null` in JSON). */
export const OLLAMA_TOKENS_MIN = 100
export const OLLAMA_TOKENS_MAX = 2048
export const OLLAMA_TEMPERATURE_MAX = 2
const OLLAMA_URL_MAX = 500
const OLLAMA_MODEL_MAX = 100

export const DEFAULT_OLLAMA_CONFIG: OllamaConfig = {
  enabled: false,
  url: 'http://localhost:11434',
  model: 'mistral',
  // The ceiling does not cut a detailed summary (2 000 tokens) unless the user lowers it.
  maxTokens: OLLAMA_TOKENS_MAX,
  temperature: 0.7
}

const bounded = (value: unknown, min: number, max: number, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback)

/** The token ceiling a request sends: a whole number within the bounds, the default for anything else. */
export const ollamaTokens = (value: unknown): number => Math.round(bounded(value, OLLAMA_TOKENS_MIN, OLLAMA_TOKENS_MAX, DEFAULT_OLLAMA_CONFIG.maxTokens))

/** The temperature a request sends: within 0..2, the default for anything else. */
export const ollamaTemperature = (value: unknown): number => bounded(value, 0, OLLAMA_TEMPERATURE_MAX, DEFAULT_OLLAMA_CONFIG.temperature)

/**
 * The configuration of a saved file, field by field: a field of the wrong kind or out of its bounds gets its default (or its bound). An address
 * that is not one of this computer (one of the local network, accepted up to 1.1.30, a public host, a damaged file) gets the default address and
 * switches Ollama off: the summary then waits for the user to turn it on again. Fields it does not know are left out.
 */
export function cleanOllamaConfig(raw: unknown): OllamaConfig {
  const saved = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const local = typeof saved['url'] === 'string' && saved['url'].length <= OLLAMA_URL_MAX && isOllamaAddress(saved['url'])
  const refused = saved['url'] !== undefined && !local
  const model = typeof saved['model'] === 'string' && saved['model'].trim() !== '' && saved['model'].length <= OLLAMA_MODEL_MAX ? saved['model'] : DEFAULT_OLLAMA_CONFIG.model
  return {
    enabled: typeof saved['enabled'] === 'boolean' && !refused ? saved['enabled'] : DEFAULT_OLLAMA_CONFIG.enabled,
    url: local ? (saved['url'] as string) : DEFAULT_OLLAMA_CONFIG.url,
    model,
    maxTokens: ollamaTokens(saved['maxTokens']),
    temperature: ollamaTemperature(saved['temperature'])
  }
}

/**
 * The one way a request of this file leaves: to `path` of an address of this computer, and nowhere else. Any other address throws before any
 * request, and a redirect is an error, not followed: a program answering on the port cannot send the page text elsewhere.
 */
async function askOllama(fetcher: Fetcher, url: string, path: string, init: RequestInit): Promise<Response> {
  if (!isOllamaAddress(url)) throw new Error('the address of Ollama is not one of this computer')
  return fetcher(`${url.replace(/\/$/, '')}${path}`, { ...init, redirect: 'error' })
}

/** What a summary gives the model: the text of the page and its address, the origin and path only (`addressForSummary`), never its title, query or fragment. */
export interface SummaryRequest {
  content: string
  url: string
  length?: SummaryLength
}

export interface SummaryResponse {
  summary: string
  model: string
  tokens: number
  duration: number
}

/** Test connection to Ollama and list available models */
export async function testOllamaConnection(url: string, fetcher: Fetcher = fetch): Promise<{ ok: true; models: string[] } | { ok: false; error: string }> {
  try {
    // The same way out as the summary (Electron's net.fetch), when the caller passes it.
    const response = await askOllama(fetcher, url, '/api/tags', { signal: AbortSignal.timeout(5000) })
    if (!response.ok) return { ok: false, error: `HTTP ${response.status}` }
    const data = (await response.json()) as { models?: Array<{ name: string }> }
    const models = data.models?.map((m) => m.name.split(':')[0]).filter((name): name is string => !!name) || []
    return { ok: true, models: [...new Set(models)] }
  } catch (error) {
    return { ok: false, error: `${(error as Error).message}` }
  }
}

/**
 * The model a summary runs with: the wanted one when Ollama has it installed, else the smallest installed (its full name, tag included).
 * `unreachable` when the server does not answer, `none` when it has no model at all.
 */
export async function resolveOllamaModel(url: string, wanted: string, fetcher: Fetcher = fetch): Promise<{ ok: true; model: string } | { ok: false; reason: 'unreachable' | 'none' }> {
  try {
    const response = await askOllama(fetcher, url, '/api/tags', { signal: AbortSignal.timeout(5000) })
    if (!response.ok) return { ok: false, reason: 'unreachable' }
    const data = (await response.json()) as { models?: Array<{ name: string; size?: number }> }
    const models = data.models ?? []
    if (models.length === 0) return { ok: false, reason: 'none' }
    const chosen = models.find((m) => sameOllamaModel(m.name, wanted))
    if (chosen) return { ok: true, model: chosen.name }
    const smallest = [...models].sort((a, b) => (a.size ?? Infinity) - (b.size ?? Infinity))[0]
    return { ok: true, model: smallest!.name }
  } catch (error) {
    // The page of the summary says it (« Vérifiez qu’Ollama tourne »); the log keeps the reason.
    console.warn('[ai] Ollama could not be asked for its models:', error)
    return { ok: false, reason: 'unreachable' }
  }
}

/**
 * A summary of the page text by the Ollama of the configuration. The request carries the instruction, the text (cut at the length's limit) and the
 * address given (the caller gives the origin and path only, `addressForSummary`): nothing else of the page. An address that is not one of this
 * computer gets no request.
 */
export async function summarizeWithOllama(config: OllamaConfig, request: SummaryRequest, fetcher: Fetcher = fetch): Promise<SummaryResponse | null> {
  if (!config.enabled || !config.model || !isOllamaAddress(config.url)) return null

  try {
    const prompt = summaryPrompt(request.content.slice(0, LENGTH_CHARS[request.length ?? 'normal']), request.url, request.length ?? 'normal')

    const startTime = performance.now()
    const response = await askOllama(fetcher, config.url, '/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model,
        prompt,
        stream: false,
        options: {
          temperature: ollamaTemperature(config.temperature),
          num_predict: ollamaTokens(config.maxTokens),
          top_k: 40,
          top_p: 0.9,
        },
      }),
      signal: AbortSignal.timeout(30000),
    })

    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const data = (await response.json()) as { response?: string; eval_count?: number }
    const duration = performance.now() - startTime

    return {
      summary: data.response?.trim() || '',
      model: config.model,
      tokens: data.eval_count || 0,
      duration: Math.round(duration),
    }
  } catch (error) {
    console.error('[ai] the summary by Ollama failed:', error)
    return null
  }
}

/** The host of a web address a model may be named by (http or https, no user name or password in it, no spaces), or null. */
function ollamaHostOf(value: string): string | null {
  if (value.length > 2048 || /\s/.test(value)) return null
  try {
    const parsed = new URL(value)
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username !== '' || parsed.password !== '') return null
    return parsed.hostname.replace(/^\[|\]$/g, '')
  } catch {
    return null
  }
}

/**
 * Whether an address is one the model may be asked at: a web address of this computer (localhost, 127.0.0.1 or [::1]), and nothing that only looks
 * like them. Another computer is refused, on the local network or not: the text of the page would leave this one.
 */
export function isOllamaAddress(value: string): boolean {
  const host = ollamaHostOf(value)
  return host === 'localhost' || host === '127.0.0.1' || host === '::1'
}

/** Whether two names are the same Ollama model: Ollama reads a name without a tag as its `:latest` (`mistral` is `mistral:latest`). */
export function sameOllamaModel(a: string, b: string): boolean {
  const full = (name: string) => (name.includes(':') ? name : `${name}:latest`)
  return a === b || full(a.trim()) === full(b.trim())
}

/** The models a server listed, or why the list could not be read (the settings then fall back to typing the name). */
export type OllamaModelList = { ok: true; models: string[] } | { ok: false; error: string }

/** Most names kept from one answer, and the longest name: an answer is a list a person installed, not a document. */
const MODELS_MAX = 500
const MODEL_NAME_MAX = 200

/**
 * The models installed on the Ollama server at `url`, read from its /api/tags (the settings offer the server's list, no longer a
 * fixed one). Full names, tag included (`llama3.2:3b`), as the summary asks for them; sorted, without duplicates. The fetcher is required: in the
 * application it is Electron's net.fetch, by the main process, and only on a click of the settings (zero-cost-inventory.test.ts).
 */
export async function listOllamaModels(url: string, fetcher: Fetcher): Promise<OllamaModelList> {
  try {
    const response = await askOllama(fetcher, url, '/api/tags', { signal: AbortSignal.timeout(5000) })
    if (!response.ok) return { ok: false, error: `HTTP ${response.status}` }
    const data = (await response.json()) as { models?: unknown } | null
    if (!data || !Array.isArray(data.models)) return { ok: false, error: 'unexpected answer' }
    const names = data.models
      .slice(0, MODELS_MAX)
      .map((m: unknown) => (m !== null && typeof m === 'object' && typeof (m as { name?: unknown }).name === 'string' ? (m as { name: string }).name.trim() : ''))
      .filter((name) => name.length > 0 && name.length <= MODEL_NAME_MAX)
    return { ok: true, models: [...new Set(names)].sort((a, b) => a.localeCompare(b)) }
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
}

/** What the settings know of the server's list, and for which address it was asked (the field may have changed since). */
export type OllamaModelsRead = { url: string; status: 'loading' } | { url: string; status: 'ok'; models: string[] } | { url: string; status: 'failed'; error: string }

/** Reads the list for `url` through `ask` (in the settings, the request to the main process). A request that fails is a failed read, said on
 *  the screen and in the log, never thrown: the row then offers to type the name. */
export async function readOllamaModels(url: string, ask: (url: string) => Promise<OllamaModelList>): Promise<OllamaModelsRead> {
  try {
    const result = await ask(url)
    return result.ok ? { url, status: 'ok', models: result.models } : { url, status: 'failed', error: result.error }
  } catch (error) {
    console.warn('[ai] the models of Ollama could not be asked for:', error)
    return { url, status: 'failed', error: error instanceof Error ? error.message : String(error) }
  }
}

/** The field of the model row: the server's list once it is read for the address in the settings and holds a model, else typing the name
 *  (nothing read yet, reading, no answer, an empty server, or a list read for another address). */
export function ollamaModelField(read: OllamaModelsRead | null, url: string): 'list' | 'text' {
  return read !== null && read.url === url && read.status === 'ok' && read.models.length > 0 ? 'list' : 'text'
}

/** The models offered in the settings once the server's list is read: the installed ones, and the current choice when it is not among them
 *  (shown, so that opening the list never changes the setting by itself). `mistral` and `mistral:latest` are one entry. */
export function ollamaModelOptions(installed: readonly string[], current: string): string[] {
  const kept = current.trim().length > 0 && !installed.some((name) => sameOllamaModel(name, current)) ? [current] : []
  return [...new Set([...installed, ...kept])]
}

/** The settings that say whether a summary can be made. */
export interface SummarySettings {
  aiSummary: boolean
  ollamaConfig: Pick<OllamaConfig, 'enabled' | 'url'>
}

/**
 * What happens to a page with the settings as they are: `off` the summary is switched off; `none` the model is not ready (Ollama off, or an address
 * that is refused); `local` Ollama on this computer summarizes it. There is no other place.
 */
export type SummaryDestination = 'off' | 'none' | 'local'

export function summaryDestination(settings: SummarySettings): SummaryDestination {
  if (!settings.aiSummary) return 'off'
  const config = settings.ollamaConfig
  return config.enabled && isOllamaAddress(config.url) ? 'local' : 'none'
}

/**
 * The summary can be asked for (the entries « Résumer… » of the menus exist only then): Ollama is on, at an address of this computer. The page of a
 * private window, of a guest window or of a private tab has it too: its text does not leave the computer.
 */
export const summaryAvailable = (settings: SummarySettings): boolean => summaryDestination(settings) === 'local'
