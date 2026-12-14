import { describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'

const box = vi.hoisted(() => ({ showMessageBox: vi.fn(async (_win: unknown, _options: { message: string }) => ({ response: 0 })) }))
vi.mock('electron', () => ({ dialog: box }))

const { askContactFill } = await import('./contact-fill-box')

const shown = async (host: string): Promise<string> => {
  await askContactFill({} as never, host, 'e-mail')
  return box.showMessageBox.mock.lastCall![1].message
}

describe('the site named by the box that asks before the contact details are written', () => {
  it('is whole when it is short enough', async () => {
    const host = `${'a'.repeat(100)}.shop.example:8443`
    expect(host.length).toBeLessThanOrEqual(120)
    expect(await shown(host)).toBe(t('contact.confirmer-titre', { host }))
  })

  it('keeps its end when it is long: the domain that receives the details is never the part cut off', async () => {
    const host = `www.mybank.example.${'filler.'.repeat(30)}attacker.example`
    const message = await shown(host)
    expect(message).toBe(t('contact.confirmer-titre', { host: `…${host.slice(-119)}` }))
    expect(message).toContain('attacker.example')
    expect(message).not.toContain('mybank')
  })
})
