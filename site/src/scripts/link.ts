// What is on show in the studio, as the part of the address after the #, and back:
//   #coffee+machine&theme=rose&bounce     a name, or any words, then the settings that were changed
//   #~q1bKSCwpSS1S…&speed=2               a figure that somebody made, packed
// Anyone can write such a link, so nothing in it is believed before it is checked.
import { check } from 'spinning-ascii'
import type { Figure, Input, Mask } from 'spinning-ascii'
import { GROUNDS } from '../../../src/engine.ts'
import type { Look } from './look'

/** The longest link that still survives chats and mail. */
export const LONGEST = 8000
const MOST = 400_000 // bytes of JSON, unpacked

const read = async (stream: ReadableStream<Uint8Array>) => {
  const parts: Uint8Array[] = [], from = stream.getReader(); let size = 0
  for (let r; !(r = await from.read()).done;) { size += r.value.length; if (size > MOST) { await from.cancel(); throw new Error('too big') } parts.push(r.value) }
  return new Uint8Array(await new Blob(parts as BlobPart[]).arrayBuffer())
}
async function pack(what: object) {
  const bytes = await read(new Blob([JSON.stringify(what)]).stream().pipeThrough(new CompressionStream('deflate-raw')))
  let s = ''; for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
async function unpack(text: string): Promise<unknown> {
  const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(await read(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')))))
}

/** A picture as fromImage() makes it: at most 200 dots a side, with as much data as that needs. */
function isMask(v: any): v is Mask {
  const side = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= 200, data = (s: unknown, bytes: number) => typeof s === 'string' && /^[A-Za-z0-9+/]*=*$/.test(s) && Math.abs(s.length - Math.ceil(bytes / 3) * 4) < 4
  const color = (c: unknown) => c === undefined || /^#[0-9a-f]{6}$/i.test(String(c)), small = (n: unknown) => n === undefined || typeof n === 'number' && n >= 0 && n <= 2
  return v?.k === 'mask' && side(v.w) && side(v.h) && data(v.a, v.w * v.h) && (v.rgb === undefined || data(v.rgb, v.w * v.h * 3)) && color(v.tint) && color(v.side) && small(v.puff) && small(v.relief)
}
/** What was in a link, if it is something that can be built. */
export function sound(v: unknown): Figure | Mask | null {
  if (isMask(v)) { const { k, w, h, a, rgb, tint, side, puff, relief } = v; return { k, w, h, a, rgb, tint, side, puff, relief } }
  if (!v || typeof v !== 'object' || 'k' in v || check(v).length) return null
  return v as Figure
}

const words = (s: string) => encodeURIComponent(s).replaceAll('%20', '+')
/** The link for a name, or for a figure as data. Null when it would be too long to send. */
export async function toLink(what: Input, look: Look): Promise<string | null> {
  const { theme, color, chars, cell, speed, bounce } = look, said = { theme, color: color === 'currentColor' ? 'text' : color?.slice(1), chars, cell, speed }
  const rest = new URLSearchParams(Object.entries(said).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString()
  const link = [typeof what === 'string' ? words(what) : `~${await pack(what)}`, rest, bounce ? 'bounce' : ''].filter(Boolean).join('&')
  return link.length > LONGEST ? null : `#${link}`
}
/** What a link holds. Null when it holds nothing, and `what` is null when it is damaged. */
export async function fromLink(hash: string): Promise<{ what: string | Figure | Mask | null; look: Look } | null> {
  const [first, ...rest] = hash.replace(/^#/, '').split('&'), p = new URLSearchParams(rest.join('&')); if (!first) return null
  const number = (name: string, low: number, high: number) => { const v = p.get(name); return v && isFinite(+v) ? Math.min(high, Math.max(low, +v)) : undefined }
  const theme = p.get('theme') ?? '', color = p.get('color') ?? '', chars = p.get('chars')
  const look: Look = {
    theme: Object.hasOwn(GROUNDS, theme) ? theme : undefined, color: color === 'text' ? 'currentColor' : /^[0-9a-f]{6}$/i.test(color) ? `#${color}` : undefined,
    chars: chars?.trim() ? chars.slice(0, 40) : undefined, cell: number('cell', 4, 16), speed: number('speed', -3, 3), bounce: p.has('bounce') || undefined,
  }
  try { return { look, what: first[0] === '~' ? sound(await unpack(first.slice(1))) : decodeURIComponent(first.replaceAll('+', ' ')).slice(0, 400) } } catch { return { look, what: null } }
}
