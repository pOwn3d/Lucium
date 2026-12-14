import { describe, expect, it } from 'vitest'
import { MAC_ARCHES, archiveNameFor, attestationNameFor, buildRecordNameFor, dmgNameFor, macTargetOf } from './mac-build-plan'
import { dmgNameOf as makeDmgNameOf } from './make-dmg'
import { MAC_TARGET, MAC_X64_TARGET, archiveNameOf, attestationNameOf, buildRecordNameOf, dmgNameOf, macArchOfPlatform } from './publish-update'
import * as gate from './release-gate'

// mac-build-plan.ts is self-contained (the build scripts run it with Node alone), so publish-update.ts, release-gate.ts and make-dmg.ts keep their own copy of
// the names it builds. Nothing here reads the machine: a copy that drifts for one processor fails for it, on any host.
describe('the names of the Mac build, in every copy', () => {
  const VERSION = '1.2.3'

  it.each(MAC_ARCHES)('are the same in mac-build-plan, publish-update, release-gate and make-dmg for %s', (arch) => {
    expect(archiveNameOf(VERSION, arch)).toBe(archiveNameFor(VERSION, arch))
    expect(dmgNameOf(VERSION, arch)).toBe(dmgNameFor(VERSION, arch))
    expect(makeDmgNameOf(VERSION, arch)).toBe(dmgNameFor(VERSION, arch))
    expect(buildRecordNameOf(VERSION, arch)).toBe(buildRecordNameFor(VERSION, arch))
    expect(gate.buildRecordNameOf(VERSION, arch)).toBe(buildRecordNameFor(VERSION, arch))
    expect(attestationNameOf(VERSION, arch)).toBe(attestationNameFor(VERSION, arch))
    expect(gate.attestationNameOf(VERSION, arch)).toBe(attestationNameFor(VERSION, arch))
  })

  it('give the Apple silicon names when no processor is said, as they always were', () => {
    expect(archiveNameFor(VERSION)).toBe('Lucium-1.2.3-arm64.zip')
    expect(archiveNameOf(VERSION)).toBe('Lucium-1.2.3-arm64.zip')
    expect(dmgNameFor(VERSION)).toBe('Lucium-1.2.3-arm64.dmg')
    expect(makeDmgNameOf(VERSION)).toBe('Lucium-1.2.3-arm64.dmg')
    expect(buildRecordNameFor(VERSION)).toBe('Lucium-1.2.3-arm64.build.json')
    expect(attestationNameFor(VERSION)).toBe('Lucium-1.2.3-arm64.attestation.json')
  })

  it.each(MAC_ARCHES)('name the same feed lane for %s in mac-build-plan, publish-update and release-gate, and read back the processor', (arch) => {
    const target = macTargetOf(arch)
    expect(target).toBe(arch === 'x64' ? MAC_X64_TARGET : MAC_TARGET)
    expect(target).toBe(arch === 'x64' ? gate.MAC_X64_TARGET : gate.MAC_TARGET)
    expect(macArchOfPlatform(target)).toBe(arch)
  })
})
