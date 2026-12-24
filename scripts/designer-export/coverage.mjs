// What was photographed against what there is (inventory.mjs). Pure: an item is captured only when a picture says it proves it; an item
// without a picture carries a reason or is counted as a hole. The export is whole only when nothing is missing.

/** The French text as the screen shows it: non-breaking spaces and runs of blanks made one space. */
export const flat = (text) => text.replace(/[\u00a0\u202f\s]+/g, ' ').trim()

export function coverage(items, rows, reasons = []) {
  const pictures = rows.filter((row) => row.file)
  const byCover = new Map()
  for (const row of pictures) {
    for (const id of row.covers ?? []) byCover.set(id, [...(byCover.get(id) ?? []), row])
    if (row.tip) byCover.set(`tiptext:${flat(row.tip)}`, [row])
  }
  return items.map((item) => {
    let found = byCover.get(item.id)
    if (!found && item.id.startsWith('tipkey:')) {
      const text = flat(item.text)
      // A tooltip often adds the keys of the command after its words.
      found = pictures.filter((row) => row.tip && (flat(row.tip) === text || flat(row.tip).startsWith(`${text} `) || flat(row.tip).startsWith(`${text}\n`)))
      if (found.length === 0) found = undefined
    }
    if (!found && item.id.startsWith('box:') && item.text) {
      // A box says its title or message: the call of the code that asks with these words is the one photographed.
      const said = pictures.filter((row) => row.box && flat(row.box).includes(flat(item.text).split(/\{/)[0]))
      if (said.length > 0) found = said
    }
    if (found) return { ...item, captured: true, pictures: found.map((row) => row.file) }
    const failed = rows.find((row) => row.error && (row.covers ?? []).includes(item.id))
    const skipped = rows.find((row) => row.skipped && (row.covers ?? []).includes(item.id))
    const known = reasons.find(([pattern]) => pattern.test(item.id))
    const reason = known?.[1] ?? skipped?.skipped ?? (failed ? `le scénario a échoué : ${failed.error}` : '')
    return { ...item, captured: false, reason }
  })
}

/** The texts of the catalogue, seen on a picture or not. A text with variables is matched with anything in their place. */
export function textsSeen(strings, seen) {
  const all = flat(seen.join('\n'))
  return Object.entries(strings).map(([key, text]) => {
    const parts = flat(text).split(/\{[a-zA-Z0-9_]+\}/).map((part) => part.trim()).filter(Boolean)
    let from = 0
    const found = parts.length > 0 && parts.every((part) => {
      const at = all.indexOf(part, from)
      if (at === -1) return false
      from = at + part.length
      return true
    })
    return { key, text, seen: found }
  })
}
