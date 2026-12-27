# spinning-ascii

![A cat, a computer, a coffee machine and a double helix, spinning, drawn in coloured characters](assets/figures.gif)

Spinning 3D objects drawn in ASCII, for any web page. Drag to spin, hover to pull them apart. Use a built-in one, or describe a new one to an AI.

```html
<spinning-ascii figure="cat"></spinning-ascii>
```

No dependencies, about 21 KB gzipped for the engine and about 1 KB for each figure.

## One prompt, any object

Add the skill to your coding agent (Claude Code, Cursor, Codex and others):

```sh
npx skills add riceball-tw/spinning-ascii
```

Then ask:

```
/spin-create a lighthouse, in my hero section
```

Say how it should look too: `/spin-create a lighthouse, all in our accent colour, turning slowly`. Colours come from your CSS, and speed, letters, size and bounce are attributes on the tag, so one figure can look different in two places and changing it needs no rebuild.

The agent writes the object as a small JSON file, looks at it from six sides, fixes it, and puts the tag in your page. There is nothing to install. All your figures go into **one** `spinning-ascii.js`, with the engine in it once, so ten figures cost about 26 KB, not ten engines.

No coding agent? Open [the studio](https://riceball-tw.github.io/spinning-ascii/studio/), type the thing, and press **build it as an object**. Sign in to OpenRouter, where some AIs are free, and it is drawn on the spot. Or copy the prompt, give it to any AI you already use, and paste the answer back; that also works in `index.html`, the same studio as one file. The studio also turns what is on show into a link to share, a GIF, a web page, a terminal program or one tag for your site.

## As a package

For a site with a build step, or to use the built-in figures by name.

Not on npm yet. Until it is, use the skill above, or clone this repository, run `npm install && npm pack`, and install the file that makes. Afterwards:

```sh
npm i spinning-ascii
```

```tsx
import { SpinningAscii } from 'spinning-ascii/react'   // React 18 or later; safe to render on a server
<SpinningAscii figure="cat" />
<SpinningAscii figure={myFigureJson} speed={0.5} style={{ '--ascii-color': 'var(--accent)' }} />
```

`<spinning-ascii>` is a web component, so it needs no framework and works in all of them. There is one import for each, which loads the tag and brings its types:

| You use | Import | A figure of your own |
| --- | --- | --- |
| React, Next | `import { SpinningAscii } from 'spinning-ascii/react'` | `<SpinningAscii figure={mug} />` |
| Vue, Nuxt | `import { SpinningAscii } from 'spinning-ascii/vue'` | `<SpinningAscii :figure="mug" />` |
| Svelte, SvelteKit | `import 'spinning-ascii/svelte'` | `<spinning-ascii figure={mug}></spinning-ascii>` |
| Solid | `import 'spinning-ascii/solid'` | `<spinning-ascii prop:figure={mug} />` |
| Preact | `import 'spinning-ascii/preact'` | `<spinning-ascii figure={mug} />` |
| Angular, with `CUSTOM_ELEMENTS_SCHEMA` | `import 'spinning-ascii/tag'` | `<spinning-ascii [figure]="mug"></spinning-ascii>` |
| Lit | `import 'spinning-ascii/tag'` | `<spinning-ascii .figure=${mug}></spinning-ascii>` |
| Anything else | `import 'spinning-ascii/tag'` | `add('mug', mug)`, then `<spinning-ascii figure="mug">` |

Or by hand:

```js
import { mount } from 'spinning-ascii'
const fig = mount(document.getElementById('box'), 'cat')
fig.set('donut'); fig.update({ speed: 2 }); fig.destroy()
```

In a terminal: `npx spinning-ascii cat`, with `--ground cobalt` or `--bounce` if you like.

### TypeScript

Types come with the package. A figure your agent made can be imported as it is, and one you write yourself is checked shape by shape:

```tsx
import lighthouse from './lighthouse.json'              // needs "resolveJsonModule": true
<SpinningAscii figure={lighthouse} />

import type { Figure } from 'spinning-ascii'
const mug: Figure = { parts: [{ shape: 'cylinder', size: [0.4, 1], color: '#e2553d' }] }
```

## What `figure` can be

| You give it | You get |
| --- | --- |
| `cat` `computer` `rocket` `tree` `donut` … | a built-in figure: `tree`, `donut`, `planet`, `heart`, `helix` and [the ones in this folder](figures) |
| any other words, any script, any emoji | the letters as a solid block |
| `mon 3, tue 5, wed 9` | one pillar per number |
| figure JSON | [any object](skills/spin-create/format.md) |

From a picture: `mount(box, fromImage(img))`. A logo is cut out and given depth; a photo becomes a relief.

## Colours

Two CSS variables, set on the figure or on anything above it, so they can point at the ones your site already has:

```css
:root   { --ascii-color: var(--accent) }   /* every figure in one colour */
.hero   { --ascii-ground: #101820 }        /* a background, here only */
.footer { --ascii-color: currentColor }    /* same as the text */
.logo   { --ascii-color: initial }         /* back to its own colours */
a:hover { --ascii-color: tomato }
```

| | |
| --- | --- |
| `--ascii-color` | one colour for the whole figure. Not set: the figure's own colours |
| `--ascii-ground` | the background. Not set: see-through, with colours adjusted to stay visible on the page behind it |

Any CSS colour works, `color-mix()` and `light-dark()` included. Dark mode and hover need nothing extra.

## Options

The same names everywhere: attributes on the tag, props in React, options for `mount`. To find the ones you like, add `controls`, press **Adjust** on the figure, and copy the code it shows:

```html
<spinning-ascii figure="cat" controls></spinning-ascii>
<spinning-ascii figure="cat" speed="0.4" style="--ascii-color: #ff6600"></spinning-ascii>
```

| | |
| --- | --- |
| `speed` | 1 is normal, 0 holds still, below 0 turns the other way |
| `cell` | width of one character in pixels; by default 4 to 7, to suit the size |
| `chars` | `all`, `classic`, `lines`, `binary`, or the characters to use |
| `bounce` | grows and shrinks, like the words of an old advert; `0.5` half as far, `2` twice as far |
| `label` | the accessible name |
| `controls` | an Adjust button on the figure: change these and the colours by hand, then copy the code |

It fills its parent's width at 5:4; size it with CSS. A figure is built when it comes near the screen and does no work off it, several on screen share a time budget, and `prefers-reduced-motion` holds them still.

## How it works

`input → recipe → cloud → characters`, all in `src/engine.ts`. A recipe is small JSON. A cloud is tens of thousands of surface points with normals and colours. Each character cell is split into eight parts, and the character whose own shape best matches the light in them is drawn, which keeps edges sharp.

## Working on it

Written in TypeScript; needs Node 22.18 or later to work on, 18 or later to use. `npm install`, then `npm run build` and `npm test`, which checks the types too. Vue, Svelte, Solid and Preact are installed only for that, and none of them ends up in the package. The build writes `dist/` (the package and its types) and the skill's copies of the engine. To add a built-in figure, save its JSON in `figures/` and build.

The website is in `site/`, made with Astro: `pnpm install` and `pnpm dev` there. Its studio is also written to `index.html` as one file that opens from disk: `npm run site`.

The card that a link to the site shows and the 20 second film are made in `promo/`, from the library itself, with [HyperFrames](https://hyperframes.heygen.com). `npm run promo` writes both to `site/public/`; it needs `pnpm install` in `site/`, a Mac for the same typeface in the figures, and ffmpeg. The film is not in git, because every new one would stay in the history. It is kept with the release `promo-film`, where the site's workflow takes it from: `gh release upload promo-film site/public/promo.mp4 --clobber` puts a new one there, for the next deploy.

## Licence

MIT
