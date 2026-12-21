import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { firewallAdviceOf, hostPlatformOf, isDevicePlatform } from './sync-platform'

describe('the platform of a synchronisation device', () => {
  it('knows mac, ios and windows, and nothing else (linux included)', () => {
    for (const ok of ['mac', 'ios', 'windows']) expect(isDevicePlatform(ok), ok).toBe(true)
    for (const no of ['linux', 'win32', 'darwin', 'Windows', '', undefined, null, 1]) expect(isDevicePlatform(no), String(no)).toBe(false)
  })

  it('says windows on Windows and mac everywhere else (the listening side of a Linux computer keeps its role)', () => {
    expect(hostPlatformOf('win32')).toBe('windows')
    expect(hostPlatformOf('darwin')).toBe('mac')
    expect(hostPlatformOf('linux')).toBe('mac')
  })

  it('tells the person of the question of the firewall on Windows only', () => {
    expect(firewallAdviceOf('win32')).toBe('windows-prompt')
    expect(firewallAdviceOf('darwin')).toBe('none')
    expect(firewallAdviceOf('linux')).toBe('none')
  })
})

describe('Lucium creates no firewall rule (AGENTS.md §5: nothing is opened without the person)', () => {
  const ROOT = join(__dirname, '..')
  const RULE = /netsh\s+advfirewall|New-NetFirewallRule|Set-NetFirewallRule|INetFwPolicy|INetFwRule|ufw\s+allow|iptables\s+-[AI]|pf\.conf/i
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) return files(path)
      return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== 'sync-platform.test.ts' ? [path] : []
    })

  it('has no command that adds, changes or opens a firewall rule anywhere in src/', () => {
    const found = files(ROOT).filter((path) => RULE.test(readFileSync(path, 'utf8'))).map((path) => relative(ROOT, path))
    expect(found).toEqual([])
  })
})
