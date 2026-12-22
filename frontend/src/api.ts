import type {
  Anchors, ContestStats, Item, MediaTypeInfo, RankSet, RoundSummary, SearchResult,
} from './types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!response.ok) {
    let detail = response.statusText
    try {
      detail = (await response.json()).error ?? detail
    } catch { /* non-JSON error body */ }
    throw new Error(detail)
  }
  return response.json() as Promise<T>
}

export const api = {
  health: () => request<{
    status: string; items: number; rounds: number; example?: boolean
    /** True only for a tailnet peer (or a server run with ARBITER_OPEN=1). */
    authed?: boolean
  }>('/api/health'),

  types: () => request<{
    types: MediaTypeInfo[]
    tier_labels: Record<string, string>
    set_sizes: number[]
    default_set_size: number
  }>('/api/types'),

  items: (params: Record<string, string | number | undefined>) => {
    const query = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') query.set(key, String(value))
    })
    return request<{ items: Item[]; total: number }>(`/api/items?${query}`)
  },

  item: (id: number) => request<Item>(`/api/items/${id}`),

  updateItem: (id: number, patch: Partial<Item>) =>
    request<Item>(`/api/items/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteItem: (id: number) =>
    request<{ deleted: number }>(`/api/items/${id}`, { method: 'DELETE' }),

  search: (query: string) =>
    request<{ results: SearchResult[] }>(`/api/search?q=${encodeURIComponent(query)}`),

  addItem: (body: { guid: string; media_type?: string; tier?: number; watched?: boolean }) =>
    request<{ action: string; item: Item }>('/api/items', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  importStatus: () => request<{
    last_plex_import: number | null
    plex_db_present: boolean
    plex_token: boolean
    arr?: Record<string, boolean>
    mediastack?: Record<string, boolean>   // pre-rename servers
  }>('/api/import/status'),

  /** `type` 'all' lets the server pick the contest, staying with `current` unless told
   *  to `leave` it (least covered next) or `skip` it (the next one along). */
  rankSet: (type: string, size: number, current?: string | null, move?: 'leave' | 'skip') =>
    request<RankSet>(`/api/rank/set?type=${type}&size=${size}`
      + `${current ? `&current=${current}` : ''}${move ? `&${move}=1` : ''}`),

  submitRanking: (type: string, tiers: number[][]) =>
    request<{ set_id: number; pairs: number; stats: ContestStats }>('/api/rank/set-result', {
      method: 'POST',
      body: JSON.stringify({ type, tiers }),
    }),

  /** New titles nobody has compared yet, every contest, newest watched first. */
  arrivals: () => request<{ items: Item[] }>('/api/rank/arrivals'),

  anchors: (itemId: number) => request<Anchors>(`/api/rank/anchors?item=${itemId}`),

  /** Where one new title goes: its neighbours, or the one it is level with. */
  place: (body: {
    item_id: number; above_id?: number; below_id?: number; level_id?: number; tier?: number
  }) =>
    request<{ set_id: number; media_type: string }>('/api/rank/place', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  /** Give `setId` to undo that round only; refused if it is not the latest. */
  undoRound: (type: string, setId?: number) =>
    request<{ undone_set: number; stats: ContestStats }>('/api/rank/undo', {
      method: 'POST',
      body: JSON.stringify({ type, set_id: setId }),
    }),

  stats: (type: string) => request<ContestStats>(`/api/rank/stats?type=${type}`),

  leaderboard: (type: string) =>
    request<{ items: Item[] }>(`/api/rank/leaderboard?type=${type}`),

  history: (type: string) =>
    request<{ rounds: RoundSummary[] }>(`/api/rank/history?type=${type}`),

  correctMatch: (matchId: number, body: { winner_id?: number; tie?: boolean }) =>
    request(`/api/matches/${matchId}/result`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  refit: (type?: string) =>
    request(`/api/rank/refit${type ? `?type=${type}` : ''}`, { method: 'POST' }),

  /** The Plex import streams SSE — several hundred GUID lookups is long enough
   *  that a silent spinner reads as a hang. */
  importPlex(
    onEvent: (event: { stage: string; done?: number; total?: number; result?: unknown; error?: string }) => void,
    dryRun = false,
  ) {
    const controller = new AbortController()
    fetch(`/api/import/plex${dryRun ? '?dry_run=1' : ''}`, {
      method: 'POST',
      signal: controller.signal,
    }).then(async (response) => {
      const reader = response.body?.getReader()
      if (!reader) return
      const decoder = new TextDecoder()
      let buffer = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const chunks = buffer.split('\n\n')
        buffer = chunks.pop() ?? ''
        for (const chunk of chunks) {
          const line = chunk.split('\n').find((l) => l.startsWith('data: '))
          if (!line) continue
          try { onEvent(JSON.parse(line.slice(6))) } catch { /* keepalive */ }
        }
      }
    }).catch((error) => {
      if (error.name !== 'AbortError') onEvent({ stage: 'error', error: String(error) })
    })
    return () => controller.abort()
  },
}
