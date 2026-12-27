// The film, 20 seconds at 120 beats a minute, as one function of time: draw(x, t) paints the screen at t and remembers nothing.
import { build, FIGURES, type Cloud } from '../src/engine.ts'
import type { Figure, Part } from '../src/types.ts'
import figures from '../src/figures.ts'
import { cloudOf, figure, frame, GROUNDS, LIGHTHOUSE, mix, print, shoot, soft, text, type Box, type Ground } from './screen.ts'

export const W = 1920, H = 1080, FPS = 30, BEAT = .5, LENGTH = 20
/** What happens when, in seconds. The sound is made from the same list, so the two cannot drift apart. */
export const WHEN = {
  nearer: [2, 2.1, 2.2, 2.3], dive: 3.6, made: 4, file: 4.1, part: Array.from({ length: LIGHTHOUSE.parts.length }, (_, i) => 4.5 + i * .125), page: 7.5, any: 10, all: 13, back: [13, 13.125, 13.25, 13.375], into: 15.5, end: 16, print: 16.1, offer: 17.1,
} as const
const tag = (name: string) => `<spinning-ascii figure="\`${name}\`"></spinning-ascii>`, names = [...Object.keys(FIGURES), ...Object.keys(figures)]
/** What is typed at the prompt: the line, from when, and how many characters in a frame. What is between two ` marks is in the accent colour. */
export const TYPED = {
  characters: ['it is all `characters`', 2.2, 2], ask: ['/spin-create a `lighthouse`, in my hero section', 4.1, 4], tag: [tag('lighthouse'), 7.5, 4],
  yours: [`${names.length} built in, the next one is \`yours\``, 13.4, 2], add: ['npx skills add `riceball-tw/spinning-ascii`', 17.25, 2],
} as const
const { spruce, coal, cobalt, tomato, rose, paper } = GROUNDS
const LOW = 940, WORLD: Box = { x: 0, y: 0, w: W, h: LOW } // the figures' part of the screen; the prompt has the rest
const NOTE = 32, LEFT = 90 // the prompt: width of a character, and where it begins
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const frames = (s: number) => Math.floor(s * FPS + 1e-6)

type X = CanvasRenderingContext2D
const fill = (x: X, color: string, b: Box = { x: 0, y: 0, w: W, h: H }) => { x.fillStyle = color; x.fillRect(b.x, b.y, b.w, b.h) }

// ───────────────────────────────────────────────────────────── the prompt line, which is always there

const accent = (g: Ground) => g === paper || g === rose ? '#a3301c' : g === tomato ? '#fff59e' : '#ffc46b'
/** The line that is there at t. A line without a beginning is there at once. */
function prompt(x: X, t: number, g: Ground, s: string, since = -1, pace = 1) {
  const plain = s.replaceAll('`', ''), out = since < 0 ? plain.length : clamp(frames(t - since) * pace, 0, plain.length)
  let at = 0, hot = false; const y = LOW + 26
  text(x, '>', LEFT, y, NOTE, soft(g))
  for (const c of s) { if (c === '`') { hot = !hot; continue } if (at < out) text(x, c, LEFT + (at + 2) * NOTE, y, NOTE, hot ? accent(g) : g.ink); at++ }
  if (out < plain.length || (t * 2 | 0) % 2 === 0) fill(x, g.ink, { x: LEFT + (out + 2) * NOTE + 4, y: y + 4, w: NOTE - 4, h: NOTE * 2 - 8 })
}

// ───────────────────────────────────────────────────────────── 1. it is not a picture

