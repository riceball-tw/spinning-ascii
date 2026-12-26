import * as engine from './engine.ts'
import { controls as panel } from './controls.ts'
import written from './figures.ts'
import type { Control, Figure, FigureData, Input, Mask, Options } from './types.ts'

for (const [name, figure] of Object.entries(written)) engine.add(name, figure)

/** Every built-in figure, by the name you can pass as `figure`. */
export const names: string[] = [...Object.keys(engine.FIGURES), ...Object.keys(written)]

/** Spins a figure inside an element, filling it. */
export const mount: (element: HTMLElement, figure: Input, options?: Options) => Control = engine.mount
/** Makes a figure known by name everywhere. */
export const add: (name: string, figure: Figure | FigureData) => void = engine.add
/** What is wrong with a figure, in plain words. Empty when it is fine. */
export const check: (figure: unknown) => string[] = engine.check
/** Turns a picture into something mount() can spin: a logo gets depth, a photo becomes a relief. Null when the picture is empty. */
export const fromImage: (image: HTMLImageElement | HTMLCanvasElement | ImageBitmap) => Mask | null = engine.rasterImage
/** The <spinning-ascii> tag for a figure and its settings, or with `jsx` the React component. */
export const toTag: (figure: Input, options?: Options, jsx?: boolean) => string = engine.toTag
/** Puts an Adjust button on a figure. It opens the settings and shows the code to keep. */
export const controls = (figure: Control): { remove(): void } => panel(figure as engine.Running)

export type * from './types.ts'
