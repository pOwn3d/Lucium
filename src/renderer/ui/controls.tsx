// Controls of the new interface (design handoff § 4.1 to 4.4 and 4.14). Every text comes in as a property: the screen that uses a component
// reads it with t(). The root of each carries `lu`, which gives it the tokens of the new interface (tokens.css).

import { useId, useRef, type InputHTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref } from 'react'
import { t } from '@shared/i18n'
import { nextSegment, passphraseState, passphraseStrength } from '@shared/ui-logic'
import { tipProps } from '../tooltip'
import { Icon } from './Icon'
import './ui.css'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'text' | 'text-danger'

export interface ButtonProps {
  children: ReactNode
  variant?: ButtonVariant
  /** 32 px, for the lock screen and an empty state. */
  large?: boolean
  type?: 'button' | 'submit'
  icon?: string
  /** The icon gives way to a spinner and the label does not change. */
  busy?: boolean
  /** The button stays reachable, so that a tooltip can say why; it does nothing. */
  disabled?: boolean
  autoFocus?: boolean
  /** A stable name for what the button does, for the checks that drive the window (the text of a button changes with the language). */
  dataAction?: string
  /** The button shows or hides something: whether it is shown. */
  expanded?: boolean
  /** The full name of the action when the visible text leaves out what it acts on ("Supprimer" on a row says which row to a screen reader). */
  ariaLabel?: string
  /** A tooltip, for what the label leaves unsaid (the key that does the same). */
  title?: string
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
}

/** A button that is off or busy answers nothing, a submit of its form included. */
const guard = (off: boolean, onClick?: (event: MouseEvent<HTMLButtonElement>) => void) => (event: MouseEvent<HTMLButtonElement>): void => {
  if (off) event.preventDefault()
  else onClick?.(event)
}

export function Button({ children, variant = 'secondary', large, type = 'button', icon, busy, disabled, autoFocus, dataAction, expanded, ariaLabel, title, onClick }: ButtonProps) {
  return (
    <button type={type} title={title} className={`lu lu-btn ${variant}${large ? ' large' : ''}`} aria-label={ariaLabel} aria-expanded={expanded} aria-disabled={disabled || undefined} aria-busy={busy || undefined} data-autofocus={autoFocus || undefined} data-action={dataAction} onClick={guard(Boolean(disabled || busy), onClick)}>
      {busy ? <span className="lu-spinner" aria-hidden="true" /> : icon && <Icon name={icon} />}
      {children}
    </button>
  )
}

export interface IconButtonProps {
  icon: string
  /** The name of the action: the accessible name and the tooltip, which are the same. */
  label: string
  /** The keycaps of its shortcut, shown in the tooltip. */
  keys?: string[]
  disabled?: boolean
  pressed?: boolean
  /** The button shows or hides something: whether it is shown. */
  expanded?: boolean
  /** A stable name for the action, for the checks that drive the window. */
  dataAction?: string
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
}

export function IconButton({ icon, label, keys, disabled, pressed, expanded, dataAction, onClick }: IconButtonProps) {
  return (
    <button type="button" className="lu lu-icon-btn" aria-label={label} aria-disabled={disabled || undefined} aria-pressed={pressed} aria-expanded={expanded} data-action={dataAction} {...tipProps(label, keys)} onClick={guard(Boolean(disabled), onClick)}>
      <Icon name={icon} />
    </button>
  )
}

export interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'className' | 'id'> {
  /** Always there: a placeholder is never the only label. */
  label: string
  /** The label is for screen readers only. */
  hideLabel?: boolean
  error?: string
  /** What to type, said under the field until an error takes its place. */
  hint?: string
  value: string
  onChange: (value: string) => void
}

