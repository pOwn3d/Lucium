// What the capture script reads of the command bar, inside its page: the lines of the list, each with the title of the group it is listed under and
// whether it is the chosen one. It lives here, apart from scripts/site-captures.mjs, so that a test can run it on the markup the real bar draws
// (bar-rows.test.ts). Playwright sends it to the page as its source text: it must stand alone (no import, no helper of this file).
//
// The markup is the one of src/renderer/CommandBar.tsx: `ul.results`, a `li.group-title` before the first line of each group, then the lines as
// `li[role="option"]` with their text in `.label` and `aria-selected` on the chosen one (as tests/e2e/helpers.ts `barRows` reads it).

export interface BarRow {
  label: string
  group: string
  selected: boolean
}

export function readBarRows(): BarRow[] {
  const rows: BarRow[] = []
  let group = ''
  for (const li of document.querySelectorAll('.results li')) {
    if (li.classList.contains('group-title')) group = li.textContent ?? ''
    else if (li.getAttribute('role') === 'option') rows.push({ label: li.querySelector('.label')?.textContent ?? '', group, selected: li.getAttribute('aria-selected') === 'true' })
  }
  return rows
}
