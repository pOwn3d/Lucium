// Upload and manage background media (images, GIFs, videos) for space sidebar backgrounds
import { useEffect, useId, useRef, useState } from 'react'
import { t } from '@shared/i18n'
import { rateText } from '@shared/media-player'
import type { Space } from '@shared/model'
import type { MediaBytes, SpaceBackgroundMediaReply } from '@shared/space-background-media'
import { VIDEO_SPEED, setVideoSpeed, toggledVideoPause, videoBackgroundPaused, type SpaceBackground } from '@shared/space-media'
import { BUILTIN_BACKGROUND_IDS, builtinPosterFile, builtinVideoFile, drawnBackground, isBuiltinBackgroundFile, shipsBuiltinBackgrounds, type BuiltinBackgroundId } from '@shared/builtin-backgrounds'
import type { PlatformId } from '@shared/platform'
import { keepsHandLook, type AutoVeilLook } from '@shared/auto-veil'
import { measureBackground, type MeasuredLook } from './background-probe'
import { readBuiltinPoster } from './builtin-poster'
import { useSystemReducedMotion } from './reduced-motion'
import { BackgroundFraming } from './BackgroundFraming'
import './space-media-panel.css'

interface SpaceMediaPanelProps {
  space: Space
  /** The file the space now has: one of the user's comes with the look measured from it, unless the look it replaces was set by hand (`look` absent). */
  onMediaChange: (media: { filename: string; mimeType: string; look?: AutoVeilLook } | null) => void
  /** The background with its video paused or played again: the Pause / Lire control writes it, remembered for this space. Without it, no control. */
  onBackgroundChange?: (background: SpaceBackground) => void
  /** The part of a video the sidebar shows, in percent of the video (the frame of « Cadrage »): written as the choice of this space. Without it, no frame. */
  onPositionChange?: (x: number, y: number) => void
  /** Lucium's « Réduire les animations » (`forceReduceMotion`): with the system's, a video background is still until the user plays it. */
  forceReduceMotion?: boolean
  disabled?: boolean
  /** The system of the window, from the snapshot: a system without the videos Lucium comes with (none today) does not draw their group. Absent: macOS. */
  platform?: PlatformId
  /** How a file the user adds is measured (background-probe.ts); a test gives its own. */
  measure?: (bytes: MediaBytes, mimeType: string) => Promise<MeasuredLook>
}

/** A preview is a blob URL of the media's bytes: it is released when another preview replaces it, or when the panel goes. */
interface Preview {
  url: string
  video: boolean
  /** The picture of a video Lucium comes with, shown until the video has drawn its first frame (a dark one, like the synthwave road, showed an empty box). */
  poster?: string
}

function previewOf(data: MediaBytes, mimeType: string): Preview {
  return { url: URL.createObjectURL(new Blob([data], { type: mimeType })), video: mimeType.startsWith('video/') }
}

/** The name of each video Lucium comes with. */
const BUILTIN_LABELS: Record<BuiltinBackgroundId, () => string> = {
  'aurores-boreales': () => t('space-media.aurores-boreales'),
  'temple-brume': () => t('space-media.temple-dans-la-brume'),
  'serre-lucioles': () => t('space-media.serre-aux-lucioles'),
  village: () => t('space-media.village-enneige'),
  foret: () => t('space-media.foret-au-clair-de-lune'),
  montagnes: () => t('space-media.montagnes-dans-la-brume'),
  'ville-cyberpunk': () => t('space-media.ville-neon-sous-la-pluie'),
  'fonds-marins': () => t('space-media.meduses'),
  'hublot-spatial': () => t('space-media.hublot-spatial'),
  taverne: () => t('space-media.taverne'),
  'ile-flottante': () => t('space-media.ile-flottante'),
  'route-synthwave': () => t('space-media.route-synthwave'),
  'chambre-pluie': () => t('space-media.chambre-sous-la-pluie'),
  'bateau-pirate': () => t('space-media.voilier-au-couchant'),
  'arcade-nuit': () => t('space-media.salle-darcade-la-nuit'),
  'blocs-chutants': () => t('space-media.blocs-translucides'),
  'pixel-plateformes': () => t('space-media.plateformes-en-pixel-art'),
  'console-retro': () => t('space-media.console-retro'),
  dunes: () => t('space-media.dunes-au-crepuscule'),
  'cerisiers-etang': () => t('space-media.cerisiers-et-etang'),
  lavande: () => t('space-media.lavande-au-couchant'),
  'cascade-mousse': () => t('space-media.cascade-moussue')
}

