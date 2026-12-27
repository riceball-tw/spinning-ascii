'use client'
import { createElement, forwardRef, useEffect, useRef, type CSSProperties, type HTMLAttributes } from 'react'
import './index.ts' // the built-in figures
import { mount, toTag, type Running } from './engine.ts'
import { controls as panel } from './controls.ts'
import type { Input, Options } from './types.ts'

export interface SpinningAsciiProps extends Options, Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'style'> {
  figure?: Input
  /** The accessible name. */
  label?: string
  /** Shows an Adjust button that opens the settings and gives the code to keep. */
  controls?: boolean
  /** Colours go here, or in any stylesheet. */
  style?: CSSProperties & { '--ascii-color'?: string; '--ascii-ground'?: string }
}

// <SpinningAscii figure="cat" />. Takes every <div> attribute too, and fills its parent's width at 5:4.
// Colours are CSS: --ascii-color and --ascii-ground, on it or on anything above it.
export const SpinningAscii = forwardRef<HTMLDivElement, SpinningAsciiProps>(function SpinningAscii({ figure = 'tree', chars, cell, speed, bounce, label, controls = false, style, ...rest }, ref) {
  const box = useRef<HTMLDivElement>(null), fig = useRef<Running>(null), shown = useRef<string>(null), now = useRef(figure), key = typeof figure === 'string' ? figure : JSON.stringify(figure)
  now.current = figure
  useEffect(() => {
    const running = fig.current = mount(box.current!, figure, { chars, cell, speed, bounce }); shown.current = key
    return () => { running.destroy(); fig.current = null }
  }, [])
  useEffect(() => { if (fig.current && shown.current !== key) { shown.current = key; fig.current.set(figure) } }, [key])
  useEffect(() => { fig.current?.update({ chars, cell, speed, bounce }) }, [chars, cell, speed, bounce])
  useEffect(() => {
    if (!controls || !fig.current) return
    const outer = box.current!.parentElement!, p = panel(fig.current, { place: outer, target: outer, code: o => toTag(now.current, o, true) }); return () => p.remove()
  }, [!!controls])
  const name = typeof figure === 'string' ? figure : 'name' in figure && figure.name || 'figure'
  return createElement('div', { ...rest, ref, style: { position: 'relative', aspectRatio: '5 / 4', ...style } },
    createElement('div', { ref: box, role: 'img', 'aria-label': label ?? `${name}, spinning, drawn in characters`, style: { position: 'absolute', inset: 0 } }))
})
export default SpinningAscii
