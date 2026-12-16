// The pages the main process writes by itself copy the tokens they are drawn with, out of tokens.css.

/**
 * The declaration of a token as tokens.css writes it (`--accent: light-dark(…);`). The overlay is a page of its own that loads no stylesheet (its policy lets
 * nothing in), so the few tokens it draws with are copied into it from the sheet, not written a second time here.
 */
export function tokenDeclaration(css: string, name: string): string {
  const found = new RegExp(`^\\s*(${name}:[^;]+;)`, 'm').exec(css)
  if (!found) throw new Error(`tokens.css declares no ${name}`)
  return found[1]!
}
