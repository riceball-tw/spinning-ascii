// The sound of the film, made from numbers as an old home computer made it: square waves, a falling sine for a drum, and noise.
// Every hit takes its time from WHEN, the list the pictures use. Nothing is recorded or borrowed, so there is no licence to keep.
import { ANY, BEAT, FPS, LENGTH, TYPED, WHEN } from './film.ts'

const RATE = 48000, N = LENGTH * RATE, L = new Float64Array(N), R = new Float64Array(N), TAU = Math.PI * 2
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12) // MIDI numbers: 69 is the A above middle C
let seed = 7; const noise = () => { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((seed ^ seed >>> 12) >>> 0) / 2147483648 - 1 }
/** Adds a voice: `wave` gives its value at s seconds after it began. pan is from -1, left, to 1, right. */
function add(at: number, long: number, gain: number, pan: number, wave: (s: number) => number) {
  const from = Math.round(at * RATE), n = Math.min(Math.round(long * RATE), N - from), l = gain * Math.sqrt((1 - pan) / 2), r = gain * Math.sqrt((1 + pan) / 2)
  for (let i = 0; i < n; i++) { const s = i / RATE, v = wave(s) * Math.min(1, s / .002, (n - i) / RATE / .004); L[from + i] += v * l; R[from + i] += v * r }
}
/** A square wave, from as many of its overtones as sound soft. */
const square = (f: number, tones = 5) => (s: number) => { let v = 0; for (let k = 1; k < tones * 2 && k * f < 9000; k += 2) v += Math.sin(TAU * f * k * s) / k / (1 + k * .06); return v }
const note = (at: number, n: number, long: number, gain: number, pan = 0, fade = 6) => { const w = square(hz(n)); add(at, long, gain, pan, s => w(s) * Math.exp(-s * fade)) }
const bass = (at: number, n: number, long = .22, gain = .3) => { const w = square(hz(n), 3); add(at, long, gain, 0, s => w(s) * Math.exp(-s * 5)) }
const kick = (at: number, gain = .75) => add(at, .22, gain, 0, s => Math.sin(TAU * (48 * s + 9 * (1 - Math.exp(-s * 32)) / 2)) * Math.exp(-s * 15))
const hat = (at: number, gain = .07) => { let was = 0; add(at, .05, gain, .25, s => { const n = noise(), v = n - was; was = n; return v * Math.exp(-s * 90) }) }
const snare = (at: number, gain = .2) => add(at, .16, gain, 0, s => (noise() * .8 + Math.sin(TAU * 185 * s) * .6) * Math.exp(-s * 26))
const key = (at: number, i: number) => { let low = 0; const soft = .3 + i * 7 % 5 * .06; add(at, .03, .16 + i * 3 % 4 * .02, (i % 9 - 4) * .06, s => { low += (noise() - low) * soft; return low * Math.exp(-s * 160) + .25 * Math.sin(TAU * (1500 + i * 131 % 500) * s) * Math.exp(-s * 300) }) }

// A minor, F, C, G: two seconds each, and home to C at the end.
const CHORDS: Record<string, number[]> = { a: [57, 60, 64, 69], f: [53, 57, 60, 65], c: [55, 60, 64, 67], g: [55, 59, 62, 67] }, ROOT: Record<string, number> = { a: 33, f: 29, c: 36, g: 31 }
const chordAt = (t: number) => t < 4 ? 'a' : t < 6 ? 'f' : t < WHEN.page ? 'g' : t < WHEN.any ? 'c' : 'afcgafcgag'[(t - WHEN.any) / BEAT / 2 | 0] ?? 'c'

