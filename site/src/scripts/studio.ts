// The studio: a line to type on, one big figure, and what it takes to pass that on.
import { escapeUTF8 } from 'entities/escape'
import { fromImage, names, toTag } from 'spinning-ascii'
import type { Figure as Typed, FigureData, Input, Mask, Options } from 'spinning-ascii'
import type { SpinningAsciiElement } from 'spinning-ascii/tag'
import 'spinning-ascii/tag'
import { GROUNDS, parse, type Look as Colours, type Running, type Settings } from '../../../src/engine.ts'
import { ask, signedIn, signIn, Trouble, type Ask, type Model } from './ai'
import { $ } from './dom'
import { fromLink, toLink } from './link'
import { borrow, ground, look, wear } from './look'
import { ownGround } from './own'
import { watch } from './progress'
import { many, t } from './words'
import { url } from '../url'

type Figure = Typed | FigureData
type Data = Figure | Mask
const at = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as T
const line = at<HTMLInputElement>('say'), change = at<HTMLInputElement>('change'), note = at('read'), wish = at('ask'), make = at('make'), byHand = at('by-hand'), forget = at('forget'), tries = at('tries')
const tell = (t: string) => { note.textContent = t }, framed = self !== top, small = innerWidth <= 900, phone = 'share' in navigator && matchMedia('(pointer: coarse)').matches

const box = at('stage'), stage = document.createElement('spinning-ascii') as SpinningAsciiElement
stage.setAttribute('cell', small ? '4.5' : '6')
const running = () => stage.control as Running

// ── what this visitor made
const MINE = 'spinning-ascii-mine', LAST = 'spinning-ascii', mine: Record<string, Data> = {}
try { Object.assign(mine, JSON.parse(localStorage.getItem(MINE) ?? '{}')) } catch {}
const store = (key: string, v: object) => { try { localStorage.setItem(key, JSON.stringify(v)) } catch {} }
const key = (s: string) => s.trim().toLowerCase().replace(/^(a|an|the)\s+/, '')
const slug = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 24) || 'spin'

// ── on show: a name or words, or a figure as data
let what: string | Data = 'tree', title = 'tree', due = 0
const count = (list: Figure['parts']): number => list.reduce((n, p) => n + ('parts' in p && p.parts ? count(p.parts) : 1), 0) // a group counts as what is in it
const parts = (f: Figure) => many('studio.parts', count(f.parts))

function show(next: string | Data, name: string, said: string) {
  what = next; title = name; stage.figure = next as Input; tell(said)
  stage.setAttribute('label', t('studio.label', { name }))
  ground(ownGround(next as Input)); void address()
}
// The address always says what is on show, so copying it from the browser is enough to share.
// The link is made ahead of time, because Safari only lets a page copy in the same moment as the click.
let link: string | null = null, turn = 0
async function address() {
  const me = ++turn, next = await toLink(what, look); if (me !== turn) return
  link = next; clearTimeout(due)
  due = window.setTimeout(() => {
    if (link && !framed) history.replaceState(null, '', link) // a page inside another has no address of its own
    store(LAST, { ...typeof what === 'string' && { say: what }, ...(typeof what !== 'string' && 'parts' in what && mine[key(title)]) && { say: title }, ground: document.documentElement.dataset.theme })
  }, 200)
}

/** Reads what was typed. */
function say(text: string) {
  leave()
  const known = Object.hasOwn(mine, key(text)) ? mine[key(text)] : undefined, p = known ? undefined : parse(text)
  offer(text, known ?? p)
  if (known) return show(known, key(text), 'parts' in known ? parts(known) : t('studio.picture'))
  if (!p) return tell(t('studio.empty'))
  if (p.k === 'bad') return tell(p.why)
  if (p.k === 'scene') { const name = key(text); return names.includes(name) || parse(name) === p ? show(name, name, t('studio.drag', { parts: parts(p) })) : keep(p) }
  if (p.k === 'mask') return
  show(p.k === 'text' ? text : text.trim(), p.k === 'text' ? p.text : text.trim(), p.k === 'figure' ? t('studio.figure', { name: p.name }) : p.k === 'bars' ? t('studio.bars', { count: p.items.length }) : t('studio.letters'))
}
const type = (text: string) => { put(text); say(text) }
const put = (text: string) => { line.value = text; at('mirror').textContent = text }

