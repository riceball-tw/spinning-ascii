// Puts the film on the page for HyperFrames, which asks for one moment after another.
import { draw } from './film.ts'

type Seek = CustomEvent<{ time: number; waitUntil?(done: Promise<unknown>): void }>
const x = document.querySelector('canvas')!.getContext('2d')!, ready = document.fonts.load('30px VT323'), hf = (window as { __hf?: { buildReady?: Record<string, Promise<unknown>> } }).__hf ??= {};
(hf.buildReady ??= {}).film = ready
let loaded = false
addEventListener('hf-seek', e => { const { time, waitUntil } = (e as Seek).detail; if (loaded) draw(x, time); else waitUntil?.(ready.then(() => draw(x, time))) })
ready.then(() => { loaded = true; draw(x, 0) })
