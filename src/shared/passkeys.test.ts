import { describe, expect, it } from 'vitest'
import { refusesPasskeyCreation, withoutPasskeyCreation } from './passkeys'

describe('refusesPasskeyCreation', () => {
  it('refuses every frame, and the Google sign-in pages themselves', () => {
    expect(refusesPasskeyCreation('https://widget.example/x', 'subFrame')).toBe(true)
    expect(refusesPasskeyCreation('http://localhost:3000/', 'subFrame')).toBe(true)
    // A document put in an <object> or an <embed> is a frame too.
    expect(refusesPasskeyCreation('https://widget.example/x', 'object')).toBe(true)
    for (const host of ['accounts.google.com', 'accounts.youtube.com']) expect(refusesPasskeyCreation(`https://${host}/signin`, 'mainFrame')).toBe(true)
  })

  it('leaves the other pages their security key or phone, and what is not a document alone', () => {
    expect(refusesPasskeyCreation('https://github.com/settings', 'mainFrame')).toBe(false)
    expect(refusesPasskeyCreation('https://accounts.google.com.evil.example/', 'mainFrame')).toBe(false)
    expect(refusesPasskeyCreation('https://accounts.google.com/logo.png', 'image')).toBe(false)
  })
})

describe('withoutPasskeyCreation', () => {
  it('adds both headers to an answer that had none', () => {
    expect(withoutPasskeyCreation({ 'Content-Type': ['text/html'] })).toEqual({
      'Content-Type': ['text/html'],
      'Permissions-Policy': ['publickey-credentials-create=()'],
      'Feature-Policy': ["publickey-credentials-create 'none'"]
    })
  })

  it('keeps what the server sent, with ours where it wins: last in Permissions-Policy, first in Feature-Policy', () => {
    const sent = { 'permissions-policy': ['publickey-credentials-create=*'], 'feature-policy': ['publickey-credentials-create *'] }
    expect(withoutPasskeyCreation(sent)).toEqual({
      'permissions-policy': ['publickey-credentials-create=*', 'publickey-credentials-create=()'],
      'feature-policy': ["publickey-credentials-create 'none'", 'publickey-credentials-create *']
    })
    expect(sent['permissions-policy']).toHaveLength(1)
  })
})
