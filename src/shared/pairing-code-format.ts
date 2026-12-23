// The comparison code of a pairing (docs/synchronisation.md §4.6) as the sheets draw it: two groups of three, easier to compare by eye.
// Presentation only, never compared nor sent. LuciumKit's `SyncPairingCompare.display` does the same on the iPhone.
export function formatComparisonCode(code: string): string {
  return (code.match(/.{1,3}/g) ?? []).join(' ')
}
