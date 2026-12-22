import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import type { ContestContext } from '../App'
import type { Item } from '../types'
import { plural, released, titleColour, watched } from '../format'
import { gridColumns, useFit } from '../useFit'
import Poster from '../components/Poster'
import TitleSheet from '../components/TitleSheet'
import { TIER_LABELS } from '../components/TierPicker'

/** Below this share compared, a place number would say more about which titles
 *  happened to come up than how good they are. */
const NUMBERED_FROM = 1 / 3
const ROWS = 2                 // rows a shelf shows before "more"
const SPINE = 28               // the width of one, as in styles.css
const spinesAcross = (node: HTMLElement) => Math.floor(node.clientWidth / SPINE)

/**
 * Home: the whole contest as shelves, one per filed tier, best at the top.
 *
 * It is the leaderboard and the review queue in one. The number on a poster is its
 * place in the whole contest by score, not within its shelf, so a 4 that outscores
 * a 5 shows it. Titles nobody has compared are spines: they have a tier but no
 * place, and numbering them would be made up. Until a third of the contest has been
 * compared nothing is numbered and everything stays a poster.
 */
export default function WallPage({ ctx }: { ctx: ContestContext }) {
  const type = ctx.active.key
  const [loaded, setLoaded] = useState<{ type: string; items: Item[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [params, setParams] = useSearchParams()
  const openId = Number(params.get('title')) || null

  const load = useCallback(async () => {
    try {
      const { items } = await api.leaderboard(type)
      setLoaded({ type, items })
      setError(null)
    } catch (err) { setError(String(err)) }
  }, [type])
  useEffect(() => { void load() }, [load])

  const open = useCallback((id: number | null) => {
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (id) next.set('title', String(id))
      else next.delete('title')
      return next
    }, { replace: id === null })
  }, [setParams])

  // A slow answer for the contest you just left must not be drawn under this one.
  const items = loaded?.type === type ? loaded.items : null
  const { shelves, places, numbered } = useMemo(() => shelve(items ?? []), [items])

  const fresh = ctx.arrivals.filter((item) => item.media_type === type)
  const noun = ctx.active.singular

  return (
    <div className="wall">
      <h1 className="sr-only">{ctx.active.label}</h1>
      {error && <p className="note is-error" role="alert">{error}</p>}
      {!items && !error && <p className="boot">Loading…</p>}

      {fresh.length > 0 && <NewShelf items={fresh} type={type} noun={noun} />}
      {items && <Prompt ctx={ctx} numbered={numbered} />}
      {items && <Misfiled ctx={ctx} items={items} onOpen={open} onChanged={load} />}

      {items && !items.length && (
        <div className="empty">
          <h2>Nothing here yet</h2>
          <p className="soft">
            {ctx.canEdit
              ? <>Import what you've watched, or look titles up, on <Link to="/add">Add titles</Link>.</>
              : 'No titles in this contest.'}
          </p>
        </div>
      )}

      {shelves.map((shelf) => (
        <Shelf key={`${type}-${shelf.tier}`} shelf={shelf} noun={noun} places={places}
          numbered={numbered} dates={ctx.canEdit} onOpen={open} />
      ))}

      {openId && (
        <TitleSheet key={openId} id={openId} ctx={ctx} onClose={() => open(null)}
          onChanged={() => void load()} />
      )}
    </div>
  )
}

interface ShelfData { tier: number | null; compared: Item[]; waiting: Item[] }

function shelve(items: Item[]) {
  const compared = items.filter((item) => item.elo_rounds > 0)   // already best first
  const places = new Map(compared.map((item, index) => [item.id, index + 1]))
  const shelves: ShelfData[] = [5, 4, 3, 2, 1, null].map((tier) => {
    const own = items.filter((item) => item.tier === tier)
    return {
      tier,
      compared: own.filter((item) => item.elo_rounds > 0),
      waiting: own.filter((item) => item.elo_rounds === 0),
    }
  }).filter((shelf) => shelf.compared.length + shelf.waiting.length > 0)
  return { shelves, places, numbered: compared.length >= items.length * NUMBERED_FROM }
}

