// The « back » and « forward » buttons of a mouse or of a keyboard, which Windows and Linux report as `app-command` on the window (macOS does not).

export function followAppCommands(
  win: { on: (event: 'app-command', listener: (event: unknown, command: string) => void) => unknown },
  nav: (to: 'back' | 'forward') => void
): void {
  win.on('app-command', (_event, command) => {
    if (command === 'browser-backward') nav('back')
    else if (command === 'browser-forward') nav('forward')
  })
}
