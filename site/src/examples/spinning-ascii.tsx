import { createElement, type CSSProperties, type HTMLAttributes } from 'react'

type Props = Omit<HTMLAttributes<HTMLElement>, 'style'> & {
  figure: string
  style?: CSSProperties & { [name: `--${string}`]: string }
  chars?: string
  cell?: number
  speed?: number
  bounce?: boolean | number
  controls?: boolean
}
export const SpinningAscii = (props: Props) => createElement('spinning-ascii', props)
