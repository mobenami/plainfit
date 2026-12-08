// Which address this browser last asked a sign-in link for (email link spec
// AC15). localStorage, so the new tab a mail app opens sees it. A link for
// any other address, or older than the link's 1-hour life, needs confirming.

const KEY = 'plainfit-signin-request'
const LINK_LIFETIME_MS = 60 * 60 * 1000

interface SignInRequest {
  email: string
  sentAt: number
}

const normalize = (email: string) => email.trim().toLowerCase()

export function noteSignInRequest(email: string, now: Date): void {
  const note: SignInRequest = { email: normalize(email), sentAt: now.getTime() }
  localStorage.setItem(KEY, JSON.stringify(note))
}

function readNote(): SignInRequest | null {
  const raw = localStorage.getItem(KEY)
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    if (!('email' in parsed) || typeof parsed.email !== 'string') return null
    if (!('sentAt' in parsed) || typeof parsed.sentAt !== 'number') return null
    return { email: parsed.email, sentAt: parsed.sentAt }
  } catch (error) {
    // A corrupt note counts as no request: the link asks for confirmation.
    if (error instanceof SyntaxError) return null
    throw error
  }
}

/** True when this browser asked for a link to `email` less than 1 hour before `now`. */
export function wasRequested(email: string, now: Date): boolean {
  const note = readNote()
  if (!note || note.email !== normalize(email)) return false
  const age = now.getTime() - note.sentAt
  return age >= 0 && age < LINK_LIFETIME_MS
}

export function clearSignInRequest(): void {
  localStorage.removeItem(KEY)
}
