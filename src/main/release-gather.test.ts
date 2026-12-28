import { describe, expect, it } from 'vitest'
import { betaNames, gatherProblems, publishedBetaName } from './release-gather'

describe('the seven files of the beta', () => {
  it('takes the names CI gives to the published ones', () => {
    expect(publishedBetaName('Lucium-1.2.3-linux-x86_64-UNSIGNED-check-build.AppImage')).toBe('Lucium-1.2.3-linux-x64-beta-unsigned.AppImage')
    expect(publishedBetaName('Lucium-1.2.3-linux-amd64-UNSIGNED-check-build.deb')).toBe('Lucium-1.2.3-linux-x64-beta-unsigned.deb')
    expect(publishedBetaName('Lucium-Setup-1.2.3-arm64-UNSIGNED-check-build.exe')).toBe('Lucium-Setup-1.2.3-arm64-beta-unsigned.exe')
    expect(betaNames('1.2.3')).toHaveLength(7)
  })

  it('says what is missing and what does not belong', () => {
    expect(gatherProblems([...betaNames('1.2.3'), 'SHA256SUMS.txt', '.DS_Store'], '1.2.3')).toEqual([])
    expect(gatherProblems([...betaNames('1.2.3').slice(1), 'Lucium-1.2.2-linux-x64-beta-unsigned.deb'], '1.2.3')).toEqual([
      'missing: Lucium-Setup-1.2.3-x64-beta-unsigned.exe',
      'not a file of 1.2.3: Lucium-1.2.2-linux-x64-beta-unsigned.deb'
    ])
  })
})
