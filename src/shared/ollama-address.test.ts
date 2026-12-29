import { describe, expect, it } from 'vitest'
import { cleanOllamaConfig, isOllamaAddress } from './ollama'

// The page text is given to a model on this computer, and to nothing else (GOVERNANCE.md, principle 2).
describe('the address of the model', () => {
  it('accepts an address of this Mac: localhost, 127.0.0.1 or [::1], on any port', () => {
    expect(isOllamaAddress('http://localhost:11434')).toBe(true)
    expect(isOllamaAddress('http://127.0.0.1:11434')).toBe(true)
    expect(isOllamaAddress('http://[::1]:11434')).toBe(true)
    expect(isOllamaAddress('http://LOCALHOST:8080/')).toBe(true)
    expect(isOllamaAddress('https://localhost')).toBe(true)
  })

  // Accepted up to 1.1.30: the page text left the computer, in clear over http, and an address of a mesh network may lead anywhere.
  it('refuses a computer of the local network, by its private address or by its .local name', () => {
    const network = ['http://192.168.1.50:11434', 'http://10.0.0.5:11434', 'http://172.16.0.1:11434', 'https://192.168.0.2', 'http://[fd12:3456:789a::1]:11434', 'http://100.64.0.1:11434', 'https://100.127.255.254', 'http://mon-mac.local:11434', 'https://NAS.Local', 'http://0xC0A80132:11434']
    for (const url of network) expect(isOllamaAddress(url), url).toBe(false)
  })

  it('reads an address of this computer typed in another notation as the address it is', () => {
    expect(isOllamaAddress('http://0x7F000001:11434')).toBe(true)
    expect(isOllamaAddress('http://127.0.0.2:11434')).toBe(false)
  })

  it('drops an address of another computer read from a saved file, and switches Ollama off: the summary never goes on elsewhere by itself', () => {
    for (const url of ['http://192.168.1.50:11434', 'http://mon-mac.local:11434', 'http://100.64.0.1:11434', 'http://box.lan:11434']) {
      expect(cleanOllamaConfig({ enabled: true, url, model: 'phi4' }), url).toMatchObject({ enabled: false, url: 'http://localhost:11434', model: 'phi4' })
    }
    expect(cleanOllamaConfig({ enabled: true, url: 'http://127.0.0.1:8080' })).toMatchObject({ enabled: true, url: 'http://127.0.0.1:8080' })
  })

  it('refuses a public host and every name, by name or by IP address', () => {
    const refused = [
      ...['https://ollama.exemple.fr', 'http://8.8.8.8:11434', 'http://1.1.1.1', 'http://[2001:4860:4860::8888]:11434', 'http://nas:11434', 'http://box.lan:11434', 'http://192.168.1.50.exemple.fr:11434'],
      // Every interface, link-local, multicast.
      ...['http://0.0.0.0:11434', 'http://169.254.169.254', 'http://[fe80::1]:11434', 'http://224.0.0.1', 'http://[ff02::1]:11434']
    ]
    for (const url of refused) expect(isOllamaAddress(url), url).toBe(false)
  })

  it('refuses a name that only looks like this Mac', () => {
    expect(isOllamaAddress('http://localhost.evil.com')).toBe(false)
    expect(isOllamaAddress('http://127.0.0.1.evil.com:11434')).toBe(false)
    expect(isOllamaAddress('http://evil.com/localhost')).toBe(false)
    expect(isOllamaAddress('http://evil.com:11434/?host=127.0.0.1#localhost')).toBe(false)
    expect(isOllamaAddress('http://localhost@evil.com:11434')).toBe(false)
    expect(isOllamaAddress('http://127.0.0.1:11434@evil.com')).toBe(false)
    expect(isOllamaAddress('http://localhost.:11434')).toBe(false)
    expect(isOllamaAddress('http://[::ffff:192.168.1.50]:11434')).toBe(false)
  })

  it('refuses a file, another scheme, a user name or password, and a value with spaces', () => {
    expect(isOllamaAddress('file:///etc/passwd')).toBe(false)
    expect(isOllamaAddress('javascript:alert(1)')).toBe(false)
    expect(isOllamaAddress('http://user:pass@localhost:11434')).toBe(false)
    expect(isOllamaAddress('http://localhost :11434')).toBe(false)
    expect(isOllamaAddress('pas une adresse')).toBe(false)
  })
})
