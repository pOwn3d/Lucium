// Engine checks of the page summary by Ollama, with Electron's own network stack and nothing outside this computer: the model is a stand-in server
// of the suite. What is checked is what main/shell/ollama-fetch.ts promises: a model on the loopback is asked and answers, a redirect of the model
// is not followed, and an address of the local network is refused before any request.
// `LUCIUM_SMOKE_ONLY=ollama` runs this file alone.

import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { DEFAULT_OLLAMA_CONFIG, summarizeWithOllama, testOllamaConnection, type SummaryResponse } from '@shared/ollama'
import type { SmokeContext } from './smoke'
import { noteCheck, recorderOf, type CheckFn, type CheckRecord } from './smoke-kit'
import { settled } from './smoke-probe-kit'
import { ollamaFetch } from './shell/ollama-fetch'

/** What the stand-in model lists, what it answers to a summary, and the text of the page it is asked to summarize. */
const MODEL = 'lucium-probe:latest'
const SUMMARY = 'Résumé de la sonde Lucium.'
const PAGE_TEXT = 'Le texte d’une page que la sonde de Lucium fait résumer.'

export async function smokeOllama(_ctx: SmokeContext, check: CheckFn): Promise<void> {
  const hits: Array<{ method: string; path: string }> = []
  const bodies: string[] = []
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname
    hits.push({ method: req.method ?? '', path })
    const json = (value: unknown): void => {
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(value))
    }
    if (path === '/api/tags') return json({ models: [{ name: MODEL, size: 1 }] })
    if (path === '/api/generate') {
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer) => chunks.push(chunk))
      req.on('end', () => {
        bodies.push(Buffer.concat(chunks).toString('utf8'))
        json({ response: SUMMARY, eval_count: 7 })
      })
      return
    }
    // A model that sends the request elsewhere.
    if (path === '/redirect') {
      res.statusCode = 302
      res.setHeader('location', `http://127.0.0.1:${(server.address() as AddressInfo).port}/landed`)
      return void res.end()
    }
    res.statusCode = 404
    res.end('not found')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as AddressInfo).port
  const base = `http://127.0.0.1:${port}`
  const count = (method: string, path: string): number => hits.filter((hit) => hit.method === method && hit.path === path).length
  const said = (error: unknown): string => String((error as Error)?.message ?? error)

  try {
    const connection = await settled(testOllamaConnection(base, ollamaFetch), (why) => ({ ok: false as const, error: `no answer: ${why}` }), 15_000)
    check('ollama: the connection test reaches the model on the loopback and reads its list', connection.ok && connection.models.includes('lucium-probe') && count('GET', '/api/tags') === 1, JSON.stringify(connection))

    const summary = await settled<SummaryResponse | null | string>(
      summarizeWithOllama({ ...DEFAULT_OLLAMA_CONFIG, enabled: true, url: base, model: MODEL }, { content: PAGE_TEXT, url: 'https://lucium.test/page' }, ollamaFetch),
      (why) => `no answer: ${why}`,
      20_000
    )
    check(
      'ollama: a summary goes the same way, with the text of the page, and its answer comes back',
      typeof summary === 'object' && summary?.summary === SUMMARY && count('POST', '/api/generate') === 1 && bodies.some((body) => body.includes(PAGE_TEXT)),
      `summary ${JSON.stringify(summary)}; requests seen: ${JSON.stringify(hits)}`
    )

    // The redirect, then a request after it (the witness that the model was still listening, and would have seen the request it was sent to).
    const redirected = await settled(
      ollamaFetch(`${base}/redirect`).then(
        (answer) => `followed: HTTP ${answer.status}`,
        (error: unknown) => `refused: ${said(error)}`
      ),
      (why) => `no answer: ${why}`,
      15_000
    )
    const witness = await settled(
      ollamaFetch(`${base}/api/tags`).then(
        (answer) => answer.status,
        (error: unknown) => said(error)
      ),
      (why) => `no answer: ${why}`,
      15_000
    )
    const landed = hits.filter((hit) => hit.path === '/landed')
    check(
      'ollama: a redirect the model answers is not followed',
      redirected.startsWith('refused') && landed.length === 0 && witness === 200,
      `the redirect: ${redirected}; the request after it: ${String(witness)}; requests that followed the redirect: ${JSON.stringify(landed)}`
    )

    // Another computer, by an address of the local network, of a private mesh network, or by a `.local` name: refused before any request.
    const seen = hits.length
    const elsewhere = ['http://192.168.1.20', 'http://100.64.0.7', 'http://this-computer.local'].map((host) => `${host}:${port}`)
    const refusals = await Promise.all(elsewhere.map((url) => settled(testOllamaConnection(url, ollamaFetch), (why) => ({ ok: false as const, error: `no answer: ${why}` }), 15_000)))
    check('ollama: another computer of the local network is refused, and asked nothing', refusals.every((answer) => !answer.ok && answer.error.includes('not one of this computer')) && hits.length === seen, JSON.stringify(refusals))
  } finally {
    server.close()
    server.closeAllConnections()
  }
}

/** `LUCIUM_SMOKE_ONLY=ollama`: only these checks, with their own report. */
export async function runOllamaSmoke(ctx: SmokeContext): Promise<number> {
  const checks: CheckRecord[] = []
  try {
    await smokeOllama(ctx, recorderOf(checks))
  } catch (error) {
    noteCheck(checks, 'smokeOllama ran to the end', false, String((error as Error)?.stack ?? error))
  }
  const failed = checks.filter((c) => !c.ok)
  console.log(`LUCIUM_SMOKE_OLLAMA ${JSON.stringify({ checks, failed: failed.length }, null, 2)}`)
  return failed.length === 0 ? 0 : 1
}
