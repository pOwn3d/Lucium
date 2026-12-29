// The strict mode a person's script asks for is kept by the guard, whatever comes before the directive, and reading it takes no time.

import { describe, expect, it } from 'vitest'
import { guardedScript } from './document-guard'

const SITE = 'https://exemple.fr/'
const strict = (source: string): boolean => guardedScript(SITE, source).startsWith("'use strict';\n")

describe('the strict mode of a guarded script', () => {
  it('is kept when the directive comes first, after blanks and comments', () => {
    for (const source of ["'use strict'\nrun()", '"use strict"; run()', "\n  // one\n// two\n/* three * / */ /**/\n'use strict'; run()"]) expect(strict(source), source).toBe(true)
  })

  it('is not given to a script that did not ask for it', () => {
    for (const source of ['', 'run()', "run()\n'use strict'", "// 'use strict'", "/* 'use strict' */ run()", "('use strict'); run()"]) expect(strict(source), source).toBe(false)
  })

  it('is read in no time when the script starts with many comments', () => {
    // One expression over all the comments took twice as long with each more of these (CodeQL js/redos).
    const source = `/*${'*//*'.repeat(27)}*/ run()`
    const start = performance.now()
    expect(strict(source)).toBe(false)
    expect(performance.now() - start).toBeLessThan(500)
  })
})
