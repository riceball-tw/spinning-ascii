// What the pages say about the library, read from the library: names, grounds, letters and shapes from its code, sizes measured.
import { gzipSync } from 'node:zlib'
import { names } from 'spinning-ascii'
import { add, build, check, parse, toEmbed, toTag, Stage, CHARSETS, GROUNDS, PARTS, type Recipe, type Settings } from '../../src/engine.ts'
import written from '../../src/figures.ts'
import type { Figure } from '../../src/types.ts'
import embed from '../../skills/spin-create/embed.js?raw'
import format from '../../skills/spin-create/format.md?raw'

export { names, CHARSETS, GROUNDS, PARTS, format, type Settings }

/** The day the package is on npm, make this true: every "not on npm yet" goes away. */
export const ON_NPM = false

export const REPO = 'https://github.com/riceball-tw/spinning-ascii'
/** One file for a page that cannot hold it itself. */
export const CDN = ON_NPM ? 'https://cdn.jsdelivr.net/npm/spinning-ascii@0.1' : 'https://riceball-tw.github.io/spinning-ascii/spinning-ascii.js'
export const soon = ON_NPM ? '' : 'The npm package is not published yet.'

const texts = (all: Record<string, unknown>) => Object.fromEntries(Object.entries(all).map(([file, text]) => [file.split('/').pop()!.replace('.json', '').replaceAll('-', ' '), (text as string).trim()]))
/** Figure JSON, or an error that stops the build. */
export function sound(json: string): Figure { const f = JSON.parse(json), bad = check(f); if (bad.length) throw new Error(`${bad.join('\n')}\n${json}`); return f }

/** The JSON of the figures made with one prompt, and of the library's own, by name. */
export const madeText = texts(import.meta.glob('./examples/*.json', { query: '?raw', import: 'default', eager: true })), ownText = texts(import.meta.glob('../../figures/*.json', { query: '?raw', import: 'default', eager: true }))
const made = Object.fromEntries(Object.entries(madeText).map(([name, json]) => [name, sound(json)]))
const all = { ...written, ...made }
for (const name in all) add(name, all[name])

// The prompts are word for word, and the figures are as the AI left them.
export const MADE: { prompt: string; show: { name: string; look: Settings; note: string }[] }[] = [
  { prompt: '/spin-create a lighthouse, next to the text in my hero section, and a whale in the "Whale watch" card', show: [
    { name: 'lighthouse', look: {}, note: 'Its own colours.' },
    { name: 'whale', look: {}, note: 'Its own colours.' }] },
  { prompt: '/spin-create an anchor next to the text in my hero section, only one color that matches our button, spinning slowly. and the same anchor small in the footer, black and white, not moving', show: [
    { name: 'anchor', look: { speed: .4, color: 'var(--accent)' }, note: 'In the hero: the colour of the button, slowly.' },
    { name: 'anchor', look: { speed: 0, color: 'currentColor' }, note: 'In the footer: the colour of the text, holding still.' }] },
  { prompt: '/spin-create a sailboat next to the text in my hero, and a fish in the Whale watch card. all of them in our accent color, but the fish on a dark blue box and turning the other way', show: [
    { name: 'sailboat', look: { color: 'var(--accent)' }, note: 'In the accent colour.' },
    { name: 'fish', look: { speed: -1, color: 'var(--accent)', ground: '#0b1736' }, note: 'The same colour on a dark blue box, turning the other way.' }] },
]

/** The one file that spins every figure on this site, for a page of your own. */
export const file = toEmbed(embed, all, toTag('cat'))
const kb = (s: string) => Math.max(1, Math.round(gzipSync(s, { level: 9 }).length / 1024))
export const engine = kb(embed), size = kb(file), held = names.length + Object.keys(made).length
export const inside = names.filter(n => !(n in written)), extra = names.filter(n => n in written)

// Which figures go together, and what one is good for. A figure nobody has sorted yet still gets a place, in the last group.
const SORTED: Record<string, string> = {
  'Old machines': 'computer, television, telephone, cassette, floppy disk, boombox, camera, typewriter, joystick, arcade machine, handheld game, gramophone, steam train, robot',
  'Useful on a page': 'padlock, key, light bulb, envelope, hourglass, server, satellite, trophy, coin, rubber duck, ghost',
  'Food and good company': 'cat, coffee machine, burger, ramen, ice cream, donut, mushroom, cactus, bonsai, guitar, dice',
  'A night out': 'jukebox, disco ball, carousel, popcorn, projector, gumball machine',
  'Seasons and days': 'tree, snowman, snow globe, pumpkin, skull, gift, cake, heart',
  'Adventure': 'treasure chest, pirate ship, submarine, sword, magic lamp, volcano, tornado, camper van, campfire, castle, dinosaur',
  'Far away': 'rocket, astronaut, ufo, planet, black hole, hot air balloon, diamond, helix',
}
const lists = Object.entries(SORTED).map(([group, list]) => [group, list.split(', ').filter(n => names.includes(n))] as const), rest = names.filter(n => !lists.some(([, l]) => l.includes(n)))
export const groups = [...lists, ['And more', rest] as const].filter(([, l]) => l.length)
export const USE: Record<string, string> = {
  padlock: 'Security, privacy.', key: 'Sign in.', 'light bulb': 'Tips, ideas.', envelope: 'Contact, newsletter.', hourglass: 'Loading, coming soon.', server: 'Hosting, status.', satellite: 'No connection.',
  trophy: 'Winners, awards.', coin: 'Prices, rewards.', 'rubber duck': 'Debugging.', ghost: 'Page not found.',
  'treasure chest': 'Rewards, a sale.', cake: 'Birthdays, launch day.', 'magic lamp': 'Ask an AI, wish lists.', 'black hole': 'Page not found.', 'camper van': 'Travel, road maps.', projector: 'Videos, demos.', tornado: 'Something broke.',
}
/** The ones on the home page. */
export const best = 'television, cat, telephone, rocket, tree, camera, ghost, computer, burger, cassette, rubber duck, astronaut, coffee machine, donut, helix, heart, planet'.split(', ').filter(n => names.includes(n)).slice(0, names.length < 12 ? 9 : 12)

/** The ones the home page shows one after another, beside its title. */
export const loop = 'ufo, submarine, tree, black hole, rocket, cat, magic lamp, planet, television, ghost'.split(', ').filter(n => names.includes(n))

const known = (name: string) => parse(name) as Recipe
/** A tag, holding one frame as text for a browser without JavaScript. */
export function spin(name: string, look: Settings = {}, more = '') {
  const frame = new Stage(72, 29).render(build(known(name)), { ...GROUNDS.coal, yaw: .5, t: .4 }).text().replace(/&/g, '&amp;').replace(/</g, '&lt;')
  return toTag(name, look).replace('></', `${more}><noscript><pre class="still" aria-hidden="true">${frame}</pre></noscript></`)
}

export const slug = (s: string) => s.replaceAll(' ', '-'), cap = (s: string) => s[0].toUpperCase() + s.slice(1)
export const inWords = (n: number) => ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n)
