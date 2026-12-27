/** Puts values where a text has {names}. On its own here, because scripts use it too and should not bring every language with it. */
export const fill = (text: string, values: Record<string, string | number> = {}) => text.replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all))