const HERO = 10, HERO_TURN = { from: .1 } // the cow from its side
const DIVE = WHEN.dive
// Where the camera goes in: the dense character nearest to the middle of the saucer, at the moment of the dive.
let into: { x: number; y: number; color: string } | null = null
function target() {
  if (into) return into
  const s = shoot('ufo', W / HERO, LOW / HERO / 2, DIVE, spruce, HERO_TURN), C = 101, R = 21; let best = 1e9, q = 0
  for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) { const i = r * s.cols + c, d = (c - C) ** 2 + (r - R) ** 2 * 4; if ('@&#8%'.includes(String.fromCharCode(s.code[i])) && s.rgb[i * 3] > 200 && d < best) { best = d; q = i } }
  return into = { x: (q % s.cols + .5) * HERO, y: ((q / s.cols | 0) + .5) * HERO * 2, color: '#' + [0, 1, 2].map(k => s.rgb[q * 3 + k].toString(16).padStart(2, '0')).join('') }
}
/** How near the camera is at t, from a list of [from when, how near]. It jumps, as a character screen has to. */
const near = (t: number, steps: [number, number][]) => steps.reduce((z, [from, to]) => t >= from - 1e-6 ? to : z, 1)
function hook(x: X, t: number) {
  const g = spruce, to = target(), z = near(t, [...WHEN.nearer.map((at, i): [number, number] => [at, [1.5, 2.5, 4, 6][i]]), [DIVE, 9], [DIVE + .067, 16], [DIVE + .133, 30], [DIVE + .2, 70], [DIVE + .267, 160]])
  fill(x, g.ground); x.save(); x.beginPath(); x.rect(0, 0, W, t < DIVE ? LOW : H); x.clip()
  // the middle of the view goes to the target as it gets nearer
  const k = clamp((z - 1) / 5), mx = W / 2 + (to.x - W / 2) * k, my = LOW / 2 + (to.y - LOW / 2) * k
  x.translate(W / 2, LOW / 2); x.scale(z, z); x.translate(-mx, -my)
  figure(x, 'ufo', WORLD, HERO, Math.min(t, DIVE), g, HERO_TURN); x.restore()
  if (t >= DIVE + .3) return fill(x, to.color)
  if (t < DIVE) { if (t < 2) prompt(x, t, g, 'this is not a picture'); else prompt(x, t, g, ...TYPED.characters) }
}

// ───────────────────────────────────────────────────────────── 2. one prompt

