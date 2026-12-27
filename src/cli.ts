#!/usr/bin/env node
// Spins something in the terminal:  spinning-ascii cat  |  spinning-ascii rocket.json  |  spinning-ascii "mon 3, tue 5"
// --ground cobalt sets the background, --bounce makes it grow and shrink.
import { readFileSync } from 'node:fs'
import { names } from './index.ts'
import { parse, play, GROUNDS } from './engine.ts'

const stop = (why: string): never => { console.error(why); process.exit(1) }
const args = process.argv.slice(2), flag = args.indexOf('--ground'), ground = flag < 0 ? undefined : args.splice(flag, 2)[1], hop = args.indexOf('--bounce'), bounce = hop >= 0 && !!args.splice(hop, 1)
if (ground && !Object.hasOwn(GROUNDS, ground)) stop(`Unknown ground "${ground}". Try: ${Object.keys(GROUNDS).join(', ')}`)
const word = args.join(' ') || 'tree', known = names.find(n => n === word.toLowerCase().replaceAll('-', ' '))
const recipe = parse(/\.json$/.test(word) ? readFileSync(word, 'utf8') : known || word)
if (!recipe || recipe.k === 'text') stop(`Letters need a font, which a terminal program does not have. Here you can spin ${names.join(', ')}, a figure's .json file, or a list of numbers.`)
else if (recipe.k === 'bad') stop(recipe.why)
else play(recipe, { ground, bounce })
