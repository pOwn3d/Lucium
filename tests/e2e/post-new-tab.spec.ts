// `<form method="post" target="_blank">`: the new tab receives what was typed, with the cookies of the site. A real server echoes the request.

import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test } from '@playwright/test'
import { launchLucium, type Running } from './launch'
import { dismissWelcome, openTab, waitForState } from './helpers'

let server: Server
let origin: string
let running: Running
const received: Array<{ method: string; body: string; cookie: string }> = []

test.beforeAll(async () => {
  server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      if (request.url === '/echo') received.push({ method: request.method ?? '', body, cookie: request.headers.cookie ?? '' })
      response.setHeader('content-type', 'text/html; charset=utf-8')
      if (request.url === '/form') response.setHeader('set-cookie', 'session=abc; SameSite=Strict')
      response.end(request.url === '/form' ? '<title>Formulaire</title><form method="post" target="_blank" action="/echo"><input name="mois" value="12"><button id="send">Relevé</button></form>' : '<title>Reçu</title>')
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve))
})

test.beforeEach(async () => {
  running = await launchLucium()
  await dismissWelcome(running.app, running.page)
})

test.afterEach(async () => {
  await running.close()
})

test('a form sent to a new tab sends what was typed', async () => {
  const form = await openTab(running, `${origin}/form`, 'Formulaire')
  await form.page.click('#send')
  await waitForState(running.page, (s) => s.state.tabs.some((tab) => tab.url === `${origin}/echo`), 'the new tab')
  await expect.poll(() => received).toEqual([{ method: 'POST', body: 'mois=12', cookie: 'session=abc' }])
})
