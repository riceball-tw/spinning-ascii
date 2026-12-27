import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { build as esbuild } from 'esbuild'
import { parse, build, check, toEmbed, toPage, toScript, toTag, Stage, Motion, FIGURES, GROUNDS, CHARSETS, type Recipe } from './src/engine.ts'
import type { Ball, Color, Figure, Input, Part } from './src/types.ts'
import cat from './figures/cat.json' with { type: 'json' }

// Parses what should be a figure; `why` is what was wrong with it.
const figure = (text: string) => { const r = parse(text); return { recipe: r as Recipe, k: r?.k, why: r?.k === 'bad' ? r.why : '' } }
const draw = (recipe: Parameters<typeof build>[0], view: any = {}) => { const c = build(recipe), g = GROUNDS[view.ground || c.ground || 'coal']; return new Stage(100, 40).render(c, { ...g, ...view, ground: g.ground }) }

test('input is read as a figure, numbers or text', () => {
  assert.deepEqual(parse('  Christmas Tree '), { k: 'figure', name: 'tree' })
  assert.deepEqual(parse('"tree"'), { k: 'text', text: 'tree' })
  assert.deepEqual(parse('3 5 8.5'), { k: 'bars', items: [['', 3], ['', 5], ['', 8.5]] })
  assert.deepEqual(parse('mon 3, tue: 5\nwed = -2'), { k: 'bars', items: [['mon', 3], ['tue', 5], ['wed', -2]] })
  for (const t of ['hello', 'happy new year 2027', '2027', 'top 10 songs of 2026 ranked']) assert.equal(parse(t)?.k, 'text', t)
  assert.equal(parse('   '), null)
})

test('every figure draws from every side, on every ground, with every character set', () => {
  for (const name of Object.keys(FIGURES)) for (let i = 0; i < 4; i++) {
    const s = draw({ k: 'figure', name }, { yaw: i * 1.6, t: i, ground: Object.keys(GROUNDS)[i], chars: Object.keys(CHARSETS)[i] })
    assert.ok(s.text().replace(/\s/g, '').length > 200, `${name} at ${i}`)
  }
})

test('pillars carry their labels, and odd numbers do not break them', () => {
  const out = draw({ k: 'bars', items: [['mon', 3], ['tue', 5], ['wed', 9]] }).text()
  for (const word of ['mon', 'tue', 'wed', '3', '5', '9']) assert.ok(out.includes(word), word)
  const odd: [string, number][][] = [[['', 0], ['', 0]], [['', -4], ['', 7]], Array.from({ length: 400 }, (_, i) => ['', i])]
  for (const items of odd) assert.ok(draw({ k: 'bars', items }).text().length > 50)
})

test('a flat mask becomes a solid that is widest from the front', () => {
  const w = 60, h = 30, r: Recipe = { k: 'mask', w, h, a: Buffer.alloc(w * h, 255).toString('base64') }
  const wide = (yaw: number) => Math.max(...draw(r, { yaw, ground: 'coal' }).text().split('\n').map(l => l.length))
  assert.ok(wide(0) > wide(Math.PI / 2) * 2)
})

const at = (f: string) => new URL(f, import.meta.url), read = (f: string) => readFileSync(at(f), 'utf8')

test('every figure in figures/ and the example in the instructions can be built', () => {
  const all = readdirSync(at('figures')).map(f => [f, read(`figures/${f}`)]).concat([['format.md', read('skills/spin-create/format.md').split('```json')[1].split('```')[0]]])
  for (const [name, text] of all) { const r = figure(text); assert.equal(r.k, 'scene', `${name}: ${r.why}`)
    for (const yaw of [0, 1.6, 3.1]) assert.ok(draw(r.recipe, { yaw }).text().replace(/\s/g, '').length > 200, name) }
})

