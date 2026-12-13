import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import Reader from './Reader.jsx'
import Protect from './Protect.jsx'
import './study.css'

export default function Shared() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex,nofollow'
    document.head.append(meta)
    document.title = 'Shared notes'
    supabase.rpc('pf_study_share_view', { p_token: window.location.hash.slice(1) }).then(({ data: d, error: e }) => {
      if (e || !d) setError('This link is invalid, has expired or was revoked.')
      else setData(d)
    })
    return () => meta.remove()
  }, [])

  const { rows, num } = useMemo(() => {
    if (!data) return { rows: [], num: new Map() }
    const order = new Map()
    data.rows.forEach((r) => { const k = `${r.topic}\n${r.subtopic}`; if (!order.has(k)) order.set(k, order.size) })
    const sorted = [...data.rows].sort((a, b) => order.get(`${a.topic}\n${a.subtopic}`) - order.get(`${b.topic}\n${b.subtopic}`))
    const topics = [...new Set(sorted.map((r) => r.topic))]
    const map = new Map(topics.map((t, i) => [t, i + 1]))
    topics.forEach((t, i) => [...new Set(sorted.filter((r) => r.topic === t).map((r) => r.subtopic))].forEach((s, j) => map.set(`${t}\n${s}`, `${i + 1}.${j + 1}`)))
    return { rows: sorted, num: map }
  }, [data])

  if (error) return <p className="locked">{error}</p>
  if (!data) return <p className="locked">Loading…</p>
  return (
    <Protect label={data.label}>
      <div className="study shared">
        <main><div className="page">
          <h1 className="shared-title">{data.title}</h1>
          <Reader rows={rows} num={num} readOnly />
        </div></main>
      </div>
    </Protect>
  )
}
