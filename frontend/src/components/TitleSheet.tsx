import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import type { ContestContext } from '../App'
import type { Item, MatchRow } from '../types'
import { imdbUrl, plural, watchedOn } from '../format'
import Poster from './Poster'
import TierPicker, { TIER_LABELS } from './TierPicker'

/** One title, opened from anywhere: what it is, where it stands, and every change
 *  you can make to it (tier, contest, archive). */
export default function TitleSheet({ id, ctx, onClose, onChanged }: {
  id: number
  ctx: ContestContext
  onClose: () => void
  onChanged: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [item, setItem] = useState<Item | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])

  const load = useCallback(async () => {
    try { setItem(await api.item(id)) } catch (err) { setError(String(err)) }
  }, [id])
  useEffect(() => { void load() }, [load])

  const change = async (patch: Partial<Item>) => {
    setError(null)
    try {
      await api.updateItem(id, patch)
      await Promise.all([load(), ctx.refresh()])
      onChanged()
    } catch (err) { setError(String(err)) }
  }

  const contest = ctx.types.find((type) => type.key === item?.media_type)
  const results = item ? summarise(item.id, item.history ?? []) : []

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label={item?.title ?? 'Title'}
      onClose={onClose}
      onClick={(event) => { if (event.target === dialog.current) dialog.current?.close() }}
    >
      <div className="sheet-body">
        <button type="button" className="sheet-close" onClick={() => dialog.current?.close()}
          aria-label="Close">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 2L14 14M14 2L2 14" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>
        {error && <p className="note is-error" role="alert">{error}</p>}
        {!item && !error && <p className="soft">Loading…</p>}
        {item && (
          <>
            <Poster item={item} size="hero" />
            <div className="sheet-main">
              <h2>
                <a href={imdbUrl(item)} target="_blank" rel="noreferrer" title="Open on IMDb">{item.title}</a>
              </h2>
              <p className="soft">
                {[item.year, item.studio, item.genres.slice(0, 2).join(', ')]
                  .filter(Boolean).join(' · ')}
              </p>
              {item.summary && <p className="sheet-summary">{item.summary}</p>}

              {item.contested && item.implied_tier && (
                <p className="sheet-flag">
                  It keeps landing with your {item.implied_tier}s.
                  {ctx.canEdit && (
                    <button type="button" className="button"
                      onClick={() => void change({ tier: item.implied_tier })}>
                      Move to {item.implied_tier}
                    </button>
                  )}
                </p>
              )}

              <div className="sheet-row">
                <span className="soft">Tier</span>
                <TierPicker value={item.tier}
                  onChange={ctx.canEdit ? (tier) => void change({ tier }) : undefined} />
                {ctx.canEdit && <span>{item.tier ? TIER_LABELS[item.tier] : 'Not set'}</span>}
              </div>
              <div className="sheet-row">
                <span className="soft">Score</span>
                <span>
                  {item.elo_rounds
                    ? `${Math.round(item.elo_score ?? 0)}, give or take ${Math.round(item.elo_sigma ?? 0)}. `
                      + `Compared in ${plural(item.elo_rounds, 'round')}.`
                    : 'Not compared yet'}
                </span>
              </div>
              {ctx.canEdit && item.last_watched_at && (
                <div className="sheet-row">
                  <span className="soft">Watched</span>
                  <span>
                    {watchedOn(item)}
                    {item.episodes_watched > 0 && `, ${plural(item.episodes_watched, 'episode')}`}
                  </span>
                </div>
              )}
              {results.map(([label, titles]) => (
                <div className="sheet-row" key={label}>
                  <span className="soft">{label}</span><span>{titles.join(', ')}</span>
                </div>
              ))}

              {ctx.canEdit && (
                <div className="sheet-actions">
                  <label>
                    <span className="soft">Contest</span>
                    {/* Re-filing is a real move: the comparisons belonged to the old
                        contest and the server drops them rather than letting them leak. */}
                    <select value={item.media_type} onChange={(event) => {
                      const to = ctx.types.find((type) => type.key === event.target.value)
                      if (!window.confirm(`Move "${item.title}" to ${to?.label}?\n\nIts `
                        + `comparisons belong to ${contest?.label} and will be deleted.`)) return
                      void change({ media_type: event.target.value })
                    }}>
                      {ctx.types.map((type) => (
                        <option key={type.key} value={type.key}>{type.label}</option>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="button is-quiet"
                    onClick={() => void change({ archived: !item.archived })}>
                    {item.archived ? 'Restore' : 'Archive'}
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}

/** The latest result against each opponent, grouped by how it went. */
function summarise(id: number, history: MatchRow[]): [string, string[]][] {
  const above: string[] = [], level: string[] = [], below: string[] = []
  const seen = new Set<number>()
  for (const row of history) {                      // newest first
    const won = row.winner_id === id
    const other = won ? row.loser_id : row.winner_id
    if (seen.has(other)) continue
    seen.add(other)
    const title = won ? row.loser_title : row.winner_title
    if (row.is_tie) level.push(title)
    else if (won) below.push(title)
    else above.push(title)
  }
  const groups: [string, string[]][] = [
    ['Put above it', above], ['Level with it', level], ['Put below it', below],
  ]
  return groups.filter(([, titles]) => titles.length > 0)
}
