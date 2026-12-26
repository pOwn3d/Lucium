import { randomBytes } from 'node:crypto'
import { autoFloatVerdict } from '@shared/auto-pip'

/** What PIP_ENTER answers: whether a video floats, and if not, why (the reason is told to the user and the journal). */
export type PictureInPictureResult = { entered: true } | { entered: false; reason: 'already' | 'no-video' | 'refused'; detail?: string }

// The scripts run in a page to find its media and to float its video (Picture in Picture). Text, because they run in the page: each is tested against a made-up document
// (media-scripts.test.ts), since the engine itself needs a real Electron.

/**
 * The attribute that names the video the person pointed at (the menu, the pill over it), until a floating window takes it. It is on the page's own
 * element, which the page can read: its name is drawn when the application starts and says nothing.
 */
export const FLOAT_MARK = `data-x${randomBytes(9).toString('hex')}`

// The media of a page: every <video> and <audio> of the document, and of its open shadow trees (a player is often inside a web component).
// Also check video elements that might be hidden (Google Meet) by not filtering on visibility.
export const MEDIA_WALK = `const all = []; const walk = (root) => { for (const el of root.querySelectorAll('video, audio')) all.push(el); for (const host of root.querySelectorAll('*')) if (host.shadowRoot) walk(host.shadowRoot) }; walk(document);`

/**
 * A video "can float": it is playing (not paused, not ended) and has its frames.
 * Exception: Videos with valid dimensions might be usable for PIP even if paused (e.g., Google Meet remote video feeds).
 * What the page says about it does not count: Netflix, Disney+ and others set `disablePictureInPicture` on
 * theirs, so that the browser offers no button, and the user who asks for the picture gets it all the same.
 * Gives the test, as text, for the name of the element it is written for.
 */
export const VIDEO_CAN_FLOAT = (element: string): string => `${element} instanceof HTMLVideoElement && !${element}.ended && ${element}.readyState > 2 && (!${element}.paused || (${element}.videoWidth > 0 && ${element}.videoHeight > 0))`

/** A finite duration longer than a week is no recorded video's: a live stream's player reports a made-up one (Twitch: about 34 years). */
export const LIVE_MAX_DURATION_SECONDS = 604_800

// The media a command and the player speak of: the first that plays, else the first there is.
const MAIN_MEDIA = `const main = all.find((m) => !m.paused && !m.ended) || all[0];`

// A picture of the video that plays: the middle square of its current frame, 80 px, drawn in the page. A frame the page may not read (another
// origin) throws, a protected one comes out black: both give none, and the player shows the icon of the site.
const FRAME_PICTURE = `const frame = (v) => { try {
  if (!(v instanceof HTMLVideoElement) || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return undefined
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 80
  const side = Math.min(v.videoWidth, v.videoHeight)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, 80, 80)
  const pixels = context.getImageData(0, 0, 80, 80).data
  let light = 0; for (let i = 0; i < pixels.length; i += 160) light = Math.max(light, pixels[i], pixels[i + 1], pixels[i + 2])
  return light > 16 ? canvas.toDataURL('image/jpeg', 0.7) : undefined
} catch { return undefined } };`

export const MEDIA_PROBE = `(() => { ${MEDIA_WALK} ${MAIN_MEDIA} ${FRAME_PICTURE}
  const answer = { playing: all.some((m) => !m.paused && !m.ended), media: all.length > 0, video: all.some((m) => ${VIDEO_CAN_FLOAT('m')}) }
  if (main && main.duration > 0 && main.duration <= ${LIVE_MAX_DURATION_SECONDS}) { answer.position = main.currentTime; answer.duration = main.duration }
  if (main && main.mediaKeys) answer.protected = true
  const picture = main && frame(main)
  if (picture) answer.picture = picture
  return answer })()`

/** « −10 s » and « +10 s »: moves the media the player shows, within its length; nothing for a live stream or a protected one. */
export const mediaSeekScript = (seconds: number): string => `(() => { ${MEDIA_WALK} ${MAIN_MEDIA}
  if (!main || main.mediaKeys || !(main.duration <= ${LIVE_MAX_DURATION_SECONDS})) return false
  main.currentTime = Math.min(main.duration, Math.max(0, main.currentTime + (${Number(seconds)})))
  return true })()`

