// A question of Lucium itself (⌘Q, « Tout effacer »): a dialog in the upper third of the page, a tile that says whether it destroys, the facts, and the
// buttons with the cancel at the left of the main one. Return answers the button that has the focus (the main process chooses it: « Annuler » when
// something is lost), Escape cancels. The answer goes to the main process, which acts.

import { useState, type KeyboardEvent } from 'react'
import { askSheetOrder, type AskSheetRequest } from '@shared/ask-sheet'
import { api } from './api'
import { Button, Checkbox } from './ui/controls'
import { TiledDialog } from './ui/surfaces'
import './ask-sheet.css'

export function AskSheet({ request }: { request: AskSheetRequest }) {
  const act = api()
  const [checked, setChecked] = useState(false)

  const answer = (response: number): void => act.answerAsk(request.id, response, checked)
  const main = request.cancelId === 0 ? 1 : 0

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      answer(request.cancelId)
    } else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
      // From the box to tick: Return still answers the default button.
      event.preventDefault()
      answer(request.defaultId)
    }
  }

  const foot = (
    <>
      {request.check !== undefined && <Checkbox label={request.check} checked={checked} onChange={setChecked} />}
      {askSheetOrder(request).map((index) => (
        <Button
          key={index}
          dataAction={index === request.cancelId ? 'cancel' : index === main ? 'confirm' : 'other'}
          variant={request.safeLast ? (index === request.cancelId ? 'primary' : 'secondary') : index === request.cancelId ? 'secondary' : request.tone === 'destroy' ? (index === main ? 'danger' : 'text-danger') : index === main ? 'primary' : 'secondary'}
          autoFocus={index === request.defaultId}
          onClick={() => answer(index)}
        >
          {request.buttons[index]}
        </Button>
      ))}
    </>
  )

  return (
    <TiledDialog name={request.name} tone={request.tone} icon={request.icon} title={request.title} foot={foot} onKeyDown={onKeyDown}>
      {request.bullets ? (
        <ul>
          {request.lines.map((line, index) => (
            // Two pages of one site are two lines with the same words.
            <li key={`${index}-${line}`}>{line}</li>
          ))}
        </ul>
      ) : (
        request.lines.map((line) => <p key={line}>{line}</p>)
      )}
    </TiledDialog>
  )
}
