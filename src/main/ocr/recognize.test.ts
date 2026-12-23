import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { checkImage, OCR_LIMITS, OcrError, recognize } from './recognize'

const fixture = readFileSync(new URL('../../../tests/fixtures/ocr/fr.png', import.meta.url))
/** A PNG header that names these sizes. */
function header(width: number, height: number): Buffer {
  const png = Buffer.from(fixture.subarray(0, 33))
  png.writeUInt32BE(width, 16)
  png.writeUInt32BE(height, 20)
  return png
}
const kindOf = (png: Buffer): string => {
  try {
    checkImage(png)
    return 'ok'
  } catch (error) {
    return (error as OcrError).kind
  }
}

describe('what an engine of text recognition is given', () => {
  it('takes a PNG and answers the engine’s text, trimmed', async () => {
    const engine = vi.fn(async () => '  Bonjour\nle monde \n')
    await expect(recognize(fixture, 'fr', engine)).resolves.toBe('Bonjour\nle monde')
    expect(engine).toHaveBeenCalledWith(fixture, 'fr')
  })

  it('refuses an empty image, another format, and one too large, without starting the engine', async () => {
    const engine = vi.fn(async () => 'never')
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)])
    for (const [png, kind] of [[Buffer.alloc(0), 'empty'], [jpeg, 'not-png'], [Buffer.concat([fixture, Buffer.alloc(OCR_LIMITS.bytes)]), 'too-large']] as const) {
      await expect(recognize(png, 'fr', engine)).rejects.toMatchObject({ kind })
    }
    expect(engine).not.toHaveBeenCalled()
  })

  it('refuses the sizes its first chunk names beyond the bounds, or null', () => {
    expect(kindOf(header(OCR_LIMITS.side, 1))).toBe('ok')
    expect(kindOf(header(OCR_LIMITS.side + 1, 1))).toBe('too-large')
    expect(kindOf(header(1, OCR_LIMITS.side + 1))).toBe('too-large')
    expect(kindOf(header(8000, 8000))).toBe('too-large')
    expect(kindOf(header(0, 10))).toBe('empty')
  })

  it('says an engine that fails as a failure, keeping its own kinds, and logs no content', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await expect(recognize(fixture, 'fr', async () => Promise.reject(new Error('secret words')))).rejects.toMatchObject({ kind: 'failed' })
    await expect(recognize(fixture, 'fr', async () => Promise.reject(new OcrError('timeout')))).rejects.toMatchObject({ kind: 'timeout' })
    expect(JSON.stringify(warn.mock.calls)).not.toContain('secret')
    warn.mockRestore()
  })
})
