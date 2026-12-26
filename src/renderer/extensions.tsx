import { ExtensionsPage } from './ExtensionsPage'
import { mountRoot } from './root'
import './styles.css'
import './roles.css'
import './settings.css'
import './templates/primitives.css'
import './extensions-page.css'
import './forced-colors.css'
import { lockDocumentDrops } from './surface'

lockDocumentDrops()

mountRoot(<ExtensionsPage />)