test('a figure is found inside an AI answer, and mistakes are named', () => {
  assert.equal(figure('Sure!\n```json\n{"parts":[{"shape":"ball","size":1}]}\n```\nEnjoy').k, 'scene')
  const why = (s: object) => figure(JSON.stringify(s)).why
  assert.match(why({ parts: [{ shape: 'blob' }] }), /parts\[0\]: unknown shape "blob"/)
  assert.match(why({ parts: [{ parts: [{ shape: 'box', size: [1, 0, 1] }] }] }), /parts\[0\]\.parts\[0\]: box needs "size"/)
  assert.match(why({ parts: [{ shape: 'ball', size: 1, color: 'red' }] }), /"color" must be/)
  assert.match(why({ parts: [{ shape: 'ball', size: 1, repeat: [{ count: 100, step: [1, 0, 0] }, { count: 100, step: [0, 1, 0] }] }] }), /4000/)
  assert.match(figure('{"parts": [').why, /JSON is broken/)
  for (const s of [null, 3, [], {}, { parts: [null, 7, { shape: 'constructor' }] }, { parts: [{ shape: 'ball', size: 1, repeat: [null, 5] }] }]) assert.ok(check(s).length, JSON.stringify(s))
})

test('scenes keep their size, place and copies whatever units they use', () => {
  const ball = (x: number, size: number): Ball => ({ shape: 'ball', at: [x, 0, 0], size }), wide = (parts: Part[]) => build({ k: 'scene', parts }).rx
  assert.ok(Math.abs(wide([ball(0, 1)]) - wide([ball(500, 90)])) < .02)
  const mirrored = build({ k: 'scene', parts: [{ ...ball(3, 1), repeat: { mirror: 'x' } }] }); let left = 0; for (let i = 0; i < mirrored.n; i++) if (mirrored.pos[i * 3] < 0) left++
  assert.ok(Math.abs(left / mirrored.n - .5) < .01)
  assert.ok(build({ k: 'scene', parts: [{ shape: 'box', size: [1, 1, 1], repeat: [{ count: 15, step: [1.1, 0, 0] }, { count: 15, step: [0, 1.1, 0] }, { count: 15, step: [0, 0, 1.1] }] }] }).n < 240000)
})

test('sparks stream up, fall when told to, keep to their cone and wear their colours', () => {
  const scene = (more: object) => build({ k: 'scene', parts: [{ shape: 'box', size: [1, .2, 1] }, { shape: 'sparks', at: [0, 1.1, 0], size: [.2, .5, 2], count: 40, color: ['#ff0000', '#0000ff'], ...more }] } as Recipe)
  for (const [speed, way] of [[1, 1], [-2, -1], [undefined, 1]] as const) { const c = scene({ speed }); assert.equal(c.sparks.length, 40); let with_ = 0
    for (const s of c.sparks) { const a = s.at(1), b = s.at(1.01); if (Math.sign(b[1] - a[1]) === way) with_++ } assert.ok(with_ >= 38, `${speed}: ${with_}`) } // one or two are starting again
  const c = scene({ chars: 'x o' }); assert.deepEqual([...new Set(c.sparks.map(s => s.ch))].sort(), ['o', 'x']); assert.equal(new Set(c.sparks.map(s => String(s.color))).size, 2)
  for (const s of c.sparks) for (const t of [0, 1.3, 2.9]) { const [x, y, z] = s.at(t); assert.ok(Math.abs(y - c.mid) <= c.ry + 1e-9 && Math.hypot(x, z) <= c.rx + 1e-9, 'the whole stream is in the picture') }
  const drawn = (chars: string) => { const s = new Stage(80, 40).render(scene({ count: 300 }), { ...GROUNDS.coal, yaw: 0, t: 1, chars, zoom: .3 }); return new Set(s.text().replace(/\s/g, '')) }
  assert.ok(drawn('all').has('*')); assert.deepEqual([...drawn('binary')].sort(), ['0', '1'])
  const why = (more: object) => check({ parts: [{ shape: 'sparks', size: [1, 1, 1], ...more }] })[0]
  assert.match(why({ count: 1.5 }), /"count" must be/); assert.match(why({ chars: ' ' }), /"chars" must be/); assert.match(why({ size: [1, 1] }), /sparks needs "size"/); assert.match(why({ count: 400, repeat: { around: 20 } }), /4000/); assert.match(why({}), /something solid/)
})

