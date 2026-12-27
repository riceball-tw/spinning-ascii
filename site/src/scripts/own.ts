import type { Input } from 'spinning-ascii'
import { FIGURES, GROUNDS, parse } from '../../../src/engine.ts'

/** The ground a figure was drawn for: its own, or one that suits any. */
export function ownGround(what: Input): string {
  const p = typeof what === 'string' ? parse(what) : what, own = !p ? '' : 'parts' in p ? p.ground : 'k' in p && p.k === 'figure' ? FIGURES[p.name]().ground : 'k' in p && p.k === 'bars' ? 'cobalt' : ''
  return own && Object.hasOwn(GROUNDS, own) ? own : 'coal'
}
