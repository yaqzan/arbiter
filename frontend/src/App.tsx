import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { api } from './api'
import type { Item, MediaTypeInfo } from './types'
import { useTheme } from './theme'
import FindBox from './components/FindBox'
import WallPage from './pages/WallPage'
import ArrivalsPage from './pages/ArrivalsPage'
import RankPage from './pages/RankPage'
import LibraryPage from './pages/LibraryPage'
import AddPage from './pages/AddPage'
import HistoryPage from './pages/HistoryPage'

export interface ContestContext {
  types: MediaTypeInfo[]
  active: MediaTypeInfo
  /** New titles still to be placed, every contest. Always empty for a visitor. */
  arrivals: Item[]
  /** Re-reads the contests' progress and the arrivals. Call it after any change. */
  refresh: () => Promise<void>
  /** Whether this visitor can change anything. The server decides (a tailnet
   *  peer, see arbiter/auth.py) and enforces it; this only hides the controls. */
  canEdit: boolean
}

/** Pages that keep their place when you switch contest. The rest go to the Wall. */
const PER_CONTEST = ['/rank', '/history', '/library']

/** Ranking across every contest, where no single one is selected. */
export const isFunnel = (pathname: string, params: URLSearchParams) =>
  pathname === '/rank' && (params.get('type') ?? 'all') === 'all'

export default function App() {
  const [types, setTypes] = useState<MediaTypeInfo[]>([])
  const [arrivals, setArrivals] = useState<Item[]>([])
  const [error, setError] = useState<string | null>(null)
  const [example, setExample] = useState(false)
  // null until health answers, so the page never draws edit controls it then
  // has to take away. Anything but an explicit `authed: true` is a visitor.
  const [canEdit, setCanEdit] = useState<boolean | null>(null)
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const { dark, toggle } = useTheme()

  useEffect(() => {
    api.health()
      .then((h) => { setExample(!!h.example); setCanEdit(h.authed === true) })
      .catch(() => setCanEdit(false))
  }, [])

  const refresh = useCallback(async () => {
    try {
      const [registry, fresh] = await Promise.all([
        api.types(),
        canEdit ? api.arrivals().catch(() => ({ items: [] })) : { items: [] },
      ])
      setTypes(registry.types)
      setArrivals(fresh.items)
      setError(null)
    } catch (err) {
      setError(String(err))
    }
  }, [canEdit])

  useEffect(() => { if (canEdit !== null) void refresh() }, [canEdit, refresh])

  const activeKey = params.get('type') ?? types[0]?.key ?? 'movie'
  const active = useMemo(
    () => types.find((t) => t.key === activeKey) ?? types[0],
    [types, activeKey],
  )

  if (error && !active) {
    return (
      <div className="boot">
        <h1>Arbiter</h1>
        <p>Can't reach the server.</p>
        <code>{error}</code>
        <p className="soft">Start it with <code>python -m arbiter serve</code>.</p>
      </div>
    )
  }
  if (!active || canEdit === null) return <div className="boot">Loading…</div>

  const ctx: ContestContext = { types, active, arrivals, refresh, canEdit }
  const home = `/?type=${active.key}`
  const ownerOnly = (element: ReactElement) =>
    canEdit ? element : <Navigate to={home} replace />
  const contestPage = PER_CONTEST.includes(pathname) ? pathname : '/'
  const contestShown = pathname === '/' || (PER_CONTEST.includes(pathname) && !isFunnel(pathname, params))

  return (
    <div className="app">
      <header className="topbar">
        <Link className="brand" to={home}>Arbiter</Link>
        {!canEdit && <span className="soft">read only</span>}

        {/* Titles in different contests never meet, so which one you are in is the
            most important piece of state on the page: it stays visible everywhere. */}
        <nav className="contests" aria-label="Contest">
          {types.map((type) => (
            <Link
              key={type.key}
              to={`${contestPage}?type=${type.key}`}
              aria-current={contestShown && type.key === active.key ? 'true' : undefined}
            >
              {type.label}
              {type.stats.contested_confident > 0 && (
                <span className="misfiled-count" title={`${type.stats.contested_confident} look misfiled`}>
                  {type.stats.contested_confident}
                  <span className="sr-only"> look misfiled</span>
                </span>
              )}
            </Link>
          ))}
        </nav>

        <div className="tools">
          <FindBox types={types} canEdit={canEdit} />
          {canEdit && (
            <>
              {arrivals.length > 0 && (
                <NavLink className="button is-quiet" to={`/new?type=${active.key}`}>
                  New <span className="count">{arrivals.length}</span>
                </NavLink>
              )}
              <NavLink className="button" to="/rank?type=all">Rank</NavLink>
            </>
          )}
          <MoreMenu type={active.key} canEdit={canEdit} />
          <button type="button" className="icon-button" role="switch" aria-checked={dark}
            aria-label="Dark mode" title={dark ? 'Switch to light' : 'Switch to dark'}
            onClick={toggle}>
            {dark ? <Moon /> : <Sun />}
          </button>
        </div>
      </header>

      {example && (
        <p className="note">
          This is the example library, and it is read only. Run{' '}
          <code>python -m arbiter init</code> on the server to start your own.
        </p>
      )}
      {error && <p className="note is-error" role="alert">{error}</p>}

      <main>
        <Routes>
          <Route path="/" element={<WallPage ctx={ctx} />} />
          <Route path="/new" element={ownerOnly(<ArrivalsPage ctx={ctx} />)} />
          <Route path="/rank" element={ownerOnly(<RankPage ctx={ctx} />)} />
          <Route path="/history" element={<HistoryPage ctx={ctx} />} />
          <Route path="/library" element={<LibraryPage ctx={ctx} />} />
          <Route path="/add" element={ownerOnly(<AddPage ctx={ctx} />)} />
          {/* The old Leaderboard and Review pages are both the Wall now. */}
          <Route path="*" element={<Navigate to={home} replace />} />
        </Routes>
      </main>
    </div>
  )
}

function MoreMenu({ type, canEdit }: { type: string; canEdit: boolean }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const close = () => setOpen(false)
  return (
    <div
      ref={box}
      className="more"
      onBlur={(event) => { if (!box.current?.contains(event.relatedTarget)) close() }}
      onKeyDown={(event) => { if (event.key === 'Escape') close() }}
    >
      <button type="button" className="button is-quiet" aria-expanded={open}
        onClick={() => setOpen(!open)}>More</button>
      {open && (
        <div className="more-list">
          <Link to={`/library?type=${type}`} onClick={close}>All titles</Link>
          <Link to={`/history?type=${type}`} onClick={close}>Past rounds</Link>
          {canEdit && <Link to={`/add?type=${type}`} onClick={close}>Add titles</Link>}
        </div>
      )}
    </div>
  )
}

const Moon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    <path d="M15.5 11.2A7 7 0 0 1 6.8 2.5a7 7 0 1 0 8.7 8.7Z" fill="currentColor" />
  </svg>
)

const Sun = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    <circle cx="9" cy="9" r="3.6" fill="currentColor" />
    <path d="M9 0.8V3.2M9 14.8V17.2M0.8 9H3.2M14.8 9H17.2M3.2 3.2L4.9 4.9M13.1 13.1L14.8 14.8M14.8 3.2L13.1 4.9M4.9 13.1L3.2 14.8"
      stroke="currentColor" strokeWidth="1.7" />
  </svg>
)
