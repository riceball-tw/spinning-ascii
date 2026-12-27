// One figure that fills its window, for an iframe on a page that allows no scripts. The address says what to show, as in a link to the studio.
import 'spinning-ascii/tag'
import { GROUNDS } from '../../../src/engine.ts'
import { $ } from './dom'
import { fromLink } from './link'
import { ownGround } from './own'

const figure = $<HTMLElementTagNameMap['spinning-ascii']>('spinning-ascii')!
async function open() {
  const came = await fromLink(location.hash), what = came?.what ?? 'tree', { theme, color, chars, cell, speed, bounce } = came?.look ?? {}, { ground, ink } = GROUNDS[theme ?? ownGround(what)]
  document.body.style.background = ground; document.body.style.color = ink; figure.style.setProperty('--ascii-color', color ?? '')
  Object.assign(figure, { chars, cell, speed, bounce, figure: what, label: typeof what === 'object' && 'k' in what ? 'a picture, spinning, drawn in characters' : undefined })
}
onhashchange = open
open()
