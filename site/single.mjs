// The studio as one file, ../index.html: it opens from disk with nothing to install, and it is what runs on claude.ai.
// Made from the page Astro has built, with its script, styles, typeface and icon put inside.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild' // the library's own

const at = f => new URL(f, import.meta.url), read = f => readFileSync(at(f), 'utf8'), BASE = '/spinning-ascii/', HOME = 'https://riceball-tw.github.io/spinning-ascii/', REPO = 'https://github.com/riceball-tw/spinning-ascii'
const dist = at('dist/').pathname, served = { name: 'served', setup(b) {
  b.onResolve({ filter: /^\/spinning-ascii\// }, a => ({ path: dist + a.path.slice(BASE.length) }))
  b.onLoad({ filter: /\.js$/ }, a => ({ contents: readFileSync(a.path, 'utf8').replace(/__vite__mapDeps\(\[[\d,]*\]\)/g, '[]') })) // every part is in the file, so there is nothing to fetch ahead
} }
const pack = async (contents, loader) => { const { outputFiles } = await build({ stdin: { contents, loader, resolveDir: dist }, bundle: true, minify: true, write: false, format: 'esm', target: 'es2022', charset: 'utf8', loader: { '.woff2': 'dataurl' }, plugins: [served], logLevel: 'warning' }); return outputFiles[0].text.trim() }

let page = read('dist/studio/index.html')
const take = (what, pattern, most = 1) => { const found = [...page.matchAll(pattern)]; if (!found.length || found.length > most) throw new Error(`The studio has ${found.length} of: ${what}`); page = page.replace(pattern, ''); return found.map(f => f[1]) }

const scripts = [...page.matchAll(/<script type="module"(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)].map(([, src, code]) => src ? `import ${JSON.stringify(src)}` : code)
page = page.replace(/<script type="module"[^>]*>[\s\S]*?<\/script>/g, '')
const styles = [...page.matchAll(/<link rel="stylesheet" href="([^"]+)"[^>]*>/g)].map(m => `@import ${JSON.stringify(m[1])};`)
page = page.replace(/<link rel="stylesheet"[^>]*>/g, '')
take('typeface', /<link rel="preload"([^>]*)>/g); take('icon', /<link rel="icon"([^>]*)>/g); take('address', /<link rel="canonical"([^>]*)>/g); take('other languages', /<link rel="alternate"([^>]*)>/g, 9); take('ways to them', /(<a class="language"[^>]*>[^<]*<\/a>\s*)/g, 8)
// there is no site around this copy: the ways out lead to the source, and links to share lead to the studio on the site
take('pages', /(<a href="\/spinning-ascii\/[^"]*"(?: aria-current="page")?>(?:Home|Docs|Figures|Make|Studio)<\/a>\s*)/g, 5)
page = page.replace(`<a href="${BASE}" class="name">`, `<a href="${REPO}" class="name">`).replace('<html lang="en">', `<html lang="en" data-home="${HOME}studio/">`)
if (/(?:href|src)="\/spinning-ascii/.test(page)) throw new Error(`The studio still points at the site: ${page.match(/.{40}(?:href|src)="\/spinning-ascii.{60}/)}`)

const [js, css] = await Promise.all([pack(scripts.join('\n'), 'js'), pack(styles.join('\n'), 'css')]), icon = `data:image/svg+xml;base64,${Buffer.from(read('dist/icon.svg')).toString('base64')}`
const engine = createHash('sha256').update(read('../skills/spin-create/embed.js')).digest('hex').slice(0, 16) // the tests use it to tell when this file is behind
// what claude.ai's search knows about it
const about = 'A studio that turns whatever you type into a spinning 3D object drawn in ASCII characters. Type a word, an emoji, a list of numbers or a figure name such as tree, cat or computer, or drop a picture. For anything else, Claude builds the object from a description and changes it on request. Change its colours, letters, size, speed and bounce, then put it on a site, or download it as a GIF, a web page or a terminal program. It looks like an old terminal, in the spirit of donut.c.'
page = page.replace('</title>', () => `</title><meta name="claude:search" content="${about}">`)
page = page.replace('</head>', () => `<link rel="icon" href="${icon}"><style>${css}</style></head>`).replace('</body>', () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script></body>`).replace('<!DOCTYPE html>', `<!DOCTYPE html>\n<!-- Made by site/single.mjs, with engine ${engine}. -->`)
writeFileSync(at('../index.html'), page)
console.log(`The studio in one file: index.html, ${Math.round(page.length / 1024)} KB`)
