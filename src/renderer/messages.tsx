// The view of the messages (shell/browser-layout.ts): the notice of the window, drawn at the middle of the foot of the page area (refonte P10).
// It draws what the snapshot says (`toast`); the clock, the buttons and the end of the notice are the main process's, and each answer goes to it by
// the channels of the notice. The view tells the size of its stack so that the main process lays it no bigger than that: the page stays clickable around it.

import { useEffect, useMemo, useRef, useState } from 'react'
import { t } from '@shared/i18n'
import { MESSAGE_VIEW } from '@shared/message-view'
import { toastMessage } from '@shared/message-queue'
import { mountRoot } from './root'
import { api, useSnapshot } from './api'
import { useWindowScheme } from './card-scheme'
import { Messages } from './ui/Messages'
import { lockDocumentDrops } from './surface'
import './roles.css'
import './forced-colors.css'
import './messages.css'

lockDocumentDrops()

/** How long the empty stack is on the page before the first message goes in: time for the accessibility tree to hold the live region. */
const REGION_LEAD_MS = 100

function MessagesPage() {
  const snapshot = useSnapshot()
  useWindowScheme()
  const toast = snapshot?.toast ?? null
  // A live region says what arrives inside it, not what it was born with, and this view is made for the notice it shows: the stack goes in empty first.
  const [listening, setListening] = useState(false)
  const drawn = snapshot !== null
  useEffect(() => {
    if (!drawn) return
    const wait = setTimeout(() => setListening(true), REGION_LEAD_MS)
    return () => clearTimeout(wait)
  }, [drawn])
  const messages = useMemo(() => (listening && toast ? [toastMessage(toast)] : []), [listening, toast])
  const stack = useRef<HTMLDivElement>(null)
  // The size of the stack, margin and band of shadow included: said again at each change, and only when it changed.
  useEffect(() => {
    const element = stack.current?.firstElementChild
    if (!(element instanceof HTMLElement)) return
    let said = ''
    const say = (): void => {
      const box = element.getBoundingClientRect()
      // An empty stack has no size to give: a view laid at the size of nothing would squeeze the next message into it.
      if (box.height === 0) return
      // The band of the shadow on both sides and above, the margin below.
      const size = { width: Math.ceil(box.width) + MESSAGE_VIEW.shadow * 2, height: Math.ceil(box.height) + MESSAGE_VIEW.margin + MESSAGE_VIEW.shadow }
      const key = `${size.width}x${size.height}`
      if (key === said) return
      said = key
      api().messagesSize(size)
    }
    say()
    const watch = new ResizeObserver(say)
    watch.observe(element)
    return () => watch.disconnect()
  }, [toast?.id, toast?.message, toast?.detail, toast?.action, toast?.secondAction, toast?.waiting?.total])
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
        onNext={(id) => act.toastTurn(id, 'next')}
        onLater={(id) => act.toastTurn(id, 'later')}
      />
    </div>
  )
}

mountRoot(<MessagesPage />)
