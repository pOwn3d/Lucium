// « Fond de la barre latérale » and « Lecture » of the theme panel (ThemeEditor.tsx): one segment (nothing, a colour, a picture, a video) and only what
// belongs to it under it. The Fond panel of « Personnaliser l'espace » (SpaceMediaPanel.tsx) keeps its own drawing; the adding of a file is shared.

import { useEffect, useRef, useState } from 'react'
import { t } from '@shared/i18n'
import { rateText } from '@shared/media-player'
import type { Space } from '@shared/model'
import type { MediaBytes, SpaceBackgroundMediaReply } from '@shared/space-background-media'
import { VIDEO_SPEED, toggledAlwaysPlay, toggledVideoPause, videoAlwaysPlays, videoBackgroundPaused, type SpaceBackground } from '@shared/space-media'
import { builtinPosterFile, builtinVideoFile, drawnBackground, type BuiltinBackgroundId } from '@shared/builtin-backgrounds'
import { BAR_FILLS, FRAMINGS, FRAMING_Y, THEME_VIDEOS, barFill, framingOf, visibleVideos, type BarFill, type Framing } from '@shared/theme-background'
import type { PlatformId } from '@shared/platform'
import type { AutoVeilLook } from '@shared/auto-veil'
import { measureBackground, type MeasuredLook } from './background-probe'
import { BackgroundFraming } from './BackgroundFraming'
import { SUPPORTED_BACKGROUND_TYPES, useBackgroundUpload, useBuiltinPosters } from './SpaceMediaPanel'
import { useSystemReducedMotion } from './reduced-motion'
import { SizedIcon } from './ui/SizedIcon'
import './space-media-panel.css'

const FILL_LABELS: Record<BarFill, () => string> = {
  none: () => t('theme-panel.fond-aucun'),
  color: () => t('theme-panel.fond-couleur'),
  image: () => t('theme-panel.fond-image'),
  video: () => t('theme-panel.fond-video')
}
const FRAMING_LABELS: Record<Framing, () => string> = {
  top: () => t('theme-panel.cadrage-haut'),
  center: () => t('theme-panel.cadrage-centre'),
  bottom: () => t('theme-panel.cadrage-bas')
}
/** The short name of each video, under its picture. */
const VIDEO_NAMES: Record<BuiltinBackgroundId, () => string> = {
  'aurores-boreales': () => t('theme-video.aurores'),
  'temple-brume': () => t('theme-video.temple'),
  'serre-lucioles': () => t('theme-video.serre'),
  village: () => t('theme-video.village'),
  foret: () => t('theme-video.foret'),
  montagnes: () => t('theme-video.montagnes'),
  'ville-cyberpunk': () => t('theme-video.cyberpunk'),
  'fonds-marins': () => t('theme-video.fonds-marins'),
  'hublot-spatial': () => t('theme-video.hublot'),
  taverne: () => t('theme-video.taverne'),
  'ile-flottante': () => t('theme-video.ile-flottante'),
  'route-synthwave': () => t('theme-video.synthwave'),
  'chambre-pluie': () => t('theme-video.chambre'),
  'bateau-pirate': () => t('theme-video.voilier'),
  'arcade-nuit': () => t('theme-video.arcade'),
  'blocs-chutants': () => t('theme-video.blocs'),
  'pixel-plateformes': () => t('theme-video.pixel'),
  'console-retro': () => t('theme-video.console'),
  dunes: () => t('theme-video.dunes'),
  'cerisiers-etang': () => t('theme-video.cerisiers'),
  lavande: () => t('theme-video.lavande'),
  'cascade-mousse': () => t('theme-video.cascade')
}

export interface ThemeBackgroundProps {
  space: Space
  /** The colour of the theme: what the « Couleur » segment fills the bar with. */
  color: string
  onMediaChange: (media: { filename: string; mimeType: string; look?: AutoVeilLook } | null) => void
  onBackgroundChange: (background: SpaceBackground) => void
  onPositionChange: (x: number, y: number) => void
  forceReduceMotion?: boolean
  platform?: PlatformId
  measure?: (bytes: MediaBytes, mimeType: string) => Promise<MeasuredLook>
}

