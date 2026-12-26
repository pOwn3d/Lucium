import type { PlatformId } from '@shared/platform'
import { t } from '@shared/i18n'
import { api } from './api'
import { usePlatform } from './use-platform'
import { Button } from './ui/controls'
import { Banner, Sheet } from './ui/surfaces'

/** « Afficher la copie dans … »: the file manager has another name on each system. */
export const revealCopyKey = (platform: PlatformId) =>
  platform === 'darwin' ? ('newer-data.afficher-finder' as const) : platform === 'win32' ? ('newer-data.afficher-explorateur' as const) : ('newer-data.afficher-dossier' as const)

/**
 * « Ces données viennent de Lucium {version} » (design handoff § 14): the state was written by a more recent version, this one read it, and a full copy was
 * made before anything is written. A sheet of 460 px that warns (the `attention` gravity): two sentences, an information banner about the copy, « Afficher la
 * copie » on the left of the foot (the main process shows the copy it made: no path is written here, nor sent), and « Compris », the one button, which has the focus.
 */
export function NewerDataSheet({ writer, running }: { writer: string; running: string }) {
  const act = api()
  const platform = usePlatform()
  return (
    <Sheet
      width={460}
      name="newer-data"
      icon="warning"
      gravity="attention"
      title={t('newer-data.titre', { version: writer })}
      onCancel={() => act.closeOverlay()}
      footStart={
        <Button variant="secondary" onClick={() => act.revealNewerDataCopy()}>
          {t(revealCopyKey(platform))}
        </Button>
      }
      actions={
        <Button variant="primary" autoFocus onClick={() => act.closeOverlay()}>
          {t('newer-data.compris')}
        </Button>
      }
    >
      <div className="lu-sheet-form">
        <p>{t('newer-data.texte', { version: running })}</p>
        <Banner gravity="info">{t('newer-data.copie')}</Banner>
      </div>
    </Sheet>
  )
}
