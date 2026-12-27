import { fileURLToPath } from 'node:url'
import { defineConfig } from 'astro/config'
import mdx from '@astrojs/mdx'
import { frame, theme } from './src/code.ts'

export default defineConfig({
  site: 'https://riceball-tw.github.io',
  base: '/spinning-ascii',
  integrations: [mdx()],
  markdown: { shikiConfig: { theme, transformers: [frame] } },
  devToolbar: { enabled: false },
  vite: {
    server: { fs: { allow: ['..'] } }, // the library is one folder up
    resolve: { alias: [['spinning-ascii/tag', 'tag'], ['spinning-ascii', 'index']].map(([find, file]) => ({ find: new RegExp(`^${find}$`), replacement: fileURLToPath(new URL(`../src/${file}.ts`, import.meta.url)) })) }, // straight from its source, so a page never holds two engines
  },
})
