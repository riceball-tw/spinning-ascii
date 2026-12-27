// spinning-ascii engine. What it uses is built in, so there is nothing to install; runs in a browser and in Node.
//
//   input ──parse──▶ recipe ──build──▶ cloud ──Stage.render──▶ characters
//
// A recipe is small JSON (what to draw). A cloud is a few thousand surface points with
// normals and colours. Everything that spins is a cloud, so a new kind of input only has
// to know how to become one.

import { escapeUTF8 } from 'entities/escape'
import type { Control, Figure, FigureData, Input, Mask, Options, Part, Repeat, Shape } from './types.ts'

type V = number[]
type Path = (t: number) => V
type Paint = V | ((u: number, v: number, p: V) => V)
// box() paints by place on the face, from -.5 to .5 across the width, height and [depth].
interface Finish { from?: (u: number, v: number) => V; glow?: number; phase?: number; rough?: number; uneven?: boolean }
// A turn and a shift; with the rest, how a part's points land in the scene.
interface Place { o: V; t: V }
interface Pose extends Place { k: number; stretch?: V; rough?: number; stripe?: { color: V; every: number; axis: number } }
interface Tag { x: number; y: number; z: number; text: string; color?: V | null; soft?: boolean }
interface Sprite { x: number; y: number; z: number; v: number; w: number; ch: string }
// One character of a stream. at: its place at a time, and how bright it is there.
interface Spark { ch: string; color: V | null; at(t: number): V }

export interface Look { ground: string; ink: string; tone?: string | null; clear?: boolean; own?: boolean }
export interface Cloud {
  n: number; pos: Float32Array; nrm: Float32Array; rgb: Uint8Array; glow: Float32Array; phase: Float32Array; rnd: Float32Array
  rx: number; ry: number; /** The widest circle at each of some heights, [radius, y]. */ rim: [number, number][]; s: number; tilt: number; face: number; ground: string | null; labels: Tag[]; sprites: Sprite[]; sparks: Spark[]; /** How far up its middle was before it was centred. */ mid: number; inked: number[]
  tumble?: number; beat?: number; photo?: boolean; rescue?: boolean
  inkedAs?: string; top?: number; from?: Recipe; grain?: number
}
export type Recipe = { k: 'figure'; name: string } | { k: 'bars'; items: [string, number][] } | ({ k: 'scene' } & (Figure | FigureData)) | Mask
export type Parsed = Recipe | { k: 'text'; text: string } | { k: 'bad'; why: string }
// What the studio and the terminal may say on top of the public options.
export interface Settings extends Options { ground?: string; color?: string; mono?: boolean; inset?: { top?: number; bottom?: number; left?: number; right?: number } }
export interface Running extends Control { look(): Look; readonly cloud: Cloud; yaw: number; set(figure: Input | Recipe): Running; update(options: Settings): Running }
interface View extends Look {
  yaw?: number; pitch?: number | null; t?: number; mono?: boolean; chars?: string; left?: number; right?: number; top?: number; bottom?: number
  px?: number; py?: number; pull?: number; from?: Cloud | null; k?: number; rescue?: boolean; zoom?: number
}

const TAU = Math.PI * 2
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const hex = (h: string): V => h.length === 4 ? [1, 2, 3].map(i => parseInt(h[i] + h[i], 16)) : [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const luma = (r: number, g: number, b: number) => (r * .299 + g * .587 + b * .114) / 255
const lightOf = (c: ArrayLike<number>) => luma(c[0], c[1], c[2])
const rng = (seed: number) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }

const GROUNDS: Record<string, { ground: string; ink: string }> = {
  spruce: { ground: '#0f2b23', ink: '#f4ecd8' },
  coal:   { ground: '#111113', ink: '#f1f1ee' },
  cobalt: { ground: '#1d3bc4', ink: '#f6f2e4' },
  tomato: { ground: '#c9321c', ink: '#fff0dc' },
  rose:   { ground: '#f8d3d8', ink: '#6d1030' },
  paper:  { ground: '#ffffff', ink: '#16161a' },
}

// A line through points as a function of 0…1, evenly paced. Smooth lines are Catmull–Rom.
function along(points: V[], smooth?: boolean, closed?: boolean): Path {
  const n = points.length, at = (i: number) => closed ? points[(i + n) % n] : points[clamp(i, 0, n - 1)], line: V[] = [], legs = closed ? n : n - 1
  for (let i = 0; i < legs; i++) for (let j = 0, m = smooth ? 14 : 1; j < m; j++) { const t = j / m, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    line.push(b.map((v, k) => .5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t * t * t))) }
  line.push(at(legs))
  const sum = [0]; for (let i = 1; i < line.length; i++) sum.push(sum[i - 1] + Math.hypot(...line[i].map((v, k) => v - line[i - 1][k])))
  const all = sum[sum.length - 1] || 1
  return t => { const d = clamp(t, 0, 1) * all; let i = 1; while (i < sum.length - 1 && sum[i] < d) i++; const k = (d - sum[i - 1]) / (sum[i] - sum[i - 1] || 1); return line[i].map((v, m) => mix(line[i - 1][m], v, k)) }
}

// ───────────────────────────────────────────────────────────── cloud builder

const INK = [255, 255, 255], TOO_MANY = new Error('too many points')

// Distance between points, for a figure about 2 across. build() coarsens it for small figures.
const FINE = .0135
let grain = FINE

class Builder {
  d: number[] = []; s = grain; rand: () => number; labels: Tag[] = []; sprites: Sprite[] = []; sparks: Spark[] = []; /** Circles, as [radius, y], that must fit in as well. */ room: [number, number][] = []; inked: number[] = []; pose: Pose | null = null; cap = Infinity
  constructor(seed = 7) { this.rand = rng(seed) }

  // glow 0 is lit by the lamp; above 0 the point is a lamp itself, twinkling from `phase`; below 0 it is a material (see MADE_OF).
  // A colour of INK follows the ink of whatever ground the figure is shown on.
  // `pose`, when set, moves the point from a part's own space to the scene's (see SCENES).
  add(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: V, glow = 0, phase = 0) {
    const m = this.pose
    if (m) {
      const { o, t, stretch: S, rough, stripe } = m
      if (stripe && Math.floor([x, y, z][stripe.axis] / stripe.every + .5) & 1) c = stripe.color
      if (S) { x *= S[0]; y *= S[1]; z *= S[2]; nx /= S[0]; ny /= S[1]; nz /= S[2] }
      if (rough) { nx += (this.rand() - .5) * rough; ny += (this.rand() - .5) * rough; nz += (this.rand() - .5) * rough }
      const l = Math.hypot(nx, ny, nz) || 1, X = x, Y = y, Z = z, a = nx / l, b = ny / l, d = nz / l
      x = (o[0] * X + o[1] * Y + o[2] * Z + t[0]) * m.k; y = (o[3] * X + o[4] * Y + o[5] * Z + t[1]) * m.k; z = (o[6] * X + o[7] * Y + o[8] * Z + t[2]) * m.k
      nx = o[0] * a + o[1] * b + o[2] * d; ny = o[3] * a + o[4] * b + o[5] * d; nz = o[6] * a + o[7] * b + o[8] * d
    }
    if (this.d.length > this.cap) throw TOO_MANY
    if (c === INK) this.inked.push(this.d.length / 11); this.d.push(x, y, z, nx, ny, nz, c[0], c[1], c[2], glow, phase)
  }

