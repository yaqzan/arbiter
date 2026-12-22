import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import type { MediaTypeInfo, Item } from '../types'
import Poster from './Poster'

/** Finds a title in any contest; if you don't have it, goes on to add it. */
export default function FindBox({ types, canEdit }: { types: MediaTypeInfo[]; canEdit: boolean }) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Item[] | null>(null)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLFormElement>(null)
  const navigate = useNavigate()
  const text = query.trim()

  useEffect(() => {
    setFound(null)
    if (!text) return undefined
    let live = true
    const timer = window.setTimeout(() => {
      api.items({ q: text, limit: 7 })
        .then((data) => { if (live) setFound(data.items) })
        .catch(() => { if (live) setFound([]) })
    }, 180)
    return () => { live = false; window.clearTimeout(timer) }
  }, [text])

  const done = () => { setOpen(false); setQuery('') }
  const addUrl = `/add?q=${encodeURIComponent(text)}`

  return (
    <form
      ref={box}
      className="find"
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        if (!text || !found) return
        if (found.length) navigate(`/?type=${found[0].media_type}&title=${found[0].id}`)
        else if (canEdit) navigate(addUrl)
        else return
        done()
      }}
      onBlur={(event) => { if (!box.current?.contains(event.relatedTarget)) setOpen(false) }}
      onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false) }}
    >
      <input
        type="search"
        aria-label={canEdit ? 'Find or add a title' : 'Find a title'}
        placeholder={canEdit ? 'Find or add a title' : 'Find a title'}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(event) => { setQuery(event.target.value); setOpen(true) }}
      />
      {open && text && found && (
        <div className="find-results">
          {found.map((item) => (
            <Link key={item.id} to={`/?type=${item.media_type}&title=${item.id}`} onClick={done}>
              <Poster item={item} size="chip" />
              <span>
                {item.title}
                <span className="soft">
                  {[item.year, types.find((type) => type.key === item.media_type)?.label]
                    .filter(Boolean).join(' · ')}
                </span>
              </span>
            </Link>
          ))}
          {!found.length && <p className="soft">Not in the library.</p>}
          {canEdit && <Link to={addUrl} onClick={done}>Look up “{text}” to add it</Link>}
        </div>
      )}
    </form>
  )
}