/** The blob URL of the video of the space, read only while the frame of « Cadrage » is open (a video is up to some 13 MB). */
function useVideoUrl(filename: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (filename === null) return
    let live = true
    let made: string | null = null
    void (async () => {
      try {
        const reply = (await window.lucium.spaceBackgroundMedia({ op: 'read', filename })) as SpaceBackgroundMediaReply
        if (!live) return
        if (!reply.ok || !reply.data || !reply.mimeType) return console.warn('[theme] cannot read the video to frame it:', reply.ok ? 'empty answer' : reply.message)
        made = URL.createObjectURL(new Blob([reply.data], { type: reply.mimeType }))
        setUrl(made)
      } catch (error) {
        console.warn('[theme] cannot read the video to frame it:', error)
      }
    })()
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
      setUrl(null)
    }
  }, [filename])
  return url
}

export function ThemeBackground({ space, color, onMediaChange, onBackgroundChange, onPositionChange, forceReduceMotion = false, platform = 'darwin', measure = measureBackground }: ThemeBackgroundProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  const posters = useBuiltinPosters()
  const { uploading, error, setError, veilNote, setVeilNote, handleFileSelect } = useBackgroundUpload(space, onMediaChange, measure)
  const systemStill = useSystemReducedMotion()
  const reduceMotion = systemStill || forceReduceMotion
  const background = drawnBackground(space.background, platform)
  const fill = barFill(background)
  // The segment looked at: the one of the background, until another is picked to look at what it offers (a picture or a video writes nothing yet).
  const [looked, setLooked] = useState<BarFill | null>(null)
  const shown = looked ?? fill
  const [allVideos, setAllVideos] = useState(false)
  const [framing, setFraming] = useState(false)
  const video = background?.type === 'video' ? background : undefined
  const videoUrl = useVideoUrl(framing && video ? video.value : null)
  const current = THEME_VIDEOS.find((id) => builtinVideoFile(id) === video?.value)

  const pick = (next: BarFill) => {
    setError('')
    setVeilNote('')
    // « Aucun » removes the background without deleting its file: « Annuler » puts it back (space-background-media-service.ts).
    if (next === 'none') {
      setLooked(null)
      if (space.background) onMediaChange(null)
    } else if (next === 'color') {
      setLooked(null)
      if (fill !== 'color') onBackgroundChange({ type: 'color', value: color })
    } else setLooked(next)
  }
  const choose = (filename: string) => {
    setLooked(null)
    setError('')
    setVeilNote('')
    onMediaChange({ filename, mimeType: 'video/mp4' })
  }

  const summary = fill === 'video' && current ? t('theme-panel.fond-resume-video', { name: VIDEO_NAMES[current]() }) : FILL_LABELS[fill]()
  const paused = video ? videoBackgroundPaused(video, reduceMotion) : false

  return (
    <>
      <div className="tp-label">
        {t('theme-panel.fond-barre')}
        <span className="tp-spacer" />
        <span className="tp-aside">{summary}</span>
      </div>
      <div className="ip-seg tp-fill" role="group" aria-label={t('theme-panel.fond-barre')}>
        {BAR_FILLS.map((each) => (
          <button key={each} type="button" aria-pressed={shown === each} onClick={() => pick(each)}>
            {FILL_LABELS[each]()}
          </button>
        ))}
      </div>

      {shown === 'video' && (
        <div className="tp-videos" role="group" aria-label={t('space-media.videos-de-lucium')}>
          {visibleVideos(allVideos, video?.value).map((id) => {
            const file = builtinVideoFile(id)
            const name = VIDEO_NAMES[id]()
            return (
              <button key={id} type="button" className="tp-video" data-poster={builtinPosterFile(id)} aria-pressed={video?.value === file} disabled={uploading} onClick={() => choose(file)}>
                <span className="tp-tile">{posters[id] ? <img src={posters[id]} alt="" draggable={false} /> : null}</span>
                <span className="tp-video-name">{name}</span>
              </button>
            )
          })}
        </div>
      )}

      {(shown === 'image' || shown === 'video') && (
        <>
          <div className="tp-media-actions">
            <input ref={fileInput} type="file" tabIndex={-1} aria-hidden="true" accept={SUPPORTED_BACKGROUND_TYPES.join(',')} disabled={uploading} style={{ display: 'none' }} onChange={(event) => void handleFileSelect(event.currentTarget.files)} />
            <button type="button" className="tk-btn" disabled={uploading} onClick={() => fileInput.current?.click()}>
              {uploading ? t('space-media.uploading') : t('theme-panel.ajouter-media')}
            </button>
            {shown === 'video' && (
              <button type="button" className="tp-link tp-all" aria-expanded={allVideos} onClick={() => setAllVideos((all) => !all)}>
                {t('theme-panel.voir-les-videos', { count: THEME_VIDEOS.length })}
                <SizedIcon name="chevron-right" size={11} turn={allVideos ? 90 : 0} />
              </button>
            )}
          </div>
          <p className="tp-hint">{t('theme-panel.formats')}</p>
        </>
      )}
      {error && <div className="media-error" role="alert">{error}</div>}
      {veilNote && <p className="tp-hint" role="status">{veilNote}</p>}

      {video && (
        <>
          <div className="tp-label">
            {t('theme-panel.lecture')}
            <span className="tp-spacer" />
            <span className="tp-aside">{t('theme-panel.lecture-aide')}</span>
          </div>
          <label className="tp-row">
            <span>{t('theme-panel.toujours-lire')}</span>
            <input type="checkbox" role="switch" checked={videoAlwaysPlays(video, reduceMotion)} disabled={reduceMotion} onChange={() => onBackgroundChange(toggledAlwaysPlay(video, reduceMotion))} />
          </label>
          <div className="tp-row">
            <span>{t('theme-panel.cadrage')}</span>
            <div className="ip-seg" role="group" aria-label={t('theme-panel.cadrage')}>
              {FRAMINGS.map((each) => (
                <button key={each} type="button" aria-pressed={framingOf(video) === each} onClick={() => onPositionChange(video.position?.x ?? 50, FRAMING_Y[each])}>
                  {FRAMING_LABELS[each]()}
                </button>
              ))}
            </div>
          </div>
          {/* The frame chooses the width too, and any height in between: under the segment, for who wants more than its three. */}
          <details className="tp-more" onToggle={(event) => setFraming(event.currentTarget.open)}>
            <summary>{t('theme-panel.regler-le-cadre')}</summary>
            {videoUrl && <BackgroundFraming key={videoUrl} src={videoUrl} position={video.position} onChange={onPositionChange} />}
          </details>
          <label className="tp-row">
            <span>{t('space-media.video-speed', { rate: rateText(video.speed ?? VIDEO_SPEED.normal) })}</span>
            <input type="range" min={VIDEO_SPEED.min} max={VIDEO_SPEED.max} step={VIDEO_SPEED.step} value={video.speed ?? VIDEO_SPEED.normal} onChange={(event) => onBackgroundChange({ ...video, speed: Number(event.target.value) })} />
          </label>
          {reduceMotion ? (
            <p className="tp-hint">{t('space-media.video-still-reduced-motion')}</p>
          ) : (
            <div className="tp-media-actions">
              <button type="button" className="tk-btn" onClick={() => onBackgroundChange(toggledVideoPause(video, reduceMotion))}>
                {paused ? t('space-customize.fond-video-lire') : t('space-customize.fond-video-pause')}
              </button>
            </div>
          )}
          <p className="tp-readability">{t('theme-panel.lisibilite')}</p>
        </>
      )}
    </>
  )
}
