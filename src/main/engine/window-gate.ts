// A gate the shell gives the engine is made of functions of one window (its settings, its actions), and the engine has one slot for it. A window that
// closes takes its own away: the slot kept the last one given, so a closed private window stayed in memory and went on answering with its settings.

export function windowGate<T>() {
  /** What each window gave, the latest last. */
  const given = new Map<object | undefined, T>()
  const release = (owner: object | undefined): void => void given.delete(owner)
  return {
    /** The gate of `owner` takes the slot. Null: the feature is off, for every window. */
    set(gate: T | null, owner?: object): void {
      if (gate === null) return given.clear()
      release(owner)
      given.set(owner, gate)
    },
    /** `owner` is gone: the slot goes back to the window that had it before. */
    release,
    get(): T | null {
      return [...given.values()].at(-1) ?? null
    }
  }
}
