import { useEffect, useState } from 'react'
import { ANON_KEY, SUPABASE_URL, isConfigured } from './config.js'

const CACHE_KEY = 'portfolio-cache-v1'

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) || null
  } catch {
    return null
  }
}

async function fetchPortfolio(signal) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/pf_get_portfolio`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: '{}',
    signal,
  })
  if (!res.ok) {
    let detail = ''
    try {
      detail = (await res.json()).message || ''
    } catch {
      /* not JSON */
    }
    throw new Error(detail || `The server answered ${res.status}.`)
  }
  const data = await res.json()
  if (!data?.profile) throw new Error('No profile found. Did you run supabase/schema.sql?')
  return data
}

/**
 * Loads the whole public site in one request (the get_portfolio() function).
 * The last good copy is kept in localStorage, so repeat visits paint
 * instantly and refresh quietly in the background.
 */
export function usePortfolio() {
  const [state, setState] = useState(() => {
    const cached = isConfigured ? readCache() : null
    return { data: cached, loading: !cached, error: null }
  })

  useEffect(() => {
    if (!isConfigured) return undefined
    const controller = new AbortController()
    fetchPortfolio(controller.signal)
      .then((data) => {
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(data))
        } catch {
          /* storage full or blocked: not fatal */
        }
        setState({ data, loading: false, error: null })
      })
      .catch((err) => {
        if (err.name === 'AbortError') return
        setState((s) => ({ ...s, loading: false, error: err.message }))
      })
    return () => controller.abort()
  }, [])

  return state
}
