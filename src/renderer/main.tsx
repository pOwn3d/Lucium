import { App } from './App'
import { FLOATING } from './Sidebar'
import { IconRetries } from './icon-retries'
import { mountRoot } from './root'
import './styles.css'
import './roles.css'
import './forced-colors.css'
import './private'
import { lockDocumentDrops } from './surface'
import { api } from './api'
import { installTips } from './tip-delegate'
import { reportKeyboardLayout } from './keyboard-layout'
import { greyDisabledActions } from './disabled-actions'

lockDocumentDrops()
// The floating sidebar is a view of its own at the edge of the window: its places are not the window's.
installTips({ inPage: FLOATING })
// The shell recognises a shortcut held with Option (the switcher of tabs on ⌥A) by the layout the window reads.
reportKeyboardLayout((characters) => api().keyboardLayout(characters), (listener) => api().onWindowFocus(listener))

mountRoot(
  <IconRetries>
    <App />
  </IconRetries>
)
greyDisabledActions()
