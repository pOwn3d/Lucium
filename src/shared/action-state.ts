// What a toolbar of extension icons shows, for the window it is in. The library keeps one state per profile: the badge, the title and the
// popup of each action, by tab, and "the tab on screen" of the window that last had the focus. A window of the profile that is not that one
// then draws the other window's tab (and its badge), and a text set for no tab in particular hides the one set for this tab. Pure rules.

/** What an action holds for one tab (the library leaves out the icon: it is fetched as a picture). */
export interface ActionTabDetails {
  text?: string
  color?: unknown
  title?: string
  popup?: string
  iconModified?: number
}

/** One extension's action, as `browserAction.getState` hands it to the toolbar. */
export interface ActionDetails extends ActionTabDetails {
  id: string
  tabs: Record<string, ActionTabDetails>
}

export interface ActionBarState {
  activeTabId?: number
  actions: ActionDetails[]
}

/**
 * The state as the window whose tab on screen is `tabNumber` should draw it: that tab is the active one, and what an action set for that tab
 * (the rule of the chrome.action API: it beats what was set for every tab) is what the action shows. With no tab on screen the default of each action is shown.
 * Anything that is not a state is returned as it came.
 */
export function actionBarStateFor<T>(state: T, tabNumber: number | undefined): T {
  const value = state as unknown as ActionBarState | null | undefined
  if (typeof value !== 'object' || value === null || !Array.isArray(value.actions)) return state
  const actions = value.actions.map((action) => {
    const own = tabNumber === undefined ? undefined : action.tabs?.[String(tabNumber)]
    const { tabs: _others, ...rest } = action
    return { ...rest, ...own, tabs: {} }
  })
  const { activeTabId: _library, ...others } = value
  return { ...others, ...(tabNumber === undefined ? {} : { activeTabId: tabNumber }), actions } as unknown as T
}

/** The state of a toolbar with the buttons that are switched off marked so (`disabled`), for the interface to grey them. */
export function withDisabled<T>(state: T, disabled: (extensionId: string) => boolean): T {
  const value = state as unknown as ActionBarState | null | undefined
  if (typeof value !== 'object' || value === null || !Array.isArray(value.actions)) return state
  return { ...value, actions: value.actions.map((action) => (disabled(action.id) ? { ...action, disabled: true } : action)) } as unknown as T
}

/**
 * What `chrome.action.enable` and `disable` set, for one extension in one profile: enabled by default, and what was set for a tab beats what was set for every tab.
 * With the `declarativeContent` rules it decides whether the button is greyed; `isEnabled` reads this alone, as on the platform.
 */
export class ActionEnabled {
  private readonly all = new Map<string, boolean>()
  private readonly tabs = new Map<string, Map<number, boolean>>()

  set(key: string, tabNumber: number | undefined, enabled: boolean): void {
    if (tabNumber === undefined) {
      this.all.set(key, enabled)
      return
    }
    const own = this.tabs.get(key) ?? new Map<number, boolean>()
    this.tabs.set(key, own.set(tabNumber, enabled))
  }

  isEnabled(key: string, tabNumber: number | undefined): boolean {
    return (tabNumber === undefined ? undefined : this.tabs.get(key)?.get(tabNumber)) ?? this.all.get(key) ?? true
  }

  /** The extension was unloaded: the next load starts enabled, as on the platform. */
  forget(key: string): void {
    this.all.delete(key)
    this.tabs.delete(key)
  }

  forgetTab(tabNumber: number): void {
    for (const own of this.tabs.values()) own.delete(tabNumber)
  }
}
