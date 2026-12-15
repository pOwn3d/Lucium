import { t } from '@shared/i18n'
import { Dialog } from './ui/surfaces'

interface ArcDialogProps {
  title: string
  message?: string
  /** What the box is about, one line each (the profiles it will erase): a list under the message. */
  items?: readonly string[]
  cancelLabel?: string
  confirmLabel: string
  /**
   * The confirm button is red (an action that cannot be undone) unless this is false. A red box has "Annuler" for its default button, focused when it
   * opens: Return does not confirm it.
   */
  danger?: boolean
  onCancel: () => void
  onConfirm: () => void
}

/**
 * The confirmation of the settings and of the Tweak editor: the shared `Dialog` of ui/surfaces.tsx (same opaque ground, layer, buttons, focus and Escape as
 * every other dialog), with an optional list of what it will erase. Kept as a name so that the callers keep one line each.
 */
export function ArcDialog({ title, message, items, cancelLabel = t('confirm-box.annuler'), confirmLabel, danger = true, onCancel, onConfirm }: ArcDialogProps) {
  return (
    // The host under the dimmed layer must not hear the press that lands on the layer.
    <div onMouseDown={(event) => event.stopPropagation()}>
      <Dialog name="confirm" gravity={danger ? 'danger' : 'info'} title={title} cancelLabel={cancelLabel} confirmLabel={confirmLabel} onCancel={onCancel} onConfirm={onConfirm}>
        {message && <p>{message}</p>}
        {items && items.length > 0 && (
          <ul className="lu-dialog-items">
            {items.map((item, index) => (
              <li key={index} title={item}>
                {item}
              </li>
            ))}
          </ul>
        )}
      </Dialog>
    </div>
  )
}
