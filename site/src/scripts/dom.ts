export const $ = <T extends Element = HTMLElement>(s: string, from: ParentNode = document) => from.querySelector<T>(s)
export const $$ = <T extends Element = HTMLElement>(s: string, from: ParentNode = document) => [...from.querySelectorAll<T>(s)]

/** Tells a screen reader what just happened. */
export const say = (t: string) => { const said = $('#said')!; said.textContent = ''; setTimeout(() => { said.textContent = t }, 50) }