const PARTS = LIGHTHOUSE.parts as Part[], BUILD = WHEN.part[0], EACH = WHEN.part[1] - BUILD
// Which part each point of the lighthouse came from: the same figure in false colours, one for each part, has the same points.
let of: Uint8Array | null = null
const partOf = () => of ??= Uint8Array.from({ length: cloudOf('lighthouse').n }, ((c: Cloud) => (_: unknown, i: number) => c.rgb[i * 3 + 2])(build({ ...LIGHTHOUSE, parts: PARTS.map((p, i) => ({ ...p, color: '#0000' + (i + 1).toString(16).padStart(2, '0') })) } as Figure)))
/** The lighthouse with its first parts only; the last of them is `up` above its place. */
function some(count: number, up: number): Cloud {
  const c = cloudOf('lighthouse'), from = partOf(), keep: number[] = []; for (let i = 0; i < c.n; i++) if (from[i] <= count) keep.push(i)
  const pick3 = <T extends Float32Array | Uint8Array>(a: T, make: (n: number) => T) => { const out = make(keep.length * 3); keep.forEach((i, j) => { out[j * 3] = a[i * 3]; out[j * 3 + 1] = a[i * 3 + 1]; out[j * 3 + 2] = a[i * 3 + 2] }); return out }
  const pick = (a: Float32Array) => Float32Array.from(keep, i => a[i]), pos = pick3(c.pos, n => new Float32Array(n))
  if (up) keep.forEach((i, j) => { if (from[i] === count) pos[j * 3 + 1] += up })
  return { ...c, n: keep.length, pos, nrm: pick3(c.nrm, n => new Float32Array(n)), rgb: pick3(c.rgb, n => new Uint8Array(n)), glow: pick(c.glow), phase: pick(c.phase), rnd: pick(c.rnd), inked: [] }
}
const lines = PARTS.map(p => JSON.stringify(p).replace(/([{,:])(?=\S)/g, '$1 ').replace(/([^ ])}/g, '$1 }').replace(/, (?=-?[\d.]+[,\]])/g, ', ') + ',')
const STAND: Box = { x: 1340, y: 10, w: 540, h: 920 }, STAND_CELL = 9, FILE: Box = { x: 60, y: 60, w: 1262, h: 840 }
const lamp = (t: number) => ({ from: -.7, t: t - BUILD })
function made(x: X, t: number) {
  const g = coal, count = clamp(Math.floor((t - BUILD) / EACH + 1e-6) + 1, 0, PARTS.length), since = frames(t - BUILD - (count - 1) * EACH)
  fill(x, g.ground)
  if (t >= WHEN.file) {
    const c = 14, step = 53; frame(x, FILE, 'lighthouse.json', c, g)
    x.save(); x.beginPath(); x.rect(FILE.x, FILE.y - 20, FILE.w - c, FILE.h + 20); x.clip()
    lines.slice(0, count).forEach((s, i) => { const y = FILE.y + 28 + i * step, on = i === count - 1 && t < WHEN.page - 1, color = (PARTS[i] as { color: string }).color, at = s.indexOf(color)
      text(x, s, FILE.x + c * 2, y, c, on ? g.ink : soft(g)); fill(x, g.ground, { x: FILE.x + c * (2 + at), y, w: c * 7, h: c * 2 }); text(x, color, FILE.x + c * (2 + at), y, c, mix(color, g.ink, parseInt(color.slice(3, 5), 16) < 100 && parseInt(color.slice(1, 3), 16) < 120 ? .45 : 0)) })
    x.restore()
  }
  if (count) figure(x, count < PARTS.length || since < 3 ? some(count, [.5, .22, .06][since] ?? 0) : 'lighthouse', STAND, STAND_CELL, lamp(t).t, g, lamp(t))
  prompt(x, t, g, ...TYPED.ask)
  // the character the camera went into, wiped off from the top
  const wipe = frames(t - WHEN.made); if (wipe < 6) fill(x, target().color, { x: 0, y: wipe * 180, w: W, h: H })
}

// ───────────────────────────────────────────────────────────── 3. it stands in the page

function page(x: X, t: number) {
  const g = paper; fill(x, g.ground); frame(x, { x: 60, y: 60, w: 1800, h: 840 }, 'your page', 14, g)
  text(x, 'Rooms   Boats   Find us', 130, 130, 14, soft(g))
  text(x, 'Sleep in a', 130, 290, 48, g.ink); text(x, 'lighthouse', 130, 390, 48, g.ink)
  text(x, 'Three rooms, one lamp, no neighbours.', 130, 540, 16, soft(g))
  x.strokeStyle = g.ink; x.lineWidth = 4; x.strokeRect(132, 630, 18 * 16, 72); text(x, 'Book a night', 132 + 3 * 16, 650, 16, g.ink)
  figure(x, 'lighthouse', STAND, STAND_CELL, lamp(t).t, g, lamp(t))
  prompt(x, t, g, ...TYPED.tag)
}

// ───────────────────────────────────────────────────────────── 4. or anything else

export const ANY: [string, Ground][] = [['cat', cobalt], ['ramen', coal], ['hello', tomato], ['volcano', rose], ['computer', cobalt], ['disco ball', spruce]]
function anything(x: X, t: number) {
  const i = clamp(Math.floor((t - WHEN.any) / BEAT + 1e-6), 0, ANY.length - 1), [name, g] = ANY[i], own = t - WHEN.any - i * BEAT
  fill(x, g.ground); figure(x, name, WORLD, HERO, own + .3, g, { from: -.6, speed: 1.6 }); prompt(x, t, g, tag(name))
}

// ───────────────────────────────────────────────────────────── 5. all of them, and a free place

