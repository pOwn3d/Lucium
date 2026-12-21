import { splitFileName } from '@shared/file-name'
import { displayFileName } from '@shared/file-names'
import './file-name.css'

/** A file name on one line that is cut in its middle when there is no room (mock-up W16). The control around it gives the whole name in its title. */
export function FileName({ name }: { name: string }) {
  const { head, tail } = splitFileName(displayFileName(name))
  return (
    <span className="file-name">
      <span className="file-name-head">{head}</span>
      {tail && <span className="file-name-tail">{tail}</span>}
    </span>
  )
}
