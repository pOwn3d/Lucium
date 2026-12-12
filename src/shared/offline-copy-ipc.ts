// What the list « Lire plus tard » asks about the offline copies: which entries have one, and the document of one. Never a path.

export type OfflineCopyRequest = { kind: 'list' } | { kind: 'read'; id: string }

export type OfflineCopyReply = { ok: true; ids: string[] } | { ok: true; document: string } | { ok: false; message: string }
