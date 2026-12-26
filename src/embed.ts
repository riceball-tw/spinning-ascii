// The engine and the tag, once, with a blank that toEmbed() in engine.ts fills with figures.
import { add, define } from './element.ts'
import type { FigureData } from './types.ts'
declare const __FIGURES__: Record<string, FigureData>
const figures = __FIGURES__
for (const name in figures) add(name, figures[name])
define()
