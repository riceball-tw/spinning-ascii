// The tag, and what Svelte has to know to check and complete it.
import type {} from 'svelte/elements'
import type { SpinningAsciiAttributes, SpinningAsciiElement } from './tag.ts'
export * from './tag.ts'

declare module 'svelte/elements' {
  interface SvelteHTMLElements { 'spinning-ascii': HTMLAttributes<SpinningAsciiElement> & SpinningAsciiAttributes }
}
