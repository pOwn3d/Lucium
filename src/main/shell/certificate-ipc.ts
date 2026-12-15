// IPC of the certificate sheet (« Certificat » of the site panel). One channel, with no argument: the main process reads the certificate of the page
// on screen in this window, so the interface can neither name an address nor ask about a tab that is not in front. The answer is read again by
// `parseCertificateReport` before it leaves (bounded texts, no shape taken on trust: a certificate is written by the server).

import type { WebContents } from 'electron'
import { Channel } from '@shared/ipc'
import { parseCertificateReport, type CertificateReport } from '@shared/certificate-info'
import { t } from '@shared/i18n'
import type { Browser } from './browser'
import type { ScopedIpc } from './ipc-scope'

export function registerCertificateIpc(ipcMain: ScopedIpc, guard: (sender: WebContents, channel: string) => boolean, browser: Pick<Browser, 'activeCertificate'>): void {
  // Whatever arguments come with the message are not read: there is nothing to choose.
  ipcMain.handle(Channel.pageCertificate, async (e): Promise<CertificateReport> => {
    if (!guard(e.sender, Channel.pageCertificate)) throw new Error(t('privacy-ipc.demande-refusee'))
    const report = parseCertificateReport(await browser.activeCertificate())
    if (report === null) console.warn('[certificate] the engine gave a certificate report the sheet cannot read: shown as unavailable')
    return report ?? { state: 'none', reason: 'unavailable' }
  })
}
