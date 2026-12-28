// Fichier › Ouvrir un fichier… (⌘O / Ctrl+O): the person names a file, and it opens in a tab as a `file:` address, of the types a tab shows only.

import { localFileUrl } from '@shared/local-documents'

export interface OpenFilePorts {
  /** The system's open box; null when it was closed. */
  pick: () => Promise<string | null>
  open: (url: string) => void
  /** The file is not one a tab shows. */
  refuse: () => void
}

export async function openFileInTab({ pick, open, refuse }: OpenFilePorts): Promise<void> {
  const path = await pick()
  if (path === null) return
  const url = localFileUrl(path)
  if (url === null) refuse()
  else open(url)
}
