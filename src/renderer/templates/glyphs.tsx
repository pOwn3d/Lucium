// The glyphs of the panel templates: the icons of the family of the handoff (§ 3), 16 px, 1.5 px stroke. They are decorative:
// the title or the label next to them says the same thing.
import type { ReactNode } from 'react'
import { Icon } from '../ui/Icon'

export const SearchGlyph = (): ReactNode => <Icon name="search" />
export const DownloadGlyph = (): ReactNode => <Icon name="download" />
export const ArchiveGlyph = (): ReactNode => <Icon name="archive" />
export const ClockGlyph = (): ReactNode => <Icon name="history" />
export const JsonGlyph = (): ReactNode => <Icon name="json" />
export const QrGlyph = (): ReactNode => <Icon name="qr" />
export const LockGlyph = (): ReactNode => <Icon name="lock" />
export const KeyGlyph = (): ReactNode => <Icon name="key" />
export const AlertGlyph = (): ReactNode => <Icon name="warning" />
export const InfoGlyph = (): ReactNode => <Icon name="info" />
export const PlusGlyph = (): ReactNode => <Icon name="plus" />
export const TrashGlyph = (): ReactNode => <Icon name="trash" />
export const FolderGlyph = (): ReactNode => <Icon name="folder" />
export const BookmarkGlyph = (): ReactNode => <Icon name="bookmark" />
