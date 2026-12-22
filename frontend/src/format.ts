import type { Item } from './types'

/** "19 Dec", with the year once it is not this one. */
export function shortDate(seconds: number | null | undefined): string {
  if (!seconds) return ''
  const date = new Date(seconds * 1000)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric',
  })
}

/** "Watched 23 May 2022", or the season if that is all we know. Empty when unknown.
 *  Always says "Watched" and always carries the year, so it cannot be read as the
 *  release date: that one is `released`. */
export function watched(item: Pick<Item, 'last_watched_at' | 'watched_season'>): string {
  if (!item.last_watched_at) return ''
  const day = new Date(item.last_watched_at * 1000).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
  return `Watched ${item.watched_season || day}`
}

/** "Released 2019". */
export function released(item: Pick<Item, 'year'>): string {
  return item.year ? `Released ${item.year}` : ''
}

/** Its IMDb page, or an IMDb search for the few titles we have no id for. */
export function imdbUrl(item: Pick<Item, 'imdb_id' | 'title' | 'year'>): string {
  if (item.imdb_id) return `https://www.imdb.com/title/${item.imdb_id}/`
  const query = [item.title, item.year].filter(Boolean).join(' ')
  return `https://www.imdb.com/find/?q=${encodeURIComponent(query)}`
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`
}

const PALETTE: [string, string][] = [
  ['#1b3a5c', '#ffffff'], ['#e8c547', '#141414'], ['#a32a2a', '#ffffff'],
  ['#d9d4c7', '#141414'], ['#22564a', '#ffffff'], ['#e07b39', '#141414'],
  ['#5a5f68', '#ffffff'], ['#9cc3d9', '#141414'], ['#6b3a6b', '#ffffff'],
  ['#f0a9a0', '#141414'],
]

/** A fixed colour per title, for spines and for titles with no poster. */
export function titleColour(title: string): { background: string; color: string } {
  let hash = 7
  for (let i = 0; i < title.length; i += 1) hash = (hash * 31 + title.charCodeAt(i)) >>> 0
  const [background, color] = PALETTE[hash % PALETTE.length]
  return { background, color }
}
