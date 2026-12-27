const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** A tag as HTML to show, broken between its parts and never inside a name. The pages rewrite these when you change a setting, so this has to run in a browser too. */
export function showTag(tag: string) {
  let quoted = false
  const paint = (s: string) => s.split(/(")/).map(p => { if (p === '"') quoted = !quoted; return p === '"' || p && quoted ? `<b>${esc(p)}</b>` : esc(p) }).join('')
  return tag.split(/(<\/?[\w-]+>?|[\w-]+="(?!--)[^"]*">?|[^\s<]+)/).map((p, i) => i % 2 ? `<span>${paint(p)}</span>` : p).join('')
}
