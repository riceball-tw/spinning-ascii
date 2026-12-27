// The files the studio can give away. Loaded when the first one is asked for.
import { applyPalette, GIFEncoder, quantize } from 'gifenc'
import { build, GROUNDS, Motion, parse, rasterText, Stage, toEmbed, toPage, toScript, write, type Recipe, type Settings } from '../../../src/engine.ts'
import source from '../../../skills/spin-create/engine.mjs?raw'
import embed from '../../../skills/spin-create/embed.js?raw'
import type { Figure, Input } from 'spinning-ascii'

/** The figure as data that needs no name to be known, and no font. */
export function solid(input: Input): Recipe {
  const r = typeof input === 'string' ? parse(input) : 'k' in input ? input as Recipe : { ...input as Figure, k: 'scene' } as Recipe
  return (r?.k === 'text' ? rasterText(r.text) : r) as Recipe
}
type Look = Settings & { ground: string }
export const page = (name: string, input: Input, look: Look) => toPage(source, name, solid(input), look)
export const program = (name: string, input: Input, look: Look) => toScript(source, name, solid(input), look)
/** One file for a site: the engine once, and these figures. */
export const file = (figures: Record<string, Input>, tag: string) => toEmbed(embed, Object.fromEntries(Object.entries(figures).map(([name, f]) => [name, solid(f)])), tag)

const TAU = Math.PI * 2
/** One turn as a GIF that starts again without a jump. `yaw` is where it starts, for a figure that is not turning. */
export async function gif(input: Input, look: Look, yaw: number, going: (part: number) => void) {
  const SIZE = 480, RATE = 12.5, cloud = build(solid(input)), { ground, ink } = GROUNDS[look.ground], speed = look.speed ?? 1, bounce = +(look.bounce ?? 0)
  // how the figure turns, played once: a front stays in view for longer
  const turn = [0]; if (speed) { const m = new Motion(); while (m.yaw < TAU && turn.length < 3000) { m.step(1 / 60, cloud, 1); turn.push(m.yaw) } }
  const seconds = speed ? Math.min(6, Math.max(2.5, turn.length / 60 / Math.abs(speed))) : bounce ? 2.3 : 2.4, frames = Math.round(seconds * RATE)
  // lamps blink and hearts beat a whole number of times, and so does the bounce
  const beat = cloud.beat ? 4.4 : 2.6, t = Math.max(1, Math.round(seconds * beat / TAU)) * TAU / beat, hops = Math.max(1, Math.round(seconds / 1.15))
  const cell = look.cell || 6, stage = new Stage(Math.round(SIZE / cell), Math.round(SIZE / cell / 2)), canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), x = canvas.getContext('2d', { willReadFrequently: true })!
  const draw = (i: number) => {
    const at = i / frames, from = Math.floor(at * (turn.length - 1)), hop = (at * hops + .5) % 1
    stage.render(cloud, { yaw: speed ? Math.sign(speed) * turn[from] : yaw, t: at * t + .4, ground, ink, tone: look.color || null, mono: look.mono, chars: look.chars, rescue: true, zoom: bounce ? Motion.zoom(hop, bounce) : 1 })
    x.fillStyle = ground; x.fillRect(0, 0, SIZE, SIZE); write(x, stage, SIZE, SIZE); return x.getImageData(0, 0, SIZE, SIZE).data
  }
  // one palette for all frames, from four of them
  const some = new Uint8Array(4 * SIZE * SIZE * 4); for (let i = 0; i < 4; i++) some.set(draw(Math.floor(i * frames / 4)), i * SIZE * SIZE * 4)
  const palette = quantize(some, 64, { format: 'rgb444' }), out = GIFEncoder()
  for (let i = 0; i < frames; i++) {
    out.writeFrame(applyPalette(draw(i), palette, 'rgb444'), SIZE, SIZE, { palette: i ? undefined : palette, delay: 1000 / RATE, repeat: 0 })
    if (i % 4 === 3) { going((i + 1) / frames); await new Promise(r => setTimeout(r)) }
  }
  out.finish(); return new Blob([out.bytes() as BlobPart], { type: 'image/gif' })
}
