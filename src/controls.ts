// The studio's controls for one figure on any page: <spinning-ascii controls>, <SpinningAscii controls />,
// or controls(mount(…)). A button in the figure's corner opens them; they show the code to keep.
import { GROUNDS, settings, colours, type Look, type Running, type Settings } from './engine.ts'
import { dress } from './dress.ts'
import type { Options } from './types.ts'

const value = (e: Event) => (e.target as HTMLInputElement).value

const CSS = `
:host { all: initial; display: contents }
* { box-sizing: border-box }
button, select, input, #panel { font: 14px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", monospace; color: var(--ink) }
button { min-height: 36px; padding: 0 10px; border: 2px solid var(--line); background: var(--ground); cursor: pointer }
button:hover { border-color: var(--ink) }
:is(button, select, input):focus-visible, .g input:focus-visible + span { outline: 2px solid var(--ink); outline-offset: 2px }
#open { position: absolute; top: 8px; right: 8px; z-index: 1 }
#panel { position: fixed; inset: auto; margin: 0; width: min(360px, calc(100vw - 16px)); max-height: calc(100vh - 16px); overflow: auto; padding: 12px 14px; border: 2px solid var(--line); background: var(--ground) }
.r { display: grid; grid-template-columns: 76px minmax(0, 1fr); align-items: center; min-height: 42px }
.r > span:last-child { display: flex; gap: 6px }
.g label { cursor: pointer }
.g input { position: absolute; opacity: 0; width: 1px; height: 1px }
.g span span { display: grid; place-items: center; width: 30px; height: 32px; font-weight: 700; border: 2px solid var(--line) }
.g input:checked + span { outline: 2px solid var(--ink); border-color: var(--ink) }
.g .page { border-style: dashed }
select, #own { flex: 1; min-width: 0; height: 34px; padding: 0 6px; border: 2px solid var(--line); border-radius: 0; background: var(--ground) }
input[type=color] { width: 44px; height: 34px; padding: 2px; border: 2px solid var(--line); background: none; cursor: pointer }
input[type=range] { width: 100%; accent-color: var(--ink) }
input[type=checkbox] { width: 20px; height: 20px; margin: 0; accent-color: var(--ink) }
[hidden] { display: none !important }
code { display: block; white-space: pre-wrap; margin: 8px 0 10px; padding: 8px; border: 2px solid var(--line); font: inherit; font-size: 13px; overflow-wrap: anywhere; user-select: all }
.b { display: flex; gap: 8px }`
const swatch = (k: string, g?: Look) => `<label title="${k === 'page' ? 'see-through' : k}"><input type="radio" name="ground" value="${k}" aria-label="${k === 'page' ? 'see-through' : k}"><span${g ? '' : ' class="page"'}>@</span></label>`
const HTML = `<button id="open" type="button" aria-expanded="false">Adjust</button>
<div id="panel" popover="manual" role="group" aria-label="Adjust the figure">
<div class="r g" role="radiogroup" aria-label="Ground"><span>Ground</span><span>${swatch('page')}${Object.entries(GROUNDS).map(e => swatch(...e)).join('')}</span></div>
<div class="r"><label for="tones">Colours</label><span><select id="tones"><option value="all">All</option><option value="text">Text colour</option><option value="one">One colour</option></select><input id="color" type="color" aria-label="The one colour"></span></div>
<div class="r"><label for="chars">Letters</label><span><select id="chars"><option value="all">All</option><option value="classic">Classic</option><option value="lines">Lines</option><option value="binary">0 and 1</option><option value="own">Your own</option></select><input id="own" type="text" aria-label="Your own letters" spellcheck="false"></span></div>
<label class="r"><span>Size</span><input id="cell" type="range" min="4" max="16" step=".5"></label>
<label class="r"><span>Speed</span><input id="speed" type="range" min="-3" max="3" step=".1"></label>
<label class="r"><span>Bounce</span><span><input id="bounce" type="checkbox"></span></label>
<code></code><div class="b"><button id="copy" type="button">Copy</button><button id="reset" type="button">Reset</button><button id="close" type="button">Close</button></div></div>`