// Whether there is a video to float. Asked without a user gesture: a script run with one gives the page a user activation, which for autoplay is a click
// (see `setPictureInPicture`), so a page with nothing to float must never be given one.
// The walk is the probe's: a video inside an open shadow root (a player that is a web component) is one the media player offers the picture for, so it must be found here too.
export const PIP_CAN_ENTER = `(() => { ${MEDIA_WALK}
  return !document.pictureInPictureElement && all.some((v) => ${VIDEO_CAN_FLOAT('v')}) })()`

/**
 * Floats `video`, setting the page's wish aside while it floats (see PIP_ENTER for why each way of putting the attribute back is turned into nothing),
 * and gives it back once it no longer floats. `detail` is a page expression added to the reason of a refusal.
 * A refusal is answered, not written to the console: this runs with the page's own scripts, which can read what the console is given, and the
 * application writes it in its own journal (electron-page.ts).
 */
const FLOAT_SETTING_THE_PAGE_ASIDE = (detail: string): string => `  const attribute = 'disablepictureinpicture'
  const keep = () => video.removeAttribute(attribute)
  keep()
  const named = (value) => String(value).toLowerCase() === attribute
  const setAttribute = video.setAttribute
  const toggleAttribute = video.toggleAttribute
  video.setAttribute = function (name, value) { return named(name) ? undefined : setAttribute.call(this, name, value) }
  video.toggleAttribute = function (name, force) { return named(name) ? false : toggleAttribute.call(this, name, force) }
  Object.defineProperty(video, 'disablePictureInPicture', { configurable: true, get: () => false, set: () => undefined })
  const watch = new MutationObserver(keep)
  watch.observe(video, { attributes: true, attributeFilter: [attribute] })
  // What the video does by itself again once it no longer floats.
  const release = () => { watch.disconnect(); delete video.setAttribute; delete video.toggleAttribute; delete video.disablePictureInPicture }
  video.addEventListener('leavepictureinpicture', release, { once: true })
  return video.requestPictureInPicture().then(() => ({ entered: true }), (error) => { release(); return { entered: false, reason: 'refused', detail: String(error && error.message) + ${detail} } })`

/**
 * Floats the video that can float and plays (the largest of those when several play; a paused one only when none plays). Its rendered size does
 * not count: a feed can be drawn at 0 px and still be the page's main video (Google Meet). The result says why it did not float, for the journal
 * and the user: `already`, `no-video` (with what the page holds), or `refused` (with the browser's words).
 * A page that keeps its video from floating (the attribute `disablepictureinpicture`) is set aside, and kept aside for as long as the
 * video floats: the browser closes the picture the moment the attribute is put back, before anything that watches for it can answer. So the video itself, while it floats,
 * turns the three ways a page has of putting it back (`setAttribute`, `toggleAttribute`, the property) into nothing, and a watch takes off what comes by another way.
 */
export const PIP_ENTER = `(() => { ${MEDIA_WALK}
  if (document.pictureInPictureElement) return { entered: false, reason: 'already' }
  const videos = all.filter((v) => v instanceof HTMLVideoElement)
  const label = (v) => v.videoWidth + 'x' + v.videoHeight + ' ' + (v.paused ? 'paused' : 'playing') + ' readyState ' + v.readyState + (v.srcObject ? ' stream' : ' file') + (v.disablePictureInPicture ? ' kept-from-floating' : '')
  const video = videos
    .filter((v) => ${VIDEO_CAN_FLOAT('v')})
    .sort((a, b) => Number(b.hasAttribute('${FLOAT_MARK}')) - Number(a.hasAttribute('${FLOAT_MARK}')) || Number(a.paused) - Number(b.paused) || b.videoWidth * b.videoHeight - a.videoWidth * a.videoHeight)[0]
  for (const v of videos) v.removeAttribute('${FLOAT_MARK}')
  if (!video) return { entered: false, reason: 'no-video', detail: videos.length + ' video(s) in the document' + (videos.length > 0 ? ': ' + videos.map(label).join('; ') : '') + '; ' + document.querySelectorAll('iframe').length + ' iframe(s) not searched' }
  ${FLOAT_SETTING_THE_PAGE_ASIDE("' (video ' + label(video) + ')'")}
})()`

