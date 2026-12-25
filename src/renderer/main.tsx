import { App } from './App'
import { IconRetries } from './icon-retries'
import { mountRoot } from './root'
import './styles.css'
import './roles.css'
import './forced-colors.css'
import './private'
import { lockDocumentDrops } from './surface'
import { api } from './api'
import { reportKeyboardLayout } from './keyboard-layout'
import { greyDisabledActions } from './disabled-actions'

lockDocumentDrops()
// The shell recognises a shortcut held with Option (the switcher of tabs on ⌥A) by the layout the window reads.
reportKeyboardLayout((characters) => api().keyboardLayout(characters), (listener) => api().onWindowFocus(listener))

mountRoot(
  <IconRetries>
    <App />
  </IconRetries>
)
greyDisabledActions()
