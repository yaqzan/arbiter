import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import type { ContestContext } from '../App'
import type { Anchors, Item } from '../types'
import { imdbUrl, plural, released, watched } from '../format'
import Poster from '../components/Poster'
import TierPicker, { TIER_LABELS } from '../components/TierPicker'
import TitleSheet from '../components/TitleSheet'

/** `gap: n` is the space above rung n (n = rungs.length is below the last one). */
type Spot = { gap: number } | { level: number }

/**
 * One new title at a time, against a short ladder you already know.
 *
 * Placing records only what the click said: this title against its two neighbours.
 * The ladder's own order came from the scores, so storing it too would feed the
 * fit its own output as evidence. See ranking.place_item.
 */
export default function ArrivalsPage({ ctx }: { ctx: ContestContext }) {
  const queue = ctx.arrivals
  const [params, setParams] = useSearchParams()
  const wanted = Number(params.get('title')) || null
  // Arriving from a contest's shelf without a title starts on that contest's newest.
  const current = queue.find((item) => item.id === wanted)
    ?? queue.find((item) => item.media_type === ctx.active.key) ?? queue[0] ?? null

  const [saved, setSaved] = useState<{ item: Item; undo: () => Promise<void> } | null>(null)
  const [details, setDetails] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const go = useCallback((item: Item | undefined) => {
    setParams(item ? { type: item.media_type, title: String(item.id) } : {}, { replace: true })
  }, [setParams])

  /** The one after `item`, going round to the start. */
  const after = (item: Item) => {
    const rest = queue.filter((other) => other.id !== item.id)
    return rest[queue.indexOf(item)] ?? rest[0]
  }

  const onPlaced = async (item: Item, setId: number) => {
    const next = after(item)
    let undone = false            // so a retry after a failed tier reset skips step one
    setSaved({
      item,
      undo: async () => {
        if (!undone) await api.undoRound(item.media_type, setId)
        undone = true
        await api.updateItem(item.id, { tier: item.tier })
        await ctx.refresh()
        setSaved(null)
        go(item)
      },
    })
    await ctx.refresh()
    go(next)
  }

  const undoing = useRef(false)
  const undo = async () => {
    if (undoing.current) return
    undoing.current = true
    setError(null)
    try { await saved?.undo() } catch (err) { setError(String(err)) }
    undoing.current = false
  }

  const banner = saved && (
    <p className="note placed-note" role="status">
      <span><strong>{saved.item.title}</strong> is on the wall.</span>
      <button type="button" className="text-button" onClick={() => void undo()}>Undo</button>
    </p>
  )

  if (!current) {
    return (
      <div className="page">
        {banner}
        <div className="empty">
          <h1>Everything new has a place</h1>
          <p className="soft">Titles show up here after an import, or when you add one you've watched.</p>
          <p className="row">
            <Link className="button" to={`/?type=${ctx.active.key}`}>See the wall</Link>
            <Link className="button is-quiet" to="/add">Add titles</Link>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="page arrivals">
      <div className="arrivals-head">
        <h1>New arrivals</h1>
        <p className="soft">{plural(queue.length, 'title')} to place</p>
      </div>
      {banner}
      {error && <p className="note is-error" role="alert">{error}</p>}

      <Queue items={queue} current={current} onPick={go} />

      <PlaceOne
        // Tier and contest too: changing either in Details makes the ladder stale.
        key={`${current.id}-${current.tier}-${current.media_type}`}
        id={current.id}
        contest={ctx.types.find((type) => type.key === current.media_type)?.label ?? ''}
        onPlaced={onPlaced}
        onSkip={queue.length > 1 ? () => go(after(current)) : undefined}
        onDetails={() => setDetails(current.id)}
      />

      {details && (
        <TitleSheet id={details} ctx={ctx} onClose={() => setDetails(null)} onChanged={() => {}} />
      )}
    </div>
  )
}

function Queue({ items, current, onPick }: {
  items: Item[]; current: Item; onPick: (item: Item) => void
}) {
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = strip.current
    const on = box?.querySelector<HTMLElement>('[aria-current]')
    // Scrolls the strip only; scrollIntoView would move the page as well.
    if (box && on) box.scrollTo({ left: on.offsetLeft - box.clientWidth / 2 + on.clientWidth / 2 })
  }, [current.id])

  return (
    <div className="queue" ref={strip} aria-label="Titles to place">
      {items.map((item) => (
        <button type="button" key={item.id} title={item.title} aria-label={item.title}
          aria-current={item.id === current.id ? 'true' : undefined} onClick={() => onPick(item)}>
          <Poster item={item} size="wall" />
        </button>
      ))}
    </div>
  )
}