test('what is inside glass shows, and glass keeps a rim', () => {
  const inside = { shape: 'ball', size: .4, color: '#ff0000' }, seen = (more: object) => { const c = build({ k: 'scene', parts: [inside, { shape: 'ball', size: 1, color: '#0000ff', ...more }] } as Recipe), s = new Stage(80, 40).render(c, { ...GROUNDS.coal, yaw: .7, t: 0 }); let red = 0, blue = 0; for (const i of s.id) if (i >= 0) c.rgb[i * 3] ? red++ : blue++; return [red, blue] }
  const [hidden, solid] = seen({}), [red, rim] = seen({ material: 'glass' }); assert.equal(hidden, 0); assert.ok(red > 500 && rim > 200 && rim < solid / 3, String([red, rim, solid]))
})

test('metal gleams more than matt, and a part has one known material', () => {
  const gleam = (more: object) => { const s = draw({ k: 'scene', parts: [{ shape: 'cylinder', size: [.6, 2], color: '#c0c0c0', ...more }] } as Recipe); let lit = 0, all = 0; for (let o = 0; o < s.id.length; o++) if (s.id[o] >= 0) { all++; if (s.lum[o] > .95) lit++ } return lit / all }
  assert.ok(gleam({ material: 'metal' }) > .05 && gleam({ material: 'metal' }) > 2 * gleam({}), `${gleam({ material: 'metal' })} and ${gleam({})}`)
  const why = (more: object) => check({ parts: [{ shape: 'ball', size: 1, ...more }] })[0]
  assert.match(why({ material: 'wood' }), /"material" must be "glass" or "metal"/); assert.match(why({ material: 'toString' }), /"material" must be/); assert.match(why({ material: 'metal', glow: 1 }), /a light has no "material"/); assert.equal(why({ material: 'glass', glow: 0 }), undefined)
})

test('what is loose goes out before the edge, and the figure itself is left alone', () => {
  const ufo = build(parse(read('figures/ufo.json')) as Recipe), bare = { ...ufo, sprites: [], sparks: [] }, at = (view: object) => new Stage(95, 44).render(bare, { ...GROUNDS.coal, yaw: 0, t: 1, ...view })
  const column = (s: Stage, x: number) => { let n = 0; for (let y = 0; y < s.H; y++) for (let k = 0; k < 8; k++) if (s.id[y * s.W + x + k] >= 0) n++; return n }
  const pulled = at({ px: 10, py: 17, pull: 1 }); assert.ok(column(pulled, 40) > 60 && column(pulled, 0) < 4, `${column(pulled, 40)} inside, ${column(pulled, 0)} at the edge`)
  assert.equal(at({ px: 10, py: 17, pull: 0 }).text(), at({}).text()); assert.ok(column(at({}), 48) > 20) // still, it reaches into the part where loose pieces go out
  const tree = build({ k: 'figure', name: 'tree' }), s = new Stage(95, 44).render(tree, { ...GROUNDS.coal, yaw: 0, t: 1 }); for (let r = 0; r < s.rows; r++) assert.ok(s.code[r * s.cols] === 32 && s.code[r * s.cols + s.cols - 1] === 32)
})

test('no figure is cut off at the top or the foot, whatever its width and tilt', () => {
  const all = readdirSync(at('figures')).map(f => parse(read(`figures/${f}`)) as Recipe).concat(Object.keys(FIGURES).map(name => ({ k: 'figure', name })), [{ k: 'scene', tilt: 40, parts: [{ shape: 'cylinder', size: [2, .3] }, { shape: 'ball', size: .4, at: [0, .8, 0] }] }])
  for (const r of all) for (const yaw of [0, .8, 1.6, 2.4, 3.2]) { const c = build(r), s = new Stage(70, 28).render({ ...c, sprites: [], labels: [] }, { ...GROUNDS.coal, yaw }), edge = (from: number) => s.id.subarray(from * s.W, (from + 3) * s.W).filter(i => i >= 0).length // the last dots are never drawn on, so look at three rows
    assert.equal(edge(0) + edge(s.H - 3), 0, `${'name' in r ? r.name : r.k} at ${yaw}`) }
})

