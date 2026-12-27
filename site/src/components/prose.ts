import H2 from './H2.astro'
import Link from './Link.astro'
import Pre from './Pre.astro'
/** What Markdown turns into on this site. */
export const prose = { a: Link, h2: H2, pre: Pre }
