// Lays figure JSON out to fit a width: one part under the other, and what belongs to a part side by side while there is room.
const flat = (v: unknown): string => Array.isArray(v) ? `[${v.map(flat).join(', ')}]` : v && typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `"${k}": ${flat(x)}`).join(', ')} }` : JSON.stringify(v)

/** `wide` is how many characters fit on a line, and `at` the column this value starts in. */
export function lay(v: unknown, wide: number, at = 0): string {
  const line = flat(v), pad = (n: number) => '\n' + ' '.repeat(n)
  if (!v || typeof v !== 'object' || at && at + line.length < wide) return line
  if (Array.isArray(v) && v[0] && !Array.isArray(v[0]) && typeof v[0] === 'object') return `[${v.map(x => pad(at) + lay(x, wide, at)).join(',')}${pad(at - 2)}]`
  if (!at) return `{${Object.entries(v).map(([k, x]) => `${pad(2)}"${k}": ${lay(x, wide, k === 'parts' ? 4 : 6 + k.length)}`).join(',')}\n}`
  const list = Array.isArray(v), from = at + (list ? 1 : 2); let text = list ? '[' : '{ ', col = from
  Object.entries(v).forEach(([k, x], i) => {
    const key = list ? '' : `"${k}": `, room = col + (i && 2) + key.length + flat(x).length + 1 < wide
    if (i) { text += room ? ', ' : ',' + pad(from); col = room ? col + 2 : from }
    const next = key + lay(x, wide, k === 'parts' ? from + 2 : col + key.length), last = next.split('\n')
    text += next; col = last.length > 1 ? last.at(-1)!.length : col + next.length
  })
  return text + (list ? ']' : ' }')
}