// ── things nobody has drawn yet
// On claude.ai the page asks the visitor's own Claude. On the site it asks the AI they choose, once they have signed in to OpenRouter.
// Everywhere, and in a copy opened from disk nothing else, it hands over a prompt for any AI, and the answer is pasted back.
let busy: AbortController | null = null, claude: Ask | null = null, subject = ''
const leave = () => { if (busy) { busy.abort(); busy = null; rest() } } // for something else, which then has the word
let seen: ReturnType<typeof watch> | null = null
/** Back from an AI at work to what was on show. */
function rest() { seen?.stop(); seen = null; if (stage.figure !== what) stage.figure = what as Input }
// It takes a while, so the tab says when it is done to somebody who went to another one.
const PAGE = document.title, tab = (text = PAGE) => { document.title = text }
document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy) tab() })
const canSignIn = !framed && isSecureContext && !document.documentElement.dataset.home, model = () => $<HTMLInputElement>('[name=ai]:checked')!.value as Model
const brief = () => at('format').textContent!.trim(), asData = () => { const p = typeof what === 'string' ? parse(what) : what; return p && 'parts' in p ? p : null }

function offer(text: string, p?: ReturnType<typeof parse> | Data) {
  const words = !!p && 'k' in p && p.k === 'text', scene = !!p && 'parts' in p, able = !!claude || canSignIn
  wish.hidden = !(words || scene); change.hidden = !scene; change.value = ''; subject = words && 'text' in p! ? p.text : text
  forget.hidden = !Object.hasOwn(mine, key(text))
  make.hidden = !able; make.textContent = t(scene ? 'studio.changeIt' : 'studio.buildIt')
  byHand.hidden = !!claude; byHand.textContent = t(able ? 'studio.copyPrompt' : scene ? 'studio.copyPromptChange' : 'studio.copyPromptBuild')
  at('with').hidden = !!claude || !canSignIn; price()
}
const price = () => { at('price').textContent = t(model() === 'free' ? 'studio.costsNothing' : 'studio.costsCredit') }
at('with').onchange = price
function keep(figure: Figure, from = '', cost = 0) {
  const name = key(String(figure.name || from || 'figure')).slice(0, 40) || 'figure', { k, ...data } = figure as Figure & { k?: string }
  delete mine[name]; mine[name] = { ...data, name }; for (const old of Object.keys(mine).slice(0, -24)) delete mine[old]
  store(MINE, mine); put(name); list(); offer(name, mine[name]); show(mine[name], name, t('studio.kept', { parts: parts(figure), name }) + (cost ? t('studio.cost', { cost: cost < .01 ? t('studio.costLittle') : `$${cost.toFixed(2)}` }) : ''))
}
function request() {
  const scene = !change.hidden && asData(), want = change.value.trim()
  if (scene && !want) { tell(t('studio.sayWhat')); change.focus(); return null }
  const { k, ...now } = (scene || {}) as Figure & { k?: string }
  return scene ? `${brief()}\n\n---\nHere is a figure in this format:\n${JSON.stringify(now)}\n\nChange it like this: ${want}\nKeep its "name" and everything the change does not touch. Answer with the whole new JSON object and nothing else.`
    : `${brief()}\n\n---\nBuild this: ${subject}\nAnswer with the JSON object and nothing else.`
}
// Not a form: a page held in a frame, as on claude.ai, may not be allowed to send one.
change.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); (make.hidden ? byHand : make).click() } } // or the same key would press the button that gets the focus
byHand.onclick = () => { leave(); const prompt = request(); if (prompt) copy(prompt, t('studio.promptCopied')) }
make.onclick = async () => {
  if (busy) return busy.abort()
  const prompt = request(); if (!prompt) return
  const run = busy = new AbortController(), said = make.textContent, talk = [{ role: 'user', content: prompt }], changing = !change.hidden, from = changing ? title : subject, chosen = model(), who = claude ? 'Claude' : chosen === 'free' ? t('studio.theAI') : chosen; make.textContent = t('studio.stop')
  let began = false
  try {
    if (!claude && !signedIn()) { tell(t('studio.signIn')); await signIn(run.signal) }
    if (run.signal.aborted) return
    if (document.activeElement === change) make.focus()
    const work = seen = watch(who, changing ? change.value.trim() : from, stage, tell); began = true; tab(t('studio.building', { name: from })); const answer = claude ?? ask(chosen); let spent = 0
    for (let turn = 0; ; turn++) {
      const { text, cost = 0 } = await answer(talk, { signal: run.signal, onText: work.said })
      if (run.signal.aborted) return
      const p = parse(text); spent += cost
      if (p?.k === 'scene') { busy = null; keep(p, from, spent); rest(); return }
      if (turn) return tell(t(claude ? 'studio.notBuilt' : 'studio.notBuiltOther'))
      talk.push({ role: 'assistant', content: text }, { role: 'user', content: `That could not be built:\n${p?.k === 'bad' ? p.why : 'It was not a JSON object with "parts".'}\nAnswer with the whole corrected JSON object and nothing else.` }); work.again()
    }
  } catch (err) {
    const code = (err as { code?: string })?.code
    if (busy === run) tell(run.signal.aborted ? t('studio.stopped') : err instanceof Trouble ? err.message : code === 'not_granted' ? t('studio.notGranted') : code === 'rate_limited' ? t('studio.rateLimited') : t('studio.noAnswer', { who }))
  }
  finally { if (busy === run) { busy = null; rest() } if (!busy) tab(document.hidden && began ? t('studio.done', { name: from }) : PAGE); if (make.textContent === t('studio.stop')) make.textContent = said }
}
forget.onclick = () => { delete mine[key(line.value)]; store(MINE, mine); list(); type('tree'); line.focus() }

