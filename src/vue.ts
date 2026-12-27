import { h, type FunctionalComponent, type HTMLAttributes } from 'vue'
import type { SpinningAsciiAttributes } from './tag.ts'
import './tag.ts'

export interface SpinningAsciiProps extends SpinningAsciiAttributes, /* @vue-ignore */ Omit<HTMLAttributes, 'innerHTML'> {}

// <SpinningAscii figure="cat" /> is the tag, with nothing to set in the compiler's options. A ref on it holds the tag itself.
export const SpinningAscii: FunctionalComponent<SpinningAsciiProps> = (_, { attrs }) => h('spinning-ascii', attrs)
SpinningAscii.inheritAttrs = false
export default SpinningAscii
export { add, names } from './tag.ts'
