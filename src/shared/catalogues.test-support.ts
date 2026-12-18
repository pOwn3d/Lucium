// Every test reads the interface in any of its languages at once: the three catalogues are registered before each test file (vitest.config.mts).

import { registerCatalogue } from './i18n'
import { fr } from './i18n-fr'
import { en } from './i18n-en'
import { es } from './i18n-es'

registerCatalogue('fr', fr)
registerCatalogue('en', en)
registerCatalogue('es', es)
