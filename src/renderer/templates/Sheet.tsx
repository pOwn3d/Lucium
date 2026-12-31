// The template of the small editors: edit a tab, a favourite, the reload of a page, the name of a window,
// a live folder, the QR code, the translation. One width, one header (glyph, title, and in grey what is being edited), one foot: the destructive action
// on the left, "Annuler" then the main action on the right.
//
//   <Sheet title="Modifier l’onglet" context={tab.title} glyph={<PlusGlyph />} onCancel={close}
//          primary={{ label: 'Enregistrer', disabled: !valid }} onSubmit={save} footStart={<button className="tk-btn quiet danger">Fermer l’onglet</button>}>
//     <SheetField label="Nom" error={problem}>{(field) => <input className="tk-field" {...field} value={name} onChange={…} data-autofocus />}</SheetField>
//   </Sheet>
//
// With an `anchor` (the element that opened it, in window coordinates) the sheet is a bubble hung from that element (AnchoredBubble.tsx);
// without one it is the centred sheet.
//
// What it does for every editor: Escape and "Annuler" leave it, Return in a field submits it, the focus goes to the first field
// (or to `data-autofocus`) when it opens and back to what had it when it leaves. It is a form: the main button is its submit button.

import { useId, type FormEvent, type ReactNode } from 'react'
import { t } from '@shared/i18n'
import type { BubbleAlign, BubbleSide } from '@shared/anchored-bubble'
import type { PlusAnchor } from '@shared/plus-menu'
import { Button } from '../ui/controls'
import { Popover, Sheet as SharedSheet, type Gravity } from '../ui/surfaces'
import { hueProps } from './hue'
import './primitives.css'
import './sheet.css'

/** The width every small editor has. */
export const SHEET_WIDTH = 420

export interface SheetProps {
  title: string
  /** What is being edited, in grey: the name of the tab, the domain. */
  context?: string
  glyph?: ReactNode
  /** The icon of the header when no glyph is given: a name of src/renderer/ui/icons. Without either, the header is the title alone. */
  icon?: string
  /** A sheet that warns: its icon takes the colour of the gravity. */
  gravity?: Gravity
  hue?: number
  /** A class of the panel itself, for the stylesheet that draws what is its own (`qr-panel`). */
  className?: string
  /** The element that opened the sheet: it is then a bubble hung from it, on `side` (below by default). */
  anchor?: PlusAnchor
  side?: BubbleSide
  align?: BubbleAlign
  /** Escape and "Annuler". */
  onCancel: () => void
  /** Escape, when it is to do less than the cancel button (leave without choosing, where « Tout garder » remembers a choice). Default: `onCancel`. */
  onEscape?: () => void
  /** `null`: no "Annuler" (a sheet that only shows something, and has a main action "Fermer"). */
  cancelLabel?: string | null
  /** The main action: the submit button of the form. */
  primary?: { label: string; disabled?: boolean; busy?: boolean; danger?: boolean; title?: string }
  /** What the form does when it is submitted (the main button, or Return in a field). */
  onSubmit?: () => void
  /** The destructive action, on the left of the foot. */
  footStart?: ReactNode
  children?: ReactNode
}

export function Sheet({ title, context, icon, gravity, glyph, hue, className, anchor, side, align, onCancel, onEscape, cancelLabel, primary, onSubmit, footStart, children }: SheetProps) {
  const formId = useId()
  const { className: hueClass, style } = hueProps(hue)
  const classes = ['sh', hueClass, className].filter(Boolean).join(' ')

  // A disabled or busy main button answers nothing: Return in a field must not get past it either.
  const submit = (): void => {
    if (!primary?.disabled && !primary?.busy) onSubmit?.()
  }
  const buttons = (
    <>
      {cancelLabel !== null && <Button onClick={onCancel}>{cancelLabel ?? t('templates.annuler')}</Button>}
      {primary && (
        <Button type="submit" variant={primary.danger ? 'danger' : 'primary'} disabled={primary.disabled} busy={primary.busy} title={primary.title}>
          {primary.label}
        </Button>
      )}
    </>
  )

  if (!anchor) {
    return (
      <SharedSheet width={SHEET_WIDTH} icon={icon} gravity={gravity} glyph={glyph} className={classes} style={style} title={title} count={context} footStart={footStart} actions={buttons} onCancel={onCancel} onEscape={onEscape} onSubmit={submit}>
        <div className="sh-body">{children}</div>
      </SharedSheet>
    )
  }
  // Hung from the element that opened it: not a centred modal, so it is the shared Popover; the form (and its foot) lives in the popover body.
  const onFormSubmit = (event: FormEvent): void => {
    event.preventDefault()
    submit()
  }
  return (
    <Popover anchor={anchor} side={side} align={align} glyph={glyph} icon={icon} className={classes} style={style} title={title} link={context ? <span className="sh-ctx" title={context}>{context}</span> : undefined} onClose={onEscape ?? onCancel}>
      <form id={formId} className="sh-form" onSubmit={onFormSubmit} noValidate>
        <div className="sh-body">{children}</div>
        <footer className="sh-foot">
          {footStart && <span className="sh-start">{footStart}</span>}
          {buttons}
        </footer>
      </form>
    </Popover>
  )
}

export interface SheetFieldProps {
  label: string
  /** A line of help under the control. */
  help?: string
  /** What is wrong, said before the person submits: it marks the control invalid and is read with it. */
  error?: string
  /** The control: it must take these props (`id`, `aria-describedby`, `aria-invalid`). */
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode
}

export function SheetField({ label, help, error, children }: SheetFieldProps) {
  const id = useId()
  const noteId = `${id}-note`
  return (
    <div className="sh-field">
      <label htmlFor={id}>{label}</label>
      {children({ id, ...(help || error ? { 'aria-describedby': noteId } : {}), ...(error ? { 'aria-invalid': true as const } : {}) })}
      {error ? (
        <p id={noteId} className="sh-error" role="alert">
          {error}
        </p>
      ) : (
        help && (
          <p id={noteId} className="sh-help">
            {help}
          </p>
        )
      )}
    </div>
  )
}
