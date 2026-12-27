// One look for the whole site, kept in this browser. The theme is the page's own, and every figure sits straight on it.
// The one colour is the library's CSS variable on :root, and the rest goes on each tag.
// What a figure says about itself wins, so an example always does what its code says. The figures on show, inside [data-follow], change all the same, and their tags with them.
import { toTag } from 'spinning-ascii'
import { $, $$ } from './dom'
import { showTag } from './tag'

export interface Look { theme?: string; color?: string; chars?: string; cell?: number; speed?: number; bounce?: boolean }
type Said = Omit<Look, 'theme' | 'bounce'> & { bounce?: boolean | number; ground?: string }
const KEY = 'spinning-ascii-look', COLOR = '--ascii-color', GROUND = '--ascii-ground', REST = ['chars', 'cell', 'speed', 'bounce'] as const, ALL = ['theme', 'color', ...REST] as const
const own = new Map<HTMLElement, Said>(), tiles = new Map<HTMLElement, string>()
const pick = (from: Look) => Object.fromEntries(ALL.map(k => [k, from[k]])) as Look

export const look: Look = {}
let kept: Look = {}, usual: string | undefined
try { kept = pick(JSON.parse(localStorage.getItem(KEY) ?? '{}')); Object.assign(look, kept) } catch {}

function said(figure: HTMLElement): Said {
  const a = (n: string) => figure.getAttribute(n) ?? undefined, n = (name: string) => a(name) ? +a(name)! : undefined, css = (v: string) => figure.style.getPropertyValue(v).trim() || undefined
  return { chars: a('chars'), cell: n('cell'), speed: n('speed'), bounce: n('bounce') ?? (figure.hasAttribute('bounce') || undefined), color: css(COLOR), ground: css(GROUND) }
}
const set = (e: HTMLElement, name: string, value?: string | number | boolean) => { const v = value === true ? '' : String(value); if (value === undefined) e.removeAttribute(name); else if (e.getAttribute(name) !== v) e.setAttribute(name, v) }
const paint = (e: HTMLElement, name: string, value?: string) => value ? e.style.setProperty(name, value) : e.style.removeProperty(name)

/** Puts the look on every figure of the page. */
export function wear() {
  const root = document.documentElement, { theme, ...rest } = look, chosen = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) as Said, on = theme ?? usual
  on ? root.dataset.theme = on : delete root.dataset.theme
  paint(root, COLOR, look.color)
  for (const figure of $$('spinning-ascii')) {
    if (!own.has(figure)) own.set(figure, said(figure))
    const mine = own.get(figure)!, follows = !!figure.closest('[data-follow]')
    for (const k of REST) set(figure, k, follows ? look[k] ?? mine[k] : mine[k] ?? look[k])
    if (!follows) continue
    const ground = theme ? undefined : mine.ground, all = { ...mine, ...chosen, ground }, code = $('.code code', figure.closest('.tile') ?? document.createElement('i'))
    paint(figure, COLOR, all.color); paint(figure, GROUND, ground)
    if (code) code.innerHTML = showTag(toTag(figure.getAttribute('figure')!, all))
  }
  // a tile with a background of its own
  for (const tile of $$('.wall > div')) {
    if (!tiles.has(tile)) tiles.set(tile, tile.style.cssText)
    tile.style.cssText = theme ? '' : tiles.get(tile)!
  }
  root.classList.toggle('looked', !!theme || Object.keys(chosen).length > 0)
  root.dispatchEvent(new Event('worn'))
}
/** Changes the look, everywhere, and remembers what was changed. */
export function change(to: Look) {
  for (const k of ALL) if (k in to && to[k] !== look[k]) Object.assign(look, { [k]: to[k] }), Object.assign(kept, { [k]: to[k] })
  wear(); try { localStorage.setItem(KEY, JSON.stringify(kept)) } catch {}
}
/** Wears the look that came with a link, and shows it in the settings. This browser does not keep it. */
export function borrow(to: Look) { Object.assign(look, pick(to)); wear(); document.documentElement.dispatchEvent(new Event('look')) }
/** The theme of this page while none is chosen. */
export function ground(name?: string) { usual = name; wear() }

/** Turns a figure on show into another one, and gives its tag as it stands. */
export function turn(figure: HTMLElement, tag: string) {
  const t = document.createElement('template'); t.innerHTML = tag; const next = t.content.firstElementChild as HTMLElement
  own.set(figure, said(next)); figure.setAttribute('figure', next.getAttribute('figure')!); wear()
}
/** The tag of a figure on show, as it stands. */
export const tagOf = (figure: HTMLElement) => toTag(figure.getAttribute('figure')!, said(figure))
