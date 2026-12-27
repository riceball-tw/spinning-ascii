// The tag, and what Preact's JSX has to know to accept it.
import type { HTMLAttributes } from 'preact'
import type { SpinningAsciiAttributes, SpinningAsciiElement } from './tag.ts'
export * from './tag.ts'

declare module 'preact' {
  namespace JSX { interface IntrinsicElements { 'spinning-ascii': Omit<HTMLAttributes<SpinningAsciiElement>, 'label'> & SpinningAsciiAttributes } }
}
