import { describe, expect, it, vi } from 'vitest'
import { openFileInTab } from './open-file'

const run = async (path: string | null) => {
  const open = vi.fn()
  const refuse = vi.fn()
  await openFileInTab({ pick: async () => path, open, refuse })
  return { open, refuse }
}

describe('Fichier › Ouvrir un fichier', () => {
  it('opens a page or a document of the disk as a file address', async () => {
    const { open, refuse } = await run('/tmp/notes d’été.pdf')
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^file:\/\/\/tmp\/.*\.pdf$/))
    expect(refuse).not.toHaveBeenCalled()
  })

  it('says so for a file a tab does not show, and does nothing when the box is closed', async () => {
    const other = await run('/tmp/setup.dmg')
    expect(other.open).not.toHaveBeenCalled()
    expect(other.refuse).toHaveBeenCalledTimes(1)
    const closed = await run(null)
    expect(closed.open).not.toHaveBeenCalled()
    expect(closed.refuse).not.toHaveBeenCalled()
  })
})
