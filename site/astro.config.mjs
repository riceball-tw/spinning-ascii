import { fileURLToPath } from 'node:url'
import { defineConfig } from 'astro/config'
import { satteri } from '@astrojs/markdown-satteri'
import mdx from '@astrojs/mdx'
import { frame, theme } from './src/code.ts'

export default defineConfig({
  site: 'https://riceball-tw.github.io',
  base: '/spinning-ascii',
  integrations: [mdx()],
  // attributes: a heading may bring its own address, as in ## 設定 {#settings}, and so has the same one in every language
  markdown: { processor: satteri({ features: { attributes: true } }), shikiConfig: { theme, transformers: [frame] } },
  devToolbar: { enabled: false },
  vite: {
    server: { fs: { allow: ['..'] } }, // the library is one folder up
    resolve: { alias: [['spinning-ascii/tag', 'tag'], ['spinning-ascii', 'index']].map(([find, file]) => ({ find: new RegExp(`^${find}$`), replacement: fileURLToPath(new URL(`../src/${file}.ts`, import.meta.url)) })) }, // straight from its source, so a page never holds two engines
  },
})