  // Any parametric surface f(u, v) → [x, y, z], sampled evenly by arc length.
  // `from` is a point inside the surface, used to turn the normals outward.
  surf(f: (u: number, v: number) => V, color: Paint, { from = () => [0, 0, 0], glow = 0, phase = 0, rough = 0, uneven = false }: Finish = {}) {
    const len = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    // An uneven surface is sampled for its most stretched stretch, so it has no gaps there.
    const walk = (g: Path) => { let L = 0, m = 0, p = g(0); for (let i = 1; i <= 32; i++) { const q = g(i / 32), d = len(p, q); L += d; m = Math.max(m, d); p = q } return uneven ? m * 32 : L }
    const { s, rand } = this
    const nv = Math.max(1, Math.ceil(Math.max(...[0, .12, .25, .37, .5, .75].map(u => walk(t => f(u, t)))) / s))
    for (let j = 0; j < nv; j++) {
      const v = (j + .5) / nv, nu = Math.max(1, Math.ceil(walk(t => f(t, v)) / s))
      for (let i = 0; i < nu; i++) {
        const u = (i + (j & 1 ? .75 : .25)) / nu, e = 2e-3
        const p = f(u, v), a = f(u + e, v), b = f(u, v + e), o = from(u, v)
        const ax = a[0] - p[0], ay = a[1] - p[1], az = a[2] - p[2], bx = b[0] - p[0], by = b[1] - p[1], bz = b[2] - p[2]
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
        const l = Math.hypot(nx, ny, nz) || 1, k = (nx * (p[0] - o[0]) + ny * (p[1] - o[1]) + nz * (p[2] - o[2]) < 0 ? -1 : 1) / l
        nx = nx * k + (rand() - .5) * rough; ny = ny * k + (rand() - .5) * rough; nz = nz * k + (rand() - .5) * rough
        const m = Math.hypot(nx, ny, nz) || 1
        this.add(p[0], p[1], p[2], nx / m, ny / m, nz / m, typeof color === 'function' ? color(u, v, p) : color, glow, phase)
      }
    }
  }
  ball(x: number, y: number, z: number, r: number, color: Paint, o: Finish = {}) {
    this.surf((u, v) => { const a = u * TAU, b = v * Math.PI; return [x + r * Math.sin(b) * Math.cos(a), y + r * Math.cos(b), z + r * Math.sin(b) * Math.sin(a)] }, color, { from: () => [x, y, z], ...o })
  }
  // Tube of radius r along path(t), t in 0…1.
  tube(path: Path, r: number, color: Paint, o: Finish = {}) {
    this.surf((u, v) => {
      const p = path(v), e = path(Math.max(0, v - 1e-3)), q = path(Math.min(1, v + 1e-3)), t = [q[0] - e[0], q[1] - e[1], q[2] - e[2]], l = Math.hypot(...t) || 1
      t[0] /= l; t[1] /= l; t[2] /= l
      const w = Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0]
      let a = [t[1] * w[2] - t[2] * w[1], t[2] * w[0] - t[0] * w[2], t[0] * w[1] - t[1] * w[0]]
      const m = Math.hypot(...a); a = a.map(n => n / m)
      const b = [t[1] * a[2] - t[2] * a[1], t[2] * a[0] - t[0] * a[2], t[0] * a[1] - t[1] * a[0]]
      const c = Math.cos(u * TAU) * r, s = Math.sin(u * TAU) * r
      return [p[0] + a[0] * c + b[0] * s, p[1] + a[1] * c + b[1] * s, p[2] + a[2] * c + b[2] * s]
    }, color, { from: (u, v) => path(v), ...o })
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: Paint, turn = 0) {
    const { s } = this, c = Math.cos(turn), n = Math.sin(turn)
    const face = (A: number, B: number, at: (a: number, b: number) => void) => { const na = Math.max(2, Math.ceil(A / s)), nb = Math.max(2, Math.ceil(B / s))
      for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) at(((i + .5) / na - .5) * A, ((j + .5) / nb - .5) * B) }
    const put = (a: number, b: number, e: number, nx: number, ny: number, nz: number) => this.add(x + a * c + e * n, y + b, z - a * n + e * c, nx * c + nz * n, ny, -nx * n + nz * c, typeof color === 'function' ? color(a / w, b / h, [e / d]) : color)
    for (const k of [-1, 1]) {
      face(w, h, (a, b) => put(a, b, k * d / 2, 0, 0, k))
      face(d, h, (e, b) => put(k * w / 2, b, e, k, 0, 0))
      face(w, d, (a, e) => put(a, k * h / 2, e, 0, k, 0))
    }
  }

  // The four below are centred on the origin; a scene part's pose puts them in place.
  brick([w, h, d]: V, round: number | undefined, color: V, glow?: number, phase?: number) {
    const { s } = this, H = [w / 2, h / 2, d / 2], q = Math.min(round ?? Math.min(w, h, d) * .1, ...H)
    for (let k = 0; k < 3; k++) { const a = (k + 1) % 3, b = (k + 2) % 3, na = Math.max(2, Math.ceil(H[a] * 2 / s)), nb = Math.max(2, Math.ceil(H[b] * 2 / s))
      for (const side of [-1, 1]) for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
        const p: V = []; p[k] = side * H[k]; p[a] = ((i + .5) / na * 2 - 1) * H[a]; p[b] = ((j + .5) / nb * 2 - 1) * H[b]
        const c = p.map((v, m) => clamp(v, q - H[m], H[m] - q)), n = p.map((v, m) => v - c[m]), l = Math.hypot(...n)
        if (l < 1e-9) { n[k] = side; this.add(p[0], p[1], p[2], n[0], n[1], n[2], color, glow, phase); continue }
        this.add(c[0] + n[0] / l * q, c[1] + n[1] / l * q, c[2] + n[2] / l * q, n[0] / l, n[1] / l, n[2] / l, color, glow, phase)
      } }
  }
  // Profile of [radius, y] points spun round the y axis. It may run either way; the solid is
  // on the side of the axis, or between the walls when the profile doubles back.
  lathe(profile: V[], smooth: boolean | undefined, color: Paint, o: Finish = {}) {
    const f = along(profile, smooth), a = profile[0], z = profile[profile.length - 1], ring = [...profile, [0, z[1]], [0, a[1]]]
    const turn = ring.reduce((A, p, i) => { const q = ring[(i + 1) % ring.length]; return A + p[0] * q[1] - q[0] * p[1] }, 0) > 0 ? 1 : -1
    this.surf((u, v) => { const [r, y] = f(v); return [r * Math.cos(u * TAU), y, r * Math.sin(u * TAU)] }, color, { ...o, from: (u, v) => {
      const p = f(v), e = f(Math.max(0, v - 1e-3)), q = f(Math.min(1, v + 1e-3)), nr = (q[1] - e[1]) * turn, ny = (e[0] - q[0]) * turn, r = p[0] - nr
      return [r * Math.cos(u * TAU), p[1] - ny, r * Math.sin(u * TAU)] } })
  }
  // Outline of [x, y] points given depth along z.
  plate(points: V[], depth: number, smooth: boolean | undefined, color: V, o: Finish = {}) {
    const { s } = this, f = along(points, smooth, true), n = 160, out = Array.from({ length: n }, (_, i) => f(i / n)), z = depth / 2
    const turn = out.reduce((A, p, i) => { const q = out[(i + 1) % n]; return A + p[0] * q[1] - q[0] * p[1] }, 0) > 0 ? 1 : -1
    this.surf((u, v) => [...f(u), (v - .5) * depth], color, { ...o, from: u => { const p = f(u), e = f((u + .999) % 1), q = f((u + .001) % 1); return [p[0] - (q[1] - e[1]) * turn, p[1] - (e[0] - q[0]) * turn, 0] } })
    const lo = [0, 1].map(k => Math.min(...out.map(p => p[k]))), hi = [0, 1].map(k => Math.max(...out.map(p => p[k])))
    for (let y = lo[1] + s / 2; y < hi[1]; y += s) for (let x = lo[0] + s / 2; x < hi[0]; x += s) {
      let inside = false; for (let i = 0, j = n - 1; i < n; j = i++) { const a = out[i], b = out[j]; if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside }
      if (inside) for (const k of [-1, 1]) this.add(x, y, k * z, 0, 0, k, color, o.glow, o.phase) }
  }

  cloud(o: Partial<Cloud> = {}): Cloud {
    const { d } = this, n = d.length / 11
    let lo = 1e9, hi = -1e9, rx = 0
    for (let i = 0; i < d.length; i += 11) { lo = Math.min(lo, d[i + 1]); hi = Math.max(hi, d[i + 1]); rx = Math.max(rx, Math.hypot(d[i], d[i + 2])) }
    for (const [r, y] of this.room) { lo = Math.min(lo, y); hi = Math.max(hi, y); rx = Math.max(rx, r) }
    const cy = (lo + hi) / 2, rim = Array.from({ length: 25 }, (): [number, number] => [-1, 0])
    for (let i = 0; i < d.length; i += 11) { const y = d[i + 1], far = Math.hypot(d[i], d[i + 2]), band = rim[Math.round((y - lo) / (hi - lo || 1) * 24)]; band[0] = Math.max(band[0], far); if (Math.abs(y - cy) > Math.abs(band[1])) band[1] = y - cy }
    const c: Cloud = { n, pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), rgb: new Uint8Array(n * 3), glow: new Float32Array(n), phase: new Float32Array(n), rnd: new Float32Array(n),
      rx, ry: (hi - lo) / 2, rim: [...rim.filter(b => b[0] >= 0), ...this.room.map(([r, y]): [number, number] => [r, y - cy])], s: this.s, tilt: .16, face: 0, ground: null,
      labels: this.labels.map(l => ({ ...l, y: l.y - cy })), sprites: this.sprites, sparks: this.sparks, mid: cy, inked: this.inked, ...o }
    for (let i = 0; i < n; i++) {
      const k = i * 11, j = i * 3
      c.pos[j] = d[k]; c.pos[j + 1] = d[k + 1] - cy; c.pos[j + 2] = d[k + 2]
      for (let m = 0; m < 3; m++) { c.nrm[j + m] = d[k + 3 + m]; c.rgb[j + m] = d[k + 6 + m] }
      c.glow[i] = d[k + 9]; c.phase[i] = d[k + 10]; c.rnd[i] = this.rand()
    }
    return c
  }
}

// ───────────────────────────────────────────────────────────── figures

const FIGURES: Record<string, () => Cloud> = {
  tree() {
    const b = new Builder(12), R = b.rand
    const greens = ['#37a862', '#4bbd74', '#74d694', '#2c9152'].map(hex), snow = hex('#f6fbf7'), shade = (c: V, k: number) => c.map(v => v * k)
    const tiers = 5, top = 1.12, bottom = -.78
    const edge = (k: number) => ({ y: mix(top - .34, bottom, k / (tiers - 1)), r: mix(.32, .95, k / (tiers - 1)) })
    for (let k = 0; k < tiers; k++) {
      const { y, r } = edge(k), y0 = k ? edge(k - 1).y + .12 : top, r0 = k ? edge(k - 1).r * .42 : .01, boughs = 7 + k * 2
      const rim = (u: number) => .9 + .2 * Math.pow(Math.abs(Math.sin(u * Math.PI * boughs + k)), .7)
      const skirt = (u: number, v: number) => { const m = mix(r0, r * rim(u), v), a = u * TAU
        return [m * Math.cos(a), mix(y0, y, Math.pow(v, .82)) - .3 * (rim(u) - .9) * v * v, m * Math.sin(a)] }
      b.surf(skirt, (u, v) => v > .9 && rim(u) > .95 ? snow : shade(greens[R() * 4 | 0], k ? clamp(v * 1.7 - .1, .16, 1) : 1), { from: (u, v) => [0, mix(y0, y, v) - .4, 0], rough: .3 })
      b.surf((u, v) => { const p = skirt(u, 1), m = 1 - v * .6; return [p[0] * m, p[1] + v * .06, p[2] * m] }, shade(greens[3], .45), { from: () => [0, y + 1, 0] })
    }
    const lights = ['#ffd257', '#ff5a4d', '#7fd3ff', '#ff9ad5', '#fff3c4'].map(hex)
    const hull = (y: number) => { let m = .03; for (let k = 0; k < tiers; k++) { const e = edge(k), y0 = k ? edge(k - 1).y + .12 : top; if (y < y0 && y > e.y) m = Math.max(m, mix(k ? edge(k - 1).r * .42 : .01, e.r, Math.pow((y0 - y) / (y0 - e.y), 1 / .82))) } return m + .015 }
    for (let i = 0, a = 0, y = top - .22; y > bottom + .02; i++) {
      const r = hull(y); a += .16 / r; y -= .16 / r * .05
      b.ball(r * Math.cos(a), y, r * Math.sin(a), .03, lights[i % 5], { glow: 1, phase: R() * TAU })
    }
    const baubles = ['#e2382f', '#f0b429', '#e2382f', '#d9e6ff'].map(hex)
    for (let k = 1; k < tiers; k++) for (let i = 0; i < 3 + k; i++) { const { y, r } = edge(k), a = (i + k * .37) / (3 + k) * TAU
      b.ball(r * Math.cos(a), y - .05, r * Math.sin(a), .052, baubles[(i + k) % 4]) }
    const gold = hex('#ffd75e'), pt = (i: number) => { const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? .075 : .19; return [Math.cos(a) * r, Math.sin(a) * r] }
    for (const side of [-1, 1]) for (let i = 0; i < 10; i++) { const p = pt(i), q = pt(i + 1)
      b.surf((u, v) => [mix(p[0], q[0], u) * v, top + .13 + mix(p[1], q[1], u) * v, side * .055 * (1 - v)], gold, { from: () => [0, top + .13, 0], glow: 1.25, phase: 1 }) }
    b.surf((u, v) => [.1 * Math.cos(u * TAU), mix(bottom + .1, -1.08, v), .1 * Math.sin(u * TAU)], hex('#8a5a3a'), { from: (u, v) => [0, mix(bottom, -1.08, v), 0] })
    b.surf((u, v) => { const a = u * TAU, r = v * 1.3; return [r * Math.cos(a), -1.06 - .07 * v * v + .012 * Math.sin(a * 5 + r * 9), r * Math.sin(a)] }, hex('#9fc0c0'), { from: () => [0, -9, 0], rough: .25 })
    const gift = (x: number, z: number, w: number, h: number, turn: number, paper: V, ribbon: V) => b.box(x, -1.07 + h / 2, z, w, h, w, (p, q, [e]) => (Math.abs(p) < .11 || Math.abs(e) < .11) ? ribbon : paper, turn)
    gift(.5, .52, .27, .22, .4, hex('#d8342b'), hex('#ffe9a8')); gift(-.55, .5, .32, .17, -.3, hex('#3f7fe0'), hex('#ffffff'))
    gift(.1, -.72, .28, .26, .9, hex('#f0b429'), hex('#d8342b')); gift(-.62, -.42, .2, .2, .2, hex('#e9e4f5'), hex('#d8342b'))
    for (let i = 0; i < 190; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 3.4
      b.sprites.push({ x: r * Math.cos(a), y: R() * 3.2, z: r * Math.sin(a), v: .1 + R() * .16, w: R() * TAU, ch: '*+..\'.'[R() * 6 | 0] }) }
    return b.cloud({ ground: 'spruce', tilt: .2 })
  },

  donut() {
    const b = new Builder(3), R = b.rand, dough = hex('#d9964f'), pale = hex('#f0c98a'), ice = hex('#e8488a')
    const at = (a: number, p: number, r: number) => [(0.68 + r * Math.cos(p)) * Math.cos(a), r * Math.sin(p), (0.68 + r * Math.cos(p)) * Math.sin(a)]
    const mid = (u: number) => [.68 * Math.cos(u * TAU), 0, .68 * Math.sin(u * TAU)]
    const drip = (a: number) => .1 + .2 * Math.sin(a * 5) + .13 * Math.sin(a * 11 + 1)
    b.surf((u, v) => at(u * TAU, v * TAU, .34), (u, v) => { const s = Math.abs(Math.sin(v * TAU)); return s < .16 ? pale : dough }, { from: mid })
    b.surf((u, v) => { const a = u * TAU, lo = -drip(a), hi = Math.PI + drip(a + 2); return at(a, mix(lo, hi, v), .34 + .035 * Math.min(1, Math.min(v, 1 - v) * 12)) }, ice, { from: mid })
    const bits = ['#fff4cf', '#5ec8f2', '#ffd23f', '#ffffff', '#7be495'].map(hex)
    for (let i = 0; i < 90; i++) {
      const a = R() * TAU, p = .35 + R() * 2.4, t = R() * TAU, o = at(a, p, .385)
      const e = [-Math.sin(a), 0, Math.cos(a)], f = [-Math.sin(p) * Math.cos(a), Math.cos(p), -Math.sin(p) * Math.sin(a)]
      b.tube(v => [0, 1, 2].map(m => o[m] + (v - .5) * .1 * (Math.cos(t) * e[m] + Math.sin(t) * f[m])), .017, bits[i % 5])
    }
    return b.cloud({ ground: 'rose', tilt: .72, tumble: .3 })
  },

  planet() {
    const b = new Builder(5), R = b.rand
    const bands = ['#f2c98a', '#e8a45c', '#f7dcae', '#d9824a', '#f0b878', '#fbe8c8'].map(hex), T = .42, ct = Math.cos(T), st = Math.sin(T)
    const lean = ([x, y, z]: V) => [x * ct - y * st, x * st + y * ct, z]
    b.surf((u, v) => lean([.62 * Math.sin(v * Math.PI) * Math.cos(u * TAU), .62 * Math.cos(v * Math.PI), .62 * Math.sin(v * Math.PI) * Math.sin(u * TAU)]),
      (u, v) => { const w = v * 13 + .35 * Math.sin(u * TAU * 3 + v * 20) + .2 * Math.sin(u * TAU * 7); const spot = Math.hypot((u - .3) * 2.4, v - .62) < .07; return spot ? hex('#b8492c') : bands[(w | 0) % 6] })
    for (const [r0, r1, c] of [[.8, .94, '#9fb4e8'], [.965, 1.13, '#e9ecff'], [1.17, 1.24, '#8a9bd6']] as [number, number, string][]) for (const side of [-1, 1])
      b.surf((u, v) => { const r = mix(r0, r1, v); return lean([r * Math.cos(u * TAU), .004 * side, r * Math.sin(u * TAU)]) }, hex(c), { from: () => lean([0, -side, 0]) })
    b.ball(1.02, .52, -.5, .085, hex('#dfe3ee'))
    for (let i = 0; i < 130; i++) { const a = R() * TAU, r = 1.5 + R() * 2.2; b.sprites.push({ x: r * Math.cos(a), y: R() * 3.2, z: r * Math.sin(a), v: 0, w: R() * TAU, ch: '..\'+'[R() * 4 | 0] }) }
    return b.cloud({ ground: 'coal', tilt: .26 })
  },

  heart() {
    const N = 190, a = new Uint8Array(N * N)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = (x / N - .5) * 2.5, q = (.5 - y / N) * 2.5 + .12, k = p * p + q * q - 1; a[y * N + x] = k * k * k - p * p * q * q * q < 0 ? 255 : 0 }
    return fromMask({ w: N, h: N, a, puff: 1 }, { ground: 'tomato', tilt: .1, face: .5, beat: 1 })
  },

  helix() {
    const b = new Builder(9), A = hex('#ffd166'), B = hex('#6fe0d0'), pairs = [['#ff7a6b', '#fff1d6'], ['#fff1d6', '#8fb6ff']].map(p => p.map(hex))
    const strand = (o: number) => (t: number) => { const a = t * TAU * 1.9 + o; return [.46 * Math.cos(a), (t - .5) * 2.7, .46 * Math.sin(a)] }
    b.tube(strand(0), .075, A); b.tube(strand(Math.PI * .85), .075, B)
    for (let i = 0; i < 23; i++) { const t = (i + .5) / 23, p = strand(0)(t), q = strand(Math.PI * .85)(t), c = pairs[i * 7 % 3 % 2]
      b.tube(v => [0, 1, 2].map(m => mix(p[m], q[m], v)), .034, (u, v) => c[v < .5 ? 0 : 1]) }
    return b.cloud({ ground: 'cobalt', tilt: .12 })
  },
}

