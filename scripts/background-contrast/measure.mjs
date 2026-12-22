#!/usr/bin/env node
// Measures, for each video of Lucium (resources/backgrounds), how bright the picture is behind every text and icon of the sidebar, in the worst case
// of the common framings of « Cadrage de la vidéo ». It only runs ffmpeg (no application is started) and writes scripts/background-contrast/results.json;
// src/shared/builtin-contrast.test.ts reads that file, lays the veil of each video over it and checks the contrast (WCAG 2.x).
//
//   node scripts/background-contrast/measure.mjs            # all the videos, rewrites results.json
//   node scripts/background-contrast/measure.mjs dunes lavande   # some only (merged into results.json)
//
// What is measured (the measure of the graphic designer, board FV03, card 2062; the layout is an approximation drawn from src/renderer/sidebar.css):
//  - where: the sidebar is a box over the video (`object-fit: cover`). Five framings (FRAMINGS below): the default (box 0.45, the video centred), a
//    narrower box (0.3), a wider one (0.6), and the default one moved a quarter of the way to each side. Not measured: the extremes (a box of 0.2 or 0.7,
//    the video pushed to 0 or 100 %). Three zones of the box, under all the rows: the text (4 to 82 % of the width) and the two columns of icons
//    (4 to 14 % leading, 86 to 96 % trailing).
//  - when: ten frames a second over the whole loop.
//  - what: for each frame, the 90th percentile of the relative luminance (WCAG) of the pixels of the zone, as the sidebar draws them
//    (`saturate(1.1) contrast(1.05)`), before the veil; a zone keeps the brightest frame. `spread` is the zone of the text over every frame of every
//    framing, pooled: its luminance at each thousandth, from which the test reads the share of pixels left under 4.5:1.
// A zone keeps the brightest of all the framings and frames, with the framing and the second that gave it.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const BACKGROUNDS = join(HERE, '..', '..', 'resources', 'backgrounds')
const RESULTS = join(HERE, 'results.json')
const W = 180
const H = 319
const FPS = 10
// [aspect of the box (width / height), position (percent) on the axis of the video that has room]; the default first.
const FRAMINGS = [[0.45, 50], [0.3, 50], [0.6, 50], [0.45, 25], [0.45, 75]]
const PERCENTILE = 0.9

// [name, kind, left, right] in shares of the width of the box.
/** @type {[string, string, number, number][]} */
const COLUMNS = [
  ['text', 'text', 0.04, 0.82],
  ['icon-lead', 'icon', 0.04, 0.14],
  ['icon-trail', 'icon', 0.86, 0.96]
]

const linear = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const LUT = Float64Array.from({ length: 256 }, (_, i) => linear(i))

/** Every frame of the loop at FPS, scaled, as the sidebar filters it (Filter Effects: saturate(1.1), then contrast(1.05), on sRGB values). */
function loop(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `fps=${FPS},scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 })
  const s = 1.1
  const clamp = (v) => Math.min(255, Math.max(0, v))
  const contrasted = (v) => clamp((clamp(v) - 127.5) * 1.05 + 127.5)
  for (let i = 0; i < raw.length; i += 3) {
    const [r, g, b] = [raw[i], raw[i + 1], raw[i + 2]]
    const grey = (1 - s) * (0.213 * r + 0.715 * g + 0.072 * b)
    raw[i] = Math.round(contrasted(grey + s * r))
    raw[i + 1] = Math.round(contrasted(grey + s * g))
    raw[i + 2] = Math.round(contrasted(grey + s * b))
  }
  return Array.from({ length: raw.length / (W * H * 3) }, (_, i) => raw.subarray(i * W * H * 3, (i + 1) * W * H * 3))
}

/** The part of the frame a box of this aspect shows, moved by `position` (percent) on the axis that has room: [x, y, width, height] in pixels. */
function shown(aspect, position) {
  const videoAspect = W / H
  if (aspect < videoAspect) {
    const width = H * aspect
    return [(W - width) * (position / 100), 0, width, H]
  }
  const height = W / aspect
  return [0, (H - height) * (position / 100), W, height]
}

function lumas(pixels, x0, y0, x1, y1) {
  const found = []
  for (let y = Math.floor(y0); y < Math.ceil(y1) && y < H; y++) {
    for (let x = Math.floor(x0); x < Math.ceil(x1) && x < W; x++) {
      const at = (y * W + x) * 3
      found.push(0.2126 * LUT[pixels[at]] + 0.7152 * LUT[pixels[at + 1]] + 0.0722 * LUT[pixels[at + 2]])
    }
  }
  return Float64Array.from(found).sort()
}
const at = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]

function measure(id) {
  const file = join(BACKGROUNDS, `lucium-${id}.mp4`)
  const frames = loop(file)
  const cells = {}
  const pooled = []
  for (const [aspect, position] of FRAMINGS) {
    const [bx, by, bw, bh] = shown(aspect, position)
    frames.forEach((pixels, index) => {
      for (const [column, , left, right] of COLUMNS) {
        const found = lumas(pixels, bx + bw * left, by, bx + bw * right, by + bh)
        if (column === 'text') for (const v of found) pooled.push(v)
        const luma = at(found, PERCENTILE)
        if (!cells[column] || luma > cells[column].luma) cells[column] = { luma: +luma.toFixed(4), aspect, position, second: index / FPS }
      }
    })
  }
  const all = Float64Array.from(pooled).sort()
  const spread = Array.from({ length: 1001 }, (_, i) => +at(all, i / 1000).toFixed(4))
  return { sha256: createHash('sha256').update(readFileSync(file)).digest('hex'), cells, spread }
}

const ids = readdirSync(BACKGROUNDS).filter((n) => n.endsWith('.mp4')).map((n) => n.slice('lucium-'.length, -4)).sort()
const wanted = process.argv.slice(2)
const previous = existsSync(RESULTS) ? JSON.parse(readFileSync(RESULTS, 'utf8')) : { videos: {} }
const videos = wanted.length ? previous.videos : {}
for (const id of wanted.length ? wanted : ids) {
  if (!ids.includes(id)) throw new Error(`no video ${id}`)
  videos[id] = measure(id)
  console.log(`${id}: measured`)
}
const sorted = Object.fromEntries(Object.entries(videos).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync(RESULTS, JSON.stringify({ columns: COLUMNS, percentile: PERCENTILE, fps: FPS, framings: FRAMINGS, videos: sorted }) + '\n')
