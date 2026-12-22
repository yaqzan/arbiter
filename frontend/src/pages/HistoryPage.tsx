import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import type { ContestContext } from '../App'
import type { RoundSummary } from '../types'
import { shortDate } from '../format'
import Poster from '../components/Poster'

/**
 * Recorded rounds, newest first, with each ordering rebuilt from the stored pairs
 * rather than a cached tier column, so a correction made here flows straight back
 * into scoring.
 *
 * **Upsets are not findings (don't re-present them as such).** A lower-tier title
 * beating a higher-tier one is mostly judgement noise on any single round; the
 * score is the high-precision version of the same signal, and the Wall flags it.
 * This page exists so a mis-click can be corrected.
 */
export default function HistoryPage({ ctx }: { ctx: ContestContext }) {
  const type = ctx.active.key
  const [loaded, setLoaded] = useState<{ type: string; rounds: RoundSummary[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const { rounds } = await api.history(type)
      setLoaded({ type, rounds })
    } catch (err) { setError(String(err)) }
  }, [type])
  useEffect(() => { void load() }, [load])

  const correct = async (matchId: number, body: { winner_id?: number; tie?: boolean }) => {
    setError(null)
    try {
      await api.correctMatch(matchId, body)
      await Promise.all([load(), ctx.refresh()])
    } catch (err) { setError(String(err)) }
  }

  const rounds = loaded?.type === type ? loaded.rounds : null

  return (
    <div className="page">
      <h1>Past rounds, {ctx.active.label}</h1>
      {error && <p className="note is-error" role="alert">{error}</p>}
      {!rounds && !error && <p className="soft">Loading…</p>}
      {rounds && !rounds.length && <p className="soft">No rounds yet. Rank a set and it shows up here.</p>}
      {rounds && rounds.length > 0 && (
        <p className="soft">
          {rounds.length < ctx.active.stats.rounds
            ? `The latest ${rounds.length} of ${ctx.active.stats.rounds}. ` : ''}
          Results that went against the tiers are listed under a round, so a mis-click is easy to fix.
        </p>
      )}

      <ul className="rounds">
        {rounds?.map((round) => {
          const placed = round.placed_id === null ? null
            : round.ordering.flat().find((entry) => entry?.id === round.placed_id)
          return (
            <li key={round.set_id}>
              <h2>
                {shortDate(round.created_at)}
                {placed && <span className="soft"> Placed {placed.title}</span>}
              </h2>
              <ol className="round-order">
                {round.ordering.map((tier, index) => (
                  <li key={index}>
                    {!placed && <strong>{index + 1}</strong>}
                    {tier.map((entry) => entry && (
                      <span className="round-title" key={entry.id}>
                        <Poster item={entry} size="chip" />
                        <span>{entry.title}</span>
                      </span>
                    ))}
                    {tier.length > 1 && <span className="soft">tied</span>}
                  </li>
                ))}
              </ol>

              {round.upsets.map((upset) => (
                <div className="upset" key={upset.match_id}>
                  <span>
                    {upset.winner?.title} <span className="soft">({upset.winner?.tier})</span>
                    {upset.is_tie ? ' tied with ' : ' went above '}
                    {upset.loser?.title} <span className="soft">({upset.loser?.tier})</span>
                  </span>
                  {ctx.canEdit && (
                    <span className="row">
                      <button type="button" className="button is-quiet"
                        onClick={() => void correct(upset.match_id, { winner_id: upset.loser?.id })}>
                        Flip
                      </button>
                      <button type="button" className="button is-quiet"
                        onClick={() => void correct(upset.match_id, { tie: !upset.is_tie })}>
                        {upset.is_tie ? 'Untie' : 'Make it a tie'}
                      </button>
                    </span>
                  )}
                </div>
              ))}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
