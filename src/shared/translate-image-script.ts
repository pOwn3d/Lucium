// The scripts of « Traduire le texte de l'image » / « Traduire une zone… », run in the translation world of the page: where an image is, and the
// translation laid over the original. Everything written into the page is text (never markup), in a closed shadow root.

/** A rectangle as shares (0 to 1) of the viewport, or of a picture. */
export interface Share {
  x: number
  y: number
  width: number
  height: number
}

export interface PlacedLine extends Share {
  text: string
}

export const OVERLAY_HOST_ID = 'lucium-image-translation'

/** The part of the viewport the image at (`x`, `y`, CSS pixels) covers, or null when there is none there (a frame, a background). */
export const imageShareScript = (x: number, y: number): string => `(() => {
  const found = document.elementFromPoint(${Number(x)}, ${Number(y)})
  if (!found || found.tagName !== 'IMG') return null
  const box = found.getBoundingClientRect()
  const left = Math.max(0, box.left), top = Math.max(0, box.top)
  const width = Math.min(innerWidth, box.right) - left, height = Math.min(innerHeight, box.bottom) - top
  return width > 0 && height > 0 ? { x: left / innerWidth, y: top / innerHeight, width: width / innerWidth, height: height / innerHeight } : null
})()`

/** What a page answered `imageShareScript`, checked. */
export function readShare(raw: unknown): Share | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const values = [r['x'], r['y'], r['width'], r['height']]
  if (!values.every((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1)) return null
  const [x, y, width, height] = values as [number, number, number, number]
  return width > 0 && height > 0 ? { x, y, width, height } : null
}

/** The lines of a picture taken of `frame` (shares of the viewport), placed in the viewport. */
export const placeLines = (frame: Share, lines: readonly PlacedLine[]): PlacedLine[] =>
  lines.map((line) => ({ text: line.text, x: frame.x + line.x * frame.width, y: frame.y + line.y * frame.height, width: line.width * frame.width, height: line.height * frame.height }))

/** Lays `lines` (shares of the viewport) over the page where they are now, scrolling with the document; replaces an earlier one. */
export const paintLinesScript = (lines: readonly PlacedLine[]): string => `(() => {
  const data = ${JSON.stringify(lines).replace(/</g, '\\u003c')}
  document.getElementById(${JSON.stringify(OVERLAY_HOST_ID)})?.remove()
  const host = document.createElement('div')
  host.id = ${JSON.stringify(OVERLAY_HOST_ID)}
  host.setAttribute('translate', 'no')
  host.style.cssText = 'all:initial;position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;color-scheme:light'
  const root = host.attachShadow({ mode: 'closed' })
  for (const line of data) {
    const box = document.createElement('div')
    box.textContent = line.text
    const height = line.height * innerHeight
    box.style.cssText = 'position:absolute;box-sizing:border-box;background:Canvas;color:CanvasText;font-family:system-ui,sans-serif;line-height:1.15;pointer-events:none;overflow-wrap:anywhere'
    box.style.left = (line.x * innerWidth + scrollX) + 'px'
    box.style.top = (line.y * innerHeight + scrollY) + 'px'
    box.style.width = (line.width * innerWidth) + 'px'
    box.style.minHeight = height + 'px'
    box.style.fontSize = Math.max(10, Math.min(48, height * 0.8)) + 'px'
    root.append(box)
  }
  document.documentElement.append(host)
  return true
})()`

/** « Traduit » / « Original ». */
export const showLinesScript = (shown: boolean): string => `(() => {
  const host = document.getElementById(${JSON.stringify(OVERLAY_HOST_ID)})
  if (host) host.style.display = ${shown ? "''" : "'none'"}
  return !!host
})()`

export const removeLinesScript = (): string => `(() => { document.getElementById(${JSON.stringify(OVERLAY_HOST_ID)})?.remove(); return true })()`
