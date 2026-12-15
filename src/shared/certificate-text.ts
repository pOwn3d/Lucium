// The words of the certificate sheet that depend on the language: a date as the language reads it, the reason of a refused certificate (the one of the
// error page). Apart from certificate-info.ts, which the IPC contract imports and which must stay free of the error pages.

import { describeCertificateError } from './error-pages'
import { formatLocale } from './i18n'

/** A date of the certificate as the language reads it, with the time zone given (the machine's by default). */
export function formatCertificateDate(at: number, timeZone?: string): string {
  return new Intl.DateTimeFormat(formatLocale('en-GB'), { dateStyle: 'long', timeStyle: 'short', ...(timeZone ? { timeZone } : {}) }).format(at)
}

/** The reason of a refused certificate, in plain words (the one of the error page). */
export const certificateErrorReason = (error: string): string => describeCertificateError(error)
