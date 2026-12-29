import { ExtensionsPage } from './ExtensionsPage'
import { HelpPage } from './HelpPage'
import { mountRoot } from './root'
import './styles.css'
import './roles.css'
import './settings.css'
import './templates/primitives.css'
import './extensions-page.css'
import './help-page.css'
import './forced-colors.css'
import { lockDocumentDrops } from './surface'
import { installTips } from './tip-delegate'

lockDocumentDrops()
installTips({ inPage: true })

// The one internal page draws the extensions, and the help at `/help` (shared/internal-page.ts).
mountRoot(location.pathname === '/help' ? <HelpPage /> : <ExtensionsPage />)
