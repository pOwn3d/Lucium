// The two small buttons above the footer of the sidebar, while the space on screen has a video behind it: Pause / Lire, and « Toujours lire » (the
// video plays now and goes on while another window or application is in front). Both are the space's own choice, written in its background, as the Fond
// panel writes its pause: the user decides, here, without opening a panel.

import type { Space } from '@shared/model'
import { toggledAlwaysPlay, toggledVideoPause, videoAlwaysPlays, videoBackgroundPaused, type StillReason } from '@shared/space-media'
import { t } from '@shared/i18n'
import type { VideoPauseReason } from '@shared/video-load-pause'
import { api } from './api'
import { PauseGlyph, PlayGlyph } from './media-glyphs'

/** The height of play and pause in these 26 px buttons, beside the 14 px infinity sign. */
const GLYPH_HEIGHT = 10

/** The infinity sign: the video plays all the time. */
function AlwaysGlyph() {
  return (
    <svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <path d="M7 7C5.9 5.6 5 4.6 3.6 4.6a2.4 2.4 0 0 0 0 4.8C5 9.4 5.9 8.4 7 7s2-2.4 3.4-2.4a2.4 2.4 0 0 1 0 4.8C9 9.4 8.1 8.4 7 7z" />
    </svg>
  )
}

/**
 * The controls, for the space on screen; nothing when its background is not a video. `still`: reduced motion or the battery saver replaces the video
 * by its picture: a pill says so, with no way to play it. `saving`: a call or a load stops the video by itself (`autoPause` says which): the second
 * button says so, unless the space already holds it (then it changes nothing). `platform`: whose « Réduire les animations » the system's wish is.
 */
export function BackgroundVideoControls({ space, still = null, saving = false, autoPause, platform = 'darwin' }: { space: Pick<Space, 'id' | 'background'>; still?: StillReason | null; saving?: boolean; autoPause?: VideoPauseReason | undefined; platform?: string }) {
  const background = space.background
  if (!background || background.type !== 'video' || !background.value) return null
  if (still) {
    const why = stillTip(still, platform)
    return (
      <div className="bg-video-controls" role="group" aria-label={t('sidebar.video-de-fond')}>
        {/* Not a button, nor a stop of the Tab key: there is nothing to press. One label for every reason; the tooltip says why, and a screen
            reader, which cannot hover, reads that sentence as the name of the pill. */}
        <span className="bg-video-pill bg-video-still" role="img" aria-label={still === 'system' && platform !== 'darwin' && platform !== 'win32' ? t('sidebar.fixe-animations-linux-nom') : why} data-tip={why}>{t('sidebar.image-fixe')}</span>
      </div>
    )
  }
  const paused = videoBackgroundPaused(background, false)
  const always = videoAlwaysPlays(background, false)
  const heldBySaver = saving && !paused
  const write = (next: typeof background) => void api().dispatch({ type: 'space/update', id: space.id, patch: { background: next } })
  const pauseLabel = paused ? t('sidebar.lire-la-video-de-fond') : t('sidebar.mettre-en-pause-la-video-de-fond')
  return (
    <div className="bg-video-controls" role="group" aria-label={t('sidebar.video-de-fond')}>
      {/* A dark pill under the buttons: they read over a bright video as well as a dark one (sidebar.css). */}
      <div className="bg-video-pill">
        <button type="button" className="bg-video-button" aria-label={pauseLabel} data-tip={pauseLabel} onClick={() => write(toggledVideoPause(background, false))}>
          {paused ? <PlayGlyph height={GLYPH_HEIGHT} /> : <PauseGlyph height={GLYPH_HEIGHT} />}
        </button>
        {/* Pressed while the video plays all the time; a click on it while the video is paused plays it, for good. */}
        <button
          type="button"
          className="bg-video-button"
          aria-pressed={always}
          aria-label={t('sidebar.toujours-lire-la-video-de-fond')}
          data-tip={heldBySaver ? heldTip(autoPause) : always ? t('sidebar.la-video-tourne-tout-le-temps') : t('sidebar.la-video-s-arrete-hors-premier-plan')}
          onClick={() => write(toggledAlwaysPlay(background, false))}
        >
          <AlwaysGlyph />
        </button>
      </div>
    </div>
  )
}

/** What the second button says while the video is held still: the call, or else the load. */
function heldTip(autoPause: VideoPauseReason | undefined): string {
  return autoPause === 'capture' ? t('sidebar.en-pause-pendant-un-appel') : t('sidebar.en-pause-tant-que-le-mac-est-tres-sollicite')
}

/** Why there is a still picture and no control, in the words of the system it runs on. */
function stillTip(still: StillReason, platform: string): string {
  if (still === 'lucium') return t('sidebar.fixe-animations-lucium')
  if (still === 'saver') return t('sidebar.fixe-economie-de-batterie')
  if (still === 'system') return platform === 'darwin' ? t('sidebar.fixe-animations-macos') : platform === 'win32' ? t('sidebar.fixe-animations-windows') : t('sidebar.fixe-animations-linux')
  return platform === 'darwin' ? t('sidebar.fixe-energie-macos') : platform === 'win32' ? t('sidebar.fixe-energie-windows') : t('sidebar.fixe-energie-autre')
}
