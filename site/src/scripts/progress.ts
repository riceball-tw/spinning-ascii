// What there is to see while an AI draws: that it is still at work, for how long, what it is thinking, and the parts it has finished.
import { parse, type Running } from '../../../src/engine.ts'
import type { FigureData } from 'spinning-ascii'
import type { SpinningAsciiElement } from 'spinning-ascii/tag'
import type { Said } from './ai'
import { $ } from './dom'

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
/** The last whole sentence of what an AI is thinking, without the pieces of JSON in between. */
export function lately(thought: string) {
  const all = thought.slice(-900).match(/[^\n]+?(?:[.!?](?=\s)|\n)/g) ?? []; if (thought.length > 900) all.shift() // cut in the middle
  return all.map(s => s.replace(/[*#`_]/g, '').replace(/^\s*(?:[-•]|\d+[.)])\s+/, '').trim()).filter(s => s.length > 14 && !/[{}[\]]/.test(s)).at(-1) ?? ''
}

const WIDE = 18, still = matchMedia('(prefers-reduced-motion: reduce)')
/** [     <=>     ], going from side to side. */
const bar = (tick: number) => { const room = WIDE - 3, at = still.matches ? room >> 1 : room - Math.abs(tick % (2 * room) - room); return `[${' '.repeat(at)}<=>${' '.repeat(room - at)}]` }

/** A sentence that fits in the bubble. */
const short = (s: string) => s.length > 150 ? `${s.slice(0, 147).replace(/\s+\S*$/, '')}...` : s

/** Watches one request, and shows it on the stage: a computer, and what it has to say in a bubble. `tell` says the few things that matter, also to a screen reader; the rest only moves. */
export function watch(who: string, about: string, stage: SpinningAsciiElement, tell: (t: string) => void) {
  const box = stage.parentElement!, ask = $('#ask')!, row = $('#working')!, words = $('#thought')!, name = $('#bubble .title')!, worker = document.createElement('spinning-ascii') as SpinningAsciiElement
  const began = performance.now(); let now: Said = { text: '' }, tick = 0, phase = '', heard = began, shown = 0, built = 0, first = `Asking ${who}...`, line = `${short(about)}? Let me think`, typed = 0, full = 0, minded = false
  const say = (t: string) => { if (t !== phase) tell(phase = t) }
  const step = () => {
    const t = performance.now(), s = Math.floor((t - began) / 1000), count = (now.text.match(/"shape"/g) ?? []).length, opening = !now.thought && !count
    row.textContent = `${bar(tick++)} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
    if (count) say(`${who} is building it, part by part.`)
    else if (now.thought) say(t - began > 45_000 ? `${who} is still thinking about the shape. You can leave this open and come back.` : `${who} is thinking about the shape.`)
    else say(t - heard > 12_000 ? `Nothing back from ${who} yet. It may be busy, or thinking without showing it.` : first)
    // it types what it thinks, and leaves each sentence standing long enough to be read
    if (typed < line.length) { typed = still.matches ? line.length : typed + 4; full = t }
    else if (t - full > (minded ? 1700 : 600)) { const next = short(lately(now.thought ?? '')); if (next && next !== line) { line = next; typed = 0; minded = true } }
    words.textContent = line.slice(0, typed) + (opening && typed >= line.length ? '.'.repeat(1 + (tick >> 2) % 3) : '')
    if (count && t - shown > 1400) { // as long as one figure takes to turn into the next
      const f = soFar(now.text), n = f?.parts.length ?? 0
      if (f && n > built) { if (!built) worker.figure = BUILDS; built = n; shown = t; stage.figure = f; box.classList.add('building') }
    }
    name.textContent = built ? `${count} part${count === 1 ? '' : 's'}` : who.replace('The ', '')
    // it turns a little to and fro, always half towards the bubble
    const yaw = (worker.control as Running | null)?.yaw ?? 0; if (yaw > .85) worker.speed = -1; else if (yaw < .35 || !worker.speed) worker.speed = 1
  }
  worker.id = 'worker'; worker.figure = THINKS; worker.setAttribute('aria-hidden', 'true'); box.append(worker)
  ask.style.minHeight = `${ask.offsetHeight}px`; ask.classList.add('busy'); box.classList.add('busy')
  step(); const timer = setInterval(step, 110)
  return {
    said(next: Said) { now = next; heard = performance.now() },
    /** Another try, from the start. */
    again() { first = 'There was a mistake in the drawing. Having it fixed...'; line = 'Oh, that does not fit together. Once more'; typed = 0; now = { text: '' }; built = 0; heard = performance.now(); box.classList.remove('building'); worker.figure = THINKS },
    stop() { clearInterval(timer); worker.remove(); ask.style.minHeight = ''; ask.classList.remove('busy'); box.classList.remove('busy', 'building') },
  }
}