// place: where the button goes. target: the element whose CSS sets the colours. apply: how a
// setting is changed. code: the text to copy.
interface Panel { place?: Element | ShadowRoot; target?: HTMLElement; apply?: (k: keyof Options, v: string | number | boolean) => void; code?: (o: Settings) => string }
export function controls(fig: Running, { place = fig.element, target = fig.element, apply = (k, v) => fig.update({ [k]: v }), code = o => `mount(element, figure, ${JSON.stringify(settings(o))})${colours(o).map(e => `\n${e.join(': ')};`).join('')}` }: Panel = {}) {
  const host = document.createElement('div'), root = host.attachShadow({ mode: 'open' }), $ = <T extends HTMLElement = HTMLInputElement>(id: string) => root.getElementById(id) as T; root.innerHTML = HTML; dress(root, CSS)
  for (const i of root.querySelectorAll<HTMLInputElement>('[name=ground]')) if (GROUNDS[i.value]) Object.assign((i.nextElementSibling as HTMLElement).style, { background: GROUNDS[i.value].ground, color: GROUNDS[i.value].ink })
  if (place === fig.element && getComputedStyle(fig.element).position === 'static') fig.element.style.position = 'relative'
  place.append(host)
  const panel = $('panel'), COLOR = '--ascii-color', GROUND = '--ascii-ground', inline = (n: string) => target.style.getPropertyValue(n).trim(), now = (n: string) => getComputedStyle(target).getPropertyValue(n).trim()
  const first = { ...fig.options, color: inline(COLOR), ground: inline(GROUND) }, named = ['all', 'classic', 'lines', 'binary']

  const show = () => {
    const o = { ...fig.options, color: inline(COLOR), ground: inline(GROUND) }, { ground, ink, tone, own: solid } = fig.look(), own = !named.includes(o.chars), tones = !now(COLOR) ? 'all' : /^currentcolor$/i.test(now(COLOR)) ? 'text' : 'one'
    host.style.cssText = `--ground:${ground};--ink:${ink};--line:color-mix(in srgb, ${ink} 30%, ${ground})`
    for (const i of root.querySelectorAll<HTMLInputElement>('[name=ground]')) i.checked = solid ? GROUNDS[i.value]?.ground === ground : i.value === 'page'
    $('tones').value = tones; $('color').hidden = tones !== 'one'; $('color').value = tone || ink
    $('chars').value = own ? 'own' : o.chars; $('own').hidden = !own; if (own && root.activeElement !== $('own')) $('own').value = o.chars
    $('cell').value = String(o.cell || Math.max(4, Math.min(7, fig.element.clientWidth / 95))); $('speed').value = String(o.speed); $('bounce').checked = !!o.bounce
    root.querySelector('code')!.textContent = code(o)
  }
  // Taking a colour off uncovers one set further up the page, which `off` then hides.
  const paint = (n: string, v: string | undefined, off?: string) => { target.style.removeProperty(n); if (v) target.style.setProperty(n, v); else if (off && now(n)) target.style.setProperty(n, off); fig.update({}); show() }
  const set = (all: Options) => { for (const [k, v] of Object.entries(all)) apply(k as keyof Options, v); show() }
  const toggle = (open: boolean) => {
    panel.togglePopover?.(open); $('open').setAttribute('aria-expanded', String(open)); if (!open) return
    show(); const f = fig.element.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = panel, W = document.documentElement.clientWidth, H = innerHeight
    // Beside or under the figure if there is room, else in the corner of the window.
    const [x, y] = f.right + 8 + w <= W ? [f.right + 8, f.top] : f.bottom + 8 + h <= H ? [f.right - w, f.bottom + 8] : f.left - 8 - w >= 0 ? [f.left - 8 - w, f.top] : [W - w - 8, H - h - 8]
    panel.style.left = `${Math.max(8, Math.min(W - w - 8, x))}px`; panel.style.top = `${Math.max(8, Math.min(H - h - 8, y))}px`
  }

  $('open').onclick = () => toggle(!panel.matches(':popover-open')); $('close').onclick = () => { toggle(false); $('open').focus() }
  root.addEventListener('keydown', e => { if ((e as KeyboardEvent).key === 'Escape' && panel.matches(':popover-open')) $('close').click() })
  root.querySelector<HTMLElement>('.g')!.onchange = e => paint(GROUND, GROUNDS[value(e)]?.ground, 'transparent')
  $('tones').onchange = e => { const v = value(e); paint(COLOR, v === 'text' ? 'currentColor' : v === 'one' ? $('color').value : '', 'initial') }
  $('color').oninput = e => paint(COLOR, value(e))
  $('chars').onchange = e => set({ chars: value(e) === 'own' ? ' .:+#@' : value(e) })
  $('own').oninput = e => { if (value(e).trim()) set({ chars: value(e) }) }
  for (const k of ['cell', 'speed']) $(k).oninput = e => set({ [k]: +value(e) })
  $('bounce').onchange = () => set({ bounce: $('bounce').checked && (first.bounce || true) })
  $('reset').onclick = () => { set({ chars: first.chars, cell: first.cell, speed: first.speed, bounce: first.bounce === 1 || first.bounce }); paint(COLOR, first.color); paint(GROUND, first.ground) }
  $('copy').onclick = async () => { const c = root.querySelector('code')!; try { await navigator.clipboard.writeText(c.textContent!); $('copy').textContent = 'Copied' } catch { getSelection()?.selectAllChildren(c); $('copy').textContent = 'Selected' } setTimeout(() => { $('copy').textContent = 'Copy' }, 1600) }
  show()
  return { remove() { host.remove() } }
}
