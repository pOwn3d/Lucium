// "Capture in Portrait Mode": the page's picture set on a tall canvas, on the colour of the site (not on the desktop
// wallpaper, and without a watermark). This is the layout, as numbers, so it can be tested.

export const PORTRAIT_CANVAS = { width: 1080, height: 1920 } as const
/** Space kept around the picture, and the corner radius of the picture's card. */
export const PORTRAIT_MARGIN = 80
export const PORTRAIT_RADIUS = 28

export interface PortraitLayout {
  x: number
  y: number
  width: number
  height: number
}

/** Where the picture goes: as large as the margins allow, never enlarged beyond its size, centred. Null for an empty picture. */
export function portraitLayout(picture: { width: number; height: number }): PortraitLayout | null {
  if (!(picture.width > 0) || !(picture.height > 0)) return null
  const room = { width: PORTRAIT_CANVAS.width - PORTRAIT_MARGIN * 2, height: PORTRAIT_CANVAS.height - PORTRAIT_MARGIN * 2 }
  const scale = Math.min(room.width / picture.width, room.height / picture.height, 1)
  const width = Math.round(picture.width * scale)
  const height = Math.round(picture.height * scale)
  return { x: Math.round((PORTRAIT_CANVAS.width - width) / 2), y: Math.round((PORTRAIT_CANVAS.height - height) / 2), width, height }
}

const HEX = /^#[0-9a-f]{6}$/i

/**
 * The script that draws the picture and answers it as a data: URL: the site's colour behind a card holding the capture. On a canvas of its own size, not on
 * a window painted off screen: Windows and Linux cut a window to the size of the screen, which is shorter than the portrait.
 */
export function portraitScript(dataUrl: string, layout: PortraitLayout, color: string | null): string {
  const base = color && HEX.test(color) ? color : '#26262e'
  // 55 % of the colour in black, at the far end of the glow.
  const dark = `#${[1, 3, 5].map((at) => Math.round(parseInt(base.slice(at, at + 2), 16) * 0.55).toString(16).padStart(2, '0')).join('')}`
  const { width, height } = PORTRAIT_CANVAS
  return `(async () => {
  const image = new Image()
  await new Promise((loaded, failed) => { image.onload = loaded; image.onerror = () => failed(new Error('the capture could not be read')); image.src = ${JSON.stringify(dataUrl)} })
  const canvas = document.createElement('canvas')
  canvas.width = ${width}
  canvas.height = ${height}
  const context = canvas.getContext('2d')
  context.save()
  context.translate(${width / 2}, 0)
  context.scale(${width * 1.2}, ${height * 0.9})
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, 1)
  glow.addColorStop(0, '${base}')
  glow.addColorStop(1, '${dark}')
  context.fillStyle = glow
  context.fillRect(-1, 0, 2, 2)
  context.restore()
  context.beginPath()
  context.roundRect(${layout.x}, ${layout.y}, ${layout.width}, ${layout.height}, ${PORTRAIT_RADIUS})
  context.save()
  context.shadowColor = 'rgba(0, 0, 0, 0.45)'
  context.shadowBlur = 80
  context.shadowOffsetY = 24
  context.fillStyle = '${dark}'
  context.fill()
  context.restore()
  context.clip()
  context.drawImage(image, ${layout.x}, ${layout.y}, ${layout.width}, ${layout.height})
  return canvas.toDataURL('image/png')
})()`
}