const ALIASES: Record<string, string> = { tree: 'tree', christmas: 'tree', 'christmas tree': 'tree', xmas: 'tree', 'xmas tree': 'tree', donut: 'donut', doughnut: 'donut', planet: 'planet', saturn: 'planet', heart: 'heart', love: 'heart', helix: 'helix', dna: 'helix' }

// ───────────────────────────────────────────────────────────── SCENES: figures written as data
//
// A figure nobody has drawn yet is a list of parts in JSON, so an AI (or a person) can write
// one and paste it in. The format is described in skills/spin-create/format.md.

type Test = (v: any) => boolean
const isNum: Test = Number.isFinite, isVec = (n: number): Test => v => Array.isArray(v) && v.length === n && v.every(isNum), isColor = (v: unknown): v is string => typeof v === 'string' && /^#([\da-f]{3}|[\da-f]{6})$/i.test(v)
const list = (n: number, min: number): Test => v => Array.isArray(v) && v.length >= min && v.every(isVec(n)), above = (f: Test): Test => v => f(v) && [v].flat().every(n => n > 0)
const span = (pts: V[], r = 0): V[] => [0, 1, 2].map(k => [Math.min(...pts.map(p => p[k] ?? 0)) - r, Math.max(...pts.map(p => p[k] ?? 0)) + r]), ends = (h: V) => h.map(v => [-v, v])
// needs: what a shape cannot do without. reach: its size on each axis as [low, high]. draw: its surface.
interface Kind<P> { needs: Record<string, [Test, string]>; reach(p: P): V[]; draw?(b: Builder, p: P, c: V, glow: number, phase: number): void }
const PARTS: { [K in Shape['shape']]: Kind<Extract<Shape, { shape: K }>> } = {
  box: { needs: { size: [above(isVec(3)), '[width, height, depth]'] }, reach: p => ends(p.size.map(v => v / 2)), draw: (b, p, c, g, f) => b.brick(p.size, p.round, c, g, f) },
  ball: { needs: { size: [v => above(isNum)(v) || above(isVec(3))(v), 'a radius, or [rx, ry, rz]'] }, reach: p => ends(typeof p.size === 'number' ? [p.size, p.size, p.size] : p.size),
    draw(b, p, c, glow, phase) { const [x, y, z] = typeof p.size === 'number' ? [p.size, p.size, p.size] : p.size; b.surf((u, v) => [x * Math.sin(v * Math.PI) * Math.cos(u * TAU), y * Math.cos(v * Math.PI), z * Math.sin(v * Math.PI) * Math.sin(u * TAU)], c, { glow, phase, uneven: typeof p.size !== 'number' }) } },
  cylinder: { needs: { size: [above(isVec(2)), '[radius, height]'] }, reach: p => ends([p.size[0], p.size[1] / 2, p.size[0]]),
    draw(b, { size: [r, h] }, c, glow, phase) { const e = Math.min(r, h / 2) * .12; b.lathe([[0, h / 2], [r - e, h / 2], [r, h / 2 - e], [r, e - h / 2], [r - e, -h / 2], [0, -h / 2]], false, c, { glow, phase }) } },
  cone: { needs: { size: [v => isVec(3)(v) && v[0] >= 0 && v[1] >= 0 && v[0] + v[1] > 0 && v[2] > 0, '[bottom radius, top radius, height]'] }, reach: p => ends([Math.max(p.size[0], p.size[1]), p.size[2] / 2, Math.max(p.size[0], p.size[1])]),
    draw(b, { size: [r, q, h] }, c, glow, phase) { b.lathe([...(q ? [[0, h / 2]] : []), [q, h / 2], [r, -h / 2], ...(r ? [[0, -h / 2]] : [])], false, c, { glow, phase }) } },
  ring: { needs: { size: [above(isVec(2)), '[radius, thickness]'] }, reach: ({ size: [r, t] }) => ends([r + t, t, r + t]),
    draw(b, { size: [r, t] }, c, glow, phase) { b.surf((u, v) => { const m = r + t * Math.cos(v * TAU); return [m * Math.cos(u * TAU), t * Math.sin(v * TAU), m * Math.sin(u * TAU)] }, c, { glow, phase, from: u => [r * Math.cos(u * TAU), 0, r * Math.sin(u * TAU)] }) } },
  lathe: { needs: { profile: [v => list(2, 2)(v) && v.every((p: V) => p[0] >= 0), 'at least two [radius, y] points, radius 0 or more'] }, reach: p => { const r = Math.max(...p.profile.map(q => q[0])), y = p.profile.map(q => q[1]); return [[-r, r], [Math.min(...y), Math.max(...y)], [-r, r]] },
    draw: (b, p, c, glow, phase) => b.lathe(p.profile, p.smooth, c, { glow, phase }) },
  tube: { needs: { path: [list(3, 2), 'at least two [x, y, z] points'], size: [above(isNum), 'a radius'] }, reach: p => span(p.path, p.size),
    draw(b, p, c, glow, phase) { const f = along(p.path, p.smooth !== false, p.closed); b.tube(f, p.size, c, { glow, phase })
      if (!p.closed) for (const [x, y, z] of [f(0), f(1)]) b.ball(x, y, z, p.size, c, { glow, phase }) } },
  plate: { needs: { points: [list(2, 3), 'at least three [x, y] points'], size: [above(isNum), 'a depth'] }, reach: p => [...span(p.points).slice(0, 2), [-p.size / 2, p.size / 2]],
    draw: (b, p, c, glow, phase) => b.plate(p.points, p.size, p.smooth, c, { glow, phase }) },
  label: { needs: { text: [v => typeof v === 'string' && v.length > 0, 'some text'] }, reach: () => ends([0, 0, 0]) },
  sparks: { needs: { size: [v => isVec(3)(v) && v[0] >= 0 && v[1] >= 0 && v[2] > 0, '[bottom radius, top radius, height]'] }, reach: p => PARTS.cone.reach({ ...p, shape: 'cone' }) },
}
// How a material is written where a point keeps its glow, which it cannot have as well.
const GLASS = -1, METAL = -2, MADE_OF: Record<string, number> = { glass: GLASS, metal: METAL }
const kindOf = (p: Shape) => PARTS[p.shape] as Kind<Shape>
const AXES = ['x', 'y', 'z']

// What is wrong with a scene, in words its author can act on. Empty when it is fine.
function check(figure: unknown): string[] {
  const scene = figure as any // anything at all may arrive here, so every step is tested
  const bad: string[] = [], say = (w: string, t: string): any => bad.length < 12 && bad.push(`${w}: ${t}`), copies = (p: any): number => [p.repeat || []].flat().reduce((n: number, r: any) => n * (r?.mirror ? 2 : r?.around || r?.count || 1), 1)
  let solid = false
  const look = (parts: any, where: string, many: number): any => { if (!Array.isArray(parts) || !parts.length) return say(where, 'must be a list with at least one part')
    let total = 0
    parts.forEach((p: any, i: number) => { const w = `${where}[${i}]`, n = many * copies(p || {})
      if (!p || typeof p !== 'object') return say(w, 'must be an object')
      if (p.parts) total += look(p.parts, `${w}.parts`, n) || 0
      else { solid ||= p.shape !== 'sparks'; total += p.shape === 'sparks' ? n * (p.count ?? 60) : n; const kind = Object.hasOwn(PARTS, p.shape) && PARTS[p.shape as Shape['shape']]
        if (!kind) return say(w, `unknown shape "${p.shape}". Use ${Object.keys(PARTS).join(', ')}, or "parts" for a group`)
        for (const [key, [ok, want]] of Object.entries(kind.needs)) if (!ok(p[key])) say(w, `${p.shape} needs "${key}": ${want}`) }
      for (const [key, ok, want] of [['at', isVec(3), '[x, y, z]'], ['turn', isVec(3), '[x, y, z] in degrees'], ['stretch', above(isVec(3)), '[x, y, z], all above 0'], ['glow', isNum, 'a number'], ['material', v => typeof v === 'string' && Object.hasOwn(MADE_OF, v), Object.keys(MADE_OF).map(m => `"${m}"`).join(' or ')], ['rough', isNum, 'a number'], ['round', isNum, 'a number'],
        ['count', v => Number.isInteger(v) && v > 0 && v <= 400, 'a whole number from 1 to 400'], ['speed', isNum, 'a number'], ['chars', v => typeof v === 'string' && v.trim().length > 0, 'the characters to use'],
        ['color', v => v === 'ink' || isColor(v) || Array.isArray(v) && v.length && v.every(c => c === 'ink' || isColor(c)), 'a "#rrggbb" colour, "ink", or a list of them'], ['stripe', v => isColor(v?.color) && v.every > 0, '{ color, every, axis }']] as [string, Test, string][]) if (p[key] !== undefined && !ok(p[key])) say(w, `"${key}" must be ${want}`)
      if (p.material !== undefined && p.glow) say(w, 'a light has no "material": leave out "glow" or "material"')
      for (const r of [p.repeat || []].flat()) if (!(AXES.includes(r?.mirror) || Number.isInteger(r?.around) && r.around > 0 || Number.isInteger(r?.count) && r.count > 0 && (r.step === undefined || isVec(3)(r.step)))) say(w, '"repeat" must be { count, step }, { around } or { mirror: "x" }') })
    return total }
  if (!scene || typeof scene !== 'object') return ['The figure must be a JSON object with "parts".']
  if (look(scene.parts, 'parts', 1) > 4000) say('parts', 'more than 4000 copies in all; repeat fewer')
  if (!solid && !bad.length) say('parts', 'sparks need something solid to come from')
  if (scene.ground !== undefined && !Object.hasOwn(GROUNDS, scene.ground)) say('ground', `must be one of ${Object.keys(GROUNDS).join(', ')}`)
  return bad
}

