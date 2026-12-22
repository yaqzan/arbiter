import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import type { ContestContext } from '../App'
import type { Item } from '../types'
import { imdbUrl, watchedOn } from '../format'
import Poster from '../components/Poster'
import TierPicker from '../components/TierPicker'
import TitleSheet from '../components/TitleSheet'

const SORTS = [
  { key: 'title', label: 'Title' },
  { key: 'score', label: 'Score' },
  { key: 'year', label: 'Year' },
  { key: 'recent', label: 'Last watched' },
  { key: 'added', label: 'Date added' },
  { key: 'rounds', label: 'Least compared' },
]

/** Every title in a contest as a plain list: for filing many at once, and the one
 *  place archived titles can be found again. */
export default function LibraryPage({ ctx }: { ctx: ContestContext }) {
  const type = ctx.active.key
  const [loaded, setLoaded] = useState<{ type: string; items: Item[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('title')
  const [archived, setArchived] = useState(false)
  const [openId, setOpenId] = useState<number | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let live = true
    const timer = window.setTimeout(() => {
      api.items({ type, q: query.trim(), sort, archived: archived ? 1 : undefined, ownership: 1 })
        .then((data) => { if (live) { setLoaded({ type, items: data.items }); setError(null) } })
        .catch((err) => { if (live) setError(String(err)) })
    }, query ? 200 : 0)
    return () => { live = false; window.clearTimeout(timer) }
  }, [type, query, sort, archived, version])

  const reload = useCallback(() => setVersion((n) => n + 1), [])
  const file = async (item: Item, tier: number | null) => {
    try {
      await api.updateItem(item.id, { tier })
      reload()
      await ctx.refresh()
    } catch (err) { setError(String(err)) }
  }

  const items = loaded?.type === type ? loaded.items : null

  return (
    <div className="page">
      <h1>All titles, {ctx.active.label}</h1>
      <div className="toolbar">
        <input type="search" aria-label="Filter by title or studio" placeholder="Filter by title or studio"
          value={query} onChange={(event) => setQuery(event.target.value)} />
        <label>
          <span className="soft">Sort by</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            {SORTS.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={archived}
            onChange={(event) => setArchived(event.target.checked)} />
          Include archived
        </label>
        {items && <span className="soft">{items.length} shown</span>}
      </div>
      {error && <p className="note is-error" role="alert">{error}</p>}

      <ul className="rows">
        {items?.map((item) => (
          <li key={item.id}>
            <button type="button" className="row-title" onClick={() => setOpenId(item.id)}>
              <Poster item={item} size="chip" />
              <span>
                {item.title}
                <span className="soft">
                  {[item.year, item.studio, ctx.canEdit && item.last_watched_at && `watched ${watchedOn(item)}`,
                    item.archived && 'archived', item.ownership?.owned && 'on disk']
                    .filter(Boolean).join(' · ')}
                </span>
              </span>
            </button>
            <a href={imdbUrl(item)} target="_blank" rel="noreferrer" aria-label={`${item.title} on IMDb`}>IMDb</a>
            <span className="row-score soft">
              {item.elo_rounds ? Math.round(item.elo_score ?? 0) : 'Not compared'}
            </span>
            <TierPicker value={item.tier}
              onChange={ctx.canEdit ? (tier) => void file(item, tier) : undefined} />
          </li>
        ))}
      </ul>
      {items && !items.length && <p className="soft">Nothing matches.</p>}

      {openId && (
        <TitleSheet key={openId} id={openId} ctx={ctx} onClose={() => setOpenId(null)} onChanged={reload} />
      )}
    </div>
  )
}