function PlaceOne({ id, contest, onPlaced, onSkip, onDetails }: {
  id: number
  contest: string
  onPlaced: (item: Item, setId: number) => Promise<void>
  onSkip?: () => void
  onDetails: () => void
}) {
  const [ladder, setLadder] = useState<Anchors | null>(null)
  const [spot, setSpot] = useState<Spot | null>(null)
  // null until you touch the picker; until then the filed tier, or the spot's, applies.
  const [chosen, setChosen] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // A ref, not the state above: two clicks in one frame would both see `false`.
  const lock = useRef(false)

  useEffect(() => {
    let live = true
    api.anchors(id)
      .then((data) => { if (live) setLadder(data) })
      .catch((err) => { if (live) setError(String(err)) })
    return () => { live = false }
  }, [id])

  if (!ladder) return <p className="boot">{error ?? 'Loading…'}</p>

  const { item, anchors, gap_tiers: gapTiers } = ladder
  const reads = !spot ? null : 'gap' in spot ? gapTiers[spot.gap] : anchors[spot.level].implied_tier
  const tier = chosen ?? item.tier ?? reads

  const save = async () => {
    if (!spot || lock.current) return
    lock.current = true
    setSaving(true)
    setError(null)
    try {
      const placed = await api.place({
        item_id: item.id,
        ...('level' in spot
          ? { level_id: anchors[spot.level].id }
          : { above_id: anchors[spot.gap - 1]?.id, below_id: anchors[spot.gap]?.id }),
        tier: tier !== item.tier && tier ? tier : undefined,
      })
      await onPlaced(item, placed.set_id)
    } catch (err) {
      setError(String(err))
      lock.current = false
      setSaving(false)
    }
  }

  const gap = (index: number) => {
    const on = !!spot && 'gap' in spot && spot.gap === index
    const above = anchors[index - 1], below = anchors[index]
    const where = !above ? `above ${below.title}`
      : !below ? `below ${above.title}` : `between ${above.title} and ${below.title}`
    return (
      <li key={`gap-${index}`}>
        <button type="button" className="gap" aria-pressed={on} disabled={saving}
          aria-label={`Put ${item.title} ${where}. Reads as a ${gapTiers[index]}.`}
          onClick={() => setSpot({ gap: index })}>
          {on ? <Poster item={item} size="chip" /> : <span className="plus" aria-hidden="true" />}
          <span className="gap-text">
            {on ? item.title : !above ? 'Better than all of these'
              : !below ? 'Worse than all of these' : 'Here'}
          </span>
          <span className="gap-tier">{gapTiers[index]}</span>
        </button>
      </li>
    )
  }

  return (
    <div className="place">
      <div className="place-title">
        <Poster item={item} size="hero" />
        <div>
          <h2>
            <a href={imdbUrl(item)} target="_blank" rel="noreferrer" title="Open on IMDb">{item.title}</a>
          </h2>
          <p className="soft">
            {[contest, released(item), item.studio].filter(Boolean).join(' · ')}
          </p>
          {item.last_watched_at && <p>{watched(item)}</p>}
          {item.summary && <p className="place-summary soft">{item.summary}</p>}
          <p className="row">
            {onSkip && (
              <button type="button" className="button is-quiet" onClick={onSkip} disabled={saving}>
                Not now
              </button>
            )}
            <button type="button" className="text-button" onClick={onDetails}>Details</button>
          </p>
        </div>
      </div>

      {anchors.length === 0 ? (
        <div className="empty">
          <h2>Nothing to place it against</h2>
          <p className="soft">Nothing already in {contest} has a tier yet. Give a few titles one first.</p>
        </div>
      ) : (
        <div className="ladder">
          <h2>Where does it go?</h2>
          <ol>
            {anchors.map((anchor, index) => {
              const on = !!spot && 'level' in spot && spot.level === index
              return [
                gap(index),
                <li key={anchor.id} className={`rung${on ? ' is-level' : ''}`}>
                  <Poster item={anchor} size="chip" />
                  <span className="rung-title">
                    {anchor.title}
                    <span className="soft">
                      {on ? `Level with ${item.title}` : `Filed as a ${anchor.tier}`}
                    </span>
                  </span>
                  <button type="button" className="button is-quiet" aria-pressed={on} disabled={saving}
                    aria-label={`About the same as ${anchor.title}`}
                    onClick={() => setSpot({ level: index })}>
                    Same
                  </button>
                </li>,
              ]
            })}
            {gap(anchors.length)}
          </ol>

          <div className="ladder-foot">
            {error && <p className="note is-error" role="alert">{error}</p>}
            {spot ? (
              <>
                <div>
                  <span className="foot-label">
                    {tier === item.tier ? 'Filed as' : 'File it as'} {tier}, {tier && TIER_LABELS[tier]}
                  </span>
                  {/* One answer cannot outweigh the tier, so the title would not land here. */}
                  {reads !== tier && (
                    <span className="foot-warn">
                      This spot is among your {reads}s. Filed as a {tier}, it stays with your {tier}s.
                      File it as a {reads} to put it here.
                    </span>
                  )}
                </div>
                <TierPicker value={tier} onChange={(next) => { if (next) setChosen(next) }} />
              </>
            ) : (
              <span className="soft">Pick a gap, or Same if you can't split them.</span>
            )}
            <button type="button" className="button" disabled={!spot || saving}
              onClick={() => void save()}>
              {saving ? 'Saving…' : onSkip ? 'Save, next' : 'Save'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