// ── things to try: this visitor's own, a few of the library's, and the rest on request
const FEW = ['tree', 'cat', 'computer', 'television', 'rocket', 'donut', 'ghost', 'rubber duck', t('studio.hello'), t('studio.numbers'), '🎄'], SURPRISES = [...FEW.slice(-3), '🍕', '🐙', '🌵', '👾', '🦖', 'boo!', 'ship it', '404', '1 1 2 3 5 8 13']
let all = false
function list() {
  const own = Object.keys(mine).filter(n => !names.includes(n)).reverse(), some = FEW.filter(n => names.includes(n) || !/^[a-z ]+$/.test(n) || n === t('studio.hello')), rest = names.filter(n => !some.includes(n))
  const button = (text: string, act?: string) => Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: text, ...(act && { value: act }) })
  const file = Object.assign(document.createElement('label'), { className: 'link file', textContent: t('studio.pick') }), chooser = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' }); file.append(chooser)
  chooser.onchange = () => { picture(chooser.files?.[0]); chooser.value = '' }
  tries.replaceChildren(button(t('studio.surprise'), 'any'), file, ...[...own, ...some, ...(all ? rest : [])].map(n => button(n)), ...(rest.length ? [button(all ? t('studio.fewer') : t('studio.more', { count: rest.length }), 'all')] : []))
}
tries.onclick = e => {
  const b = e.target as HTMLButtonElement; if (b.tagName !== 'BUTTON') return
  if (b.value === 'all') { all = !all; list(); $<HTMLButtonElement>('[value=all]', tries)?.focus(); return }
  if (b.value === 'any') { const some = [...names, ...names, ...SURPRISES].filter(n => n !== line.value); return type(some[Math.floor(Math.random() * some.length)]) }
  type(b.textContent!)
}

let wait = 0
line.oninput = () => { at('mirror').textContent = line.value; clearTimeout(wait); wait = window.setTimeout(() => say(line.value), 260) }
line.onfocus = () => line.select()

async function picture(file?: File) {
  if (!file) return
  const from = URL.createObjectURL(file), img = new Image()
  try {
    if (!file.type.startsWith('image/')) throw 0
    img.src = from; await img.decode(); const r = fromImage(img); if (!r) throw 0
    put(''); offer(''); show(r, file.name.replace(/\.\w+$/, ''), t(r.relief ? 'studio.relief' : 'studio.cutOut', { file: file.name }))
  } catch { tell(t('studio.notPicture', { file: file.name })) } finally { URL.revokeObjectURL(from) }
}
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('over') })
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('over') })
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('over'); picture(e.dataTransfer?.files[0]) })
addEventListener('paste', e => {
  const f = e.clipboardData?.files[0]; if (f) { e.preventDefault(); return picture(f) }
  const text = e.clipboardData?.getData('text') ?? '' // an AI's answer, wherever on the page it was pasted
  if (/"parts"\s*:/.test(text) && e.target !== line) { e.preventDefault(); type(text) }
})

// ── passing it on
async function copy(text: string, done: string) { try { await navigator.clipboard.writeText(text); tell(done) } catch { tell(t('studio.noCopy')) } }
let downloads: { save(f: { filename: string; data: string | Blob }): Promise<unknown> } | null = null
async function save(file: string, data: string | Blob, done: string) {
  if (downloads && !/js$/.test(file)) { // claude.ai does not save programs, so those are copied
    try { await downloads.save({ filename: file, data }); tell(t('studio.saved', { file, done })) } catch { tell(t('studio.notSaved', { file })) } return }
  if (framed && typeof data === 'string') return copy(data, t('studio.pasteInto', { file, done }))
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([data])), download: file }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); tell(t('studio.saved', { file, done }))
}
// The settings and colours as they are now, for a page that has none of this site's CSS.
function now(): Settings & { ground: string } {
  const { ground, tone } = running().look() as Colours, { chars, cell, speed, bounce } = look
  return { ground: Object.keys(GROUNDS).find(k => GROUNDS[k].ground === ground) ?? document.documentElement.dataset.theme ?? 'coal', chars: chars ?? 'all', cell: cell ?? 6, speed: speed ?? 1, bounce: +(bounce ?? 0), color: tone ?? '' }
}
const files = () => import('./keep')