/** What the places are worth so far, and the way to make them better. */
function Prompt({ ctx, numbered }: { ctx: ContestContext; numbered: boolean }) {
  const { label, key, stats } = ctx.active
  if (stats.total < 2 || (!stats.rounds_to_go && numbered)) return null
  if (!ctx.canEdit) {
    return numbered ? null
      : <p className="wall-note">Too few {label} have been compared to number them yet.</p>
  }
  return (
    <div className="prompt">
      <p>
        <strong>{stats.compared} of {stats.total} {label} ranked at least once.</strong>{' '}
        <span className="soft">
          About {plural(stats.rounds_to_go, 'round')} of six until the order can be trusted.
          {!numbered && ' Numbers appear once a third have been ranked.'}
        </span>
      </p>
      <Link className="button" to={`/rank?type=${key}`}>Rank {label}</Link>
    </div>
  )
}

function Shelf({ shelf, noun, places, numbered, dates, onOpen }: {
  shelf: ShelfData
  noun: string
  places: Map<number, number>
  /** False while too little is compared: all posters, no places. */
  numbered: boolean
  /** Watch dates are for the owner, never a visitor. */
  dates: boolean
  onOpen: (id: number) => void
}) {
  const posters = numbered ? shelf.compared : [...shelf.compared, ...shelf.waiting]
  const spines = numbered ? shelf.waiting : []
  const total = shelf.compared.length + shelf.waiting.length
  const [posterRef, across] = useFit(gridColumns, 8)
  const [all, setAll] = useState(false)

  const room = across * ROWS
  const cut = !all && posters.length > room
  const shown = cut ? posters.slice(0, room - 1) : posters

  return (
    <section className={`shelf${spines.length ? '' : ' is-wide'}`}>
      <div className="shelf-head">
        <div className="numeral" aria-hidden="true">{shelf.tier ?? '?'}</div>
        <h2>{shelf.tier ? TIER_LABELS[shelf.tier] : 'No tier yet'}</h2>
        <p className="soft">{plural(total, noun, noun.endsWith('series') ? noun : undefined)}</p>
      </div>

      <div className="posters" ref={posterRef}>
        {shown.map((item) => (
          <button type="button" className="wall-title" key={item.id} onClick={() => onOpen(item.id)}>
            <Poster item={item} size="wall" />
            {item.contested && item.implied_tier && (
              <span className="flag" title={`Scores like a ${item.implied_tier}`}>
                <Arrow up={item.implied_tier > (item.tier ?? 0)} />{item.implied_tier}
              </span>
            )}
            <span className="caption">
              {numbered && places.has(item.id) && <strong>{places.get(item.id)}</strong>}
              <span>{item.title}</span>
            </span>
            {dates && <span className="date soft">{watched(item)}</span>}
          </button>
        ))}
        {cut && (
          <button type="button" className="more-tile" onClick={() => setAll(true)}>
            <strong>{posters.length - shown.length}</strong> more
          </button>
        )}
        {all && posters.length > room && (
          <button type="button" className="more-tile" onClick={() => setAll(false)}>Show fewer</button>
        )}
        {!posters.length && <p className="soft none">None compared yet</p>}
      </div>

      {spines.length > 0 && <Spines items={spines} dates={dates} onOpen={onOpen} />}
    </section>
  )
}

const HEIGHTS = [100, 94, 97, 91, 96]

function Spines({ items, dates, onOpen }: {
  items: Item[]; dates: boolean; onOpen: (id: number) => void
}) {
  const [ref, across] = useFit(spinesAcross, 11)
  const [all, setAll] = useState(false)
  const room = across * ROWS
  const shown = all ? items : items.slice(0, room)
  const rows: Item[][] = []
  for (let i = 0; i < shown.length; i += across) rows.push(shown.slice(i, i + across))

  return (
    <div className="spines" ref={ref}>
      {rows.map((row, index) => (
        <div className="spine-row" key={index}>
          {row.map((item) => (
            <button type="button" key={item.id}
              title={[item.title, released(item), dates && watched(item)].filter(Boolean).join(', ')}
              style={{ ...titleColour(item.title), height: `${HEIGHTS[item.id % HEIGHTS.length]}%` }}
              onClick={() => onOpen(item.id)}>
              <span>{item.title}</span>
            </button>
          ))}
        </div>
      ))}
      <p className="soft">
        {items.length} not compared yet
        {items.length > room && (
          <button type="button" className="text-button" onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : 'Show all'}
          </button>
        )}
      </p>
    </div>
  )
}

