// The view of the messages (shell/browser-layout.ts): the notice of the window, drawn at the bottom left of the page area (design handoff § 4.9, SPEC § 19.5
// and § 19.11). It draws what the snapshot says (`toast`); the clock, the buttons and the end of the notice are the main process's, and each answer goes to it by
// the channels of the notice. The view tells the size of its stack so that the main process lays it no bigger than that: the page stays clickable around it.

import { useEffect, useMemo, useRef } from 'react'
import { t } from '@shared/i18n'
import { MESSAGE_VIEW } from '@shared/message-view'
import { toastMessage } from '@shared/message-queue'
import { mountRoot } from './root'
import { api, useSnapshot } from './api'
import { useWindowScheme } from './card-scheme'
import { Messages } from './ui/Messages'
import { lockDocumentDrops } from './surface'
import './forced-colors.css'
import './messages.css'

lockDocumentDrops()

function MessagesPage() {
  const snapshot = useSnapshot()
  useWindowScheme()
  const toast = snapshot?.toast ?? null
  const messages = useMemo(() => (toast ? [toastMessage(toast)] : []), [toast])
  const stack = useRef<HTMLDivElement>(null)
  // The size of the stack, margin and band of shadow included: said again at each change, and only when it changed.
  useEffect(() => {
    const element = stack.current?.firstElementChild
    if (!(element instanceof HTMLElement)) return
    let said = ''
    const say = (): void => {
      const box = element.getBoundingClientRect()
      // 12 px of margin at the left and the foot, the band of the shadow at the right and above.
      const size = { width: Math.ceil(box.width) + MESSAGE_VIEW.margin + MESSAGE_VIEW.shadow, height: Math.ceil(box.height) + MESSAGE_VIEW.margin + MESSAGE_VIEW.shadow }
      const key = `${size.width}x${size.height}`
      if (key === said) return
      said = key
      api().messagesSize(size)
    }
    say()
    const watch = new ResizeObserver(say)
    watch.observe(element)
    return () => watch.disconnect()
  }, [toast?.id, toast?.message, toast?.detail, toast?.action, toast?.secondAction])
  if (!snapshot) return null
  const act = api()
  return (
    <div ref={stack}>
      <Messages
        messages={messages}
        closeLabel={t('translate.close')}
        onDismiss={(id) => act.toastDismiss(id)}
        onAction={(id, second) => act.toastAction(id, second)}
        onHold={(id, held) => act.toastHold(id, held)}
      />
    </div>
  )
}

mountRoot(<MessagesPage />)
