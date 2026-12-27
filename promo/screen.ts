// A character screen: everything in the film and on the card is put on it, and it knows only one kind of thing, a character in a cell.
// Nothing fades, blurs or sits between two cells. Figures are drawn by the library itself.
import { add, build, GROUNDS, Motion, parse, rasterText, Stage, write, type Cloud, type Recipe } from '../src/engine.ts'
import figures from '../src/figures.ts'
import type { Figure } from '../src/types.ts'
import lighthouse from '../site/src/examples/lighthouse.json' with { type: 'json' }

for (const [name, figure] of Object.entries({ ...figures, lighthouse })) add(name, figure as Figure)

export type Ground = { ground: string; ink: string }
export { GROUNDS }
export const LIGHTHOUSE = lighthouse as Figure

/** The colour between two, k from 0 to 1. */
export const mix = (a: string, b: string, k: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')
/** The quieter ink and the lines, mixed as the site mixes them. */
export const soft = (g: Ground) => mix(g.ink, g.ground, .32), line = (g: Ground) => mix(g.ground, g.ink, .45)

const clouds = new Map<string, Cloud>(), stages = new Map<string, Stage>()
export function cloudOf(what: string): Cloud {
  let c = clouds.get(what)
  if (!c) { const p = parse(what), r = p?.k === 'text' ? rasterText(p.text) : p; if (!r || r.k === 'bad') throw new Error(`no figure for ${what}`); clouds.set(what, c = build(r as Recipe)) }
  return c
}

export interface Box { x: number; y: number; w: number; h: number }
interface Turn { /** Where it starts to turn from. */ from?: number; speed?: number; bounce?: number; zoom?: number; chars?: string; pitch?: number; yaw?: number }

/** One frame of a figure after t seconds, worked out from the start, so any frame can be drawn on its own. */
export function shoot(what: string | Cloud, cols: number, rows: number, t: number, g: Ground, { from = -.5, speed = 1, bounce = 0, zoom = 1, chars, pitch, yaw }: Turn = {}) {
  const cloud = typeof what === 'string' ? cloudOf(what) : what, move = new Motion(), key = `${cols} ${rows}`; move.yaw = from
  for (let i = Math.round(t * 60); i-- > 0;) move.step(1 / 60, cloud, speed, bounce)
  let stage = stages.get(key); if (!stage) stages.set(key, stage = new Stage(cols, rows))
  return stage.render(cloud, { ...g, yaw: yaw ?? move.yaw, pitch: pitch ?? move.pitch, t, zoom: zoom * move.zoom, chars, rescue: true })
}
export function figure(x: CanvasRenderingContext2D, what: string | Cloud, b: Box, cell: number, t: number, g: Ground, turn?: Turn) {
  const cols = Math.floor(b.w / cell), rows = Math.floor(b.h / cell / 2), stage = shoot(what, cols, rows, t, g, turn)
  x.save(); x.translate(b.x, b.y); write(x, stage, cols * cell, rows * cell * 2); x.restore()
}

/** Text in the terminal's typeface, one character in each cell. A character of VT323 is .4 of its size wide. */
export function text(x: CanvasRenderingContext2D, s: string, left: number, top: number, cell: number, color: string) {
  x.font = `${cell / .4}px VT323`; x.textBaseline = 'middle'; x.fillStyle = color
  for (let i = 0; i < s.length; i++) if (s[i] !== ' ') x.fillText(s[i], left + i * cell, top + cell)
}

/** A frame with its name set into the top line. */
export function frame(x: CanvasRenderingContext2D, b: Box, title: string, cell: number, g: Ground, thick = 3) {
  x.strokeStyle = line(g); x.lineWidth = thick; x.strokeRect(b.x, b.y, b.w, b.h)
  x.fillStyle = g.ground; x.fillRect(b.x + cell, b.y - cell, (title.length + 2) * cell, cell * 2)
  text(x, title, b.x + cell * 2, b.y - cell, cell, soft(g))
}

// The letters of the Unix `banner` command, as in the title of the site.
const LETTERS: Record<string, string> = {
  A: '   #   |  # #  | #   # |#     #|#######|#     #|#     #',
  C: ' ##### |#     #|#      |#      |#      |#     #| ##### ',
  G: ' ##### |#     #|#      |#  ####|#     #|#     #| ##### ',
  I: '###| # | # | # | # | # |###',
  N: '#     #|##    #|# #   #|#  #  #|#   # #|#    ##|#     #',
  P: '###### |#     #|#     #|###### |#      |#      |#      ',
  S: ' ##### |#     #|#      | ##### |      #|#     #| ##### ',
}
export const banner = (word: string) => { const l = [...word].map(c => LETTERS[c].split('|')); return l[0].map((_, r) => l.map(l => l[r]).join(' ')) }
/** Prints it as `banner` did, one row after another. rows: how many are out so far. */
export function print(x: CanvasRenderingContext2D, word: string, left: number, top: number, cell: number, color: string, rows = 7) {
  x.font = `${cell / .4}px VT323`; x.textBaseline = 'middle'; x.fillStyle = color
  banner(word).slice(0, rows).forEach((s, r) => [...s].forEach((c, i) => { if (c !== ' ') x.fillText(c, left + i * cell, top + (r + .5) * cell * 1.6) }))
}
