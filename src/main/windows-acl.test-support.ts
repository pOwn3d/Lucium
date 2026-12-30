/** The groups of Windows that would give other accounts of the machine a right on a file, as `icacls` (English) names them. */
const OTHERS = /(Everyone|BUILTIN\\Users|NT AUTHORITY\\Authenticated Users):\(/g

/** Those of them an answer of `icacls <file>` lists, in the order it lists them. */
export const othersIn = (answer: string): string[] => [...answer.matchAll(OTHERS)].map((match) => match[1]!)