function buildScene(data: Figure | FigureData): Cloud {
  const bad = check(data); if (bad.length) throw new Error(bad.join('\n'))
  const sc = data as Figure, turn = (axis: number, deg: number): V => { const c = Math.cos(deg * TAU / 360), s = Math.sin(deg * TAU / 360); return axis === 0 ? [1, 0, 0, 0, c, -s, 0, s, c] : axis === 1 ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1] }
  const mul = (a: V, b: V) => a.map((_, i) => [0, 1, 2].reduce((n, k) => n + a[(i / 3 | 0) * 3 + k] * b[k * 3 + i % 3], 0)), go = (o: V, p: V) => [0, 1, 2].map(i => o[i * 3] * p[0] + o[i * 3 + 1] * p[1] + o[i * 3 + 2] * p[2])
  const join = (a: Place, b: Place): Place => ({ o: mul(a.o, b.o), t: go(a.o, b.t).map((v, i) => v + a.t[i]) }), ONE = [1, 0, 0, 0, 1, 0, 0, 0, 1], rest: Place = { o: ONE, t: [0, 0, 0] }
  const poses = (p: Part): Place[] => {
    const [x, y, z] = p.turn || [0, 0, 0]; let out: Place[] = [{ o: mul(turn(2, z), mul(turn(1, y), turn(0, x))), t: p.at || [0, 0, 0] }]
    for (const r of [p.repeat || []].flat() as Repeat[]) {
      if ('mirror' in r) { const o = ONE.map((v, i) => i === AXES.indexOf(r.mirror) * 4 ? -1 : v); out = out.flatMap(q => [q, join({ o, t: [0, 0, 0] }, q)]) }
      else { const n = 'around' in r ? r.around : r.count, axis = Math.max(0, AXES.indexOf(r.axis || 'y')); out = out.flatMap(q => Array.from({ length: n }, (_, i) => join({ o: turn(axis, 'around' in r ? i * 360 / n : i * (r.twist || 0)), t: ('step' in r && r.step || [0, 0, 0]).map(v => v * (i - (n - 1) / 2)) }, q))) }
    }
    return out }
  type Given = { color?: string | string[] }
  const walk = (parts: Part[], pose: Place, visit: (p: Shape & { color?: string }, at: Place, colors: string[]) => void, given: Given = {}) => { for (const p of parts) poses(p).forEach((q, i) => { const at = join(pose, q), color = p.color ?? given.color, own: Given = { color: Array.isArray(color) && p.color ? color[i % color.length] : color }
    'parts' in p ? walk(p.parts, at, visit, own) : visit({ ...p, color: Array.isArray(own.color) ? own.color[i % own.color.length] : own.color } as Shape & { color?: string }, at, [color ?? []].flat()) }) }

  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  walk(sc.parts, rest, (p, { o, t }) => { const e = kindOf(p).reach(p), S = ('stretch' in p && p.stretch) || [1, 1, 1]
    for (let c = 0; c < 8; c++) go(o, [0, 1, 2].map(k => e[k][c >> k & 1] * S[k])).forEach((v, k) => { lo[k] = Math.min(lo[k], v + t[k]); hi[k] = Math.max(hi[k], v + t[k]) }) })
  const mid = lo.map((v, k) => (v + hi[k]) / 2), k = 2 / Math.max(hi[1] - lo[1], hi[0] - lo[0], hi[2] - lo[2], 1e-6)

  for (let s = grain; ; s *= 1.35) {
    const b = new Builder(11); b.cap = 11 * 230000
    try {
      walk(sc.parts, rest, (p, { o, t }, colors) => {
        const T = t.map((v, i) => v - mid[i]), c = !p.color || p.color === 'ink' ? INK : hex(p.color)
        if (p.shape === 'label') { b.labels.push({ x: T[0] * k, y: T[1] * k, z: T[2] * k, text: p.text, color: p.color && p.color !== 'ink' ? c : null }); return }
        if (p.shape === 'sparks') { const [foot, head, h] = p.size, R = b.rand, marks = [...(p.chars ?? "*+:.'")].filter(m => m.trim()), any = <X>(l: X[]) => l[R() * l.length | 0]
          const put = (v: V) => go(o, v).map((n, i) => (n + T[i]) * k)
          for (let i = 0; i < 16; i++) { const r = i % 2 ? head : foot, a = i / 16 * TAU, [x, y, z] = put([r * Math.cos(a), (i % 2 - .5) * h, r * Math.sin(a)]); b.room.push([Math.hypot(x, z), y]) }
          for (let i = p.count ?? 60; i--;) { const a = R() * TAU, far = Math.sqrt(R()), from = R(), pace = (p.speed ?? 1) / 3 * (.7 + R() * .6), tint = colors.length ? any(colors) : 'ink'
            // it winds a little on its way, and fades in and out at the ends
            b.sparks.push({ ch: any(marks), color: tint === 'ink' ? null : hex(tint), at(t) { const y = ((from + pace * t) % 1 + 1) % 1, r = mix(foot, head, y) * far, q = a + y * 2
              return [...put([r * Math.cos(q), (y - .5) * h, r * Math.sin(q)]), Math.min(1, 5 * y, 5 - 5 * y)] } }) }
          return }
        b.pose = { o, t: T, k, stretch: p.stretch, rough: p.rough, stripe: p.stripe && { color: hex(p.stripe.color), every: p.stripe.every, axis: Math.max(0, AXES.indexOf(p.stripe.axis || 'y')) } }
        b.s = s / k / Math.max(...(p.stretch || [1])); kindOf(p).draw!(b, p, c, p.material ? MADE_OF[p.material] : Math.max(0, p.glow || 0), p.blink ? b.rand() * TAU : -1)
      })
    } catch (e) { if (e === TOO_MANY) continue; throw e }
    b.pose = null; b.s = s
    const R = b.rand; if (sc.air === 'snow' || sc.air === 'stars') for (let i = 0; i < 160; i++) { const a = R() * TAU, snow = sc.air === 'snow', r = snow ? Math.sqrt(R()) * 3.4 : 1.5 + R() * 2.2
      b.sprites.push({ x: r * Math.cos(a), y: R() * 3.2, z: r * Math.sin(a), v: snow ? .1 + R() * .16 : 0, w: R() * TAU, ch: (snow ? '*+..\'.' : "..'+.'")[R() * 6 | 0] }) }
    return b.cloud({ ground: sc.ground || 'coal', tilt: clamp(sc.tilt ?? 14, -80, 80) * TAU / 360, face: sc.front ? .7 : 0, rescue: true })
  }
}

// ───────────────────────────────────────────────────────────── numbers → pillars

function bars(items: [string, number][]): Cloud {
  const n = items.length, b = new Builder(4), many = n > 14
  const cols = many ? Math.ceil(Math.sqrt(n * 1.3)) : n, rows = Math.ceil(n / cols)
  const step = Math.min(2 / cols, .42), w = step * .66, X = cols * step, Z = rows * step
  const max = Math.max(...items.map(i => Math.abs(i[1]))) || 1, H = many ? .9 : 1.15
  const top = items.reduce((m, i, k) => i[1] > items[m][1] ? k : m, 0)
  const front = [INK, hex('#ffb52e'), hex('#8fd0ff')], flank = ['#7f95ee', '#c26a12', '#4f86d8'].map(hex)
  b.box(0, -.035, 0, X + .1, .07, Math.max(Z, .4) + .1, hex('#8fa3ec'))
  items.forEach(([label, v], i) => {
    const h = Math.max(.012, Math.abs(v) / max * H), x = ((i % cols) + .5) * step - X / 2, z = ((i / cols | 0) + .5) * step - Z / 2
    b.box(x, v < 0 ? -.07 - h / 2 : h / 2, z, w, h, w, p => { const k = i === top ? 1 : v < 0 ? 2 : 0; return Math.abs(p) > .4999 ? flank[k] : front[k] })
    if (!many || i === top) b.labels.push({ x, y: v < 0 ? .1 : h + .1, z, text: String(v) })
    if (!many && label) b.labels.push({ x, y: v < 0 ? -.2 - h : -.17, z: z + .24, text: label, soft: true })
  })
  return b.cloud({ ground: 'cobalt', tilt: .34, face: many ? 0 : .72 })
}

// ───────────────────────────────────────────────────────────── flat picture → solid

// Distance from every pixel to the nearest pixel where `on` is false (Felzenszwalb & Huttenlocher).
function distance(on: (i: number) => unknown, w: number, h: number) {
  const INF = 1e10, g = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1)
  const pass = (len: number, at: (q: number) => number) => {
    for (let q = 0; q < len; q++) f[q] = g[at(q)]
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF
    for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r) } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF }
    k = 0
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; g[at(q)] = (q - v[k]) ** 2 + f[v[k]] }
  }
  for (let i = 0; i < w * h; i++) g[i] = on(i) ? INF : 0
  for (let x = 0; x < w; x++) pass(h, q => q * w + x)
  for (let y = 0; y < h; y++) pass(w, q => y * w + q)
  return Float32Array.from(g, Math.sqrt)
}

function blur(a: Float32Array, w: number, h: number, times: number) {
  for (; times > 0; times--) { const o = new Float32Array(a.length)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, c = 0
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) { s += a[Y * w + X]; c++ } }
      o[y * w + x] = s / c }
    a = o }
  return a
}

// m = { w, h, a: alpha bytes, rgb?: colour bytes, tint?: hex (ink if neither), side?: hex, puff: 0…1 roundness, relief?: photo mode }
type Pixels = Omit<Mask, 'k' | 'a' | 'rgb'> & { a: Uint8Array; rgb?: Uint8Array }
function fromMask(m: Pixels, o: Partial<Cloud> = {}): Cloud {
  // One empty pixel all round, so shapes that touch the border still get a side wall.
  const w = m.w + 2, h = m.h + 2, src = (x: number, y: number) => (y - 1) * m.w + x - 1, inside = (x: number, y: number) => x > 0 && y > 0 && x <= m.w && y <= m.h && m.a[src(x, y)] > 127
  const on = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) on[y * w + x] = inside(x, y) ? 1 : 0
  const din = distance(i => on[i], w, h), dout = distance(i => !on[i], w, h)
  let deep = 0; const sd = new Float32Array(w * h)
  for (let i = 0; i < sd.length; i++) { sd[i] = on[i] ? din[i] - .5 : .5 - dout[i]; deep = Math.max(deep, sd[i]) }
  const field = blur(sd, w, h, 2), puff = m.puff ?? .5, span = Math.max(m.w, m.h)
  const half = m.relief ? span * .02 : puff === 1 ? deep * .85 : clamp(deep * 1.5, span * .035, span * .085), bevel = Math.max(1.5, puff === 1 ? half : Math.min(half * .8, deep * mix(.3, 1, puff)))
  const reach = puff === 1 ? deep : bevel
  const rise = (d: number) => { const t = clamp(1 - d / reach, 0, 1); return half - bevel + bevel * Math.sqrt(1 - t * t) }
  let light: Float32Array | null = null
  if (m.relief) { light = new Float32Array(w * h); for (let y = 1; y <= m.h; y++) for (let x = 1; x <= m.w; x++) { const k = src(x, y) * 3; light[y * w + x] = luma(m.rgb![k], m.rgb![k + 1], m.rgb![k + 2]) } light = blur(light, w, h, 2) }
  const b = new Builder(2), unit = 2 / span, tint = m.rgb ? null : m.tint ? hex(m.tint) : INK, wall = m.side ? hex(m.side) : null, lift = span * .1; b.s = unit
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (!on[i]) continue
    const k = src(x, y) * 3, c = tint || [0, 1, 2].map(j => Math.min(255, m.relief ? m.rgb![k + j] : m.rgb![k + j] * 1.15 + 22))
    let gx = field[i - 1] - field[i + 1], gy = field[i + w] - field[i - w]; const gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl
    const d = Math.max(.02, sd[i]), t = clamp(1 - d / reach, 0, 1), X = (x - w / 2) * unit, Y = (h / 2 - y) * unit
    const up = light ? light[i] * lift : 0, z1 = rise(d), z0 = rise(Math.max(0, d - 1)), fill = Math.min(14, Math.max(1, Math.ceil(z1 - z0)))
    let nx = gx * t, ny = gy * t, nz = Math.sqrt(1 - t * t)
    if (light) { nx -= (light[i + 1] - light[i - 1]) * lift * .6; ny -= (light[i - w] - light[i + w]) * lift * .6; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l }
    for (let q = 0; q < fill; q++) { const z = mix(z1, z0, q / fill)
      const e = wall && t > .8 ? wall : c
      b.add(X, Y, (z + up) * unit, nx, ny, nz, e); b.add(X, Y, -z * unit, gx * t, gy * t, -Math.sqrt(1 - t * t), e) }
    if (sd[i] <= 1) for (let z = -(half - bevel); z <= half - bevel + up; z++) b.add(X, Y, z * unit, gx, gy, 0, wall || c)
  }
  return b.cloud({ tilt: .12, face: .8, photo: !!m.relief, ...o })
}

