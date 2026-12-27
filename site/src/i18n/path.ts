// Languages in addresses. The first language has no folder of its own, so its pages are where they always were: /docs/ and /zh-tw/docs/.
import { url } from '../url'
import { defaultLang, languages, type LanguageKey } from './languages'

/** The parts of an address below the folder the site is served from. */
const parts = (at: URL) => at.pathname.slice(url('/').length).split('/')
/** The language of a page, from its address. */
export const getLangFromUrl = (at: URL): LanguageKey => { const [first] = parts(at); return Object.hasOwn(languages, first) ? first as LanguageKey : defaultLang }
/** The page an address leads to, the same in every language: /docs/ for /zh-tw/docs/. */
export const getPathFromUrl = (at: URL) => { const all = parts(at); return `/${(Object.hasOwn(languages, all[0]) ? all.slice(1) : all).join('/')}` }

/** Where a page is in a language. The first language has no folder of its own. Files, such as /spinning-ascii.js, are there once for all. */
export const useTranslatedPath = (lang: LanguageKey) => (path: string, target = lang) => url(target !== defaultLang && /^\/([^#?]*\/)?(?=[#?]|$)/.test(path) ? `/${target}${path}` : path)
