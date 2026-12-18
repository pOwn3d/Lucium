import { t, type MessageKey } from '@shared/i18n'

/** A whole sentence of the catalogue with the site in it, in bold. */
export function WithSite({ id, site }: { id: MessageKey; site: string }) {
  const [before, after] = t(id, { site: '\u0000' }).split('\u0000')
  return (
    <>
      {before}
      <b>{site}</b>
      {after}
    </>
  )
}
