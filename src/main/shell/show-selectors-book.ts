// Which tabs are watched for the `css` conditions of `declarativeContent`, and what was last found in each.

export class ShowSelectorsBook {
  private readonly tabs = new Map<number, { key: string; found: ReadonlySet<string>; stop: () => void }>()

  constructor(
    private readonly watch: (tabNumber: number, selectors: string[], listener: (found: string[]) => void) => () => void,
    private readonly changed: (profileId: string) => void
  ) {}

  /** What the tab is known to show of `selectors`. The watch starts with the first ask, starts over when the selectors change and ends with none. */
  found(tabNumber: number, profileId: string, selectors: string[]): ReadonlySet<string> {
    const key = JSON.stringify([...selectors].sort())
    let held = this.tabs.get(tabNumber)
    if (held?.key === key) return held.found
    this.forget(tabNumber)
    if (selectors.length === 0) return new Set()
    held = { key, found: new Set(), stop: () => {} }
    this.tabs.set(tabNumber, held)
    const entry = held
    entry.stop = this.watch(tabNumber, selectors, (found) => {
      if (this.tabs.get(tabNumber) !== entry) return
      entry.found = new Set(found)
      this.changed(profileId)
    })
    return entry.found
  }

  forget(tabNumber: number): void {
    this.tabs.get(tabNumber)?.stop()
    this.tabs.delete(tabNumber)
  }
}
