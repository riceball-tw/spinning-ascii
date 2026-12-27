#!/usr/bin/env node
// Checks figures and shows what they look like:  node make.mjs <folder>/rocket.json [more.json …]
// Writes, in the same folder:
//   spinning-ascii.js     for the site: the engine once, and EVERY figure in the folder
//   <name>-look.png       six views of each figure named, to judge it by
//   preview.html          every figure on a light, a dark and its own background
//                         each with an Adjust button that gives the tag to copy
// --color "#rrggbb" shows it all in that one colour.  --terminal also writes <name>.mjs, which plays it in a terminal.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { deflateSync, gzipSync } from 'node:zlib'
import { dirname, join, basename } from 'node:path'
import { parse, build, Stage, GROUNDS, toEmbed, toScript, toTag } from './engine.mjs'

const here = f => readFileSync(new URL(f, import.meta.url), 'utf8'), args = process.argv.slice(2), tint = args.includes('--color') ? args.splice(args.indexOf('--color'), 2)[1] : '', terminal = args.includes('--terminal'), files = args.filter(a => !a.startsWith('--'))
if (!files.length) { console.error('Usage: node make.mjs <figure>.json [more.json …] [--color "#rrggbb"] [--terminal]'); process.exit(2) }
if (tint && !/^#[0-9a-f]{6}$/i.test(tint)) { console.error('--color needs a colour like "#ff6600"'); process.exit(2) }
const dir = dirname(files[0]), rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), light = v => v[0] * .3 + v[1] * .59 + v[2] * .11
const load = f => { const r = parse(readFileSync(f, 'utf8')); return r?.k === 'scene' ? r : { k: 'bad', why: r?.why || 'not a figure: it needs a JSON object with "parts"' } }

const crc = b => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0) } return ~c >>> 0 }
const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), a = Buffer.alloc(4), z = Buffer.alloc(4); a.writeUInt32BE(data.length); z.writeUInt32BE(crc(b)); return Buffer.concat([a, b, z]) }
function png(W, H, px) { const head = Buffer.alloc(13); head.writeUInt32BE(W); head.writeUInt32BE(H, 4); head.set([8, 2, 0, 0, 0], 8); return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))]) }

// The sheet shows the lit solid behind the characters, four by eight dots to a cell.
function sheet(recipe, cloud, look) {
  const G = rgb(look.ground), paper = light(G) > 140, T = 440, W = T * 3 + 40, H = T * 2 + 30, row = W * 3 + 1, px = Buffer.alloc(row * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.set(G, y * row + 1 + x * 3)
  const views = [['front', 0, cloud.tilt, 110], ['turned', .65, cloud.tilt, 110], ['side', Math.PI / 2, cloud.tilt, 110], ['back', Math.PI - .5, cloud.tilt, 110], ['above', .5, .85, 110], ['small, as a thumbnail', .45, cloud.tilt, 30]]
  views.forEach(([, yaw, pitch, cols], n) => { const s = new Stage(cols, cols / 2), k = T / s.W, ox = 10 + n % 3 * (T + 10), oy = 10 + (n / 3 | 0) * (T + 10); s.render(cloud, { ...look, yaw, pitch, t: .4 })
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const q = (y / k | 0) * s.W + (x / k | 0), i = s.id[q]; if (i < 0) continue
      const own = [0, 1, 2].map(j => cloud.rgb[i * 3 + j]), l = Math.min(1, s.lum[q] * (tint ? .4 + .7 * light(own) / 255 / (paper ? 1 : cloud.top) : 1)), paint = tint ? rgb(tint) : own, c = [0, 1, 2].map(j => { const v = paint[j]; return paper ? v * (.42 + .5 * l) : G[j] + (v - G[j]) * Math.min(1, .42 + .62 * l) }); px.set(c, (oy + y) * row + 1 + (ox + x) * 3) }
    // sparks have no solid, so each is a dot in its cell
    const w = T / cols; for (const q of s.loose) for (let y = 0, X = (q % cols + .5) * w | 0, Y = ((q / cols | 0) + .5) * w * 2 | 0; y < 3; y++) px.set([...s.rgb.subarray(q * 3, q * 3 + 3), ...s.rgb.subarray(q * 3, q * 3 + 3)], (oy + Math.min(T - 1, Y + y)) * row + 1 + (ox + Math.min(T - 2, X)) * 3) })
  return [png(W, H, px), views.map(v => v[0]).join(' | ')]
}

let failed = false
for (const f of files) {
  const recipe = load(f), name = basename(f, '.json'); if (recipe.k === 'bad') { console.error(`${f}\n${recipe.why}\n`); failed = true; continue }
  const cloud = build(recipe), ground = recipe.ground || 'coal', look = GROUNDS[ground], G = rgb(look.ground), [image, views] = sheet(recipe, cloud, look), near = new Set()
  writeFileSync(join(dir, `${name}-look.png`), image); if (terminal) writeFileSync(join(dir, `${name}.mjs`), toScript(here('./engine.mjs'), name, recipe, { ground, color: tint }))
  const scan = ps => ps.forEach(p => { if (p.parts) scan(p.parts); for (const c of [p.color || []].flat()) if (c !== 'ink' && !p.glow && !tint) { const v = c.length === 4 ? [1, 2, 3].map(i => parseInt(c[i] + c[i], 16)) : rgb(c); if (Math.abs(light(v) - light(G)) < 22) near.add(c) } }); scan(recipe.parts)
  console.log(new Stage(100, 44).render(cloud, { ...look, tone: tint || null, yaw: .5, t: .4 }).text())
  console.log(`\n${name}: ${cloud.n} points.${near.size ? ` Too close in brightness to ${ground}, so hard to see: ${[...near].join(', ')}.` : ''}\nLook at ${join(dir, `${name}-look.png`)}: ${views}\n`)
}
if (failed) process.exit(1)

const all = {}; for (const f of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) { const r = load(join(dir, f)); if (r.k === 'scene') all[basename(f, '.json')] = r }
const names = Object.keys(all), site = toEmbed(here('./embed.js'), all), zip = s => (gzipSync(s, { level: 9 }).length / 1024).toFixed(1)
writeFileSync(join(dir, 'spinning-ascii.js'), site)
writeFileSync(join(dir, 'preview.html'), `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Figures</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body { margin: 0; font: 16px/1.5 system-ui } section { display: grid; grid-template-columns: 2fr 1fr; padding: 24px; gap: 24px; align-items: center } .day { background: #fff; color: #17171a } .night { background: #141416; color: #f0f0ec }</style></head><body>
<script src="spinning-ascii.js"></script>
${names.map(n => ['day', 'night'].map(c => `<section class="${c}">${toTag(n, { color: tint }).replace('></', ' controls></')}${toTag(n, { color: tint, ground: c === 'day' ? 'page' : all[n].ground || 'coal' })}</section>`).join('\n')).join('\n')}
</body></html>
`)
console.log(`${join(dir, 'spinning-ascii.js')} holds ${names.join(', ')}: ${zip(site)} KB gzipped, of which the engine is ${zip(here('./embed.js'))} KB.\nSee them on light and dark pages and try its settings in ${join(dir, 'preview.html')}`)
