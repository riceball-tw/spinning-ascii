import { fill } from './fill'
import { defaultLang, languages, ui, type LanguageKey, type LiveKey, type TranslationKey } from './ui'

export { getLangFromUrl, getPathFromUrl, useTranslatedPath } from './path'

export const useTranslations = (lang: LanguageKey) => (key: TranslationKey, values?: Record<string, string | number>) => fill(ui[lang][key], values)
/** For a page at [...lang]: itself, once for each language. */
export const everyLanguage = () => Object.keys(languages).map(lang => ({ params: { lang: lang === defaultLang ? undefined : lang } }))

/** What the scripts of a page need to say in its language. */
export const liveWords = (lang: LanguageKey, ...groups: string[]) => Object.fromEntries(Object.entries(ui[lang]).filter(([key]) => groups.includes(key.split('.')[0]))) as Record<LiveKey, string>
