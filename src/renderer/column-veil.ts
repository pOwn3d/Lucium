// The veil under the text of the sidebar over a picture or a video (handoff § 15.3, shared/sidebar-veil.ts): the zone under the column of text is read on a
// thumbnail 32 px wide at each change of picture, and once a second at the most for a video; the opacity follows from it. The pixels come from the <img> or
// <video> the sidebar already shows (a blob: URL of its own bytes, so the canvas is not tainted); nothing is kept, sent or written.

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { SpaceBackground } from '@shared/space-media'
import { measureZone, shouldMeasureVideo, sidebarVeil, thumbnailSize, veilReach, veilRegion, veilVars, type ZoneLuminance } from '@shared/sidebar-veil'

const QUERY = '(prefers-reduced-transparency: reduce)'

/** The system asks for less transparency (macOS « Réduire la transparence »); false where there is no window to ask. Lucium's own switch only adds to it. */
function useSystemReducedTransparency(): boolean {
  const [asks, setAsks] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const list = window.matchMedia(QUERY)
    const listen = () => setAsks(list.matches)
    listen()
    list.addEventListener('change', listen)
    return () => list.removeEventListener('change', listen)
  }, [])
  return asks
}

/** The position (percent) of the part of a video the space chose to show (the `object-position` the sidebar gives it); the centre without one. */
function positionOf(background: SpaceBackground): { x: number; y: number } | undefined {
  return background.type === 'video' ? background.position : undefined
}

/**
 * Where the list of the sidebar ends, as the veil needs it (shared/sidebar-veil.ts `veilReach`): the veil is not drawn under the last row, so the empty part of
 * the column keeps the picture. Read again when the list or the layer changes size; null when the list is not found.
 */
function useListReach(layer: RefObject<HTMLElement | null>, on: boolean): number | null {
  const [reach, setReach] = useState<number | null>(null)
  useEffect(() => {
    const element = layer.current
    const content = on ? element?.closest('.sidebar')?.querySelector('.scroll-content') : null
    if (!element || !content) {
      setReach(null)
      return
    }
    const read = (): void => {
      const next = veilReach(content.getBoundingClientRect().bottom - element.getBoundingClientRect().top, element.getBoundingClientRect().height)
      setReach((before) => (before === next ? before : next))
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(content)
    observer.observe(element)
    return () => observer.disconnect()
  }, [on, layer])
  return reach
}

/**
 * The custom properties of the veil of a layer of background (`--veil-auto-color`, `--veil-auto-opacity`), or null while the background is not one that
 * gets it (`on` false). Until the first measure, and when a measure fails (a line in the console says why), the veil is the strongest: the text reads
 * whatever the picture is. `roles` are the `--texte` and `--fenetre` the window is drawn with.
 */
export function useColumnVeil(
  layer: RefObject<HTMLElement | null>,
  on: boolean,
  src: string | null,
  background: SpaceBackground | undefined,
  roles: { texte: string; fenetre: string; espace?: string },
  forceReduceTransparency: boolean
): Record<string, string> | null {
  const [zone, setZone] = useState<ZoneLuminance | null>(null)
  const reduce = useSystemReducedTransparency() || forceReduceTransparency
  const position = background ? positionOf(background) : undefined
  const positionKey = position ? `${position.x} ${position.y}` : ''
  // The latest position, read by the measure without making the effect start again at each render.
  const positionRef = useRef(position)
  positionRef.current = position
  useEffect(() => {
    setZone(null)
    const element = layer.current
    const media = on && src ? element?.querySelector('img, video') : null
    if (!element || !(media instanceof HTMLImageElement || media instanceof HTMLVideoElement)) return
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) {
      console.warn('[sidebar veil] no 2d canvas: the veil stays at its strongest')
      return
    }
    context.imageSmoothingQuality = 'high'
    const measure = (): void => {
      try {
        const natural = media instanceof HTMLVideoElement ? { width: media.videoWidth, height: media.videoHeight } : { width: media.naturalWidth, height: media.naturalHeight }
        const box = element.getBoundingClientRect()
        const region = veilRegion(natural, box, positionRef.current)
        const size = region ? thumbnailSize(region.width, region.height) : null
        if (!region || !size) return
        canvas.width = size.width
        canvas.height = size.height
        context.drawImage(media, region.x, region.y, region.width, region.height, 0, 0, size.width, size.height)
        setZone(measureZone({ data: context.getImageData(0, 0, size.width, size.height).data, width: size.width, height: size.height }))
      } catch (error) {
        console.warn('[sidebar veil] the zone under the text could not be read, the veil stays at its strongest:', error)
        setZone(null)
      }
    }
    if (media instanceof HTMLImageElement) {
      if (media.complete && media.naturalWidth > 0) measure()
      media.addEventListener('load', measure)
      return () => media.removeEventListener('load', measure)
    }
    // A video: its frame once it has one, then once a second at the most while it plays (a held-still video is read once).
    let lastMeasuredAt: number | null = null
    const tick = (): void => {
      if (media.readyState < 2 || !shouldMeasureVideo(lastMeasuredAt, performance.now())) return
      lastMeasuredAt = performance.now()
      measure()
    }
    tick()
    media.addEventListener('loadeddata', tick)
    media.addEventListener('timeupdate', tick)
    media.addEventListener('seeked', tick)
    return () => {
      media.removeEventListener('loadeddata', tick)
      media.removeEventListener('timeupdate', tick)
      media.removeEventListener('seeked', tick)
    }
    // `layer` is a ref; the position is read through its own ref and starts a new measure by its key only.
  }, [on, src, positionKey, layer])
  const reach = useListReach(layer, on)
  const vars = useMemo(() => veilVars(sidebarVeil(zone, { texte: roles.texte, fenetre: roles.fenetre, espace: roles.espace }, reduce), reach), [zone, roles.texte, roles.fenetre, roles.espace, reduce, reach])
  return on ? vars : null
}
