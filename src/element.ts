// <spinning-ascii figure="rocket"></spinning-ascii>, for any page and any framework.
import { mount, add as shelve, parse, USUAL, toTag, type Running } from './engine.ts'
import { controls } from './controls.ts'
import { dress } from './dress.ts'
import type { Control, Figure, FigureData, Input, Options } from './types.ts'

/** What the tag takes. Each is an attribute and a property with the same name, so a framework may set either. */
export interface SpinningAsciiAttributes extends Options {
  figure?: Input
  /** The accessible name. */
  label?: string
  /** Shows an Adjust button that opens the settings and gives the code to keep. */
  controls?: boolean
}
export interface SpinningAsciiElement extends HTMLElement, SpinningAsciiAttributes {
  figure: Input
  /** The running figure. Null until it is on the page. */
  readonly control: Control | null
}
declare global { interface HTMLElementTagNameMap { 'spinning-ascii': SpinningAsciiElement } }

const TAG = 'spinning-ascii', CSS = ':host { display: block; position: relative; aspect-ratio: 5 / 4 } :host([hidden]) { display: none } div { position: absolute; inset: 0 }'

// The settings, and how to read each from its attribute. Vue and React 18 write true and false as words.
const text = (e: Element, n: string) => e.getAttribute(n) ?? undefined, number = (e: Element, n: string) => { const v = text(e, n); return v?.trim() && !isNaN(+v) ? +v : undefined }
const flag = (e: Element, n: string) => e.hasAttribute(n) && !['false', '0'].includes(text(e, n)!)
const READ = { chars: text, cell: number, speed: number, bounce: (e: Element, n: string) => number(e, n) || flag(e, n), label: text, controls: flag }

function make() {
  const all = new Set<SpinningAscii>()
  class SpinningAscii extends HTMLElement implements SpinningAsciiElement {
    static observedAttributes = ['figure', ...Object.keys(READ)]
    declare chars?: string; declare cell?: number; declare speed?: number; declare bounce?: boolean | number; declare label?: string; declare controls?: boolean
    // Several figure files on one page share whichever tag was defined first.
    static add(name: string, figure: Figure | FigureData) { shelve(name, figure); for (const e of all) if (e.figure === name) e.#show() }
    #box: HTMLElement | null = null; #fig: Running | null = null; #given: Input | null = null; #panel: { remove(): void } | null = null

    get figure(): Input { return this.#given ?? this.getAttribute('figure') ?? 'tree' }
    set figure(v: Input | null | undefined) {
      this.#given = typeof v === 'string' || !v ? null : v
      if (typeof v === 'string') this.setAttribute('figure', v); else { if (!v) this.removeAttribute('figure'); this.#show() }
    }
    get control() { return this.#fig }

    connectedCallback() {
      all.add(this)
      // Set on the element before the tag was defined, it is a plain property that hides the tag's own.
      const me = this as Record<string, unknown>; for (const n of SpinningAscii.observedAttributes) if (Object.hasOwn(me, n)) { const early = me[n]; delete me[n]; me[n] = early }
      if (!this.#box) { const root = this.attachShadow({ mode: 'open' }); dress(root, CSS); this.#box = root.appendChild(document.createElement('div')); this.#box.setAttribute('role', 'img') }
      // Wait for the page's other scripts, one of which may bring the figure.
      const go = () => { if (this.isConnected && !this.#fig) this.#show() }
      document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', go, { once: true }) : setTimeout(go)
    }
    disconnectedCallback() { all.delete(this); this.#panel?.remove(); this.#fig?.destroy(); this.#panel = this.#fig = null }
    attributeChangedCallback(name: string) { if (name === 'figure') this.#given = null; if (!this.#fig) return; if (name === 'figure') this.#show(); else { this.#fig.update(this.#options()); this.#name(); this.#controls() } }

    #options(): Options { return { chars: this.chars, cell: this.cell, speed: this.speed, bounce: this.bounce } }
    // The panel writes attributes, so the page always shows the tag as it stands.
    #controls() {
      if (!this.controls) { this.#panel?.remove(); this.#panel = null; return }
      this.#panel ||= controls(this.#fig!, { place: this.shadowRoot!, target: this, code: o => toTag(this.figure, o),
        apply: (k, v) => v === USUAL[k] || v === false ? this.removeAttribute(k) : this.setAttribute(k, v === true ? '' : String(v)) })
    }
    // A figure may be written into the attribute as JSON, and is then called by the name in it.
    #name() { let f = this.figure; if (typeof f === 'string' && f.trim()[0] === '{') f = parse(f) as Figure; this.#box!.setAttribute('aria-label', this.label ?? `${typeof f === 'string' ? f.slice(0, 80) : 'name' in f && f.name || 'figure'}, spinning, drawn in characters`) }
    #show() {
      if (!this.#box || !this.isConnected) return
      try {
        // A framework that writes attributes turns an object into this.
        if (this.figure === '[object Object]') throw new Error('the figure arrived as text. Import the tag before the page sets it, or write figure={JSON.stringify(figure)}')
        this.#fig ? this.#fig.set(this.figure) : this.#fig = mount(this.#box, this.figure, this.#options()); this.#name(); this.#controls()
      } catch (e) { console.error(`<${TAG}>: ${(e as Error).message}`, this) }
    }
  }
  for (const [n, read] of Object.entries(READ)) Object.defineProperty(SpinningAscii.prototype, n, { configurable: true, enumerable: true,
    get(this: Element) { return read(this, n) }, set(this: Element, v: unknown) { if (v == null || v === false) this.removeAttribute(n); else this.setAttribute(n, v === true ? '' : String(v)) } })
  return SpinningAscii
}

// Teaches the tag a figure. Safe on a server, where there are no tags to teach.
export function add(name: string, figure: Figure | FigureData) {
  shelve(name, figure)
  if (typeof customElements !== 'undefined') (customElements.get(TAG) as Partial<ReturnType<typeof make>> | undefined)?.add?.(name, figure)
}
export function define() { if (typeof customElements !== 'undefined' && !customElements.get(TAG)) customElements.define(TAG, make()) }
