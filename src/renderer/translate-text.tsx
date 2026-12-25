import { t } from '@shared/i18n'
import { mountRoot } from './root'
import { TranslateTextWindow } from './TranslateTextWindow'
import { useSnapshot } from './api'
import './styles.css'
import './roles.css'
import './forced-colors.css'
import './settings.css'
import { lockDocumentDrops } from './surface'
import { useWindowTitle } from './window-title'

lockDocumentDrops()

/** The window once the snapshot has set the language of the interface: before it, every text would be read in French. */
function TranslateTextPage() {
  const snapshot = useSnapshot()
  useWindowTitle(snapshot ? t('translate.text-title') : null)
  if (!snapshot) return null
  return <TranslateTextWindow />
}

mountRoot(<TranslateTextPage />)
