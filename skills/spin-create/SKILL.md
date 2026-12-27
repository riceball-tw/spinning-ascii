---
name: spin-create
description: Use when someone wants a spinning 3D object drawn in ASCII, on their site or on its own, or runs /spin-create with an idea ("a computer", "a rocket in my hero section", "our coffee machine"). Writes the object as a small JSON figure, checks it from six sides, and puts it in their web page as a <spinning-ascii> tag. Also use to change a figure, its colour, speed or letters, or to add another one.
argument-hint: "[thing to build] [how it should look] [where to put it]"
---

# Build a spinning ASCII figure

You write one small file for each figure, `<name>.json`. The engine and `make.mjs` are in this skill's folder and stay as they are; if something looks wrong, change the figure.

## 1. Decide where it lives

Keep one folder of figures for the whole site. `make.mjs` turns every figure in it into a single `spinning-ascii.js`, with the engine inside once, so a second figure adds about 1 KB. Never make a second folder or a second `spinning-ascii.js` for the same site.

- The folder already exists: use it.
- `spinning-ascii` is in the project's `package.json`: use the package instead (step 4) and put the JSON with the project's components.
- A site with a public or static folder (Next, Vite, Astro, plain HTML): `<public folder>/spinning-ascii/`, or `spinning-ascii/` beside the HTML when there is no such folder.
- No site: a folder `spinning-ascii/` in the working directory.

## 2. Decide what it is

Read `format.md`. Say in one line what you will build and the two or three features that make it recognisable. Only ask first when the idea could mean very different objects ("a bank": the building, or a piggy bank?). If they gave a photo or a drawing, take the proportions, the parts and the colours from it.

On a site, the figure is normally see-through and sits on the page's own background, so choose colours that differ in brightness from that background, and set `ground` to the named ground nearest to it, or nearest to the figure's own box if it gets one. If the site has both a light and a dark look, choose mid-bright colours with some strength to them and set `ground` to the look visitors get by default; the engine shifts any colour that would vanish on the other one.

**How it looks is not part of the object.** Colours come from the site's CSS, and speed, letters, size and bounce are attributes on the tag, so the same figure can look different in two places and changing it needs no rebuild. Sort the request into the two:

| they say | write |
| --- | --- |
| one colour, monochrome, in our brand colour | `--ascii-color: var(--accent)`, using the site's own variable when there is one, or any CSS colour |
| black and white, same as the text | `--ascii-color: currentColor` |
| on a dark box, on blue | `--ascii-ground: #0b1736`; go much darker or much lighter than the figure's colour, in the site's light and dark look both |
| slower, faster, not moving, the other way | `speed="0.4"`, `speed="2"`, `speed="0"`, `speed="-1"` |
| bigger or chunkier letters, finer detail | `cell="10"`, `cell="4"` |
| bouncing, pulsing, jumping out, like an old advert | `bounce`, gently `bounce="0.5"` |
| only 0 and 1, only lines, our name | `chars="binary"`, `chars="lines"`, `chars="ACME "` |

Put the variables in the site's own stylesheet, beside its other variables: on `:root` when they hold for every figure, on a class or a section when they do not. With neither set, a figure keeps its own colours and is see-through.

"Make the roof red" is about the object: change the JSON. For one colour, still give the parts colours of different brightness, because brightness is what then tells them apart, and check with `--color`.

## 3. Write and check

1. Write `<folder>/<name>.json`. The file's name is the name used in the page: lowercase, hyphens for spaces.
2. Run `node <this skill's folder>/make.mjs <folder>/<name>.json`. It lists what is wrong with the JSON by part number, or writes `<name>-look.png`, `preview.html` and `spinning-ascii.js`. If it will be shown in one colour, add `--color "#ff6600"` (the hex value, also when the tag will use a variable).
3. Open `<name>-look.png` and answer honestly:
   - **Small:** covering the name, would a stranger know what it is from the small picture?
   - **Every side:** is anything floating, sunk in, missing or see-through from the side, the back or above?
   - **Colour:** does every part stand apart from its neighbour and from the ground? The command warns about colours close to the ground; ignore it for a part that sits on another part, such as a pupil on an eye.
   - **Proportion:** are the features from step 2 the first thing you see?
4. Fix what fails and run it again. Two or three rounds are normal. If you cannot view images, judge from the text drawing the command prints, and say so.

## 4. Put it in the page

If they said where, do it. If there is a site but they did not say, propose one place and ask.

**Any page.** Load the file once, then use the tag as often as you like:

