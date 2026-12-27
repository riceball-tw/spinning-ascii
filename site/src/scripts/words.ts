// What a script says, in the language of its page. The page brings the words, and only its own: see layouts/Page.astro.
import { fill } from '../i18n/fill'
import type { LiveKey } from '../i18n/ui'

export const t = (key: LiveKey, values?: Record<string, string | number>) => fill(words[key], values)
/** The same for a number of things, for a language that says "1 part" and "2 parts". */
export const many = (key: LiveKey extends infer K ? K extends `${infer Start}.one` ? Start : never : never, count: number) => t(`${key}.${count === 1 ? 'one' : 'many'}`, { count })