test('one colour means one colour, on dark and light', () => {
  for (const ground of ['coal', 'paper']) for (const name of ['tree', 'heart']) { const s = draw({ k: 'figure', name }, { ground, tone: '#ff0000' }), t = draw({ k: 'figure', name }, { ground }); let other = 0, seen = 0
    for (let q = 0; q < s.code.length; q++) if (s.code[q] > 32) { seen++; const [r, g, b] = s.rgb.subarray(q * 3, q * 3 + 3); if (Math.abs(g - b) > 3 || r < g) other++ }
    assert.ok(seen > 200 && other === 0, `${name} on ${ground}: ${other} of ${seen}`); assert.ok(t.text().length > 200) }
})

test('a dim figure in one colour is as bright as a pale one', () => {
  const peak = (color: Color) => { const s = draw({ k: 'scene', parts: [{ shape: 'ball', size: 1, color }] }, { tone: '#ff8a6b' }); let m = 0; for (let q = 0; q < s.code.length; q++) if (s.code[q] > 32) m = Math.max(m, s.rgb[q * 3]); return m }
  assert.ok(peak('#666666') > 225, String(peak('#666666'))); assert.ok(Math.abs(peak('#666666') - peak('#eeeeee')) < 12)
})

test('bounce swings between small and full size, also while the figure holds still, and settles when it is turned off', () => {
  const c = build({ k: 'figure', name: 'donut' }), swing = (bounce: boolean | number) => { const m = new Motion(), all: number[] = []; for (let i = 0; i < 150; i++) { m.step(1 / 60, c, 0, bounce); all.push(m.zoom) } return [Math.min(...all), Math.max(...all), m.yaw] }
  const [small, full, turned] = swing(true); assert.ok(small > .6 && small < .7 && full > .99 && full <= 1 && turned === 0, String([small, full, turned]))
  assert.deepEqual(swing(1), swing(true)); assert.deepEqual(swing(0), [1, 1, 0]); assert.ok(swing(2)[0] < small && swing(99)[0] > .1)
  const m = new Motion(); for (let i = 0; i < 40; i++) m.step(1 / 60, c, 1, 2); for (let i = 0; i < 60; i++) m.step(1 / 60, c, 1); assert.ok(m.zoom > .999)
  const wide = (zoom: number) => Math.max(...draw({ k: 'figure', name: 'donut' }, { zoom }).text().split('\n').map(l => l.length)); assert.ok(wide(.6) < wide(1) * .7)
})

test('the tag to copy holds only what was changed, colours as CSS, and nothing can break out of it', () => {
  assert.equal(toTag('cat', { ground: 'page', color: '', mono: false, chars: 'all', cell: 0, speed: 1 }), '<spinning-ascii figure="cat"></spinning-ascii>')
  assert.equal(toTag('cat', { color: '#ff0000', mono: true, speed: .5 }), '<spinning-ascii figure="cat" speed="0.5" style="--ascii-color: #ff0000"></spinning-ascii>')
  assert.equal(toTag('cat', { mono: true, ground: 'cobalt' }), `<spinning-ascii figure="cat" style="--ascii-color: currentColor; --ascii-ground: ${GROUNDS.cobalt.ground}"></spinning-ascii>`)
  assert.equal(toTag({ name: 'mug', parts: [] }, { color: 'var(--accent)', speed: 0 }, true), `<SpinningAscii figure={figure} speed={0} style={{ '--ascii-color': "var(--accent)" }} />`)
  assert.equal(toTag('cat', { bounce: 1 }), '<spinning-ascii figure="cat" bounce></spinning-ascii>')
  assert.equal(toTag('cat', { bounce: true }, true), '<SpinningAscii figure="cat" bounce />')
  assert.equal(toTag('cat', { bounce: .5 }) + toTag('cat', { bounce: false }), '<spinning-ascii figure="cat" bounce="0.5"></spinning-ascii><spinning-ascii figure="cat"></spinning-ascii>')
  assert.ok(!toTag('"><script>', { chars: '"<>', color: '"><b>' }).slice(1, -20).includes('<'))
})

