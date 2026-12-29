// The copy of the preload list on this machine: the files that ship, and what happens when they cannot be read.

import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HSTS_PRELOAD_MAX_BYTES, preloadCovers } from '@shared/hsts-preload'
import { SafeSet, packHosts } from '@shared/safe-set'

const run = { built: false }
vi.mock('electron', () => ({ app: { getAppPath: () => process.cwd() } }))
vi.mock('./runtime', () => ({ isBuiltApp: () => run.built }))

const root = resolve(__dirname, '../..')
const folder = join(root, 'resources/hsts-preload')
const bytesOf = (name: string): Buffer => readFileSync(join(folder, name))

afterEach(() => {
  run.built = false
  vi.restoreAllMocks()
  vi.resetModules()
})

describe('the copy that ships with the application', () => {
  const sources = JSON.parse(readFileSync(join(folder, 'SOURCES.json'), 'utf8')) as { builtAt: string; commit: string; url: string; names: number; files: Record<string, { names: number; sha256: string }> }

  it('says its date and its commit of Chromium, and its files are the ones it describes', () => {
    expect(sources.builtAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(sources.url).toBe(`https://chromium.googlesource.com/chromium/src/+/${sources.commit}/net/http/transport_security_state_static.json`)
    for (const name of ['subdomains.bin', 'exact.bin']) {
      expect(createHash('sha256').update(bytesOf(name)).digest('hex'), name).toBe(sources.files[name]!.sha256)
      expect(SafeSet.read(new Uint8Array(bytesOf(name)))!.size, name).toBe(sources.files[name]!.names)
    }
    expect(sources.files['subdomains.bin']!.names + sources.files['exact.bin']!.names).toBe(sources.names)
    expect(sources.names).toBeGreaterThan(90_000)
    expect(statSync(join(folder, 'subdomains.bin')).size + statSync(join(folder, 'exact.bin')).size).toBeLessThan(HSTS_PRELOAD_MAX_BYTES)
  })

  it('carries the licence of Chromium, and the packaged application gets the folder', () => {
    expect(bytesOf('LICENSE.txt').toString('utf8')).toContain('Redistribution and use in source and binary forms')
    expect(readFileSync(join(root, 'electron-builder.yml'), 'utf8')).toContain('  - from: resources/hsts-preload\n    to: hsts-preload\n')
  })

  it('holds mail services and banks of the list, each with the reach Chromium gives it', async () => {
    const { isPreloadedStrictHost } = await import('./hsts-preload')
    for (const host of ['accounts.google.com', 'x.accounts.google.com', 'paypal.com', 'www.paypal.com', 'proton.me', 'github.com']) expect(isPreloadedStrictHost(host), host).toBe(true)
    for (const host of ['unknown.paypal.com', 'example.com', 'localhost', 'nas.local']) expect(isPreloadedStrictHost(host), host).toBe(false)
  })
})

describe('the folder that is read', () => {
  it('is the resources folder in the packaged application', async () => {
    const resources = mkdtempSync(join(tmpdir(), 'hsts-'))
    mkdirSync(join(resources, 'hsts-preload'))
    writeFileSync(join(resources, 'hsts-preload/subdomains.bin'), packHosts(['built.example']))
    writeFileSync(join(resources, 'hsts-preload/exact.bin'), packHosts(['only.example']))
    const before = process.resourcesPath
    Object.defineProperty(process, 'resourcesPath', { value: resources, configurable: true })
    run.built = true
    try {
      const { isPreloadedStrictHost } = await import('./hsts-preload')
      expect(isPreloadedStrictHost('a.built.example')).toBe(true)
      expect(isPreloadedStrictHost('paypal.com')).toBe(false)
    } finally {
      Object.defineProperty(process, 'resourcesPath', { value: before, configurable: true })
    }
  })

  it.each([
    ['missing', null],
    ['damaged', Buffer.from('not a list')],
    ['empty', Buffer.from(packHosts([]))]
  ])('keeps the top-level domains held strict and says why when a file is %s', async (_, content) => {
    const broken = mkdtempSync(join(tmpdir(), 'hsts-'))
    writeFileSync(join(broken, 'exact.bin'), packHosts(['only.example']))
    if (content) writeFileSync(join(broken, 'subdomains.bin'), content)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { readPreload } = await import('./hsts-preload')
    const sets = readPreload(broken)
    expect(preloadCovers(sets, 'mon.app')).toBe(true)
    expect(preloadCovers(sets, 'paypal.com')).toBe(false)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('[hsts-preload]'), expect.any(String))
  })
})
