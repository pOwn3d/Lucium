#!/usr/bin/env node
// Measures, for each video of Lucium (resources/backgrounds), how bright the picture is behind every text and icon of the sidebar, in the worst case
// of the common framings of « Cadrage de la vidéo ». It only runs ffmpeg (no application is started) and writes scripts/background-contrast/results.json;
// src/shared/builtin-contrast.test.ts reads that file, lays the veil of each video over it and checks the contrast (WCAG 2.x).
//
//   node scripts/background-contrast/measure.mjs            # all the videos, rewrites results.json
//   node scripts/background-contrast/measure.mjs dunes lavande   # some only (merged into results.json)
//
// What is measured (the figures below are an approximation of the layout of the sidebar, drawn from src/renderer/sidebar.css, not read from a real window):
//  - where: the sidebar is a box over the video (`object-fit: cover`). Five framings (FRAMINGS below): the default (box 0.45, the video centred) and the
//    common ones: a narrower box (0.3) and a wider one (0.6), centred, and the default box moved a quarter of the way to each side (25 and 75 %).
//    Not measured: the extremes (a box of 0.2 or 0.7, the video pushed to 0 or 100 %), which few windows reach. The box is cut in ten rows (name of the space, « Aujourd'hui »
//    header, tabs and folders, bottom row) and in columns: three of text (4 to 24, 24 to 44, 44 to 62 % of the width) and two of icons (4 to 14 % and
//    86 to 96 %, the leading and the trailing buttons). The veil of the sidebar is the same on the left and on the right (sidebar.css `.veil-text`):
//    the right-hand bar mirrors only its buttons, which the two icon columns cover.
//  - when: one frame a second over the whole loop (0 to 5 s).
//  - what: the mean relative luminance (WCAG) of the 10 % brightest pixels of the cell, before the veil; the veil and the text are laid by the test.
// A cell keeps the brightest of all the framings and frames, with the framing and the second that gave it.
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
const SECONDS = [0, 1, 2, 3, 4, 5]
// [aspect of the box (width / height), position (percent) on the axis of the video that has room]; the default first.
const FRAMINGS = [[0.45, 50], [0.3, 50], [0.6, 50], [0.45, 25], [0.45, 75]]
const TOP_SHARE = 0.1

const ROWS = 10
const rowName = (row) => (row === 0 ? 'name' : row === 1 ? 'today' : row === 9 ? 'bottom' : 'tabs')
// [name, kind, left, right] in shares of the width of the box.
/** @type {[string, string, number, number][]} */
const COLUMNS = [
  ['text-a', 'text', 0.04, 0.24],
  ['text-b', 'text', 0.24, 0.44],
  ['text-c', 'text', 0.44, 0.62],
  ['icon-lead', 'icon', 0.04, 0.14],
  ['icon-trail', 'icon', 0.86, 0.96]
]

const linear = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const LUT = Float64Array.from({ length: 256 }, (_, i) => linear(i))

function frame(file, second) {
  return execFileSync('ffmpeg', ['-v', 'error', '-ss', String(second), '-i', file, '-frames:v', '1', '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 })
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

function topMean(pixels, x0, y0, x1, y1) {
  const lumas = []
  for (let y = Math.floor(y0); y < Math.ceil(y1) && y < H; y++) {
    for (let x = Math.floor(x0); x < Math.ceil(x1) && x < W; x++) {
      const at = (y * W + x) * 3
      lumas.push(0.2126 * LUT[pixels[at]] + 0.7152 * LUT[pixels[at + 1]] + 0.0722 * LUT[pixels[at + 2]])
    }
  }
  lumas.sort((a, b) => b - a)
  const count = Math.max(1, Math.ceil(lumas.length * TOP_SHARE))
  return lumas.slice(0, count).reduce((sum, v) => sum + v, 0) / count
}

function measure(id) {
  const file = join(BACKGROUNDS, `lucium-${id}.mp4`)
  const frames = SECONDS.map((second) => frame(file, second))
  const cells = {}
  for (const [aspect, position] of FRAMINGS) {
    {
      const [bx, by, bw, bh] = shown(aspect, position)
      frames.forEach((pixels, index) => {
        for (let row = 0; row < ROWS; row++) {
          for (const [column, , left, right] of COLUMNS) {
            const luma = topMean(pixels, bx + bw * left, by + (bh * row) / ROWS, bx + bw * right, by + (bh * (row + 1)) / ROWS)
            const key = `${rowName(row)}.${row}.${column}`
            if (!cells[key] || luma > cells[key].luma) cells[key] = { luma: +luma.toFixed(4), aspect, position, second: SECONDS[index] }
          }
        }
      })
    }
  }
  return { sha256: createHash('sha256').update(readFileSync(file)).digest('hex'), cells }
}

const ids = readdirSync(BACKGROUNDS).filter((n) => n.endsWith('.mp4')).map((n) => n.slice('lucium-'.length, -4)).sort()
const wanted = process.argv.slice(2)
const previous = existsSync(RESULTS) ? JSON.parse(readFileSync(RESULTS, 'utf8')) : { videos: {} }
const videos = wanted.length ? previous.videos : {}
for (const id of wanted.length ? wanted : ids) {
  if (!ids.includes(id)) throw new Error(`no video ${id}`)
  videos[id] = measure(id)
  console.log(`${id}: ${Object.keys(videos[id].cells).length} cells`)
}
const sorted = Object.fromEntries(Object.entries(videos).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync(RESULTS, JSON.stringify({ columns: COLUMNS, rows: ROWS, topShare: TOP_SHARE, seconds: SECONDS, framings: FRAMINGS, videos: sorted }, null, 1) + '\n')