// 1. a ship hangs in the air
for (let i = 0; i < 14; i++) { const t = i * BEAT / 2; note(t, CHORDS.a[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]] + 12, .24, .1, i % 2 ? .4 : -.4) }
for (let t = 0; t < 3.5; t += BEAT) { bass(t, ROOT.a, .4, .26); if (t >= 2) kick(t, .5) }
add(0, WHEN.dive, .05, 0, s => Math.sin(TAU * (330 * s - .43 * Math.cos(TAU * 5.5 * s))) * Math.min(1, s * 2)) // it hums
WHEN.nearer.forEach((t, i) => note(t, 69 + [0, 3, 7, 12][i], .12, .26, 0, 12))
for (let i = 0; i < 12; i++) note(WHEN.dive + i / FPS, 57 + i * 3, .05, .1 + i * .012, 0, 10)
// 2. one note for each part, going up
for (const t of [WHEN.made, WHEN.end]) { kick(t, .9); snare(t, .3) }
const UP = [53, 57, 60, 62, 65, 69, 72, 74, 71, 74, 79, 83, 86, 91, 95]
WHEN.part.forEach((t, i) => { note(t, UP[i], .2, .2, i % 2 ? .3 : -.3, 9); if (i % 4 === 0) kick(t, .6); hat(t, .05) })
for (let t = WHEN.part[0]; t < WHEN.page; t += BEAT) bass(t, ROOT[chordAt(t)], .4)
for (let i = 0; i < 4; i++) note(WHEN.page - 1 + i * BEAT / 2, [79, 83, 86, 91][i], .24, .11, i % 2 ? .3 : -.3)
// 3. in the page: a rest
for (let i = 0; i < 10; i++) note(WHEN.page + i * BEAT / 2, CHORDS.c[i % 4] + 12, .3, .13, i % 2 ? .4 : -.4, 5)
for (let t = WHEN.page; t < WHEN.any; t += BEAT * 2) { bass(t, ROOT.c, .8, .3); kick(t, .6) }
// 4 and 5. everything
for (let t = WHEN.any; t < WHEN.into - 1e-6; t += BEAT / 4) {
  const i = Math.round((t - WHEN.any) / BEAT * 4), c = chordAt(t)
  note(t, CHORDS[c][[0, 1, 2, 3, 2, 1, 3, 2][i % 8]] + 12, .13, .1, i % 2 ? .45 : -.45, 10)
  if (i % 2 === 0) { bass(t, ROOT[c] + (i % 8 === 6 ? 12 : 0), .2, .3); hat(t + BEAT / 4) }
  if (i % 4 === 0) (i % 8 ? snare(t, .24) : 0, kick(t, .8))
}
ANY.forEach((_, i) => note(WHEN.any + i * BEAT, [81, 84, 79, 83, 86, 88][i], .2, .17, 0, 8))
WHEN.back.forEach((t, i) => note(t, [88, 84, 79, 76][i], .14, .2, 0, 10))
for (let i = 0; i < 15; i++) note(WHEN.into + i / FPS, 55 + i * 2, .05, .1 + i * .01, 0, 10)
// 6. the printer, and home
for (let i = 0; i < 14; i++) add(WHEN.print + i * 2 / FPS, .045, .11, -.2, s => noise() * (s % .009 < .005 ? 1 : .15) * Math.exp(-s * 20))
for (const [i, n] of [48, 55, 60, 64, 67].entries()) { note(WHEN.end, n, 1.6, .13, (i - 2) * .2, 2.2); note(18.25 + i * .06, n + 12, 1.7, .13, (i - 2) * .2, 2.2) }
bass(WHEN.end, 36, 1.4, .34); bass(18.25, 36, 1.7, .34); kick(18.25, .7)
for (let i = 0; i < 4; i++) note(17.25 + i * BEAT / 2, CHORDS.g[i] + 12, .24, .1, i % 2 ? .3 : -.3)
// keys, one for every second character
for (const [line, at, pace] of Object.values(TYPED)) for (let i = 0, n = line.replaceAll('`', '').length; i < n / pace; i += 2) key(at + i / FPS, i)

/** 16 bits, two channels. Loud passages are rounded off, not cut. */
export function wav() {
  const out = Buffer.alloc(44 + N * 4), peak = .84, gain = 1.4; out.write('RIFF', 0); out.writeUInt32LE(36 + N * 4, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22)
  out.writeUInt32LE(RATE, 24); out.writeUInt32LE(RATE * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(N * 4, 40)
  for (let i = 0; i < N; i++) { const end = Math.min(1, (N - i) / RATE / .15); [L, R].forEach((c, k) => out.writeInt16LE(Math.round(Math.tanh(c[i] * gain / peak) * peak * end * 32767), 44 + i * 4 + k * 2)) }
  return out
}