/** The small pictures of the videos Lucium comes with, as blob URLs (read once the panel is open, released when it goes). Missing ones stay out. */
export function useBuiltinPosters(): Partial<Record<BuiltinBackgroundId, string>> {
  const [posters, setPosters] = useState<Partial<Record<BuiltinBackgroundId, string>>>({})
  useEffect(() => {
    let live = true
    const made: string[] = []
    void Promise.all(
      BUILTIN_BACKGROUND_IDS.map(async (id): Promise<[BuiltinBackgroundId, string] | null> => {
        try {
          const reply = (await window.lucium.spaceBackgroundMedia({ op: 'read', filename: builtinPosterFile(id) })) as SpaceBackgroundMediaReply
          if (!reply.ok || !reply.data || !reply.mimeType) return null
          const url = URL.createObjectURL(new Blob([reply.data], { type: reply.mimeType }))
          made.push(url)
          return [id, url]
        } catch (err) {
          console.warn(`[space media] cannot read the picture of ${id}:`, err)
          return null
        }
      })
    ).then((entries) => {
      if (live) setPosters(Object.fromEntries(entries.filter((entry) => entry !== null)))
    })
    return () => {
      live = false
      for (const url of made) URL.revokeObjectURL(url)
    }
  }, [])
  return posters
}

