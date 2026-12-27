// Makes site/public/promo.mp4 and site/public/card.png. `node promo/make.ts prepare` stops before the rendering, which is enough for a look with HyperFrames.
// Needs `npm install` here and `pnpm install` in site/ (for the typeface), and ffmpeg.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { wav } from './sound.ts'

const here = import.meta.dirname, at = (...f: string[]) => join(here, ...f), out = (f: string) => at('../site/public', f)
for (const [entry, assets] of [['play.ts', 'assets'], ['card/card.ts', 'card/assets']]) {
  mkdirSync(at(assets), { recursive: true })
  copyFileSync(at('../site/node_modules/@fontsource/vt323/files/vt323-latin-400-normal.woff2'), at(assets, 'vt323.woff2'))
  await build({ absWorkingDir: here, entryPoints: [entry], outdir: assets, entryNames: '[name]', bundle: true, format: 'iife', target: 'es2022', logLevel: 'warning', tsconfigRaw: {} })
}
writeFileSync(at('assets/sound.wav'), wav())

if (process.argv[2] !== 'prepare') {
  const hyperframes = (folder: string, ...args: string[]) => execFileSync('npx', ['--yes', 'hyperframes@0.10.76', 'render', ...args], { cwd: at(folder), stdio: 'inherit', env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: '1' } })
  const temp = mkdtempSync(join(tmpdir(), 'promo-')), film = join(temp, 'film.mp4')
  hyperframes('card', '--format', 'png-sequence', '--end', '0.1', '--output', join(temp, 'card'))
  copyFileSync(join(temp, 'card', readdirSync(join(temp, 'card')).filter(f => f.endsWith('.png')).sort()[0]), out('card.png'))
  hyperframes('.', '--quality', 'delivery', '--output', film)
  // Thousands of small letters are hard to pack: a slower second pass brings it under the 10 MB that GitHub takes, and it starts to play before all of it is there.
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', film, '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', out('promo.mp4')], { stdio: 'inherit' })
  rmSync(temp, { recursive: true })
}
