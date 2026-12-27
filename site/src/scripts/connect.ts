// The second window, back from OpenRouter: hands what it was given to the studio, which waits in the first one, and closes.
import { CHANNEL, type Came } from './ai'

const came = new URLSearchParams(location.search), channel = new BroadcastChannel(CHANNEL)
history.replaceState(null, '', location.pathname) // the code is of no use to anybody without the secret the studio kept, and still need not stay in the history
channel.postMessage({ code: came.get('code'), state: came.get('state') } satisfies Came)
channel.close()
window.close()
// some browsers do not let a page close a window that has been elsewhere
document.getElementById('said')!.textContent = 'Done. You can close this window and go back to the studio.'
