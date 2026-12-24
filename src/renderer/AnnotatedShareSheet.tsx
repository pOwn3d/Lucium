import { useEffect, useState } from 'react'
import { PLATFORM_FACTS } from '@shared/platform'
import type { AnnotateActionName } from '@shared/annotate'
import { t } from '@shared/i18n'
import { api } from './api'
import { useDrawnPlatform } from './use-platform'
import { Sheet, useSpaceHue } from './templates'
import { Button } from './ui/controls'
import './annotate.css'

/** The bytes of a PNG given as a data URL. */
function pngBytes(url: string): Uint8Array {
  return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (char) => char.charCodeAt(0))
}

/**
 * « Partager la fenêtre annotée »: the picture of the page with its drawings, taken by the bar of the page annotation, then copied, saved or shared. The
 * picture is the main process' to keep (the same channels as the annotation sheet of a capture); it is sent back as it is.
 */
export function AnnotatedShareSheet({ id }: { id: string }) {
  const platform = useDrawnPlatform()
  const hue = useSpaceHue()
  const [url, setUrl] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const close = () => api().closeOverlay()
  const off = busy || !url
  const canShare = PLATFORM_FACTS[platform].shareSheet

  useEffect(() => {
    let live = true
    api()
      .annotateImage(id)
      .then((picture) => {
        if (!live) return
        if (picture) setUrl(picture)
        else setProblem(t('annotate-sheet.cette-capture-n-est-plus-disponible'))
      })
      .catch((error: unknown) => {
        console.error('[capture] the sheet of the annotated page could not get its picture:', error)
        if (live) setProblem(t('annotate-sheet.la-capture-n-a-pas-pu-etre-chargee'))
      })
    return () => {
      live = false
    }
  }, [id])

  const finish = async (action: AnnotateActionName) => {
    if (busy || !url) return
    setBusy(true)
    setProblem('')
    try {
      const reply = await api().annotateDone({ id, action, png: pngBytes(url) })
      if (!reply.ok) setProblem(reply.message)
    } catch (error) {
      console.error(`[capture] the sheet of the annotated page could not ${action}:`, error)
      setProblem(t('annotate-sheet.l-action-a-echoue-reessayez-ou-abandonnez-la'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      className="annotated-share"
      title={t('annotated-share.title')}
      hue={hue}
      onCancel={close}
      cancelLabel={t('templates.fermer')}
      // Without a share menu (Windows, Linux) the sheet copies and saves only.
      primary={canShare ? { label: t('menu.partager'), disabled: off } : undefined}
      onSubmit={() => void finish('share')}
      footStart={
        <>
          <Button dataAction="copy-image" disabled={off} onClick={() => void finish('copy')}>
            {t('qr-panel.copier-l-image')}
          </Button>
          <Button dataAction="save-image" disabled={off} onClick={() => void finish('save')}>
            {t('qr-panel.enregistrer')}
          </Button>
        </>
      }
    >
      {url && <img className="annotated-share-picture" src={url} alt="" />}
      <p className="muted">{t('annotated-share.note')}</p>
      {problem && (
        <p className="warning" role="alert">
          {problem}
        </p>
      )}
    </Sheet>
  )
}
