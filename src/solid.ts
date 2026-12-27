// The tag, and what Solid's JSX has to know to accept it. Its types are in '@solidjs/web' since Solid 2, and were in 'solid-js' before.
// Solid 2 writes attributes, which hold only text, so a figure of your own goes in as prop:figure. Solid 1 takes that too.
import type {} from 'solid-js'
// @ts-ignore: not there before Solid 2
import type {} from '@solidjs/web'
import type { SpinningAsciiAttributes, SpinningAsciiElement } from './tag.ts'
import type { Input } from './types.ts'
export * from './tag.ts'

declare module 'solid-js' {
  namespace JSX { interface HTMLAttributes<T> {} interface IntrinsicElements { 'spinning-ascii': HTMLAttributes<SpinningAsciiElement> & SpinningAsciiAttributes & { 'prop:figure'?: Input } } }
}
// @ts-ignore: not there before Solid 2
declare module '@solidjs/web' {
  namespace JSX { interface HTMLAttributes<T> {} interface IntrinsicElements { 'spinning-ascii': HTMLAttributes<SpinningAsciiElement> & Omit<SpinningAsciiAttributes, 'figure'> & { figure?: string; 'prop:figure'?: Input } } }
}
