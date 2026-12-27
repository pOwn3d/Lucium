import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (file: string): string => readFileSync(join(__dirname, file), 'utf8')

describe('« Partager la fenêtre annotée »', () => {
  // Guard: the options of the bar's grip offer it, wired to the channel of the bar.
  it('has its entry in the options of the bar, wired to the main process', () => {
    expect(read('page-annotate-command.ts')).toContain("menuItem(t('menu.partager'), [], () => {\n        void api.share()")
  })

  // Guard: the sheet of an annotated page is not the editor of a capture.
  it('is the sheet drawn for the picture of an annotated page', () => {
    expect(read('OverlayHost.tsx')).toContain('if (request.drawn) return <AnnotatedShareSheet')
  })

  // Guard: the three ways to send the picture, and « Partager… » only where the system has a share menu.
  it('offers copy, save, and share where the system has a share menu', () => {
    const sheet = read('AnnotatedShareSheet.tsx')
    for (const action of ['copy', 'save', 'share']) expect(sheet).toContain(`finish('${action}')`)
    expect(sheet).toContain("primary={canShare ? { label: t('menu.partager')")
  })
})
