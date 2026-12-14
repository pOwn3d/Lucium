// The name of each contact detail, in the language of the interface: the form of the panel and the notices of the main process say the same ones.

import type { ContactField } from './contact'
import { t } from './i18n'

export const contactFieldLabel = (field: ContactField): string =>
  ({
    givenName: () => t('contact.prenom'),
    familyName: () => t('contact.nom'),
    street: () => t('contact.adresse'),
    postalCode: () => t('contact.code-postal'),
    city: () => t('contact.ville'),
    country: () => t('contact.pays'),
    phone: () => t('contact.telephone'),
    email: () => t('contact.courriel')
  })[field]()
