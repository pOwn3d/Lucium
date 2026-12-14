// The toolbar buttons an extension switched off (`action.disable`, `declarativeContent`) are greyed. The buttons are drawn by the library inside
// `<browser-action-list>`, which knows no such state: the main process marks it in what the list reads, and this puts the mark on the button
// (`::part(disabled)` in the style sheets). The click itself is refused by the main process.

interface ActionsUpdate {
  actions: Array<{ id: string; disabled?: boolean }>
}

interface ActionsBridge {
  addEventListener(name: 'update', listener: (state: ActionsUpdate) => void): void
}

export function greyDisabledActions(root: Document = document, bridge: ActionsBridge | undefined = (window as unknown as { browserAction?: ActionsBridge }).browserAction): void {
  // A private window has no extensions, hence no bridge.
  bridge?.addEventListener('update', (state) => {
    // After the lists have drawn the same update: a button of a new extension is made by them.
    setTimeout(() => {
      for (const list of root.querySelectorAll('browser-action-list')) {
        for (const action of state.actions) {
          const button = list.shadowRoot?.getElementById(action.id)
          if (!button) continue
          button.part.toggle('disabled', action.disabled === true)
          if (action.disabled === true) button.setAttribute('aria-disabled', 'true')
          else button.removeAttribute('aria-disabled')
        }
      }
    }, 0)
  })
}
