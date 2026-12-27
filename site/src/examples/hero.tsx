import { SpinningAscii } from 'spinning-ascii/react'

export function Hero() {
  return (
    <SpinningAscii
      figure="cat"
      speed={0.5}
      style={{ '--ascii-color': 'var(--accent)' }}
    />
  )
}
