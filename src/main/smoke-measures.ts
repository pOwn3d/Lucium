// Measures of the interface that two checks read: a stylesheet test (Vitest, on every pull request) and an engine check (nightly). A design change
// moves the number here: the Vitest is red until it does, and the engine check follows, instead of going stale until the night run.
export const UI_MEASURES = {
  /** What a folder holds sits this much deeper than the folder (card 1729). */
  folderIndent: 26,
  /** The insertion mark of a drag (mock-up W09): a box of this height, centred on the gap, with a line of `dropMarkLine` px. */
  dropMarkBox: 6,
  dropMarkLine: 2,
  /** The corners of a popover (`--r-grand`): the find bar, the Tweak editor. */
  popoverRadius: 12,
  /** A button of the find bar (previous, next, close), square. */
  findButton: 30,
  /** A button of the bar of a split pane. */
  paneBarButton: 26,
  /** A tool under the colour pad of the Tweak editor (planche A04); the middle one is one px wider. */
  boostToolWidth: 42,
  boostToolHeight: 30
} as const
