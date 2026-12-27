// The languages of the site. English is the first: its words are the keys every other language has to give, and its pages have no folder of their own.
export const languages = { en: 'English', 'zh-tw': '繁體中文' } as const
export type LanguageKey = keyof typeof languages
export const defaultLang = 'en' satisfies LanguageKey

/** For <html lang> and for search engines. */
export const languageTags = { en: 'en', 'zh-tw': 'zh-Hant-TW' } as const satisfies Record<LanguageKey, string>
/** What the header has room for. */
export const languageShortNames = { en: 'English', 'zh-tw': '中文' } as const satisfies Record<LanguageKey, string>
