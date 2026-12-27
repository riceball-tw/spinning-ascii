import { SpinningAscii } from 'spinning-ascii/react'
import lighthouse from './lighthouse.json'

export function Lighthouse() {
  return <SpinningAscii figure={lighthouse} label="Our lighthouse" />
}
