// The file of « Enregistrer l'état » (resource panel of the sidebar): one picture of what the browser uses, written once, on a click, where the
// person says. Every field is named here one by one and nothing is spread from what was measured: a tab's title, address or space can never reach
// the file, even if a figure one day carries it. Pure: the dialog and the write are in main/shell/resource-snapshot-export.ts.

import type { RawProcess } from './processes'

export interface ResourceSnapshotInput {
  takenAt: Date
  /** The version of Lucium. */
  version: string
  platform: string
  processes: readonly RawProcess[]
  /** Numbers only, without the tabs of locked spaces. */
  tabs: { open: number; awake: number }
  totalMemoryMb: number
  memoryPressure: boolean
  /** Only the statement of the task manager has them: the domains of the open tabs. */
  domains?: readonly string[]
}

const whole = (value: number): number => (Number.isFinite(value) && value > 0 ? Math.round(value) : 0)

/** The name proposed in the save dialog, dated to the second so that a second picture does not take the place of the first. */
export function resourceSnapshotName(takenAt: Date): string {
  return `lucium-etat-${takenAt.toISOString().slice(0, 19).replace(/:/g, '-')}.json`
}

/** The name of the statement of the task manager, dated to the minute in the person's own time. */
export function taskSnapshotName(takenAt: Date, n = 1): string {
  const two = (value: number): string => String(value).padStart(2, '0')
  const date = `${takenAt.getFullYear()}-${two(takenAt.getMonth() + 1)}-${two(takenAt.getDate())}`
  return `lucium-releve-${date}-${two(takenAt.getHours())}${two(takenAt.getMinutes())}${n > 1 ? `-${n}` : ''}.json`
}

export function resourceSnapshotText(input: ResourceSnapshotInput): string {
  const processes = input.processes.map((p) => ({ pid: whole(p.pid), type: p.type, cpuPercentOfOneCore: Number.isFinite(p.cpu) && p.cpu > 0 ? Math.round(p.cpu * 10) / 10 : 0, memoryKb: whole(p.memoryKb) }))
  return `${JSON.stringify(
    {
      takenAt: input.takenAt.toISOString(),
      lucium: input.version,
      platform: input.platform,
      totalMemoryMb: whole(input.totalMemoryMb),
      memoryPressure: input.memoryPressure === true,
      tabs: { open: whole(input.tabs.open), awake: whole(input.tabs.awake) },
      processes,
      ...(input.domains ? { domains: [...input.domains] } : {})
    },
    null,
    2
  )}\n`
}
