// What there is to see while an AI draws: that it is still at work, for how long, what it is thinking, and the parts it has finished.
import { parse, type Running } from '../../../src/engine.ts'
import type { FigureData } from 'spinning-ascii'
import type { SpinningAsciiElement } from 'spinning-ascii/tag'
import type { Said } from './ai'
import { $ } from './dom'
import { many, t as said } from './words'

// The one who does the work: the library's own computer, with questions rising from it while it thinks, and code flying out of its screen while it builds.
const computer = parse('computer') as unknown as { parts: object[] }, holding = (sparks: object) => { const { k, ...figure } = computer as { k?: string; parts: object[] }; return { ...figure, parts: [...figure.parts, { shape: 'sparks', ...sparks }] } as unknown as FigureData }
const THINKS = holding({ at: [0, 2.05, -.1], size: [.3, .6, .6], count: 9, speed: .5, chars: '???.', color: 'ink' }), BUILDS = holding({ at: [.85, 1.15, .8], turn: [90, 58, 0], size: [.22, .5, 1.3], count: 80, speed: 1.4, chars: '01{}[]<>', color: ['#7dffa8', '#d4ffe2', '#3fd07a'] })

/** The figure as far as its parts are finished, from an answer that is still being written. */
export function soFar(text: string): FigureData | null {
  const from = text.indexOf('{'), list = /"parts"\s*:\s*\[/.exec(text); if (from < 0 || !list) return null
  let end = 0, depth = 0, quoted = false
  for (let i = list.index + list[0].length; i < text.length; i++) {
    const c = text[i]
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false }
    else if (c === '"') quoted = true
    else if (c === '{' || c === '[') depth++
    else if (c === '}' || c === ']') { if (!depth) break; if (!--depth) end = i + 1 }
  }
  const p = end ? parse(`${text.slice(from, end)}]}`) : null; if (p?.k !== 'scene') return null
  const { k, ...figure } = p; return { ...figure, front: false } as FigureData // without a front it keeps turning evenly while it grows
}
/** How much room a text takes: a Chinese character is as wide as two letters. */
const wide = (s: string) => s.length + (s.match(/[\u2e80-\u9fff\uff00-\uffef]/g)?.length ?? 0)
/** The last whole sentence of what an AI is thinking, without the pieces of JSON in between. */
export function lately(thought: string) {
  const all = thought.slice(-900).match(/[^\n]+?(?:[.!?](?=\s)|[。！？]|\n)/g) ?? []; if (thought.length > 900) all.shift() // cut in the middle
  return all.map(s => s.replace(/[*#`_]/g, '').replace(/^\s*(?:[-•]|\d+[.)])\s+/, '').trim()).filter(s => wide(s) > 14 && !/[{}[\]]/.test(s)).at(-1) ?? ''
}

const WIDE = 18, still = matchMedia('(prefers-reduced-motion: reduce)')
/** [     <=>     ], going from side to side. */
const bar = (tick: number) => { const room = WIDE - 3, at = still.matches ? room >> 1 : room - Math.abs(tick % (2 * room) - room); return `[${' '.repeat(at)}<=>${' '.repeat(room - at)}]` }

/** A sentence that fits in the bubble. */
const short = (s: string) => { if (wide(s) <= 150) return s; let end = s.length; while (wide(s.slice(0, end)) > 147) end--; return `${s.slice(0, end).replace(/\s+[\x21-\x7e]*$/, '')}...` }

/** Watches one request, and shows it on the stage: a computer, and what it has to say in a bubble. `tell` says the few things that matter, also to a screen reader; the rest only moves. */
export function watch(who: string, about: string, stage: SpinningAsciiElement, tell: (t: string) => void) {
  const box = stage.parentElement!, ask = $('#ask')!, row = $('#working')!, words = $('#thought')!, name = $('#bubble .title')!, worker = document.createElement('spinning-ascii') as SpinningAsciiElement
  const began = performance.now(); let now: Said = { text: '' }, tick = 0, phase = '', heard = began, shown = 0, built = 0, first = said('studio.at.asking', { who }), line = said('studio.at.think', { about: short(about) }), typed = 0, full = 0, minded = false
  const say = (t: string) => { if (t !== phase) tell(phase = t) }
  const step = () => {
    const t = performance.now(), s = Math.floor((t - began) / 1000), count = (now.text.match(/"shape"/g) ?? []).length, opening = !now.thought && !count
    row.textContent = `${bar(tick++)} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
    if (count) say(said('studio.at.building', { who }))
    else if (now.thought) say(said(t - began > 45_000 ? 'studio.at.stillThinking' : 'studio.at.thinking', { who }))
    else say(t - heard > 12_000 ? said('studio.at.nothing', { who }) : first)
    // it types what it thinks, and leaves each sentence standing long enough to be read
    if (typed < line.length) { typed = still.matches ? line.length : typed + 4; full = t }
    else if (t - full > (minded ? 1700 : 600)) { const next = short(lately(now.thought ?? '')); if (next && next !== line) { line = next; typed = 0; minded = true } }
    words.textContent = line.slice(0, typed) + (opening && typed >= line.length ? '.'.repeat(1 + (tick >> 2) % 3) : '')
    if (count && t - shown > 1400) { // as long as one figure takes to turn into the next
      const f = soFar(now.text), n = f?.parts.length ?? 0
      if (f && n > built) { if (!built) worker.figure = BUILDS; built = n; shown = t; stage.figure = f; box.classList.add('building') }
    }
    name.textContent = built ? many('studio.at.parts', count) : who.replace('The ', '')
    // it turns a little to and fro, always half towards the bubble
    const yaw = (worker.control as Running | null)?.yaw ?? 0; if (yaw > .85) worker.speed = -1; else if (yaw < .35 || !worker.speed) worker.speed = 1
  }
  worker.id = 'worker'; worker.figure = THINKS; worker.setAttribute('aria-hidden', 'true'); box.append(worker)
  ask.style.minHeight = `${ask.offsetHeight}px`; ask.classList.add('busy'); box.classList.add('busy')
  step(); const timer = setInterval(step, 110)
  return {
    said(next: Said) { now = next; heard = performance.now() },
    /** Another try, from the start. */
    again() { first = said('studio.at.again'); line = said('studio.at.againThink'); typed = 0; now = { text: '' }; built = 0; heard = performance.now(); box.classList.remove('building'); worker.figure = THINKS },
    stop() { clearInterval(timer); worker.remove(); ask.style.minHeight = ''; ask.classList.remove('busy'); box.classList.remove('busy', 'building') },
  }
}
