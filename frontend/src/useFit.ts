import { useCallback, useRef, useState } from 'react'

/** How many columns an auto-fill grid is showing, read from the grid itself so the
 *  sizes live only in styles.css. */
export const gridColumns = (node: HTMLElement) =>
  getComputedStyle(node).gridTemplateColumns.split(' ').length

/** A count measured from an element, kept current as it resizes. `measure` must be
 *  a stable function (defined outside the component). */
export function useFit(measure: (node: HTMLElement) => number, initial: number) {
  const [count, setCount] = useState(initial)
  const observer = useRef<ResizeObserver | null>(null)

  const ref = useCallback((node: HTMLElement | null) => {
    observer.current?.disconnect()
    if (!node) return
    observer.current = new ResizeObserver(() => setCount(Math.max(1, measure(node))))
    observer.current.observe(node)
  }, [measure])

  return [ref, count] as const
}