```html
<script src="/spinning-ascii/spinning-ascii.js" defer></script>
<spinning-ascii figure="rocket"></spinning-ascii>
```

**React, Vue, Svelte, Angular and every other framework** can load it the same way from the public folder: the tag is a web component, so write it in any template and use the figure's name. Some want one thing more:

| the project uses | add |
| --- | --- |
| Vue, Nuxt | `isCustomElement: tag => tag === 'spinning-ascii'` in the template's `compilerOptions`: in the Vue plugin's `template`, or under `vue` in `nuxt.config` |
| Angular | `schemas: [CUSTOM_ELEMENTS_SCHEMA]` on the component |
| Solid or Preact with TypeScript | the types below, in a `.d.ts` file |
| Svelte, Astro, Lit, htmx, Alpine, Rails, Laravel, WordPress and the like | nothing |

```ts
import 'solid-js'   // for Solid 2 '@solidjs/web', for Preact 'preact', here and in the next line
declare module 'solid-js' { namespace JSX { interface IntrinsicElements { 'spinning-ascii': any } } }
```

In React with TypeScript, one small wrapper keeps the types happy:

```tsx
import { createElement, type CSSProperties, type HTMLAttributes } from 'react'
type Props = Omit<HTMLAttributes<HTMLElement>, 'style'> & { figure: string; style?: CSSProperties & { [v: `--${string}`]: string }; chars?: string; cell?: number; speed?: number; bounce?: boolean | number; controls?: boolean }
export const SpinningAscii = (props: Props) => createElement('spinning-ascii', props)
```

**With the npm package**, no script is needed. In React: `import { SpinningAscii } from 'spinning-ascii/react'` and `<SpinningAscii figure={rocket} />`, where `rocket` is the imported JSON (`import rocket from './rocket.json'`; TypeScript accepts it as it is, with `resolveJsonModule` on). In Vue the same from `spinning-ascii/vue`. For Svelte, Solid and Preact import `spinning-ascii/svelte`, `/solid` or `/preact`, which bring the tag and its types; everywhere else `spinning-ascii/tag`. Then `add('rocket', rocket)`, exported by all of them but React's, makes the name known to the tag.

Use the path the site's other files use: `/spinning-ascii/…` from a public folder, a relative one for pages opened from disk.

It fills the width it is given at 5:4. Size it with ordinary CSS (`width`, `height`, `aspect-ratio`); a tall object wants `aspect-ratio: 4 / 5`, or it looks small on a phone. Under about 130px wide there are too few characters to tell what it is. Colours are CSS variables, set on the tag or on anything above it, and they follow the site's dark mode and hover like any other variable:

```css
:root { --ascii-color: var(--accent) }          /* every figure in one colour */
.hero { --ascii-ground: #101820 }               /* a background, in the hero only */
.logo { --ascii-color: initial }                /* this one keeps its own colours */
a:hover { --ascii-color: tomato }
```

The rest are attributes, all optional:

| attribute | |
| --- | --- |
| `speed` | 1 is normal, 0 holds still with its front to the viewer, below 0 turns the other way |
| `cell` | width of a character in pixels; by default 4 to 7, to suit the size |
| `chars` | `all`, `classic`, `lines`, `binary`, or the characters to use |
| `bounce` | grows and shrinks between full and about two thirds of its size; `0.5` half as far, `2` twice as far |
| `label` | what a screen reader says |
| `controls` | an Adjust button on the figure that opens the settings, colours included, and shows the finished tag to copy |

`figure` also takes plain words (`figure="hello"`), numbers (`figure="mon 3, tue 5"`) and `tree`, `donut`, `planet`, `heart`, `helix`.

If the project can be run, look at the page itself before saying it is done, wide and at phone width, light and dark if it has both. The figure is drawn on animation frames, so give a screenshot tool a second of real time; headless Chrome's `--virtual-time-budget` shows an empty box.

## 5. Hand over

Say what you built and which file holds the tag, with the settings you gave it. Then the two ways to change it: tell you ("slower", "all in orange"), or open `preview.html`, press **Adjust**, try things and copy the tag. Do not leave `controls` on the site unless they want visitors to have it.

Delete `<name>-look.png`. Keep the JSON, which is the source of the figure. `preview.html` is only for them: say it can be deleted, and should not go live. For a terminal version, run `make.mjs` with `--terminal`.

## Changes and more figures

A change of colour is an edit to the site's CSS, and of speed, letters or size to the tag; nothing is rebuilt. For the object itself, edit or add the JSON in the same folder, run `make.mjs` again, and look again. Nothing in the page changes except a new tag for a new figure.
