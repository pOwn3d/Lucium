// The unit conversions of the command bar ("5 km en m" gives 5000 m): length, mass, volume and temperature, computed here from a closed
// list of units. No currency: a rate would need the network.

import { CALC_INPUT_MAX, formatCalcNumber } from './calc'
import { foldAccentsAndQuotes } from './fold'

type Dimension = 'length' | 'mass' | 'volume' | 'temperature'

interface Unit {
  dimension: Dimension
  /** What is written after the value. */
  symbol: string
  /** To and from the base of the dimension: metre, gram, litre, degree Celsius. */
  toBase(value: number): number
  fromBase(value: number): number
}

/** Every word that names a unit, folded (no accent, no case). A Map: a typed word never reaches a property of an object. */
const UNITS = new Map<string, Unit>()

function add(dimension: Dimension, symbol: string, names: string, toBase: Unit['toBase'], fromBase: Unit['fromBase']): void {
  const unit: Unit = { dimension, symbol, toBase, fromBase }
  for (const name of names.split(' ')) UNITS.set(name, unit)
}

/** A unit that is a multiple of the base of its dimension, named in French, English and Spanish. */
const linear = (dimension: Dimension, symbol: string, factor: number, names: string): void => add(dimension, symbol, names, (v) => v * factor, (v) => v / factor)

linear('length', 'mm', 0.001, 'mm millimetre millimetres millimeter millimeters milimetro milimetros')
linear('length', 'cm', 0.01, 'cm centimetre centimetres centimeter centimeters centimetro centimetros')
linear('length', 'm', 1, 'm metre metres meter meters metro metros')
linear('length', 'km', 1000, 'km kilometre kilometres kilometer kilometers kilometro kilometros')
linear('length', 'in', 0.0254, 'in inch inches pouce pouces pulgada pulgadas')
linear('length', 'ft', 0.3048, 'ft foot feet pied pieds pie pies')
linear('length', 'yd', 0.9144, 'yd yard yards yarda yardas')
linear('length', 'mi', 1609.344, 'mi mile miles milla millas')
linear('mass', 'mg', 0.001, 'mg milligramme milligrammes milligram milligrams miligramo miligramos')
linear('mass', 'g', 1, 'g gramme grammes gram grams gramo gramos')
linear('mass', 'kg', 1000, 'kg kilo kilos kilogramme kilogrammes kilogram kilograms kilogramo kilogramos')
linear('mass', 't', 1_000_000, 't tonne tonnes tonelada toneladas')
linear('mass', 'oz', 28.349523125, 'oz ounce ounces once onces onza onzas')
linear('mass', 'lb', 453.59237, 'lb lbs pound pounds libra libras')
linear('volume', 'mL', 0.001, 'ml millilitre millilitres milliliter milliliters mililitro mililitros')
linear('volume', 'cL', 0.01, 'cl centilitre centilitres centiliter centiliters centilitro centilitros')
linear('volume', 'dL', 0.1, 'dl decilitre decilitres deciliter deciliters decilitro decilitros')
linear('volume', 'L', 1, 'l litre litres liter liters litro litros')
// The American gallon.
linear('volume', 'gal', 3.785411784, 'gal gallon gallons galon galones')
add('temperature', '°C', 'c °c celsius', (v) => v, (v) => v)
add('temperature', '°F', 'f °f fahrenheit', (v) => ((v - 32) * 5) / 9, (v) => (v * 9) / 5 + 32)
add('temperature', 'K', 'k kelvin kelvins', (v) => v - 273.15, (v) => v + 273.15)

/** An amount, a unit, a word that asks for another one, that unit. */
const CONVERSION = /^([+\-−]?\d+(?:[.,]\d+)?) ?([°a-z]+) (?:en|in|to|vers|a|->|→) ([°a-z]+)$/

export interface ConversionRow {
  /** The answer with its unit, for the row. */
  display: string
  /** The answer, for the clipboard: the number alone. */
  copy: string
  /** What was typed, tidied. */
  expression: string
}

/** The row for a text, or null when it is not a conversion between two units of one dimension. */
export function conversionRow(input: string): ConversionRow | null {
  // The bound also keeps the value finite: no amount of 200 characters overflows once multiplied by a factor of the list.
  if (input.length > CALC_INPUT_MAX) return null
  const expression = input.trim().replace(/\s+/g, ' ')
  const [, amount = '', fromName = '', toName = ''] = CONVERSION.exec(foldAccentsAndQuotes(expression)) ?? []
  const from = UNITS.get(fromName)
  const to = UNITS.get(toName)
  if (!from || !to || from.dimension !== to.dimension) return null
  const value = to.fromBase(from.toBase(Number(amount.replace('−', '-').replace(',', '.'))))
  const comma = amount.includes(',')
  return { display: `${formatCalcNumber(value, comma, true)} ${to.symbol}`, copy: formatCalcNumber(value, comma, false), expression }
}