// ───────────────────────────────────────────────────────────── input → recipe → cloud

// Works out what a line of input is. Text comes back as { k: 'text' }: turning letters into
// pixels needs a font, so the browser finishes that step in rasterText().
// Figures known by name. add('rocket', {...}) makes parse('rocket') find it.
const SHELF = new Map<string, Recipe>()
const recipe = (f: Figure | FigureData | Recipe): Recipe => 'k' in f ? f : { ...f, k: 'scene' }
function add(name: string, figure: Figure | FigureData | Recipe) { SHELF.set(name.trim().toLowerCase(), recipe(figure)) }

function parse(input: string): Parsed | null {
  const s = input.trim(), quoted = /^["“'](.+)["”']$/.exec(s)
  if (!s) return null
  if (/^(\{|```)|"parts"\s*:/.test(s)) { // a figure, perhaps with an AI's chat around it
    let scene; try { scene = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)) } catch (e) { return { k: 'bad', why: `This looks like a figure, but the JSON is broken: ${(e as Error).message}` } }
    const bad = check(scene); return bad.length ? { k: 'bad', why: bad.join('\n') } : { ...scene, k: 'scene' }
  }
  if (quoted) return { k: 'text', text: quoted[1] }
  if (SHELF.has(s.toLowerCase())) return SHELF.get(s.toLowerCase())!
  const name = ALIASES[s.toLowerCase()]; if (name) return { k: 'figure', name }
  const items: [string, number][] = [], rest = s.replace(/([^\d,;\n]*?)[\s:=]*(-?\d+(?:\.\d+)?)%?(?=[\s,;]|$)[\s,;]*/g, (_, label, v) => { items.push([label.trim(), +v]); return '' })
  if (!rest.trim() && items.length > 1) return { k: 'bars', items: items.slice(0, 400) }
  return { k: 'text', text: s.slice(0, 80) }
}

const pack = (a: Uint8Array) => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s) }
const unpack = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))

function build(r: Recipe | Figure | FigureData, spacing = FINE): Cloud { grain = spacing; try { return make(recipe(r)) } finally { grain = FINE } }
function make(r: Recipe): Cloud {
  if (r.k === 'figure') return FIGURES[r.name]()
  if (r.k === 'bars') return bars(r.items)
  if (r.k === 'scene') return buildScene(r)
  if (r.k === 'mask') return fromMask({ ...r, a: unpack(r.a), rgb: r.rgb ? unpack(r.rgb) : undefined })
  throw new Error(`Unknown recipe "${(r as { k: string }).k}"`)
}

// Browser only. Letters (or emoji) → mask recipe.
function rasterText(text: string, side = '#ffab2e'): Mask | null {
  const font = (px: number) => `900 ${px}px ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Arial Black", "Helvetica Neue", "PingFang TC", "Noto Sans CJK TC", sans-serif`
  const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  // Break into the number of lines that gives the letters the most room.
  const words = text.split(/\s+/); let best: { size: number; lines: string[]; wide: number; tall: number } | null = null
  x.font = font(100); x.letterSpacing = '4px'
  for (let n = 1; n <= Math.min(words.length, 6); n++) {
    const want = x.measureText(words.join(' ')).width / n, lines = ['']
    for (const w of words) { const l = lines[lines.length - 1], t = l ? l + ' ' + w : w; if (l && lines.length < n && x.measureText(t).width > want * 1.08) lines.push(w); else lines[lines.length - 1] = t }
    const wide = Math.max(...lines.map(l => x.measureText(l).width)), tall = lines.length * 92, size = Math.min(210 / wide, 115 / tall)
    if (!best || size > best.size * 1.1) best = { size, lines, wide, tall }
  }
  if (!best) return null
  // Aim for a steady number of points whatever the shape of the text.
  const px = 100 * Math.min(330 / best.wide, 190 / best.tall), W = Math.ceil(best.wide * px / 100 + px * .3), H = Math.ceil(best.tall * px / 100 + px * .5)
  x.canvas.width = W; x.canvas.height = H; x.font = font(px); x.letterSpacing = px * .04 + 'px'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'
  best.lines.forEach((l, i, all) => x.fillText(l, W / 2, H / 2 + (i - (all.length - 1) / 2) * px * .92))
  return fromPixels(x.getImageData(0, 0, W, H), { side, puff: .55 })
}

// Browser only. An <img>, <canvas> or ImageBitmap → mask recipe.
function rasterImage(img: HTMLImageElement | HTMLCanvasElement | ImageBitmap): Mask | null {
  const real = img as HTMLImageElement, iw = real.naturalWidth || img.width || 300, ih = real.naturalHeight || img.height || 300, k = 200 / Math.max(iw, ih), w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k))
  const x = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })!
  x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h)
  const px = x.getImageData(0, 0, w, h), d = px.data
  let clear = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) clear++
  if (clear < w * h * .02) {
    // Opaque: if all the corners agree on a colour, that colour is background. Otherwise it is a photo.
    const at = (X: number, Y: number) => { const i = (Y * w + X) * 4; return [d[i], d[i + 1], d[i + 2]] }, near = (p: V, q: V) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
    const c = at(1, 1), flat = [[w - 2, 1], [1, h - 2], [w - 2, h - 2], [w >> 1, 1], [w >> 1, h - 2]].every(([X, Y]) => near(at(X, Y), c) < 30)
    if (!flat) return fromPixels(px, { puff: .2, relief: 1 })
    const todo: number[] = []; for (let X = 0; X < w; X++) todo.push(X, (h - 1) * w + X); for (let Y = 0; Y < h; Y++) todo.push(Y * w, Y * w + w - 1)
    while (todo.length) { const i = todo.pop()!, X = i % w, Y = i / w | 0; if (!d[i * 4 + 3] || near(at(X, Y), c) > 60) continue
      d[i * 4 + 3] = 0; if (X) todo.push(i - 1); if (X < w - 1) todo.push(i + 1); if (Y) todo.push(i - w); if (Y < h - 1) todo.push(i + w) }
  }
  return fromPixels(px, { puff: .35 })
}

function fromPixels({ width: W, height: H, data: d }: ImageData, o: Pick<Mask, 'side' | 'puff' | 'relief'>): Mask | null {
  let x0 = W, y0 = H, x1 = -1, y1 = -1, sat = 0, count = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i + 3] < 128) continue
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); count++; if (Math.min(d[i], d[i + 1], d[i + 2]) < 235) sat++ }
  if (x1 < 0) return null
  const w = x1 - x0 + 1, h = y1 - y0 + 1, a = new Uint8Array(w * h), rgb = new Uint8Array(w * h * 3), colour = !o.side || sat > count * .12
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y + y0) * W + x + x0) * 4, j = y * w + x; a[j] = d[i + 3]; rgb.set([d[i], d[i + 1], d[i + 2]], j * 3) }
  return { k: 'mask', w, h, a: pack(a), ...(colour ? { rgb: pack(rgb) } : { side: o.side }), puff: o.puff, ...(o.relief && { relief: 1 }) }
}

// ───────────────────────────────────────────────────────────── cloud → characters

// How much ink each printable ASCII character puts in each eighth of its cell (2 across,
// 4 down), 0…z. Measured from Menlo; close enough for any monospace face.
const SHAPES = '00000000 476c4700 ee770000 6aqsmi00 8clgdp13 f1rk5r00 d7palu00 68340000 59i1a703 b43fa830 11kkef00 01il4700 0000c890 00ef0000 0000e800 0b5di040 ddpsnj00 d94fbl00 de2jod00 ce6mdk00 2fhjdo00 g9ghdj00 daqhjk00 dh1id400 eemmll00 fdmqbi00 00a7a700 00a7c870 00if7f00 00eeee00 00fjf700 ae4g8500 8bopok7c 99jjlm00 hepoml00 cdk0id00 icjkni00 gdocmd00 fdncg000 dckdjm00 bbqqgg00 eea9gg00 7e0jfh00 bdwdgk00 b0j0le00 ghwsff00 ibznit00 eejjkk00 ggomg000 eejjkm06 ieqmhi00 ebjedk00 ii9a8800 bbjjkk00 bbiiee00 aattmm00 cchhih00 ccgg8800 ck6fne00 5f6c6e15 b0g31h03 c88aaa42 bb990000 000000gg 92000000 00jqlm00 c0olmk00 00jchc00 0clokm00 00rrjc00 5difa500 00lnjoac c0nlff00 168eal00 169e2fc5 c0nhgj00 c78a4i00 00tskl00 00nlff00 00lljj00 00nloka0 00loko0a 00jff000 00necl00 80nacb00 00hhjl00 00iiee00 00llnn00 00hhhh00 00iiefd1 00bnlb00 4gh76d06 385b5b38 f56ic860 00ka1a00'
  .split(' ').map(s => [...s].map(c => parseInt(c, 36) / 35))
const CHARSETS: Record<string, string | null> = { all: null, classic: ' .:-=+*#%@', lines: ' .\'`-_|/\\()<>^v+x', binary: ' 01' }
const LV = 7, matchers = new Map<string, (key: number) => number>()
// Evenly lit cells have no shape to match, so they step through characters that sit still.
const RAMP = '.:-~=+*xo%#&8@'

// Nearest character for a cell's eight brightnesses, remembered per quantised cell.
function matcher(set: string) {
  const made = matchers.get(set); if (made) return made
  const from = CHARSETS[set] === undefined ? set : CHARSETS[set]
  const codes = from ? [...new Set(' ' + from)].map(c => c.charCodeAt(0)).filter(c => c > 31 && c < 127) : SHAPES.map((_, i) => i + 32)
  // A small set may hold nothing dense; stretch it so its heaviest character means full light.
  const sum = (c: number) => SHAPES[c - 32].reduce((a, b) => a + b), k = from ? 4.6 / Math.max(...codes.map(sum), .1) : 1.05
  const memo = new Uint8Array(LV ** 8), tone = from && from.length < 11 ? 2.5 : .5
  const m = (key: number) => {
    if (memo[key]) return memo[key]
    const v: V = []; for (let r = 7, q = key; r >= 0; r--) { v[r] = (q % LV) / (LV - 1); q = q / LV | 0 }
    const total = v.reduce((a, b) => a + b); let best = 32, low = 1e9
    if (!from && Math.max(...v) - Math.min(...v) < 1.5 / (LV - 1)) return memo[key] = total < .3 ? 32 : RAMP.charCodeAt(clamp(Math.floor(total / 8 * RAMP.length), 0, RAMP.length - 1))
    for (const c of codes) { const g = SHAPES[c - 32]; let e = 0, s = 0
      for (let r = 0; r < 8; r++) { const d = v[r] * .8 - g[r] * k; e += d * d; s += g[r] * k }
      e += tone * (total * .8 - s) ** 2 / 8; if (c === 32 && total > .25) e += 1
      if (e < low) { low = e; best = c } }
    return memo[key] = best
  }
  matchers.set(set, m); return m
}

