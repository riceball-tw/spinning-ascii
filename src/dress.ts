// Gives a shadow root its CSS. A page with a strict security policy allows a sheet but no <style>, and an older browser knows only <style>.
const sheets = new Map<string, CSSStyleSheet>()
export function dress(root: ShadowRoot, css: string) {
  try {
    let s = sheets.get(css); if (!s) { s = new CSSStyleSheet(); s.replaceSync(css); sheets.set(css, s) }
    root.adoptedStyleSheets = [s]
  } catch { root.prepend(Object.assign(document.createElement('style'), { textContent: css })) }
}
