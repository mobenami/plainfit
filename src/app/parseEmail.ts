// The email typed on /account (auth spec AC5): trimmed, and a plausible
// address (something@something.something), or null.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function parseEmail(value: string): string | null {
  const email = value.trim()
  return EMAIL.test(email) ? email : null
}