// A lamp and its half-way vector to the eye. Things with a front get theirs from nearer the
// viewer, so a word stays bright until it has turned well away.
const lamp = (...v: V) => { const l = Math.hypot(...v), a = v.map(n => n / l), h = [a[0], a[1], a[2] + 1], m = Math.hypot(...h); return [...a, ...h.map(n => n / m)] as [number, number, number, number, number, number] }
const SIDE_LAMP = lamp(-.48, .66, .58), FRONT_LAMP = lamp(-.2, .5, .95)
const SX = 4, SY = 8, FAR = 4.8 // dots per cell across and down; camera distance

// How far from the nearest edge, from 0 on it to 1 a seventh of the way in. What is loose goes out before it gets there, so the edge never shows.
const inside = (x: number, y: number, w: number, h: number) => clamp(Math.min(x / w, 1 - x / w, y / h, 1 - y / h) * 7, 0, 1)
const ease = (v: number) => { if (v < .5) return 4 * v * v * v; const b = 2 - 2 * v; return 1 - b * b * b / 2 }
// A colour as bright as the ground cannot be read, so move it off.
function legible(A: V, bright: number): V {
  const d = lightOf(A) - bright, short = .17 - Math.abs(d); if (short > 0) for (let k = 0, to = d > (bright > .55 ? .05 : -.05) ? 255 : 0; k < 3; k++) A[k] = mix(A[k], to, short * 1.9)
  return A
}

// Nearly all the time of a frame goes into the next two functions, which run for 100,000 points and more. Two things keep them quick:
// no function is defined in here, because Safari runs the loop six times slower when one shares its variables, and Math.sin and
// Math.pow are kept out of the loops where they can be, because one call takes Firefox as long as all the rest of a point.

// Puts every point that faces the viewer on the dots it covers, the nearest one on top.
function plot({ W, H, depth, id, lum }: Stage, c: Cloud, from: Cloud | null, grow: number, t: number, cy: number, sy: number, cp: number, sp: number, scale: number, ox: number, oy: number, X: number, Y: number, r2: number, pull: number) {
  const { pos, nrm, glow, phase, rnd, n, s: wide, rx } = c, lamp = c.face > .4 ? FRONT_LAMP : SIDE_LAMP, lx = lamp[0], ly = lamp[1], lz = lamp[2], hx = lamp[3], hy = lamp[4], hz = lamp[5]
  let blink = -1, wave = 0
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    const nx = nrm[j], ny = nrm[j + 1], nz = nrm[j + 2], a2 = -nx * sy + nz * cy, mz = ny * sp + a2 * cp, g = glow[i]
    let away = 0, stray = 0, x = pos[j], y = pos[j + 1], z = pos[j + 2]
    if (from) { const q = ease(clamp(grow * 1.7 - rnd[i] * .7, 0, 1)), s = (i * 7919 % from.n) * 3, f = 4 * q * (1 - q) * (.1 + rnd[i] * .25); stray = f
      x = mix(from.pos[s], x, q) + nx * f; y = mix(from.pos[s + 1], y, q) + ny * f; z = mix(from.pos[s + 2], z, q) + nz * f }
    else if (mz < -.05 && g <= 0) continue
    const a1 = nx * cy + nz * sy
    // Of glass, only the rim is seen and a curved glint at the upper left. What is inside shows through the rest.
    if (g === GLASS && mz > .3 && (mz < .5 || mz > .62 || a1 > -.35 || ny * cp - a2 * sp < .3)) continue
    let u = x * cy + z * sy, w = -x * sy + z * cy, v = y * cp - w * sp; w = y * sp + w * cp
    let f = FAR / (FAR - w) * scale, X0 = ox + u * f, Y0 = oy - v * f
    if (pull > .01) { const dx = X0 - X, dy = Y0 - Y, e = dx * dx + dy * dy
      if (e < r2) { const h = 1 - e / r2, k = rnd[i] * rnd[i]; stray = away = h * h * pull * (.05 + k * k * 1.5)
        u += a1 * away; v += (ny * cp - a2 * sp) * away; w += mz * away; f = FAR / (FAR - w) * scale; X0 = ox + u * f; Y0 = oy - v * f } }
    if (stray > .02) { const k = inside(X0, Y0, W, H); if (i * .618034 % 1 > k * k + Math.max(0, 1 - stray * 6)) continue }
    const need = wide * f * (away || from ? .8 : 1.12); let size = need | 0; if (size < need) size++; if (size < 1) size = 1
    const left = X0 - size / 2 + .5, top = Y0 - size / 2 + .5; if (left < 0 || top < 0) continue
    const x0 = left | 0, y0 = top | 0; if (x0 + size >= W || y0 + size >= H) continue
    let l
    // The points of one lamp come one after another and blink as one.
    if (g > 0) { const p = phase[i]; if (p < 0) l = g; else { if (p !== blink) { blink = p; wave = .62 + .38 * Math.sin(t * 2.6 + p) } l = g * wave } if (l > 1) l = 1 }
    else {
      const my = ny * cp - a2 * sp, h = a1 * hx + my * hy + mz * hz, edge = mz > 0 ? 1 - mz : 1; let d = a1 * lx + my * ly + mz * lz, h8 = 0
      if (d < 0) d = 0; if (h > 0) { h8 = h * h; h8 *= h8; h8 *= h8 }
      l = (.14 + .78 * d + .38 * h8 * h8 * h8 + .16 * edge * edge * edge) * (.86 + .14 * w / rx) + away * 1.4
      if (g === GLASS) { if (l < .6) l = .6 }
      // Metal mirrors what is around it: a bright band, a dark one, and light from below at the far edge. They stay where they are while it turns under them.
      else if (g === METAL) { const q = my * .8 - a1 * .6; let up = 1 - Math.abs(q - .36) * 4.5, down = 1 - Math.abs(q + .44) * 4.5, low = 1 - Math.abs(q + .74) * 5; if (up < 0) up = 0; if (down < 0) down = 0; if (low < 0) low = 0
        l = (.62 + .6 * up - .44 * down + .3 * low) * (.9 + .1 * w / rx) + away * 1.4 }
    }
    let o = y0 * W + x0
    // Three dots across is by far the most common size, and faster written out.
    if (size === 3) for (let b = 0; b < 3; b++, o += W) {
      if (w > depth[o]) { depth[o] = w; id[o] = i; lum[o] = l }
      if (w > depth[o + 1]) { depth[o + 1] = w; id[o + 1] = i; lum[o + 1] = l }
      if (w > depth[o + 2]) { depth[o + 2] = w; id[o + 2] = i; lum[o + 2] = l }
    } else for (let b = 0; b < size; b++, o += W - size) for (const stop = o + size; o < stop; o++) if (w > depth[o]) { depth[o] = w; id[o] = i; lum[o] = l }
  }
}

const STEPS = Array.from({ length: LV - 1 }, (_, i) => Math.pow(i + .5, 1 / 1.35))
// Turns the dots of each cell into the character that looks most like them, and a colour. In one colour (tone), brightness tells the parts apart; the brightest one gets the colour in full.
function letter({ W, cols, rows, id, lum, code, rgb }: Stage, c: Cloud, ground: V, paper: boolean, tone: V | null, rescue: boolean, chars: string) {
  const pick = matcher(chars), { rgb: cr, glow, photo } = c, full = paper ? 1 : c.top!, bright = lightOf(ground), V = new Float32Array(8)
  for (let R = 0, q = 0; R < rows; R++) for (let C = 0; C < cols; C++, q++) {
    let hits = 0, sum = 0, L = 0, r = 0, g = 0, b = 0, most = 0
    for (let k = 0; k < 8; k++) {
      let s = 0, o = (R * SY + (k >> 1) * 2) * W + C * SX + (k & 1) * 2
      for (let e = 0; e < 4; e++, o += e === 2 ? W - 1 : 1) { const i = id[o]; if (i < 0) continue
        const j = i * 3, own = luma(cr[j], cr[j + 1], cr[j + 2]), l = photo ? (.12 + .88 * own) * (.55 + .8 * lum[o]) : lum[o] * (tone ? .4 + .7 * own / full : .6 + .5 * own)
        const m = glow[i] > 0 ? 8 : 1 // a lamp outshines what is around it
        s += paper ? .2 + .8 * (1 - Math.min(1, l)) : Math.min(1, l); hits++; sum += m; L += l * m; r += cr[j] * m; g += cr[j + 1] * m; b += cr[j + 2] * m }
      V[k] = s / 4; if (V[k] > most) most = V[k]
    }
    if (hits < 3) continue
    // Each eighth of the cell gets a step from 0 to 6: (its light / most) ^ 1.35 * most * 6, rounded. STEPS holds where each step begins, so one power does for all eight.
    const unit = most * Math.pow(most * (LV - 1), -1 / 1.35); let key = 0
    for (let k = 0; k < 8; k++) { const v = V[k] / unit; let step = 0; while (step < LV - 1 && v >= STEPS[step]) step++; key = key * LV + step }
    code[q] = pick(key); L = Math.min(1, L / sum)
    const A = tone ?? [r / sum, g / sum, b / sum], o = q * 3
    if (rescue && !tone) legible(A, bright)
    for (let k = 0; k < 3; k++) rgb[o + k] = paper ? tone ? mix(A[k], ground[k], L * .45) : A[k] * mix(.42, .92, L) : mix(ground[k], mix(A[k], 255, Math.max(0, L - .85) * 1.6), Math.min(1, .42 + .62 * L))
  }
}

class Stage {
  cols!: number; rows!: number; W!: number; H!: number
  depth!: Float32Array; id!: Int32Array; lum!: Float32Array; code!: Uint16Array; rgb!: Uint8Array
  /** The cells that hold a spark. */ loose: number[] = []
  constructor(cols: number, rows: number) { this.resize(cols, rows) }
  resize(cols: number, rows: number) {
    this.cols = cols; this.rows = rows; this.W = cols * SX; this.H = rows * SY
    this.depth = new Float32Array(this.W * this.H); this.id = new Int32Array(this.W * this.H); this.lum = new Float32Array(this.W * this.H)
    this.code = new Uint16Array(cols * rows); this.rgb = new Uint8Array(cols * rows * 3)
  }

  // view: { yaw, pitch, t, ground, ink, mono, tone (the one colour, when it is not the ink), chars, left, right, top, bottom (cells kept clear),
  //         px, py, pull (pointer, in cells, and its strength 0…1), from, k (morph source and progress), zoom (1 fills the space) }
  render(c: Cloud, view: View) {
    const { W, H, cols, rows, depth, id, code, rgb } = this
    const { yaw = 0, t = 0, mono = !!view.tone, chars = 'all', left = 0, right = 0, top = 0, bottom = 0, px = -99, py = -99, pull = 0, from = null, k: grow = 1, zoom = 1 } = view, pitch = view.pitch ?? c.tilt
    const ground = hex(view.ground), ink = hex(view.ink), tone = view.tone ? hex(view.tone) : ink, one = mono || !!view.tone, bright = lightOf(ground), paper = bright > .55
    if (c.inkedAs !== view.ink) { c.inkedAs = view.ink; for (const i of c.inked) c.rgb.set(ink, i * 3)
      c.top = .2; for (let i = 0; i < c.rgb.length; i += 3) c.top = Math.max(c.top, luma(c.rgb[i], c.rgb[i + 1], c.rgb[i + 2])) }
    depth.fill(-1e9); id.fill(-1); code.fill(32); this.loose = []
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), fw = W - (left + right) * SX, fh = H - (top + bottom) * SY
    // What is near looks larger, so a wide foot can reach further down than it is tall.
    let reach = 0; for (const [r, y] of c.rim) for (const z of [r, -r]) reach = Math.max(reach, Math.abs(y * cp - z * sp) * FAR / (FAR - y * sp - z * cp))
    const tall = c.ry * cp + c.rx * Math.abs(sp) * .8, scale = zoom * Math.min(fw * .435 / c.rx, fh * .43 / tall, fh * .48 / reach) * (c.beat ? 1 + .05 * Math.pow(Math.max(0, Math.sin(t * 4.4)), 6) + .03 * Math.pow(Math.max(0, Math.sin(t * 4.4 - .9)), 6) : 1)
    const ox = left * SX + fw / 2, oy = top * SY + fh / 2, morph = from && grow < 1
    plot(this, c, morph ? from : null, grow, t, cy, sy, cp, sp, scale, ox, oy, px * SX, py * SY, (Math.min(fw, fh) * .2) ** 2, pull)
    letter(this, c, ground, paper, one ? tone : null, c.rescue || !!view.rescue, chars)

