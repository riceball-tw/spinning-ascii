import type { Figure } from 'spinning-ascii'

export const mug: Figure = {
  name: 'mug',
  parts: [
    { shape: 'cylinder', size: [0.4, 1], color: '#e2553d' },
    { shape: 'ring', at: [0.45, 0, 0], turn: [90, 0, 0], size: [0.25, 0.06] },
  ],
}
