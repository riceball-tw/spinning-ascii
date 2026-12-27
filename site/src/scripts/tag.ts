import { escapeUTF8 } from 'entities/escape'

/** A tag as HTML to show, broken between its parts and never inside a name. The pages rewrite these when you change a setting, so this has to run in a browser too. */
export function showTag(tag: string) {
  let quoted = false
  const paint = (s: string) => s.split(/(")/).map(p => { if (p === '"') quoted = !quoted; return p === '"' || p && quoted ? `<b>${escapeUTF8(p)}</b>` : escapeUTF8(p) }).join('')
  return tag.split(/(<\/?[\w-]+>?|[\w-]+="(?!--)[^"]*">?|[^\s<]+)/).map((p, i) => i % 2 ? `<span>${paint(p)}</span>` : p).join('')
}