test('a figure from a .json file fits the types, and a typed one catches slips', () => {
  const loose: Input = cat, strict: Figure = { parts: [{ shape: 'ring', size: [1, .2], color: '#ff0000' }, { parts: [{ shape: 'box', size: [1, 1, 1] }], repeat: { mirror: 'x' } }] }
  // @ts-expect-error a box has three sizes
  const slip: Figure = { parts: [{ shape: 'box', size: 1 }] }
  // @ts-expect-error no such shape
  const other: Figure = { parts: [{ shape: 'blob', size: 1 }] }
  assert.deepEqual([check(loose), check(strict)], [[], []]); assert.ok(check(slip).length && check(other).length)
})

test('whatever a link, an AI or a file name holds, the files to download run none of it', () => {
  const nasty = ['\n', '\r', '\u2028', '\u2029', '\r\n', '*/', '-->', '<!--', '</script><script>', '</title><script>', '"', "'", '`', '${', '\\', '\\"', '&quot;', '&#10;'].map(s => `x${s}globalThis.ran=1//${s};globalThis.ran=1;`)
  // JavaScript itself is the judge: each file runs with a stand-in for the engine that only keeps what it is given
  const run = (code: string) => { const seen = { got: null as unknown, ran: 0, document: { getElementById() {} } }; runInNewContext(code, seen); assert.equal(seen.ran, 0, code); return JSON.parse(JSON.stringify(seen.got)) }
  for (const bad of nasty) {
    const words = { k: 'figure' as const, name: bad }, look = { ground: 'coal', chars: bad, color: bad }
    assert.deepEqual(run(toEmbed('globalThis.got = __FIGURES__', { [bad]: words })), { [bad]: words })
    assert.deepEqual(run(toScript('const play = (...a) => { globalThis.got = a }', words, look)), [words, look])
    const page = toPage('const mount = (_, ...a) => { globalThis.got = a }', bad, words, look), scripts = page.split(/<script[^>]*>/i)
    assert.equal(scripts.length, 2, page); assert.equal(page.split(/<\/script/i).length, 2, page); assert.deepEqual(run(scripts[1].split('</script>')[0]), [words, look])
    assert.ok(!/["'<>]/.test(/ figure="([^]*)" chars="/.exec(toTag(bad, { chars: bad }))![1]))
  }
  // and the comment on top never changes
  const top = (name: string) => toEmbed('', { [name]: { k: 'figure', name } }); for (const bad of nasty) assert.equal(top(bad), top('cat'))
})

test('one site file holds the engine once, whatever the number of figures', () => {
  const embed = read('skills/spin-create/embed.js'), figure = JSON.parse(read('figures/cat.json')), one = toEmbed(embed, { cat: figure }), five = toEmbed(embed, { cat: figure, b: figure, c: figure, d: figure, e: { parts: [{ shape: 'label', text: '</script>$&' }] } })
  assert.ok(five.length - one.length < JSON.stringify(figure).length * 3 + 300)
  for (const s of [one, five]) { assert.ok(!/__FIGURES__|<\/script/i.test(s)); new Function(s)() } // parses, and does nothing where there is no page
})

test('the skill runs in a project of the older module kind, which npm init makes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'spin-')), skill = join(dir, '.claude/skills/spin-create')
  try {
    cpSync(at('skills/spin-create'), skill, { recursive: true }); writeFileSync(join(dir, 'package.json'), '{ "type": "commonjs" }'); cpSync(at('figures/cat.json'), join(dir, 'cat.json'))
    execFileSync(process.execPath, [join(skill, 'make.mjs'), join(dir, 'cat.json')])
    for (const f of ['spinning-ascii.js', 'preview.html', 'cat-look.png']) assert.ok(existsSync(join(dir, f)), f)
  } finally { rmSync(dir, { recursive: true }) }
})