export function Field({ label, hideLabel, error, hint, onChange, ...input }: FieldProps) {
  const id = useId()
  return (
    <div className="lu lu-field">
      <label htmlFor={id} className={hideLabel ? 'lu-sr' : undefined}>
        {label}
      </label>
      <input {...input} id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined} onChange={(event) => onChange(event.target.value)} />
      {hint && !error && (
        <p id={`${id}-hint`} className="lu-field-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="lu-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** The search field of a header: 26 px, a magnifier, its label for screen readers. */
export function SearchField({ label, placeholder, value, onChange, autoFocus, onEnter, inputRef }: { label: string; placeholder?: string; value: string; onChange: (value: string) => void; autoFocus?: boolean; onEnter?: () => void; /** For a panel that focuses the field once it appears. */ inputRef?: Ref<HTMLInputElement> }) {
  return (
    <span className="lu lu-search">
      <Icon name="search" />
      <input ref={inputRef} type="search" aria-label={label} placeholder={placeholder ?? t('templates.rechercher')} value={value} data-autofocus={autoFocus || undefined} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && onEnter && (event.preventDefault(), onEnter())} />
    </span>
  )
}

export interface PassphraseFieldsProps {
  first: string
  second: string
  onFirst: (value: string) => void
  onSecond: (value: string) => void
  labels: { first: string; second: string; gauge: string; rule: string; same: string; different: string }
  /** The most a field takes (what the main process accepts of a phrase). */
  maxLength?: number
  /** The first field takes the focus when the sheet opens; off when another field comes before it (the current phrase). */
  autoFocus?: boolean
}

/** The two fields of a new passphrase with the gauge and the two rules read live. The caller keeps its main button off with passphraseState(). */
export function PassphraseFields({ first, second, onFirst, onSecond, labels, maxLength, autoFocus = true }: PassphraseFieldsProps) {
  const state = passphraseState(first, second)
  const strength = passphraseStrength(state.segments)
  return (
    <div className="lu lu-passphrase">
      <Field type="password" autoComplete="new-password" label={labels.first} value={first} onChange={onFirst} maxLength={maxLength} data-autofocus={autoFocus || undefined} />
      <div className="lu-gauge" role="meter" aria-label={labels.gauge} aria-valuemin={0} aria-valuemax={4} aria-valuenow={state.segments}>
        {[1, 2, 3, 4].map((segment) => (
          <span key={segment} className={segment <= state.segments ? 'on' : undefined} />
        ))}
      </div>
      {strength && <p className="lu-strength">{strength === 'weak' ? t('passphrase.faible') : strength === 'fair' ? t('passphrase.correcte') : t('passphrase.solide')}</p>}
      <p className={state.longEnough ? 'lu-rule met' : 'lu-rule'}>
        {state.longEnough && <Icon name="check" />}
        {labels.rule}
      </p>
      <Field type="password" autoComplete="new-password" label={labels.second} value={second} onChange={onSecond} maxLength={maxLength} />
      <p className={state.identical ? 'lu-rule met' : 'lu-rule'} role="status">
        {state.identical && <Icon name="check" />}
        {state.identical === null ? '' : state.identical ? labels.same : labels.different}
      </p>
    </div>
  )
}

export interface SegmentedProps<T extends string> {
  /** The name of the group, for screen readers. */
  label: string
  /** 2 to 5: beyond that, a drop-down menu. */
  /** `name`: what a screen reader says when the visible label is only a letter (« Petite » for « S »). */
  options: readonly { value: T; label: string; name?: string }[]
  value: T
  onChange: (value: T) => void
}

export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  const rail = useRef<HTMLDivElement>(null)
  // A value no option has still leaves one segment that Tab reaches.
  const chosen = Math.max(0, options.findIndex((option) => option.value === value))
  const onKeyDown = (event: KeyboardEvent): void => {
    const next = nextSegment(chosen, options.length, event.key)
    if (next === chosen || next < 0) return
    event.preventDefault()
    onChange(options[next]!.value)
    rail.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
  }
  return (
    <div ref={rail} className="lu lu-segmented" role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
      {options.map((option, index) => (
        <button key={option.value} type="button" role="radio" aria-checked={option.value === value} tabIndex={index === chosen ? 0 : -1} aria-label={option.name} title={option.name} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** Applies at once, with no "Save" button. */
export function Switch({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return <button type="button" role="switch" className="lu lu-switch" aria-label={label} aria-checked={checked} aria-disabled={disabled || undefined} onClick={() => !disabled && onChange(!checked)} />
}

interface ToggleProps {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}

/** `ariaLabel`: the full name when the visible label leaves out what the box acts on (a « Garder » on each row of a list). */
export function Checkbox({ label, checked, disabled, ariaLabel, onChange }: ToggleProps & { ariaLabel?: string }) {
  return (
    <label className="lu lu-check">
      <input type="checkbox" checked={checked} disabled={disabled} aria-label={ariaLabel} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  )
}

export type TagTone = 'neutral' | 'accent' | 'info' | 'attention' | 'danger' | 'succes'

export function Tag({ tone = 'neutral', children }: { tone?: TagTone; children: ReactNode }) {
  return <span className={`lu lu-tag ${tone}`}>{children}</span>
}