    // Snow, stars: single characters in the air, behind or in front of the figure.
    const put = (C: number, R: number, ch: number, col: V, a: number) => { const q = R * cols + C; code[q] = ch; for (let k = 0; k < 3; k++) rgb[q * 3 + k] = mix(ground[k], col[k], a) }
    const spot = (x: number, y: number, z: number): V => { const u = x * cy + z * sy, w = -x * sy + z * cy, d = y * sp + w * cp, f = FAR / (FAR - d) * scale; return [Math.floor((ox + u * f) / SX), Math.floor((oy - (y * cp - w * sp) * f) / SY), d] }
    const seen = (C: number, R: number, d: number) => C >= 0 && R >= 0 && C < cols && R < rows && depth[(R * SY + 4) * W + C * SX + 2] < d + .02
    for (const s of c.sprites) { const y = ((s.y - s.v * t) % 3.2 + 3.2) % 3.2 - 1.6, [C, R, d] = spot(s.x + (s.v ? .06 * Math.sin(t + s.w) : 0), y, s.z)
      const a = clamp(.45 + d * .16 + (s.v ? 0 : .25 * Math.sin(t * 1.5 + s.w)), .2, 1) * inside(C + .5, R + .5, cols, rows); if (a > .06 && d < FAR - .8 && seen(C, R, d)) put(C, R, s.ch.charCodeAt(0), tone, a) }

    // Sparks: a stream of characters, in their own colours. Those of the last figure go out while the next one comes together.
    const marks = (Object.hasOwn(CHARSETS, chars) ? CHARSETS[chars] ?? '' : chars).replace(/\s/g, '')
    for (const [from, a] of [[c, grow], [morph ? view.from! : null, 1 - grow]] as [Cloud | null, number][]) from?.sparks.forEach((s, i) => {
      const [X, Y, Z, on] = s.at(t), [C, R, d] = spot(X, Y - from.mid, Z); if (!seen(C, R, d)) return
      this.loose.push(R * cols + C); put(C, R, (marks ? marks[i % marks.length] : s.ch).charCodeAt(0), one || !s.color ? tone : legible(paper ? s.color.map(v => v * .72) : [...s.color], bright), on * a * clamp(.8 + d * .25, .4, 1)) })

    // Labels are real text, nearest first; one that would overlap another waits its turn.
    if (c.labels.length && grow > .7) {
      const taken = new Uint8Array(cols * rows)
      for (const [C, R, d, l] of c.labels.map(l => [...spot(l.x, l.y, l.z), l] as [number, number, number, Tag]).sort((a, b) => a[3].soft === b[3].soft ? b[2] - a[2] : a[3].soft ? 1 : -1)) {
        const cells = [...l.text].slice(0, 14).flatMap(ch => ch.codePointAt(0)! > 0x2e7f ? [ch.charCodeAt(0), 0] : [ch.charCodeAt(0)]), x0 = C - (cells.length >> 1)
        if (R < 0 || R >= rows || x0 < 1 || x0 + cells.length >= cols || !seen(C, R, d + .1)) continue
        let free = true; for (let i = -1; i <= cells.length; i++) if (taken[R * cols + x0 + i]) free = false
        if (!free) continue
        cells.forEach((ch, i) => { put(x0 + i, R, ch, l.color && !one ? l.color : tone, l.soft ? .75 : 1); taken[R * cols + x0 + i] = 1 })
      }
    }
    return this
  }

  text() {
    const out: string[] = []
    for (let r = 0; r < this.rows; r++) { let s = ''; for (let c = 0; c < this.cols; c++) { const v = this.code[r * this.cols + c]; if (v) s += String.fromCharCode(v) } out.push(s.trimEnd()) }
    while (out.length && !out[0]) out.shift(); while (out.length && !out[out.length - 1]) out.pop()
    const pad = Math.min(...out.filter(Boolean).map(s => s.search(/\S/)))
    return out.map(s => s.slice(pad)).join('\n')
  }
}

// Shared by the page and the terminal: turns slower while the front faces you, so words stay readable.
class Motion {
  yaw = 0; pitch: number | null = null; kick = 0; lean = 0; t = 0; zoom = 1; hop = .5
  // A ball thrown at the viewer: slow when it is near and large, a sharp turn when it is far and small. p is 0…1 of one bounce.
  static zoom = (p: number, bounce: boolean | number) => 1 - .36 * clamp(+bounce, 0, 2.4) * (1 - 4 * p * (1 - p))
  step(dt: number, c: Cloud, speed: number, bounce: boolean | number = 0) {
    this.t += dt
    if (+bounce) { this.hop = (this.hop + dt / 1.15) % 1; this.zoom = Motion.zoom(this.hop, bounce) }
    else { this.hop = .5; this.zoom = mix(1, this.zoom, Math.exp(-dt * 12)) }
    const turn = speed * .85 * (1 - c.face * Math.cos(this.yaw)) * (1 + c.face * .25)
    this.yaw += (turn + this.kick) * dt; this.kick *= Math.exp(-dt * 2.2); this.lean *= Math.exp(-dt * 1.6)
    const rest = c.tilt + (c.tumble ? c.tumble * Math.sin(this.t * .7) : 0)
    this.pitch = this.pitch === null ? rest : mix(this.pitch, rest, 1 - Math.exp(-dt * 4))
  }
}

// ───────────────────────────────────────────────────────────── in a page

// Figures on screen share a time budget: when together they would take too much of a frame, they
// take turns, each drawing every second or third frame. Speed is by the clock, so it is unchanged.
// A screen that refreshes 120 times a second would double the work and look no better, so about 60 is the most.
const live = new Map<object, number>(), BUDGET = 8 / 16.7
let tick = 0, tickAt = 0, builtAt = 0, beat = 16.7 // beat: milliseconds between two frames of this screen, the middle value, because some browsers give uneven times
function myTurn(me: object, now: number) {
  if (now !== tickAt) { beat = clamp(beat + (now - tickAt > beat ? .2 : -.2), 3, 16.7); tickAt = now; tick++ }
  let sum = 0, place = 0, i = 0; for (const [k, ms] of live) { if (k === me) place = i; i++; sum += ms }
  const least = Math.ceil(11 / beat)
  return (tick + place) % clamp(Math.ceil(sum / (BUDGET * beat)), least, least * 3) === 0
}

// Writes a frame's characters on a canvas, in w by h.
const css = new Map<number, string>()
function write(x: CanvasRenderingContext2D, { cols, rows, code, rgb }: Stage, w: number, h: number) {
  const cw = w / cols, ch = h / rows; let was = -1
  x.font = `${cw / .602}px ui-monospace, SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", monospace`; x.textBaseline = 'middle'
  for (let r = 0, q = 0; r < rows; r++) for (let c = 0; c < cols; c++, q++) { const v = code[q]; if (v < 33) continue
    const k = (rgb[q * 3] >> 3) << 10 | (rgb[q * 3 + 1] >> 3) << 5 | rgb[q * 3 + 2] >> 3
    if (k !== was) { was = k; let s = css.get(k); if (!s) css.set(k, s = `rgb(${(k >> 10) * 8.226 | 0},${(k >> 5 & 31) * 8.226 | 0},${(k & 31) * 8.226 | 0})`); x.fillStyle = s }
    x.fillText(String.fromCharCode(v), c * cw, (r + .5) * ch) }
}

let dab: CanvasRenderingContext2D | null = null
const rgba = (c: string): ArrayLike<number> => { dab ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); if (!dab) return [0, 0, 0, 0]; dab.clearRect(0, 0, 1, 1); dab.fillStyle = c; dab.fillRect(0, 0, 1, 1); return dab.getImageData(0, 0, 1, 1).data }
const toHex = (c: ArrayLike<number>) => '#' + [0, 1, 2].map(i => c[i].toString(16).padStart(2, '0')).join('')

// The colours a figure sits among: the first solid background from the figure up, and the text
// colour. When the two are too alike to be a pair, a background right around the figure is
// believed and the text colour is not. One from further up may be hidden behind a picture, as a
// gradient is, so there the text says if it is dark or light.
const outward = (n: Element) => n.parentElement || (n.getRootNode() as ShadowRoot).host || null
function pageLook(canvas: HTMLElement): Look {
  const el = canvas.parentElement!, near = [canvas, el, el.parentElement, (el.getRootNode() as ShadowRoot).host]; let ink = rgba(getComputedStyle(el).color), bg: ArrayLike<number> | null = null, from: Element | null = null
  for (let n: Element | null = canvas; n && !bg; n = outward(n)) { const s = getComputedStyle(n), c = rgba(s.backgroundColor); if (s.backgroundImage !== 'none') break; if (c[3] > 200) { bg = c; from = n } }
  if (!bg || Math.abs(lightOf(bg) - lightOf(ink)) < .3) { if (bg && near.includes(from as HTMLElement)) ink = lightOf(bg) > .55 ? [22, 22, 26] : [244, 244, 240]; else bg = lightOf(ink) > .5 ? [16, 16, 20] : [255, 255, 255] }
  return { ground: toHex(bg), ink: toHex(ink), clear: true, own: from === canvas }
}

// On a page, colours are CSS, set on the figure or on anything above it:
// --ascii-color   one colour for the whole figure; currentColor is the text's. Unset: its own colours
// --ascii-ground  the background. Unset: see-through, and the figure suits the page behind it
//
// The settings, and what they are when nobody says:
// chars   a CHARSETS name or the characters to use
// cell    width of a character in px; 0 picks one to suit the figure's width
// speed   0 holds still, below 0 turns the other way
// bounce  true or 1 grows and shrinks, 2 twice as far
// The studio and the terminal have no page to follow, so they say colours here, over any CSS:
// ground  a GROUNDS name, '#rrggbb', or 'own' for the figure's;  color  one colour;  mono  the ink alone
const USUAL: Required<Omit<Settings, 'inset'>> = { ground: 'page', color: '', mono: false, chars: 'all', cell: 0, speed: 1, bounce: 0 }