const ACROSS = 10, DOWN = 7, TILE = { w: W / ACROSS, h: LOW / DOWN }, FREE = 36, BALL = 34
// Shuffled, always the same way, with the disco ball in the middle and the free place beside it.
const wall: (string | null)[] = (() => { const rest = names.filter(n => n !== 'disco ball').map((n, i) => [n, (i * 7 + 3) * 23 % 71] as const).sort((a, b) => a[1] - b[1]).map(e => e[0]); return Array.from({ length: ACROSS * DOWN }, (_, i) => i === FREE ? null : i === BALL ? 'disco ball' : rest.shift()!) })()
const middle = (i: number) => ({ x: (i % ACROSS + .5) * TILE.w, y: ((i / ACROSS | 0) + .5) * TILE.h })
const OUT = WHEN.into
function all(x: X, t: number) {
  const g = spruce, z = t < OUT ? near(t, WHEN.back.map((at, i) => [at, [7, 4, 2, 1][i]])) : near(t, [[OUT, 2], [OUT + .1, 4], [OUT + .2, 8], [OUT + .3, 20], [OUT + .4, 60]]), on = middle(t < OUT ? BALL : FREE)
  fill(x, g.ground); x.save(); x.beginPath(); x.rect(0, 0, W, t < OUT ? LOW : H); x.clip()
  if (z > 1) { x.translate(W / 2, LOW / 2); x.scale(z, z); x.translate(-on.x, -on.y) }
  wall.forEach((name, i) => { const m = middle(i), b = { x: m.x - TILE.w / 2, y: m.y - TILE.h / 2, ...TILE }
    if (name) { if (Math.abs(m.x - (z > 1 ? on.x : m.x)) * z < W && Math.abs(m.y - (z > 1 ? on.y : m.y)) * z < H) figure(x, name, b, 3, t - WHEN.all + i * 7 % 10 * .1, g, { from: -.7 - i % 5 * .1 }) }
    else { text(x, '>', m.x - 30, m.y - 20, 20, soft(g)); if (t >= OUT || (t * 4 | 0) % 2 === 0) fill(x, accent(g), { x: m.x - 2, y: m.y - 17, w: 18, h: 34 }) } })
  x.restore()
  if (t >= OUT + .43) return fill(x, accent(g))
  if (t < OUT) prompt(x, t, g, ...TYPED.yours)
}

// ───────────────────────────────────────────────────────────── 6. the name, and what to type

function end(x: X, t: number) {
  const g = spruce, rows = clamp(frames(t - WHEN.print) / 2 | 0, 0, 14)
  fill(x, g.ground)
  figure(x, 'ufo', { x: 960, y: 250, w: 960, h: 690 }, HERO, t - WHEN.end, g, HERO_TURN)
  const c = 22, second = 90 + c * 1.6 * 8.6
  print(x, 'SPINNING', LEFT, 90, c, g.ink, Math.min(7, rows)); print(x, 'ASCII', LEFT, second, c, g.ink, Math.max(0, rows - 7))
  if (t >= WHEN.offer) { text(x, 'spinning 3D objects', LEFT, 740, 20, soft(g)); text(x, 'for any web page', LEFT, 786, 20, soft(g)) }
  if (t >= WHEN.offer) prompt(x, t, g, ...TYPED.add)
  const wipe = frames(t - WHEN.end); if (wipe < 6) fill(x, accent(g), { x: 0, y: wipe * 180, w: W, h: H })
}

const SHOTS: [number, (x: X, t: number) => void][] = [[0, hook], [WHEN.made, made], [WHEN.page, page], [WHEN.any, anything], [WHEN.all, all], [WHEN.end, end]]
export function draw(x: X, t: number) {
  t = Math.round(clamp(t, 0, LENGTH) * FPS) / FPS
  SHOTS.findLast(s => t >= s[0] - 1e-6)![1](x, t)
}
