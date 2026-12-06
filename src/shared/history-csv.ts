// "Exporter l'historique…": the visited pages as a CSV file (RFC 4180, UTF-8) that any spreadsheet or script reads. Pure: the main process
// asks where the file goes and writes it (main/shell/history-export.ts). The header is fixed, language-neutral identifiers: it is read by
// tools as much as by people, and it is not a text of the interface.

import type { HistoryEntry } from './model'

export const HISTORY_CSV_HEADER: readonly string[] = ['title', 'url', 'visit_count', 'last_visit']

/**
 * Every page of this history that the lock lets be read, the most recent first. The history applies the lock itself (history.ts `HistoryVeil`):
 * a page visited only in a locked space is not listed, and none is while the whole application is locked.
 */
export function exportableHistory(history: { between(from: number, to: number): HistoryEntry[] }): HistoryEntry[] {
  return history.between(0, Number.POSITIVE_INFINITY)
}

/** A byte order mark: without it Excel reads a UTF-8 file as the system's code page and breaks every accent. */
const BYTE_ORDER_MARK = '﻿'

/**
 * A cell a spreadsheet will not run. A title is chosen by the page that was visited, so it is hostile input: a cell that starts with `=`, `+`, `-` or
 * `@` (or a tab or a carriage return, which some spreadsheets skip before reading a formula) is a formula to Excel, LibreOffice and Sheets. An
 * apostrophe in front makes it text there; the apostrophe is the one thing that is added.
 */
export function safeCsvCell(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
}

const quoted = (value: string): string => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

const cell = (value: string): string => quoted(safeCsvCell(value))

/** An ISO 8601 date, or nothing for a time that is not one (`toISOString` throws on it, and one bad line must not lose the file). */
function isoDate(time: number): string {
  const date = new Date(time)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

/** The whole file for these pages, in the order given: a header, then one line per page, lines ended by CRLF. */
export function historyCsv(entries: readonly HistoryEntry[]): string {
  const lines = [HISTORY_CSV_HEADER.join(',')]
  for (const entry of entries) {
    lines.push([cell(entry.title), cell(entry.url), String(Math.trunc(entry.visitCount) || 0), isoDate(entry.lastVisitAt)].join(','))
  }
  return BYTE_ORDER_MARK + lines.join('\r\n') + '\r\n'
}
