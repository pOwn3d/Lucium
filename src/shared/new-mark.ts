// How long « Nouveau » stays on a row of the Settings: one version. The mark is written before the number of the next version is chosen, so it names the
// one it was written on: it shows on that number (the builds tried before the release) and on the version right after it, never later.

const parts = (version: string): number[] | null => (/^\d+\.\d+\.\d+$/.test(version) ? version.split('.').map(Number) : null)

/** Whether the version that runs is the one a row marked on `since` is new in: the next patch, minor or major number. */
export function newMarkRuns(since: string, running: string): boolean {
  const from = parts(since)
  if (!from || !parts(running)) return false
  const [major, minor, patch] = from as [number, number, number]
  return [since, `${major}.${minor}.${patch + 1}`, `${major}.${minor + 1}.0`, `${major + 1}.0.0`].includes(running)
}
