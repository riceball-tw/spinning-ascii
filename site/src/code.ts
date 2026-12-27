import type { ShikiTransformer, ThemeRegistration } from 'shiki'

const paint = (color: string, ...scope: string[]) => ({ scope, settings: { foreground: `var(--${color})` } })
/** Code is in the ink of the page, with quieter comments and one colour for values: what you would change. */
export const theme: ThemeRegistration = {
  name: 'one-ink', fg: 'var(--ink)', bg: 'transparent',
  settings: [
    { settings: { foreground: 'var(--ink)' } },
    paint('soft', 'comment', 'punctuation.definition.comment'),
    paint('paint', 'string', 'constant', 'support.constant', 'keyword.other.unit'),
    paint('ink', 'string.unquoted', 'support.type.property-name', 'punctuation.support.type.property-name'),
  ],
}

/** Hands the title written after the language to the code box. Code wraps and never scrolls, so it is no stop for the Tab key. */
export const frame: ShikiTransformer = {
  pre(node) {
    const title = this.options.meta?.__raw
    if (title) node.properties.title = title
    delete node.properties.tabindex
  },
}