/**
 * What the rule of automatic Picture in Picture reads of a video (WatchedVideoFacts, auto-pip.ts), as the text of a function of the page script.
 * Whether it carries sound: a live feed (a MediaStream) says it by its audio tracks; a file, by the audio tracks the browser lists when it lists them,
 * or else by the audio it decoded once the video has played a second (none: no audio track); a protected video (DRM, `mediaKeys`) is not asked, its
 * count is not to be trusted. A feed has no ranges played to add up: its time is how long it has played.
 */
const WATCHED_VIDEO = `const verdict = ${autoFloatVerdict.toString()};
  const facts = (v) => {
    const box = v.getBoundingClientRect()
    let played = 0
    for (let i = 0; i < v.played.length; i++) played += v.played.end(i) - v.played.start(i)
    const stream = v.srcObject && typeof v.srcObject.getAudioTracks === 'function' ? v.srcObject : null
    const audio = stream ? stream.getAudioTracks().length > 0 : v.audioTracks ? v.audioTracks.length > 0 : typeof v.webkitAudioDecodedByteCount === 'number' && !v.mediaKeys && played >= 1 ? v.webkitAudioDecodedByteCount > 0 : null
    // A page just left is hidden before this runs, and its box is 0 × 0: the size of the frames stands for it (a call's feed is drawn at 0 px then).
    const width = box.width > 0 ? box.width : v.videoWidth
    const height = box.height > 0 ? box.height : v.videoHeight
    return { playing: !v.paused && !v.ended && v.readyState > 2 && v.videoWidth > 0 && v.videoHeight > 0, muted: v.muted, volume: v.volume, audio, width, height, playedSeconds: stream ? Math.max(played, v.currentTime) : played, live: stream !== null }
  };
  const watched = (v) => v instanceof HTMLVideoElement && verdict(facts(v)) === 'float';`

/** Whether leaving the tab floats a video: one being watched (auto-pip.ts). Asked without a user gesture, as PIP_CAN_ENTER is, and for the same reason. */
export const PIP_AUTO_CAN_ENTER = `(() => { ${MEDIA_WALK} ${WATCHED_VIDEO}
  return !document.pictureInPictureElement && all.some(watched) })()`

/**
 * Floats the video being watched that takes the most room on the page, as its tab is left, setting the page's wish aside as PIP_ENTER does
 * (Netflix and Disney+ keep their videos from floating; the rule of auto-pip.ts already keeps ads and backgrounds out).
 */
export const PIP_AUTO_ENTER = `(() => { ${MEDIA_WALK} ${WATCHED_VIDEO}
  if (document.pictureInPictureElement) return { entered: false, reason: 'already' }
  const area = (v) => { const box = v.getBoundingClientRect(); return (box.width > 0 ? box.width : v.videoWidth) * (box.height > 0 ? box.height : v.videoHeight) }
  const video = all.filter(watched).sort((a, b) => area(b) - area(a))[0]
  if (!video) return { entered: false, reason: 'no-video' }
  ${FLOAT_SETTING_THE_PAGE_ASIDE("''")}
})()`

export const PIP_EXIT = `document.pictureInPictureElement ? document.exitPictureInPicture().then(() => true, () => false) : false`

/**
 * The name of a mark left on a media element of the page. These scripts run with the page's own (a frame has no isolated world to run them
 * in), so the page can list the marks its elements carry and read their names: a name of ours would tell it which browser this is, and that
 * the user paused it or moved its level from the player. So the names are drawn when the application starts, and say nothing.
 */
const markName = (): string => JSON.stringify(randomBytes(12).toString('base64url'))
const PAUSED_MARK = markName()
const OWN_VOLUME_MARK = markName()
const PUT_VOLUME_MARK = markName()
const HELD_RATE_MARK = markName()
const RATE_WATCH_MARK = markName()

/** A frame that rewrites the speed more often than this in a second is left alone: putting it back would only make the two fight. */
export const FRAME_RATE_FIGHT_MAX = 20

/**
 * The media of a frame (an embedded player) held at `rate`, and put back when the frame changes it (`ratechange`). At 1 the speed is
 * set once and no longer held. Media the frame adds later are not reached, as for the volume.
 */
