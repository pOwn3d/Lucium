// Each measure the engine checks expect, read back from the stylesheets: no window, so it fails on the pull request that changes the drawing.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { UI_MEASURES as M } from './smoke-measures'

const sheet = (name: string): string => readFileSync(new URL(`../renderer/${name}.css`, import.meta.url), 'utf8')
const boost = sheet('boosts-editor')
const find = sheet('find-bar')
const paneBar = sheet('pane-bar')
const sidebar = sheet('sidebar')
const interactions = sheet('sidebar-interactions')
const tokens = sheet('tokens')

describe('the measures the engine checks expect', () => {
  it('are the ones of the sidebar: the indent of a folder, the insertion mark of a drag', () => {
    expect(sidebar).toContain(`margin-left: ${M.folderIndent}px; transition: grid-template-rows`)
    expect(interactions).toContain(`height: ${M.dropMarkBox}px; pointer-events: none`)
    expect(interactions).toContain(`center / 100% ${M.dropMarkLine}px no-repeat`)
  })

  it('are the ones of the find bar and of the bar of a split pane', () => {
    expect(find).toMatch(/\.fb \{[^}]*border-radius: var\(--r-grand\);/)
    expect(tokens).toContain(`--r-grand: ${M.popoverRadius}px`)
    // The Tweak editor takes it through the role of the large radius.
    expect(boost).toMatch(/\.bx-card \{[^}]*border-radius: var\(--r-l\);/)
    expect(sheet('roles')).toContain('--r-l: var(--r-grand);')
    expect(find).toContain(`.fb-btn { flex: none; width: ${M.findButton}px; height: ${M.findButton}px;`)
    expect(paneBar).toContain(`width: ${M.paneBarButton}px; height: ${M.paneBarButton}px`)
  })

  it('are the ones of the tools of the Tweak editor', () => {
    expect(boost).toContain(`.bx-tool { flex: none; width: ${M.boostToolWidth}px; height: ${M.boostToolHeight}px;`)
    expect(boost).toContain(`.bx-tool:nth-child(2) { width: ${M.boostToolWidth + 1}px; }`)
  })
})
