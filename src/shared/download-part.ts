// A download in progress is written under a waiting name and takes its final name once whole, so a cut connection or a crash never leaves a
// truncated file that looks like the real one. The suffix is short: a name is already cut to 240 bytes (file-names.ts).

export const PART_SUFFIX = '.lcpart'

export const partPathOf = (finalPath: string): string => `${finalPath}${PART_SUFFIX}`

/** The name a waiting file takes once whole. A path without the suffix (a record written by an earlier version) is already final. */
export const finalPathOf = (path: string): string => (path.endsWith(PART_SUFFIX) ? path.slice(0, -PART_SUFFIX.length) : path)
