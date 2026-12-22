import { useEffect, useState } from 'react'
import type { Item } from '../types'
import { titleColour } from '../format'

/** Width asked of the resizer: about twice the drawn width, for sharp screens. */
const FETCH_WIDTH = { chip: 90, wall: 260, card: 480, hero: 680 }

/** The originals run to several MB each, so a wall of them is a huge page. Plex's
 *  own image service returns the same picture at 20-40 KB. */
function thumb(url: string, width: number): string {
  const height = Math.round(width * 1.5)
  return `https://images.plex.tv/photo?width=${width}&height=${height}&minSize=1&upscale=1`
    + `&url=${encodeURIComponent(url)}`
}

/** Resized poster, then the original if the resizer fails, then the title itself. */
export default function Poster({ item, size = 'card' }: {
  item?: Pick<Item, 'title' | 'poster_url'> | null
  size?: 'chip' | 'wall' | 'card' | 'hero'
}) {
  const [failures, setFailures] = useState(0)
  const url = item?.poster_url
  useEffect(() => setFailures(0), [url])

  if (!item) return <span className={`poster poster-${size}`} />
  if (!url || failures > 1) {
    return (
      <span className={`poster poster-${size} is-blank`} style={titleColour(item.title)}
        aria-hidden="true">
        {size === 'chip' ? item.title.slice(0, 1) : item.title}
      </span>
    )
  }
  return (
    <img
      key={`${url}:${failures}`}
      className={`poster poster-${size}`}
      src={failures ? url : thumb(url, FETCH_WIDTH[size])}
      onError={() => setFailures((count) => count + 1)}
      alt=""
      loading="lazy"
      draggable={false}
    />
  )
}