const FULL = t('studio.tooLong'), home = () => document.documentElement.dataset.home ?? location.href
at('link').onclick = async () => {
  if (!link) return tell(FULL)
  const to = new URL(link, home()).href
  if (phone) { try { await navigator.share({ title: t('studio.shareTitle', { name: title }), url: to }); return tell(t('studio.shared')) } catch (e) { if ((e as Error).name === 'AbortError') return } }
  copy(to, t('studio.linkCopied'))
}
at('gif').onclick = async e => {
  const b = e.currentTarget as HTMLButtonElement; if (b.disabled) return
  b.disabled = true; tell(t('studio.drawing'))
  try { const { gif } = await files(), data = await gif(what as Input, now(), running().yaw, part => tell(t('studio.drawn', { part: Math.round(part * 100) }))); await save(`${slug(title)}.gif`, data, t('studio.gif', { size: (data.size / 1e6).toFixed(1) })) }
  catch (err) { console.error(err); tell(t('studio.noGif')) } finally { b.disabled = false }
}
at('frame').onclick = () => {
  if (!link) return tell(FULL)
  copy(`<iframe src="${escapeUTF8(new URL(url('/embed/') + link, home()).href)}" title="${escapeUTF8(t('studio.frameTitle', { name: title }))}" width="400" height="320" style="border: 0"></iframe>`, t('studio.frameCopied'))
}
at('text').onclick = () => copy(running().text(), t('studio.textCopied'))
at('page').onclick = async () => save(`${slug(title)}.html`, (await files()).page(slug(title), what as Input, now()), t('studio.page'))
at('term').onclick = async () => { const { cell, ...o } = now(); save(`${slug(title)}.mjs`, (await files()).program(what as Input, o), t('studio.program', { file: `${slug(title)}.mjs` })) }
// The settings as they go on a tag. The theme becomes its background, if one was chosen.
const worn = () => ({ ...look, ...(look.theme && { ground: look.theme }) }) as Options
at('html').onclick = () => {
  // a name or words are all the tag needs, and a figure of one's own goes into it whole
  if (typeof what !== 'string' && !('parts' in what)) return tell(t('studio.pictureTag'))
  const tag = toTag(typeof what === 'string' ? what : JSON.stringify(what), worn())
  copy(`<script src="${at('html').dataset.src}" defer></script>\n${tag}`, t('studio.htmlCopied'))
}
at('site').onclick = async () => {
  // words, numbers and emoji need no data in the file: the tag says it all
  const name = typeof what === 'string' && parse(what)?.k !== 'scene' ? what : slug(title), mineToo = Object.fromEntries(Object.entries(mine).map(([n, f]) => [slug(n), f]))
  const all: Record<string, Input> = { ...(name === what ? {} : { [name]: what as Input }), ...mineToo }, more = Object.keys(all).filter(n => n !== name), tag = toTag(name, worn())
  save('spinning-ascii.js', (await files()).file(all), `${t('studio.file')}\n<script src="spinning-ascii.js" defer></script>\n${tag}${more.length ? `\n${t('studio.alsoHolds', { names: more.join(', ') })}` : ''}`)
}

// ── start
list()
// claude.ai writes its own light or dark on the page; the figure's colours are the ones to wear
if (framed) new MutationObserver(() => { if (!((document.documentElement.dataset.theme ?? '') in GROUNDS)) wear() }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
if (phone) at('link').textContent = t('studio.sendLink')
document.documentElement.addEventListener('worn', () => { if (stage.isConnected) address() })
const canAsk = (globalThis as { claude?: { use?(what: string): Promise<any> } }).claude
canAsk?.use?.('downloads').then(d => { downloads = d }, () => {})
canAsk?.use?.('sample').then(s => { claude = s && ((talk, options) => s(talk, { ...options, cache: false, modelTier: 'complex' })); if (s && !busy) offer(line.value, asData() ?? parse(line.value)) }, () => {})

async function open() {
  const came = await fromLink(location.hash); let last: string | undefined; try { last = JSON.parse(localStorage.getItem(LAST) ?? '{}').say } catch {}
  if (came) borrow(came.look)
  if (came && typeof came.what === 'object' && came.what) {
    const f = came.what, name = key('name' in f && f.name || 'figure').slice(0, 40); put('parts' in f ? name : '')
    offer(name, f); show(f, name, t('parts' in f ? 'studio.sentFigure' : 'studio.sentPicture', { name }))
  } else type(typeof came?.what === 'string' ? came.what : last?.trim() ? last : 'tree')
  if (came && came.what === null) tell(t('studio.damaged'))
  if (!stage.isConnected) box.append(stage), borrow({ ...look })
}
$('.skip')!.onclick = e => { e.preventDefault(); at('main').focus() }
onhashchange = open
open()
