import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import type { ContestContext } from '../App'
import type { SearchResult } from '../types'
import { plural, shortDate } from '../format'
import Poster from '../components/Poster'

interface ImportEvent { stage: string; done?: number; total?: number; result?: any; error?: string }

export default function AddPage({ ctx }: { ctx: ContestContext }) {
  const [params, setParams] = useSearchParams()
  const asked = params.get('q') ?? ''
  const [query, setQuery] = useState(asked)
  const [results, setResults] = useState<SearchResult[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const [status, setStatus] = useState<Awaited<ReturnType<typeof api.importStatus>> | null>(null)
  const [progress, setProgress] = useState<ImportEvent | null>(null)
  const [importResult, setImportResult] = useState<any>(null)

  const readStatus = useCallback(() => {
    void api.importStatus().then(setStatus).catch(() => {})
  }, [])
  useEffect(readStatus, [readStatus])

  // The search lives in the address, so the header's box and this one are the same.
  useEffect(() => {
    setQuery(asked)
    setResults(null)
    setSearchError(null)
    if (!asked.trim()) return undefined
    let live = true
    setSearching(true)
    api.search(asked)
      .then((data) => { if (live) setResults(data.results) })
      .catch((err) => { if (live) setSearchError(String(err)) })
      .finally(() => { if (live) setSearching(false) })
    return () => { live = false; setSearching(false) }
  }, [asked])

  const add = async (result: SearchResult, watched: boolean) => {
    setSearchError(null)
    try {
      const { item } = await api.addItem({ guid: result.guid, media_type: result.media_type, watched })
      setResults((current) => current?.map((r) =>
        r.guid === result.guid ? { ...r, existing_id: item.id } : r) ?? null)
      await ctx.refresh()
    } catch (err) { setSearchError(String(err)) }
  }

  const runImport = (dryRun: boolean) => {
    setImportResult(null)
    setProgress({ stage: 'starting' })
    api.importPlex((event) => {
      if (event.stage === 'done') {
        setProgress(null)
        setImportResult(event.result)
        void ctx.refresh()
        readStatus()
      } else setProgress(event)
    }, dryRun)
  }
  const importing = !!progress && progress.stage !== 'error'

  const label = (key: string) => ctx.types.find((type) => type.key === key)?.label ?? key

  return (
    <div className="page add-page">
      <h1>Add titles</h1>

      <section>
        <h2>Look one up</h2>
        <form className="row" onSubmit={(event) => {
          event.preventDefault()
          setParams(query.trim() ? { q: query.trim() } : {})
        }}>
          <input type="search" aria-label="Title" placeholder="Title" value={query}
            onChange={(event) => setQuery(event.target.value)} />
          <button className="button" type="submit" disabled={searching}>
            {searching ? 'Searching…' : 'Search'}
          </button>
        </form>
        {searchError && <p className="note is-error" role="alert">{searchError}</p>}
        {results && !results.length && <p className="soft">Plex has nothing called that.</p>}

        <ul className="rows">
          {results?.map((result) => (
            <li key={result.guid}>
              <div className="row-title">
                <Poster item={result} size="chip" />
                <span>
                  {result.title}
                  <span className="soft">
                    {[result.year, label(result.media_type), result.studio].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </div>
              {result.existing_id ? (
                ctx.arrivals.some((item) => item.id === result.existing_id)
                  ? <Link className="button" to={`/new?title=${result.existing_id}`}>Place it</Link>
                  : <Link className="button is-quiet"
                      to={`/library?type=${result.media_type}`}>In the library</Link>
              ) : (
                <span className="row">
                  <button type="button" className="button" onClick={() => void add(result, true)}>
                    I've seen it
                  </button>
                  <button type="button" className="button is-quiet" onClick={() => void add(result, false)}>
                    Add for later
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Import from Plex</h2>
        <p className="soft">
          Brings in everything Plex says you've watched. Episodes count towards their show, and a
          tier you've set is never changed.
          {status?.last_plex_import ? ` Last run ${shortDate(status.last_plex_import)}.` : ''}
        </p>
        {status && !status.plex_db_present && (
          <p className="note is-error">Plex's database wasn't found. Set ARBITER_PLEX_DB.</p>
        )}
        {status && !status.plex_token && (
          <p className="note is-error">No Plex token found. Set ARBITER_PLEX_TOKEN.</p>
        )}
        <p className="row">
          <button type="button" className="button" disabled={importing} onClick={() => runImport(false)}>
            {importing ? 'Importing…' : 'Import'}
          </button>
          <button type="button" className="button is-quiet" disabled={importing}
            onClick={() => runImport(true)}>See what it would add</button>
        </p>

        {progress && (progress.error ? <p className="note is-error" role="alert">{progress.error}</p> : (
          <div role="status">
            {progress.stage}{progress.total ? `, ${progress.done} of ${progress.total}` : '…'}
            {progress.total ? (
              <span className="gauge">
                <span style={{ width: `${(100 * (progress.done ?? 0)) / progress.total}%` }} />
              </span>
            ) : null}
          </div>
        ))}

        {importResult && (
          <p className="note">
            {importResult.dry_run
              ? `Plex has ${plural(importResult.resolved_titles, 'watched title')}. Nothing was saved.`
              : `${importResult.created} added, ${importResult.updated} updated, ${importResult.unchanged} unchanged.`}
            {importResult.unresolved > 0 && ` ${importResult.unresolved} couldn't be identified.`}{' '}
            {Object.entries(importResult.by_type ?? {})
              .map(([key, count]) => `${label(key)} ${count}`).join(', ')}
          </p>
        )}
      </section>
    </div>
  )
}