test('a figure set before the tag is defined is taken over by the tag, so it can still be changed', async () => {
  const early = { figure: { name: 'mug', parts: [] }, speed: 2 }, said = new Map<string, string>() // a browser upgrades an element this way
  const Page = class { constructor() { return Object.setPrototypeOf(early, new.target.prototype) } attachShadow() { return { appendChild: (e: unknown) => e, prepend() {} } }
    getAttribute(n: string) { return said.get(n) ?? null } hasAttribute(n: string) { return said.has(n) } setAttribute(n: string, v: string) { said.set(n, v) } removeAttribute(n: string) { said.delete(n) } }
  let Tag!: new () => { connectedCallback(): void } & Record<string, unknown>; const fake: Record<string, unknown> = { HTMLElement: Page, CSSStyleSheet: class { replaceSync() {} }, document: { readyState: 'loading', addEventListener() {}, createElement: () => ({ setAttribute() {} }) }, customElements: { get() {}, define(_: string, t: typeof Tag) { Tag = t } } }
  Object.assign(globalThis, fake); try { (await import('./src/element.ts')).define(); const e = new Tag(); e.connectedCallback()
    assert.ok((e as unknown) === early); assert.ok(!Object.hasOwn(e, 'figure'), 'it hides the setter'); assert.deepEqual(e.figure, { name: 'mug', parts: [] })
    // some frameworks set properties and others write attributes: each setting is both
    assert.ok(e.speed === 2 && said.get('speed') === '2'); e.speed = -.5; assert.equal(said.get('speed'), '-0.5'); e.speed = undefined; assert.ok(!said.has('speed') && e.speed === undefined)
    e.bounce = true; assert.ok(e.bounce === true && said.get('bounce') === ''); e.bounce = .5; assert.equal(e.bounce, .5); e.bounce = false; assert.ok(!e.bounce && !said.has('bounce'))
    said.set('bounce', 'false'); said.set('controls', 'true'); said.set('cell', ''); assert.ok(e.bounce === false && e.controls === true && e.cell === undefined)
    e.figure = 'cat'; assert.ok(e.figure === 'cat' && said.get('figure') === 'cat'); e.figure = null; assert.ok(e.figure === 'tree' && !said.has('figure')) } finally { for (const k in fake) delete (globalThis as Record<string, unknown>)[k] }
})

test('every way into the package leads somewhere, also for older TypeScript', () => {
  const { exports, typesVersions } = JSON.parse(read('package.json')) as { exports: Record<string, string | { types: string; default: string }>; typesVersions: { '*': Record<string, string[]> } }
  for (const [way, to] of Object.entries(exports)) { if (typeof to === 'string') continue
    for (const f of [to.types, to.default]) assert.ok(existsSync(at(f)), `${way}: ${f}`)
    if (way !== '.') assert.deepEqual(typesVersions['*'][way.slice(2)], [to.types]) }
})

test('the package can be imported where there is no page', async () => {
  const { names, mount } = await import('./dist/index.js'); await import('./dist/tag.js')
  const { SpinningAscii } = await import('./dist/vue.js'); assert.equal(typeof SpinningAscii, 'function')
  assert.ok(names.includes('cat') && names.includes('tree') && typeof mount === 'function')
})

test('the studio and the skill hold the current engine', async () => {
  const { outputFiles: [{ text }] } = await esbuild({ entryPoints: [at('src/engine.ts').pathname], bundle: true, target: 'es2022', format: 'esm', charset: 'utf8', write: false })
  assert.equal(read('skills/spin-create/engine.mjs'), text, 'run: npm run build')
  assert.ok(read('index.html').includes(createHash('sha256').update(read('skills/spin-create/embed.js')).digest('hex').slice(0, 16)), 'run: npm run site')
})