/** Shelf zero: what came in and has no place yet. Only the owner gets any. */
function NewShelf({ items, type, noun }: { items: Item[]; type: string; noun: string }) {
  const [ref, across] = useFit(gridColumns, 8)
  const one = items.length === 1
  return (
    <section className="shelf new-shelf">
      <div className="shelf-head">
        <div className="numeral">{items.length}</div>
        <h2>New</h2>
        <p>Not placed yet</p>
      </div>
      <div className="posters" ref={ref}>
        {items.slice(0, across).map((item) => (
          <Link className="wall-title" key={item.id} to={`/new?type=${type}&title=${item.id}`}>
            <Poster item={item} size="wall" />
            <span className="caption"><span>{item.title}</span></span>
            <span className="date">{watched(item)}</span>
          </Link>
        ))}
      </div>
      <div className="new-go">
        <p>Newest first. Pick a spot for each one and it joins the wall.</p>
        <Link className="button" to={`/new?type=${type}&title=${items[0].id}`}>
          {one ? `Place this ${noun}` : 'Start placing'}
        </Link>
      </div>
    </section>
  )
}

/**
 * The audit's findings: titles whose score has left the tier they are filed under.
 *
 * **A review queue, not a verdict.** About one in six is a false alarm, so nothing
 * here moves a tier on its own. "Keep" lasts for this visit only: a dismissal that
 * stuck would quietly hide a real finding forever.
 */
function Misfiled({ ctx, items, onOpen, onChanged }: {
  ctx: ContestContext
  items: Item[]
  onOpen: (id: number) => void
  onChanged: () => Promise<void>
}) {
  const [kept, setKept] = useState<Set<number>>(new Set())
  const [drift, setDrift] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sure = items.filter((item) => item.contested && !kept.has(item.id))
  const near = items.filter((item) => item.contested_raw && !item.contested && !kept.has(item.id))
  if (!sure.length && !near.length) return null

  const move = async (item: Item) => {
    setError(null)
    try {
      await api.updateItem(item.id, { tier: item.implied_tier })
      await Promise.all([onChanged(), ctx.refresh()])
    } catch (err) { setError(String(err)) }
  }

  const row = (item: Item, text: string) => (
    <li key={item.id}>
      <button type="button" className="misfiled-title" onClick={() => onOpen(item.id)}>
        <Poster item={item} size="chip" />
        <span><strong>{item.title}</strong> {text}</span>
      </button>
      {ctx.canEdit && (
        <span className="misfiled-actions">
          <button type="button" className="button" onClick={() => void move(item)}>
            Move to {item.implied_tier}
          </button>
          <button type="button" className="button is-quiet"
            onClick={() => setKept(new Set(kept).add(item.id))}>
            Keep at {item.tier}
          </button>
        </span>
      )}
    </li>
  )

  return (
    <section className="misfiled" aria-label="Titles that look misfiled">
      {error && <p className="note is-error" role="alert">{error}</p>}
      <ul>
        {sure.map((item) => row(item,
          `is filed as a ${item.tier} but keeps landing with the ${item.implied_tier}s, `
          + `after ${plural(item.elo_rounds, 'round')}.`))}
        {drift && near.map((item) => row(item,
          `is a ${item.tier}, just over the line into ${item.implied_tier}.`))}
      </ul>
      {near.length > 0 && (
        <button type="button" className="text-button" aria-expanded={drift}
          onClick={() => setDrift(!drift)}>
          {drift ? 'Hide the close calls'
            : `${near.length} ${sure.length ? 'more ' : ''}${near.length === 1 ? 'is' : 'are'} just over a tier line. Usually noise.`}
        </button>
      )}
    </section>
  )
}

const Arrow = ({ up }: { up: boolean }) => (
  <svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true"
    style={up ? { transform: 'rotate(180deg)' } : undefined}>
    <path d="M5.5 1V10M1.5 6.5L5.5 10.5L9.5 6.5" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
)
