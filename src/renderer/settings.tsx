import { SettingsWindow } from './SettingsWindow'
import { mountRoot } from './root'
import './styles.css'
import './roles.css'
import './forced-colors.css'
import './settings.css'
import { lockDocumentDrops } from './surface'
import { installTips } from './tip-delegate'

lockDocumentDrops()
installTips({ inPage: true })

mountRoot(<SettingsWindow />)
