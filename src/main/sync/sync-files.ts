// The names of the files of the synchronisation in the data folder.

/** `sync.json`, `sync-identity.json`, `sync-marks.json` and the `sync-base-<id>.json` of each device, next to `state.json` and never part of it: no export, no backup and no copy of the session carries them. */
export const SYNC_FILES = { config: 'sync.json', identity: 'sync-identity.json', marks: 'sync-marks.json' } as const

/** The book of marks of the folder shared by the Macs (mac-folder.ts): its own, next to the one of the iPhone. */
export const MAC_FOLDER_MARKS = 'mac-folder-marks.json'
