// The sign-in of a proxy, changed by the UI review of 25/12.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { AuthRequest } from '@shared/http-auth'

vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => null }))

const { AuthPrompt } = await import('./Panels')

const request = (patch: Partial<AuthRequest> = {}): AuthRequest => ({ id: 'a1', host: 'proxy.example:8080', realm: '', scheme: 'basic', isProxy: true, secure: true, ...patch })
const html = (value: AuthRequest): string => renderToStaticMarkup(createElement(AuthPrompt, { request: value }))

describe('the sign-in of a proxy', () => {
  it('veils the window, hides the password behind an eye and offers to remember only when it may be', () => {
    vi.stubGlobal('window', { innerWidth: 1200 })
    try {
      const markup = html(request({ rememberable: true }))
      expect(markup).toMatch(/^<div class="auth-veil">/)
      expect(markup).toContain('type="password"')
      expect(markup).toContain('aria-label="Afficher le mot de passe"')
      expect(markup).toContain('<input type="checkbox"/>Se souvenir jusqu’à la fermeture de Lucium')
      expect(html(request())).not.toContain('Se souvenir jusqu’à')
      expect(html(request({ isProxy: false }))).not.toContain('auth-veil')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
