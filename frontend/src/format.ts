/** "19 Dec", with the year once it is not this one. */
export function shortDate(seconds: number | null | undefined): string {
  if (!seconds) return ''
  const date = new Date(seconds * 1000)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric',
  })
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
