// Makes everything that is generated:
//   dist/                      the npm package, with its types
//   skills/spin-create/        the engine as plain JavaScript, and embed.js, which one figure is dropped into
//   index.html                 the studio, which opens from disk with nothing to install
import { readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { build, type BuildOptions } from 'esbuild'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { parse } from './src/engine.ts'
import type { Figure } from './src/types.ts'

const at = (f: string) => new URL(f, import.meta.url), read = (f: string) => readFileSync(at(f), 'utf8'), figures: Record<string, Figure> = {}, dir = at('.').pathname
for (const f of readdirSync(at('figures')).filter(f => f.endsWith('.json')).sort()) {
  const r = parse(read(`figures/${f}`)); if (r?.k !== 'scene') { console.error(`figures/${f}\n${r?.k === 'bad' ? r.why : 'not a figure'}`); process.exit(1) }
  const { k, ...figure } = r; figures[(r.name || f.replace('.json', '')).toLowerCase()] = figure as Figure
}
writeFileSync(at('src/figures.ts'), `// Written by build.ts from figures/*.json.\nimport type { Figure } from './types.ts'\nconst figures: Record<string, Figure> = ${JSON.stringify(figures)}\nexport default figures\n`)

rmSync(at('dist'), { recursive: true, force: true })
const all: BuildOptions = { absWorkingDir: dir, bundle: true, target: 'es2022', logLevel: 'warning' }
await Promise.all([
  build({ ...all, entryPoints: ['src/index.ts', 'src/react.ts', 'src/tag.ts', 'src/cli.ts'], outdir: 'dist', format: 'esm', splitting: true, external: ['react', 'node:fs'], chunkNames: 'engine-[hash]' }),
  build({ ...all, entryPoints: ['src/tag.ts'], outfile: 'dist/spinning-ascii.min.js', format: 'iife', minify: true }),
  build({ ...all, entryPoints: ['src/embed.ts'], outfile: 'skills/spin-create/embed.js', format: 'iife', minify: true }),
  build({ ...all, entryPoints: ['src/engine.ts'], outfile: 'skills/spin-create/engine.mjs', format: 'esm', charset: 'utf8' }),
  promisify(execFile)(process.execPath, [at('node_modules/typescript/bin/tsc').pathname, '-p', 'tsconfig.types.json'], { cwd: dir }).catch(e => { console.error(e.stdout); process.exit(1) }),
])

// Types: only the public ones, pointing at each other as .js, which every version of TypeScript understands.
for (const f of ['controls', 'engine', 'figures']) rmSync(at(`dist/${f}.d.ts`))
for (const f of readdirSync(at('dist')).filter(f => f.endsWith('.d.ts'))) writeFileSync(at(`dist/${f}`), read(`dist/${f}`).replace(/(['"]\.\/[\w-]+)\.ts(['"])/g, '$1.js$2'))

const fill: Record<string, string> = { ENGINE: read('skills/spin-create/engine.mjs').trim() + '\nglobalThis.spin = { mount, parse, toPage, toScript, toEmbed, toTag, rasterText, rasterImage, GROUNDS }',
  EMBED: read('skills/spin-create/embed.js').trim(), FIGURES: JSON.stringify(figures).replace(/</g, '\\u003c'), FORMAT: read('skills/spin-create/format.md').trim() }
if (/<\/script/i.test(fill.EMBED + fill.FORMAT + fill.ENGINE)) throw new Error('a closing script tag would cut the page short')
writeFileSync(at('index.html'), read('src/studio.html').replace(/\/\*(ENGINE|EMBED|FIGURES|FORMAT)\*\//g, (_, k: string) => fill[k]))
console.log(`Built with ${Object.keys(figures).join(', ') || 'no figures'}`)
