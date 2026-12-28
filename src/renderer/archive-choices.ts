// The delays of the automatic archive, as the Settings and the first launch offer them.

import { t } from '@shared/i18n'

export const archiveChoices = (): Array<[number, string]> => [[0, t('settings.jamais')], [6, t('settings.apres-6-heures')], [12, t('settings.apres-12-heures')], [24, t('settings.apres-1-jour')], [168, t('settings.apres-7-jours')], [720, t('settings.apres-30-jours')]]
