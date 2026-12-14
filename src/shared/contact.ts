// The contact details of the password manager: one person, eight fields, kept inside the sealed content of the vault (password-vault.ts) and
// written into a form only on request (fake-fill.ts, `contactPlan`). Pure: what may be kept is decided here, for the vault and for the IPC.

import { isRecord } from './record'

export const CONTACT_FIELDS = ['givenName', 'familyName', 'street', 'postalCode', 'city', 'country', 'phone', 'email'] as const
export type ContactField = (typeof CONTACT_FIELDS)[number]
export type ContactDetails = Record<ContactField, string>

export const CONTACT_LIMITS: Readonly<Record<ContactField, number>> = { givenName: 100, familyName: 100, street: 200, postalCode: 20, city: 100, country: 100, phone: 40, email: 254 }

export const EMPTY_CONTACT: Readonly<ContactDetails> = Object.freeze({ givenName: '', familyName: '', street: '', postalCode: '', city: '', country: '', phone: '', email: '' })

/** What is wrong with details: a field by its name, or nothing filled at all. Never a value. */
export type ContactProblem = ContactField | 'empty'

/** The eight fields and no other, each a string: the shape of a request and of what the vault holds. */
export function isContactShape(raw: unknown): raw is ContactDetails {
  return isRecord(raw) && Object.keys(raw).length === CONTACT_FIELDS.length && CONTACT_FIELDS.every((field) => typeof raw[field] === 'string')
}

/** Details as the user gives them, checked: trimmed, on one line, within the length of the field, an address of e-mail that has the shape of one. */
export function checkedContact(raw: ContactDetails): { ok: true; contact: ContactDetails } | { ok: false; problem: ContactProblem } {
  const contact: ContactDetails = { ...EMPTY_CONTACT }
  for (const field of CONTACT_FIELDS) {
    const value = raw[field].trim()
    // Control characters and the two line separators: a field of a form holds one line.
    if (value.length > CONTACT_LIMITS[field] || /[\p{Cc}\u2028\u2029]/u.test(value)) return { ok: false, problem: field }
    contact[field] = value
  }
  if (contact.email !== '' && !/^[^\s@]+@[^\s@]+$/.test(contact.email)) return { ok: false, problem: 'email' }
  if (CONTACT_FIELDS.every((field) => contact[field] === '')) return { ok: false, problem: 'empty' }
  return { ok: true, contact }
}

/** The details of the vault's content, or null when this version does not accept them: they must be exactly what `checkedContact` writes. */
export function storedContact(raw: unknown): ContactDetails | null {
  if (!isContactShape(raw)) return null
  const checked = checkedContact(raw)
  return checked.ok && CONTACT_FIELDS.every((field) => checked.contact[field] === raw[field]) ? checked.contact : null
}
