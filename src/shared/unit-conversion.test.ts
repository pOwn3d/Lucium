import { describe, expect, it } from 'vitest'
import { isCalcCopy } from './calc'
import { conversionRow } from './unit-conversion'

const copied = (text: string): string | undefined => conversionRow(text)?.copy

describe('unit conversions typed in the command bar', () => {
  it('converts a length, a mass, a volume and a temperature', () => {
    expect(conversionRow('5 km en m')).toEqual({ display: '5000 m', copy: '5000', expression: '5 km en m' })
    expect(copied('1 mi to km')).toBe('1.609344')
    expect(copied('12 in en cm')).toBe('30.48')
    expect(copied('1 kg in g')).toBe('1000')
    expect(copied('1 lb en kg')).toBe('0.45359237')
    expect(copied('2 l en ml')).toBe('2000')
    expect(copied('1 gal to l')).toBe('3.785411784')
    expect(copied('100 °C en °F')).toBe('212')
    expect(copied('-40 f to c')).toBe('-40')
    expect(copied('0 °C en K')).toBe('273.15')
  })

  it('reads the words of the three languages, the decimal comma and the case', () => {
    expect(conversionRow('  2,5  Kilomètres   en  mètres ')).toEqual({ display: '2500 m', copy: '2500', expression: '2,5 Kilomètres en mètres' })
    expect(copied('1,5 m a cm')).toBe('150')
    expect(copied('3 feet to inches')).toBe('36')
    expect(copied('5m → cm')).toBe('500')
  })

  it('refuses what is not a conversion: another dimension, a unit it does not know, a currency, no amount', () => {
    for (const text of ['5 km en kg', '5 km en parsec', '10 eur en usd', 'km en m', '5 km', '5 en m', 'à 5 km en voiture', '', `${'9'.repeat(400)} km en m`]) expect(conversionRow(text), text).toBeNull()
  })

  it('copies a number the main process accepts, however large or small', () => {
    for (const text of ['123456 km en mm', '0,000001 mg en t', '-12,5 c en f']) expect(isCalcCopy(copied(text)), text).toBe(true)
  })
})
