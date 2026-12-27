// An AI for a page that has no server of its own. The visitor signs in to OpenRouter in a second window, and it gives this page a key to their own account.
// The key can spend their money. So it is held in this one variable and nowhere else, not in storage, an address or a log: leaving the page forgets it, and it ends by itself after a day.
import { url } from '../url'

type Talk = { role: string; content: string }[]
/** An answer as far as it goes, and what the AI is thinking, if it lets that be seen. */
export type Said = { text: string; thought?: string }
/** Asks for an answer and tells how far it is. The cost is in dollars, where that is known. */
export type Ask = (talk: Talk, options: { signal: AbortSignal; onText(said: Said): void }) => Promise<{ text: string; cost?: number }>

// The names with a ~ always lead to the newest model of a family. When a free one is busy, the next is asked.
const MODELS = {
  free: { effort: 'high', models: ['~z-ai/glm-latest:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'] },
  Claude: { effort: 'medium', models: ['~anthropic/claude-opus-latest'] },
  GPT: { effort: 'medium', models: ['~openai/gpt-sol-latest'] },
  Gemini: { effort: 'medium', models: ['~google/gemini-pro-latest'] },
}
export type Model = keyof typeof MODELS
export const AIS = Object.keys(MODELS) as Model[]

const HOME = 'https://openrouter.ai', MOST = 32_000 // tokens for one answer, the thinking included
/** Where scripts/connect.ts, in the second window, says what came back. */
export const CHANNEL = 'spinning-ascii-connect'
export type Came = { code: string | null; state: string | null }

let key = ''
export const signedIn = () => !!key

/** What went wrong, in words for the visitor. */
export class Trouble extends Error {}

const text64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''), random = () => text64(crypto.getRandomValues(new Uint8Array(32)))

/** Opens the sign-in and waits for it. To be called in the moment of a click, or the browser will not open a window. */
export async function signIn(signal: AbortSignal) {
  const beside = window.open('about:blank', '_blank', 'popup,width=540,height=780'); if (!beside) throw new Trouble('The browser would not open the window to sign in. Allow it for this page, or copy the prompt instead.')
  const secret = random(), state = random(), channel = new BroadcastChannel(CHANNEL)
  try {
    const came = new Promise<string>((done, fail) => {
      channel.onmessage = ({ data }: MessageEvent<Came>) => {
        if (!data.code) return fail(new Trouble('The sign-in was turned down, so nothing was asked.')) // a refusal comes back without the state
        if (data.state === state) done(data.code) // or it belongs to a studio in another tab
      }
      signal.addEventListener('abort', () => fail(signal.reason), { once: true })
    })
    came.catch(() => {}) // stopped before anybody waits for it
    const challenge = text64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))))
    // the limit and the day are what the form there starts with, and the visitor can change them
    beside.location.href = `${HOME}/auth?${new URLSearchParams({ callback_url: new URL(url('/connect/'), location.href).href, code_challenge: challenge, code_challenge_method: 'S256', state, key_label: 'Spinning ASCII studio', limit: '2', expiration: '1-day' })}`
    const code = await came
    const r = await fetch(`${HOME}/api/v1/auth/keys`, { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, code_verifier: secret, code_challenge_method: 'S256' }) })
    const got = r.ok ? (await r.json()).key : ''; if (typeof got !== 'string' || !got) throw new Trouble('OpenRouter did not accept the sign-in. Try again.')
    key = got
  } finally { channel.close(); beside.close() }
}

type Fault = { code?: number | string; message?: string }
function trouble(status: number, fault?: Fault) {
  if (status === 401) { key = ''; return new Trouble('The sign-in has ended. Press the button again to renew it.') }
  if (status === 402) return new Trouble('Your OpenRouter credit, or the limit you gave this page, does not cover this. Choose “free”, or add credit there.')
  if (status === 429) return new Trouble('That AI is busy, or you have used up what is free for today. Try again in a while, or choose another.')
  return new Trouble(`OpenRouter could not do it${fault?.message ? `: ${String(fault.message).slice(0, 200)}` : '. Try again, or choose another AI.'}`)
}

export const ask = (model: Model): Ask => async (talk, { signal, onText }) => {
  const { models, effort } = MODELS[model]
  const r = await fetch(`${HOME}/api/v1/chat/completions`, { method: 'POST', signal, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ models, messages: talk, stream: true, max_tokens: MOST, reasoning: { effort } }) })
  if (!r.ok || !r.body) throw trouble(r.status, (await r.json().catch(() => null))?.error)
  const from = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '', text = '', thought = '', end = '', cost: number | undefined
  for (let part; !(part = await from.read()).done;) {
    const lines = (rest + part.value).split('\n'); rest = lines.pop()!
    for (const line of lines) {
      const data = line.startsWith('data:') ? line.slice(5).trim() : ''; if (!data || data === '[DONE]') continue // the other lines only keep the connection open
      const { error, choices, usage } = JSON.parse(data) as { error?: Fault; choices?: { delta?: { content?: string | null; reasoning?: string | null }; finish_reason?: string | null }[]; usage?: { cost?: number } }
      if (error) throw trouble(Number(error.code), error)
      const { content, reasoning } = choices?.[0]?.delta ?? {}; end = choices?.[0]?.finish_reason ?? end; cost = usage?.cost ?? cost
      if (content || reasoning) onText({ text: text += content ?? '', thought: thought += reasoning ?? '' })
    }
  }
  if (end === 'length') throw new Trouble('The answer was too long and was cut off. Try again, or describe it more simply.')
  if (end === 'content_filter') throw new Trouble('That AI would not draw this. Try other words, or another AI.')
  return { text, cost }
}
