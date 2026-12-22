import { useCallback, useState } from 'react'

const KEY = 'arbiter.theme'

/** Dark unless this browser chose light. index.html sets the attribute before
 *  first paint; this only flips it. */
export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme !== 'light')

  const toggle = useCallback(() => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'
    document.documentElement.dataset.theme = next
    try { localStorage.setItem(KEY, next) } catch { /* private mode: lasts this visit */ }
    setDark(next === 'dark')
  }, [])

  return { dark, toggle }
}
