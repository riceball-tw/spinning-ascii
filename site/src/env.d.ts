declare namespace App {
  /** How many live examples the page has so far, to give each an id. */
  interface Locals { lives?: number }
}
/** What the scripts of this page say, in its language: see scripts/words.ts. */
declare var words: Record<import('./i18n/ui').LiveKey, string>
// gifenc comes without types; these are the parts used here
declare module 'gifenc' {
  type Palette = number[][]
  type Format = 'rgb565' | 'rgb444' | 'rgba4444'
  export function quantize(rgba: Uint8Array | Uint8ClampedArray, most: number, options?: { format?: Format }): Palette
  export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: Palette, format?: Format): Uint8Array
  export function GIFEncoder(): { writeFrame(index: Uint8Array, width: number, height: number, options: { palette?: Palette; delay?: number; repeat?: number }): void; finish(): void; bytes(): Uint8Array }
}
