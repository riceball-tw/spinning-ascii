// <spinning-ascii figure="rocket"></spinning-ascii>, for any page and any framework.
import { mount, add as shelve, USUAL, toTag, type Running } from './engine.ts'
import { controls } from './controls.ts'
import type { Control, Figure, FigureData, Input, Options } from './types.ts'

export interface SpinningAsciiElement extends HTMLElement {
  figure: Input
  /** The running figure. Null until it is on the page. */
  readonly control: Control | null
}
declare global { interface HTMLElementTagNameMap { 'spinning-ascii': SpinningAsciiElement } }

const TAG = 'spinning-ascii', ATTRS = ['figure', 'chars', 'cell', 'speed', 'bounce', 'label', 'controls']

function make() {
  const all = new Set<SpinningAscii>(), sheet = new CSSStyleSheet()
  sheet.replaceSync(':host { display: block; position: relative; aspect-ratio: 5 / 4 } :host([hidden]) { display: none } div { position: absolute; inset: 0 }')
  class SpinningAscii extends HTMLElement implements SpinningAsciiElement {
    static observedAttributes = ATTRS
    // Several figure files on one page share whichever tag was defined first.
    static add(name: string, figure: Figure | FigureData) { shelve(name, figure); for (const e of all) if (e.figure === name) e.#show() }
    #box: HTMLElement | null = null; #fig: Running | null = null; #given: Input | null = null; #panel: { remove(): void } | null = null

    get figure(): Input { return this.#given ?? this.getAttribute('figure') ?? 'tree' }
    set figure(v: Input) { if (typeof v === 'string') { this.#given = null; this.setAttribute('figure', v) } else { this.#given = v; this.#show() } }
    get control() { return this.#fig }

    connectedCallback() {
      all.add(this)
      // Set on the element before the tag was defined, it is a plain property that hides the one above.
      if (Object.hasOwn(this, 'figure')) { const early = this.figure; delete (this as { figure?: Input }).figure; this.figure = early }
      if (!this.#box) { const root = this.attachShadow({ mode: 'open' }); root.adoptedStyleSheets = [sheet]; this.#box = root.appendChild(document.createElement('div')); this.#box.setAttribute('role', 'img') }
      // Wait for the page's other scripts, one of which may bring the figure.
      const go = () => { if (this.isConnected && !this.#fig) this.#show() }
      document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', go, { once: true }) : setTimeout(go)
    }
    disconnectedCallback() { all.delete(this); this.#panel?.remove(); this.#fig?.destroy(); this.#panel = this.#fig = null }
    attributeChangedCallback(name: string) { if (!this.#fig) return; if (name === 'figure') { this.#given = null; this.#show() } else { this.#fig.update(this.#options()); this.#name(); this.#controls() } }

    #options(): Options {
      const a = (n: string) => this.getAttribute(n) ?? undefined, num = (n: string) => a(n) === undefined || isNaN(+a(n)!) ? undefined : +a(n)!
      return { chars: a('chars'), cell: num('cell'), speed: num('speed'), bounce: num('bounce') || (this.hasAttribute('bounce') && !['false', '0'].includes(a('bounce')!)) }
    }
    // The panel writes attributes, so the page always shows the tag as it stands.
    #controls() {
      const want = this.hasAttribute('controls') && this.getAttribute('controls') !== 'false'
      if (!want) { this.#panel?.remove(); this.#panel = null; return }
      this.#panel ||= controls(this.#fig!, { place: this.shadowRoot!, target: this, code: o => toTag(this.figure, o),
        apply: (k, v) => v === USUAL[k] || v === false ? this.removeAttribute(k) : this.setAttribute(k, v === true ? '' : String(v)) })
    }
    #name() { const f = this.figure; this.#box!.setAttribute('aria-label', this.getAttribute('label') ?? `${typeof f === 'string' ? f.slice(0, 80) : 'name' in f && f.name || 'figure'}, spinning, drawn in characters`) }
    #show() {
      if (!this.#box || !this.isConnected) return
      try { this.#fig ? this.#fig.set(this.figure) : this.#fig = mount(this.#box, this.figure, this.#options()); this.#name(); this.#controls() } catch (e) { console.error(`<${TAG}>: ${(e as Error).message}`, this) }
    }
  }
  return SpinningAscii
}

// Teaches the tag a figure. Safe on a server, where there are no tags to teach.
export function add(name: string, figure: Figure | FigureData) {
  shelve(name, figure)
  if (typeof customElements !== 'undefined') (customElements.get(TAG) as Partial<ReturnType<typeof make>> | undefined)?.add?.(name, figure)
}
export function define() { if (typeof customElements !== 'undefined' && !customElements.get(TAG)) customElements.define(TAG, make()) }