/** The videos Lucium comes with, as small pictures: a click makes one the background of the space. The one it has is pressed. */
export function BuiltinBackgroundChoices({ current, disabled, onChoose }: { current: string | undefined; disabled: boolean; onChoose: (filename: string) => void }) {
  const posters = useBuiltinPosters()
  return (
    <div className="media-builtins" role="group" aria-labelledby="media-builtins-title">
      <span id="media-builtins-title" className="media-builtins-title">
        {t('space-media.videos-de-lucium')}
      </span>
      <div className="media-builtins-grid">
        {BUILTIN_BACKGROUND_IDS.map((id) => {
          const file = builtinVideoFile(id)
          const label = BUILTIN_LABELS[id]()
          const poster = posters[id]
          return (
            <button key={id} type="button" className="media-builtin" aria-pressed={current === file} aria-label={label} data-tip={label} disabled={disabled} onClick={() => onChoose(file)}>
              {poster ? <img src={poster} alt="" draggable={false} /> : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** The file types a space's background can be, and the adding of one: checked, stored, read back and measured. Shared with the theme panel. */
export const SUPPORTED_BACKGROUND_TYPES = ['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'video/mp4', 'video/webm']

export function useBackgroundUpload(space: Space, onMediaChange: SpaceMediaPanelProps['onMediaChange'], measure: (bytes: MediaBytes, mimeType: string) => Promise<MeasuredLook>, onRead?: (data: MediaBytes, mimeType: string) => void) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  /** Said when the file added could not be measured and got the safe veil. */
  const [veilNote, setVeilNote] = useState('')
  const handleFileSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return

    const file = files.item(0)
    if (!file) return

    // Validate MIME type
    if (!SUPPORTED_BACKGROUND_TYPES.includes(file.type)) {
      setError(t('space-media.unsupported-format'))
      return
    }

    // Validate file size: 50MB for a video, 10MB for an image
    const maxBytes = file.type.startsWith('video/') ? 50 * 1024 * 1024 : 10 * 1024 * 1024
    if (file.size > maxBytes) {
      setError(t('space-media.file-too-large'))
      return
    }

    setError('')
    setVeilNote('')
    setUploading(true)

    try {
      // The bytes go over IPC as they are: no base64 text, which is a third bigger and is decoded on each side.
      const data: MediaBytes = new Uint8Array(await file.arrayBuffer())

      const reply = await window.lucium.spaceBackgroundMedia({
        op: 'upload',
        spaceId: space.id,
        data,
        mimeType: file.type
      }) as SpaceBackgroundMediaReply

      if (!reply.ok) {
        console.warn('[space media] upload refused:', reply.message)
        setError(t('space-media.upload-failed'))
        return
      }
      if (!reply.filename) {
        setError(t('space-media.upload-failed'))
        return
      }

      const readReply = await window.lucium.spaceBackgroundMedia({
        op: 'read',
        filename: reply.filename
      }) as SpaceBackgroundMediaReply
      if (!readReply.ok) {
        console.warn('[space media] cannot read the uploaded background:', readReply.message)
        setError(t('space-media.upload-failed'))
        return
      }
      if (!readReply.data || !readReply.mimeType) {
        setError(t('space-media.upload-failed'))
        return
      }

      onRead?.(readReply.data, readReply.mimeType)
      // Measured once, now, from the bytes in hand (shared/auto-veil.ts); not when the look of the background it replaces was set by hand, which it keeps.
      const measured = keepsHandLook(space.background) ? null : await measure(readReply.data, readReply.mimeType)
      if (measured && !measured.measured) setVeilNote(t('space-media.veil-auto-failed'))
      onMediaChange({ filename: reply.filename, mimeType: file.type, ...(measured ? { look: measured.look } : {}) })
    } catch (err) {
      console.warn('[space media] upload failed:', err)
      setError(t('space-media.upload-error'))
    } finally {
      setUploading(false)
    }
  }

  return { uploading, setUploading, error, setError, veilNote, setVeilNote, handleFileSelect }
}

export function SpaceMediaPanel({ space, onMediaChange, onBackgroundChange, onPositionChange, forceReduceMotion = false, disabled = false, measure = measureBackground, platform = 'darwin' }: SpaceMediaPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const [preview, setPreview] = useState<Preview | null>(null)
  const { uploading, setUploading, error, setError, veilNote, setVeilNote, handleFileSelect } = useBackgroundUpload(space, onMediaChange, measure, (data, mimeType) => setPreview(previewOf(data, mimeType)))
  const [loadingPreview, setLoadingPreview] = useState(false)
  const reduceMotion = useSystemReducedMotion() || forceReduceMotion
  // A video this system does not have is not read, previewed nor played; the button that removes it stays.
  const background = drawnBackground(space.background, platform)
  // What the sidebar shows now: the space's own choice, else still under reduced motion (space-media.ts `videoBackgroundPaused`).
  const videoPaused = background?.type === 'video' && videoBackgroundPaused(background, reduceMotion)

  useEffect(() => {
    if (!preview) return
    return () => {
      URL.revokeObjectURL(preview.url)
      if (preview.poster) URL.revokeObjectURL(preview.poster)
    }
  }, [preview])

  // Load preview when space.background changes
  useEffect(() => {
    if (!background?.value) {
      setPreview(null)
      setError('')
      return
    }

    // The file may change again before this reading answers: only the reading of the file the space has now may draw the preview.
    let live = true
    const loadPreview = async () => {
      setLoadingPreview(true)
      try {
        const reply = await window.lucium.spaceBackgroundMedia({
          op: 'read',
          filename: background.value
        }) as SpaceBackgroundMediaReply

        if (!live) return
        if (!reply.ok) {
          console.warn('[space media] cannot read the background:', reply.message)
          setError(t('space-media.read-error'))
          return
        }
        if (reply.data && reply.mimeType) {
          const next = previewOf(reply.data, reply.mimeType)
          if (next.video && isBuiltinBackgroundFile(background.value)) {
            const poster = await readBuiltinPoster(background.value)
            if (!live) {
              URL.revokeObjectURL(next.url)
              if (poster) URL.revokeObjectURL(poster)
              return
            }
            if (poster) next.poster = poster
          }
          setPreview(next)
        } else setPreview(null)
      } catch (err) {
        console.warn('[space media] cannot read the background:', err)
        if (live) setError(t('space-media.read-error'))
      } finally {
        // The reading that replaced this one says when it is done itself.
        if (live) setLoadingPreview(false)
      }
    }

    void loadPreview()
    return () => {
      live = false
    }
  }, [background?.value, setError])

  const handleDelete = async () => {
    setUploading(true)
    try {
      const reply = await window.lucium.spaceBackgroundMedia({
        op: 'delete',
        spaceId: space.id
      }) as SpaceBackgroundMediaReply

      if (!reply.ok) {
        console.warn('[space media] delete refused:', reply.message)
        setError(t('space-media.delete-error'))
        return
      }

      setPreview(null)
      setVeilNote('')
      onMediaChange(null)
    } catch (err) {
      console.warn('[space media] delete failed:', err)
      setError(t('space-media.delete-error'))
    } finally {
      setUploading(false)
    }
  }

  return (
    // The title names the whole group (the videos, the file button, the removal): as a <label> of the hidden file input it named no control at all.
    <div className="space-media-panel" role="group" aria-labelledby={titleId}>
      <div id={titleId} className="media-label">
        {t('space-media.background-media')}
      </div>

      {/* The videos Lucium comes with: chosen like a file of the user's, without a copy (main/media-storage.ts reads them from the resources). */}
      {shipsBuiltinBackgrounds(platform) && (
        <BuiltinBackgroundChoices
          current={background?.value}
          disabled={uploading || disabled || loadingPreview}
          onChoose={(filename) => {
            setError('')
            setVeilNote('')
            onMediaChange({ filename, mimeType: 'video/mp4' })
          }}
        />
      )}

      {preview && (
        <div className="media-preview">
          {preview.video ? (
            // The preview starts by itself only when the background plays: a paused one, or reduced motion, leaves it on its first frame (its own controls play it).
            <video key={videoPaused ? 'still' : 'playing'} ref={(element) => setVideoSpeed(element, background?.speed)} src={preview.url} poster={preview.poster} controls={!reduceMotion} autoPlay={!videoPaused} muted loop style={{ maxWidth: '100%', borderRadius: '8px' }} />
          ) : (
            <img src={preview.url} alt={t('space-media.apercu')} style={{ maxWidth: '100%', borderRadius: '8px' }} />
          )}
        </div>
      )}

      {/* The part of a video the sidebar shows: a frame over the whole video, dragged or moved with the arrows (BackgroundFraming.tsx). */}
      {background?.type === 'video' && preview?.video && onPositionChange && <BackgroundFraming key={preview.url} src={preview.url} position={background.position} onChange={onPositionChange} disabled={disabled} />}

      {/* How fast the video plays, for this space. A pause, reduced motion and the battery saver still hold it: the speed says nothing about that. */}
      {background?.type === 'video' && onBackgroundChange && (
        <label className="space-tone">
          <span>{t('space-media.video-speed', { rate: rateText(background.speed ?? VIDEO_SPEED.normal) })}</span>
          <input type="range" min={VIDEO_SPEED.min} max={VIDEO_SPEED.max} step={VIDEO_SPEED.step} value={background.speed ?? VIDEO_SPEED.normal} disabled={disabled} aria-label={t('space-media.video-speed', { rate: rateText(background.speed ?? VIDEO_SPEED.normal) })} onChange={(e) => onBackgroundChange({ ...background, speed: Number(e.target.value) })} />
        </label>
      )}

      {error && <div className="media-error" role="alert">{error}</div>}
      {veilNote && <div className="media-info" role="status">{veilNote}</div>}

      <div className="media-actions">
        <input
          ref={fileInputRef}
          tabIndex={-1}
          aria-hidden="true"
          type="file"
          accept={SUPPORTED_BACKGROUND_TYPES.join(',')}
          onChange={(e) => void handleFileSelect(e.currentTarget.files)}
          disabled={uploading || disabled || loadingPreview}
          style={{ display: 'none' }}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading || disabled || loadingPreview}
          className="media-button"
        >
          {uploading || loadingPreview ? t('space-media.uploading') : t('space-media.upload')}
        </button>

        {/* Pause / Lire of the video background (WCAG 2.2.2): remembered for this space; « Lire » starts it again at once. Not offered under reduced motion. */}
        {background?.type === 'video' && onBackgroundChange && !reduceMotion && (
          <button type="button" className="media-button" disabled={disabled} onClick={() => onBackgroundChange(toggledVideoPause(background, reduceMotion))}>
            {videoPaused ? t('space-customize.fond-video-lire') : t('space-customize.fond-video-pause')}
          </button>
        )}

        {space.background && (
          <button type="button" onClick={() => void handleDelete()} disabled={uploading || disabled || loadingPreview} className="media-button media-button-danger">
            {t('space-media.delete')}
          </button>
        )}
      </div>
      {background?.type === 'video' && onBackgroundChange && reduceMotion && (
        <div className="media-info">{t('space-media.video-still-reduced-motion')}</div>
      )}

      <div className="media-info">
        {t('space-media.info')}
      </div>
    </div>
  )
}
