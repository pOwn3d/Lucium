// Part of the dialog bridge preload (dialog-bridge.ts): tells the main process that a notification of this page was clicked, so that its tab comes to
// the front. The page's `Notification` is wrapped to listen for the click; the page is given no way to send the message itself, and an event it
// dispatches by hand (`isTrusted` false) sends nothing. Notifications of a service worker or of a frame are not covered.

import { contextBridge, ipcRenderer } from 'electron'
import { NOTIFICATION_CLICK } from '../shared/notification-click'

/** Self-contained on purpose: Electron serializes this function and runs it in the main world, before the scripts of the page. */
function mainWorldNotifications(clicked: () => void): void {
  const Native = window.Notification
  if (typeof Native !== 'function') return
  // Taken now: a page that replaces them later must not be able to steer the calls below.
  const apply = Reflect.apply
  const construct = Reflect.construct
  const listen = EventTarget.prototype.addEventListener
  const onClick = (event: Event): void => {
    if (event.isTrusted) clicked()
  }
  window.Notification = new Proxy(Native, {
    construct(target, args, newTarget) {
      const notification = construct(target, args, newTarget) as Notification
      apply(listen, notification, ['click', onClick])
      return notification
    }
  })
}

export function installNotificationClick(): void {
  try {
    contextBridge.executeInMainWorld({ func: mainWorldNotifications, args: [() => ipcRenderer.send(NOTIFICATION_CLICK)] })
  } catch (error) {
    console.warn('[lucium] the click on a notification could not be followed in this document:', error instanceof Error ? error.message : String(error))
  }
}