// mount(element, recipe or string, { ...settings, inset: { top, bottom, left, right } in px })
function mount(el: HTMLElement, input: Input | Recipe, options: Settings = {}): Running {
  const defaults: Required<Settings> = { ...USUAL, inset: {} }, o = { ...defaults }
  const take = (p: Settings) => { for (const k of Object.keys(p) as (keyof Settings)[]) if (k in defaults) Object.assign(o, { [k]: k === 'bounce' ? +(p[k] ?? 0) : p[k] ?? defaults[k] }) }; take(options)
  // Where nothing can be drawn, as in the unit tests of somebody's page, everything answers and nothing is shown.
  const seen = typeof IntersectionObserver === 'function' && typeof ResizeObserver === 'function', media = (q: string): Pick<MediaQueryList, 'matches' | 'addEventListener' | 'removeEventListener'> => globalThis.matchMedia?.(q) ?? { matches: false, addEventListener() {}, removeEventListener() {} }
  const canvas = document.createElement('canvas'), x = (seen ? canvas.getContext('2d') : null)!, stage = new Stage(1, 1), move = new Motion()
  const still = media('(prefers-reduced-motion: reduce)')
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab;background:var(--ascii-ground);transition:color 1ms step-start,background-color 1ms step-start'; canvas.tabIndex = 0; el.append(canvas)
  let cloud!: Cloud, waiting: Recipe | { k: 'text'; text: string } | null = null, from: Cloud | null = null, grow = 1, w = 0, h = 0, dpr = 1, raf = 0, last = 0, near = false, on = false, dirty = true, gone = !x, drag: { x: number; y: number; at: number } | null = null, pull = 0, want = 0, px = 0, py = 0

  const toCloud = (p: Recipe | { k: 'text'; text: string }): Cloud | null => { const r = p.k === 'text' ? rasterText(p.text) : p, g = spacing(); return r && Object.assign(build(r, g), { from: r, grain: g }) }
  // Building takes a few milliseconds, so a figure waits until it comes near the screen, and only one is built in each frame.
  const solid = () => { if (!waiting) return cloud; const next = toCloud(waiting); waiting = null; if (!next) return cloud
    from = cloud && !still.matches ? cloud : null; grow = from ? 0 : 1; if (next.face) move.yaw = from ? -.9 : -.5; return cloud = next }
  // Points about two dots apart are enough, so a small figure needs fewer.
  const spacing = () => { const dots = 4 * Math.min(el.clientWidth, el.clientHeight) / cell(); return dots ? clamp(2.1 / (.43 * dots), FINE, .024) : FINE }
  let page: Look | null = null, readAt = 0
  const base = (): Look => { const g = o.ground === 'own' ? solid().ground || '' : o.ground
    if (Object.hasOwn(GROUNDS, g)) return GROUNDS[g]
    if (isColor(g)) return { ground: toHex(hex(g)), ink: lightOf(hex(g)) > .55 ? '#16161a' : '#f4f4f0' }
    if (g !== 'page') return GROUNDS.coal
    const now = performance.now(); if (!page || now - readAt > 400) { readAt = now; page = pageLook(canvas) }
    return page }
  // The canvas wears both colours, so the browser works out var(), currentColor and the rest.
  let worn: string | null = null, toneOf = '', tone = ''
  const look = (): Look => { const l = base(); if (worn !== o.color) { canvas.style.color = 'var(--ascii-color)'; if (o.color) canvas.style.color = o.color; worn = o.color }
    const s = getComputedStyle(canvas); if (!o.color && (o.mono || !s.getPropertyValue('--ascii-color').trim())) return l
    if (s.color !== toneOf) { toneOf = s.color; tone = toHex(rgba(toneOf)) }
    return { ...l, tone } }
  const cell = () => +o.cell || clamp(el.clientWidth / 95, 4, 7)
  const size = () => { dpr = Math.min(2, devicePixelRatio || 1); w = el.clientWidth; h = el.clientHeight; canvas.width = w * dpr; canvas.height = h * dpr; stage.resize(Math.max(8, Math.floor(w / cell())), Math.max(4, Math.floor(h / cell() / 2))); dirty = true
    if (cloud && !from && spacing() < cloud.grain! * .75 && cloud.from!.k !== 'mask') cloud = toCloud(cloud.from!)!
    wake() }

  function draw() {
    const { ground, ink, tone, clear } = look(), cw = w / stage.cols, ch = h / stage.rows, I = o.inset
    stage.render(cloud, { yaw: move.yaw, pitch: move.pitch! + move.lean, t: move.t, ground, ink, tone, mono: o.mono, chars: o.chars, rescue: clear || ground !== GROUNDS[cloud.ground || '']?.ground, px: px / cw, py: py / ch, pull, from, k: grow, zoom: still.matches ? 1 : move.zoom,
      top: (I.top || 0) / ch, bottom: (I.bottom || 0) / ch, left: (I.left || 0) / cw, right: (I.right || 0) / cw })
    x.setTransform(dpr, 0, 0, dpr, 0, 0); if (clear) x.clearRect(0, 0, w, h); else { x.fillStyle = ground; x.fillRect(0, 0, w, h) }
    write(x, stage, w, h)
  }
  function frame(now: number) {
    raf = 0; if (gone) return
    if (waiting) { if (!near) return; if (now === builtAt) return wake(); builtAt = now; try { solid() } catch (e) { waiting = null; console.error(e) } }
    if (!cloud || !on && !dirty) { live.delete(api); return }
    if (!dirty && !myTurn(api, now)) return wake()
    const began = performance.now(), dt = Math.min(.08, (now - last) / 1000 || .016); last = now
    if (!drag) move.step(dt, cloud, still.matches ? 0 : o.speed, still.matches ? 0 : o.bounce); else move.t += dt
    pull = mix(pull, want, 1 - Math.exp(-dt * 7)); if (grow < 1) { grow = Math.min(1, grow + dt / 1.25); if (grow === 1) from = null }
    draw(); dirty = false; live.set(api, mix(live.get(api) ?? 2, performance.now() - began, .1))
    if (on && !document.hidden && (!still.matches || drag || grow < 1 || Math.abs(pull - want) > .01 || Math.abs(move.kick) > .01)) wake(); else live.delete(api)
  }
  const wake = () => { if (!raf && !gone) raf = requestAnimationFrame(frame) }
  const at = (e: PointerEvent) => { const b = canvas.getBoundingClientRect(); px = e.clientX - b.left; py = e.clientY - b.top }

  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, at: e.timeStamp }; move.kick = 0; canvas.style.cursor = 'grabbing'; wake() }
  canvas.onpointermove = e => { at(e); want = drag || e.pointerType === 'touch' ? 0 : 1
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(8, e.timeStamp - drag.at) / 1000, per = 5 / Math.min(w, h)
      move.yaw += dx * per; move.lean = clamp(move.lean + dy * per * .6, -1.2, 1.2); move.kick = clamp(mix(move.kick, dx * per / dt, .5), -14, 14); drag = { x: e.clientX, y: e.clientY, at: e.timeStamp } }
    wake() }
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; canvas.style.cursor = 'grab'; wake() }
  canvas.onpointerleave = () => { want = 0; wake() }
  canvas.onkeydown = e => { const k = { ArrowLeft: -3, ArrowRight: 3 }[e.key as 'ArrowLeft']; if (k) { move.kick = clamp(move.kick + k, -9, 9); e.preventDefault(); wake() } }
  const ro = x ? new ResizeObserver(size) : null, sight = (then: (v: boolean) => void, rootMargin?: string) => new IntersectionObserver(e => { const v = e[e.length - 1].isIntersecting; then(v); if (v) wake() }, { rootMargin })
  // A figure is built, and drawn once, shortly before it scrolls into view. It turns only while it is in view.
  const ios = x ? [sight(v => { near = v }, '120px'), sight(v => { on = v })] : []
  const back = () => { last = performance.now(); wake() }
  document.addEventListener('visibilitychange', back)
  // A figure that is holding still must still follow the page into the dark.
  // The canvas's own 1 ms transition tells when one of its colours changes, on hover for example.
  const themed = () => { readAt = 0; wake(); setTimeout(() => { readAt = 0; wake() }, 450) }, dark = media('(prefers-color-scheme: dark)'), mo = new MutationObserver(themed)
  canvas.addEventListener('transitionrun', themed); dark.addEventListener('change', themed); for (const n of [document.documentElement, document.body]) if (n) mo.observe(n, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-mode'] })

  const api: Running = {
    set(input) { const next = typeof input === 'string' ? parse(input) : recipe(input), bad = next?.k === 'bad' ? next.why : next?.k === 'scene' ? check(next).join('\n') : ''; if (bad) throw new Error(bad); if (next) { waiting = next as Recipe; wake() } return api },
    update(p) { const was = o.cell; readAt = 0; take(p); if (o.cell !== was) size(); wake(); return api },
    element: el, get options() { const { inset, ...rest } = o; return rest },
    text: () => stage.text(), look, get cloud() { return solid() }, get yaw() { return move.yaw }, set yaw(v) { move.yaw = v; wake() },
    destroy() { cancelAnimationFrame(raf); live.delete(api); ro?.disconnect(); ios.forEach(o => o.disconnect()); mo.disconnect(); dark.removeEventListener('change', themed); document.removeEventListener('visibilitychange', back); canvas.remove(); gone = true },
  }
  api.set(input); ro?.observe(el); ios.forEach(o => o.observe(el)); return api
}

// ───────────────────────────────────────────────────────────── in a terminal

// One frame as ANSI true-colour text.
function ansi(stage: Stage, ground: string) {
  const g = hex(ground); let s = '\x1b[H', was = ''
  for (let r = 0, q = 0; r < stage.rows; r++) { s += (r ? '\r\n' : '') + `\x1b[48;2;${g.join(';')}m`
    for (let c = 0; c < stage.cols; c++, q++) { const v = stage.code[q]; if (!v) continue
      if (v > 32) { const k = `${stage.rgb[q * 3]};${stage.rgb[q * 3 + 1]};${stage.rgb[q * 3 + 2]}`; if (k !== was) { was = k; s += `\x1b[38;2;${k}m` } }
      s += String.fromCharCode(v) } }
  return s + '\x1b[0m'
}

function play(figure: Recipe | Figure | FigureData, o: Settings = {}) {
  const out = process.stdout, cloud = build(figure), move = new Motion(), look = GROUNDS[o.ground || cloud.ground || ''] || GROUNDS.coal
  const stage = new Stage(out.columns || 100, out.rows || 40); if (cloud.face) move.yaw = -.5
  out.on('resize', () => { stage.resize(out.columns, out.rows); out.write('\x1b[2J') })
  const quit = () => { out.write('\x1b[?25h\x1b[?1049l'); process.exit() }
  process.on('SIGINT', quit); process.on('SIGTERM', quit)
  out.write('\x1b[?1049h\x1b[?25l'); let last = performance.now()
  setInterval(() => { const now = performance.now(); move.step(Math.min(.1, (now - last) / 1000), cloud, o.speed ?? 1, o.bounce); last = now
    out.write(ansi(stage.render(cloud, { ...look, yaw: move.yaw, pitch: move.pitch, t: move.t, zoom: move.zoom, mono: o.mono, tone: isColor(o.color) ? o.color : null, chars: o.chars }), look.ground)) }, 33)
}

// ───────────────────────────────────────────────────────────── to a file of its own

// Both take this file's own source text, so what they write needs nothing else to run.
// A name or words can come from somebody else's link, so they go into code only as JSON, into HTML only through escapeUTF8(), and into a comment never: a line break would end it, and the rest would run.
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c'), plain = (s: unknown) => escapeUTF8(String(s))
function toPage(source: string, name: string, recipe: Recipe, o: Settings & { ground: string }) {
  return `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>${plain(name)}</title>\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<style>html, body { height: 100%; margin: 0; background: ${GROUNDS[o.ground].ground} } #figure { height: 100% }</style>\n</head>\n<body>\n<div id="figure" role="img" aria-label="${plain(name)}, spinning, drawn in characters"></div>\n<script type="module">\n${source.trim()}\n\nmount(document.getElementById('figure'), ${json(recipe)}, ${json(o)})\n<\/script>\n</body>\n</html>\n`
}
function toScript(source: string, recipe: Recipe, o: Settings) {
  return `#!/usr/bin/env node\n// Run this file with node. Ctrl-C stops it.\n${source.trim()}\n\nplay(${json(recipe)}, ${json(o)})\n`
}

// The settings that differ from USUAL, and the colours as CSS.
const settings = (o: Settings) => Object.fromEntries((['chars', 'cell', 'speed', 'bounce'] as const).filter(k => o[k] != null && o[k] !== false && o[k] !== USUAL[k]).map(k => [k, k === 'bounce' && o[k] === 1 || o[k]]))
const colours = (o: Settings) => Object.entries({ '--ascii-color': o.color || (o.mono ? 'currentColor' : ''), '--ascii-ground': GROUNDS[o.ground || '']?.ground || (['page', 'own'].includes(o.ground!) ? '' : o.ground) }).filter((e): e is [string, string] => !!e[1])
// The tag for a figure with these settings; with jsx, the React component.
function toTag(figure: Input, o: Settings = {}, jsx = false) {
  const one = ([k, v]: [string, unknown]) => v === true ? k : typeof v === 'object' ? `${k}={${k}}` : jsx && typeof v === 'number' ? `${k}={${v}}` : `${k}="${plain(v)}"`, css = colours(o)
  const all = Object.entries({ figure: jsx || typeof figure === 'string' ? figure : 'name' in figure && figure.name || 'figure', ...settings(o) }).map(one)
  if (css.length) all.push(jsx ? `style={{ ${css.map(([k, v]) => `'${k}': ${JSON.stringify(v)}`).join(', ')} }}` : `style="${plain(css.map(e => e.join(': ')).join('; '))}"`)
  return jsx ? `<SpinningAscii ${all.join(' ')} />` : `<spinning-ascii ${all.join(' ')}></spinning-ascii>`
}

// `embed` is embed.js: the engine and the <spinning-ascii> tag, once, with a blank for any
// number of figures as { name: recipe }.
function toEmbed(embed: string, figures: Record<string, Recipe | Figure | FigureData>) {
  return `// Load this file with a script tag, then write <spinning-ascii figure="name"></spinning-ascii> where you want a figure, with its name.\n${embed.trim().replace('__FIGURES__', () => json(figures))}\n`
}

export { mount, play, add, SHELF, USUAL, settings, colours, toTag, toEmbed, parse, build, check, toPage, toScript, PARTS, rasterText, rasterImage, Stage, Motion, write, ansi, GROUNDS, FIGURES, CHARSETS }