export function frameRateScript(rate: number): string {
  return `(() => { ${MEDIA_WALK}
    const held = Symbol.for(${HELD_RATE_MARK}), watch = Symbol.for(${RATE_WATCH_MARK})
    for (const m of all) {
      m[held] = ${rate === 1 ? 'undefined' : rate}
      m.playbackRate = ${rate}
      if (m[watch] || m[held] === undefined) continue
      m[watch] = true
      let since = 0, times = 0
      m.addEventListener('ratechange', () => {
        if (m[held] === undefined || m.playbackRate === m[held]) return
        if (Date.now() - since > 1000) { since = Date.now(); times = 0 }
        if (++times <= ${FRAME_RATE_FIGHT_MAX}) m.playbackRate = m[held]
      })
    }
    return all.length })()`
}

// What a pause leaves a mark on, so that a play resumes those and not whatever else the page holds.
export const MEDIA_PAUSE = `(() => { ${MEDIA_WALK}
  const playing = all.filter((m) => !m.paused && !m.ended)
  for (const m of playing) { m[Symbol.for(${PAUSED_MARK})] = true; m.pause() }
  return playing.length > 0 })()`
export const MEDIA_PLAY = `(() => { ${MEDIA_WALK}
  const mark = Symbol.for(${PAUSED_MARK})
  let targets = all.filter((m) => m[mark] && m.paused)
  if (targets.length === 0) { const first = all.find((m) => m.paused && (m.currentSrc || m.srcObject)); targets = first ? [first] : [] }
  for (const m of targets) delete m[mark]
  return Promise.all(targets.map((m) => m.play().then(() => true, () => false))).then((done) => done.some(Boolean)) })()`
/**
 * The media of a frame (an embedded player) turned to `volume` times what the page set: once, when the slider moves. The page's own level is
 * remembered on the element; a level the page changed since is taken as the new own level. Media the frame starts later are not reached.
 */
export function frameVolumeScript(volume: number): string {
  return `(() => { ${MEDIA_WALK}
    const own = Symbol.for(${OWN_VOLUME_MARK}), put = Symbol.for(${PUT_VOLUME_MARK})
    for (const m of all) {
      if (m[own] === undefined || Math.abs(m.volume - m[put]) > 1e-6) m[own] = m.volume
      m[put] = Math.min(1, Math.max(0, m[own] * ${volume}))
      m.volume = m[put]
    }
    return all.length })()`
}

export type MediaElementAction = { kind: 'play' } | { kind: 'pause' } | { kind: 'mute'; on: boolean } | { kind: 'loop'; on: boolean } | { kind: 'fullscreen' } | { kind: 'mark' }

/**
 * A command of the menu of a video or an audio player, on the player that was clicked: the one of this address under the point, else the first
 * of this address (a page that puts something over its player leaves no element at the point). `mark` names the video the floating window takes,
 * and unnames any other; a video that cannot float is not named (another one would float in its place).
 * True when a player took it.
 */
export const mediaElementScript = (command: MediaElementAction & { tag: 'VIDEO' | 'AUDIO'; src: string; point?: { x: number; y: number } }): string => `(() => { ${MEDIA_WALK}
  const command = ${JSON.stringify(command)}
  const same = all.filter((m) => m.tagName === command.tag && (!command.src || m.currentSrc === command.src))
  const under = command.point && same.find((m) => { const box = m.getBoundingClientRect(); return command.point.x >= box.left && command.point.x <= box.right && command.point.y >= box.top && command.point.y <= box.bottom })
  const media = under || same[0]
  if (!media) return false
  if (command.kind === 'play') Promise.resolve(media.play()).catch((error) => console.warn('[lucium] play was refused', error))
  else if (command.kind === 'pause') media.pause()
  else if (command.kind === 'mute') media.muted = command.on
  else if (command.kind === 'loop') media.loop = command.on
  else if (command.kind === 'fullscreen') Promise.resolve(media.requestFullscreen()).catch((error) => console.warn('[lucium] full screen was refused', error))
  else {
    for (const m of all) m.removeAttribute('${FLOAT_MARK}')
    if (!(${VIDEO_CAN_FLOAT('media')})) return false
    media.setAttribute('${FLOAT_MARK}', '')
  }
  return true })()`
