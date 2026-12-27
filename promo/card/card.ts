// The picture a chat shows for a link to the site: the last frame of the film, set again for a small screen.
import { figure, GROUNDS, print, soft, text } from '../screen.ts'

const x = document.querySelector('canvas')!.getContext('2d')!, g = GROUNDS.spruce, left = 56
document.fonts.load('30px VT323').then(() => {
  x.fillStyle = g.ground; x.fillRect(0, 0, 1200, 630)
  figure(x, 'ufo', { x: 558, y: 112, w: 642, h: 516 }, 6, 1, g, { yaw: .3 })
  print(x, 'SPINNING', left, 46, 14, g.ink); print(x, 'ASCII', left, 46 + 14 * 1.6 * 8.4, 14, g.ink)
  text(x, '3D objects', left, 430, 18, g.ink); text(x, 'for any web page', left, 470, 18, g.ink)
  text(x, '>', left, 546, 18, soft(g)); text(x, '/spin-create a', left + 36, 546, 18, g.ink); text(x, 'ufo', left + 36 + 15 * 18, 546, 18, '#ffc46b')
  x.fillStyle = g.ink; x.fillRect(left + 36 + 18 * 18 + 3, 549, 16, 32)
})
