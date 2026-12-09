/** Stubs `window.matchMedia` for the reduced-motion query; `set` changes it and fires `change`. */
export function stubReducedMotion(initial: boolean) {
  let matches = initial
  const listeners = new Set<() => void>()
  const query = {
    get matches() {
      return matches
    },
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }
  // Safe: tests only use matches and the change listeners of the MediaQueryList.
  window.matchMedia = (() => query) as unknown as typeof window.matchMedia
  return {
    listeners,
    set(value: boolean) {
      matches = value
      for (const listener of listeners) listener()
    },
  }
}
