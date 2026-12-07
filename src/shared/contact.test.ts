import { describe, expect, it } from 'vitest'
import { CONTACT_LIMITS, EMPTY_CONTACT, checkedContact, isContactShape, storedContact, type ContactDetails } from './contact'

const ME: ContactDetails = { givenName: 'Jeanne', familyName: 'Exemple', street: '1 rue des Essais', postalCode: '00000', city: 'Testville', country: 'France', phone: '+33 1 00 00 00 00', email: 'jeanne@example.org' }

describe('the contact details', () => {
  it('are trimmed, and a field may stay empty', () => {
    expect(checkedContact({ ...ME, city: '  Testville  ', phone: '' })).toEqual({ ok: true, contact: { ...ME, phone: '' } })
  })

  it('refuses a control character, a line break, a field too long and an e-mail without an @, naming the field and no value', () => {
    expect(checkedContact({ ...ME, street: 'a\nb' })).toEqual({ ok: false, problem: 'street' })
    expect(checkedContact({ ...ME, city: 'a\u2028b' })).toEqual({ ok: false, problem: 'city' })
    expect(checkedContact({ ...ME, postalCode: '0'.repeat(CONTACT_LIMITS.postalCode + 1) })).toEqual({ ok: false, problem: 'postalCode' })
    expect(checkedContact({ ...ME, email: 'jeanne' })).toEqual({ ok: false, problem: 'email' })
  })

  it('refuses details with nothing in them', () => {
    expect(checkedContact({ ...EMPTY_CONTACT, city: '   ' })).toEqual({ ok: false, problem: 'empty' })
  })

  it('takes exactly the eight fields, as strings', () => {
    expect(isContactShape(ME)).toBe(true)
    expect(isContactShape({ ...ME, company: 'x' })).toBe(false)
    expect(isContactShape({ ...ME, phone: 1 })).toBe(false)
    const { phone: _phone, ...seven } = ME
    expect(isContactShape(seven)).toBe(false)
  })

  it('reads back from a vault only what a save writes', () => {
    expect(storedContact(ME)).toEqual(ME)
    expect(storedContact({ ...ME, city: ' Testville' })).toBeNull()
    expect(storedContact(null)).toBeNull()
  })
})
