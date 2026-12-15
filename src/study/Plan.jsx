import { useCallback, useEffect, useState } from 'react'
import { useUI } from '../admin/ui-context.js'
import { supabase } from '../lib/supabase.js'

const key = (t, s) => `${t}\n${s}`

async function all(make) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await make().range(from, from + 999)
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}

function dayOf(run) {
  if (!run) return 0
  const t = new Date()
  t.setHours(0, 0, 0, 0)
  const diff = Math.floor((t - new Date(`${run.started_on}T00:00:00`)) / 864e5)
  return diff < 0 ? 0 : Math.min(run.days, diff + 1)
}

/** Reading runs, plan and bookmarks for one group. Only the buttons below ever write progress; just viewing never counts. */
export function usePlan(group) {
  const { toast } = useUI()
  const [runs, setRuns] = useState([])
  const [items, setItems] = useState([])
  const [marks, setMarks] = useState([])

  const load = useCallback(async () => {
    if (!group) return
    try {
      const r = await all(() => supabase.from('pf_study_runs').select('*').eq('group_name', group).order('created_at', { ascending: false }).order('id'))
      setRuns(r)
      setMarks(await all(() => supabase.from('pf_study_bookmarks').select('*').eq('group_name', group).order('id')))
      const ids = r.map((x) => x.id)
      setItems(ids.length ? await all(() => supabase.from('pf_study_run_items').select('*').in('run_id', ids).order('id')) : [])
    } catch (e) { toast(e.message, 'error') }
  }, [group, toast])
  useEffect(() => { load() }, [load])

  const run = async (query) => {
    const { error } = await query
    if (error) toast(error.message, 'error')
    else await load()
    return !error
  }
  const active = runs.find((r) => r.status === 'active')
  const cur = new Map(items.filter((i) => i.run_id === active?.id).map((i) => [key(i.topic, i.subtopic), i]))
  const today = dayOf(active)
  const counted = [...cur.values()].filter((i) => i.status !== 'skipped')
  const progress = { read: counted.filter((i) => i.status === 'read').length, total: counted.length }
  const track = {
    tracked: !!active,
    status: (t, s) => cur.get(key(t, s))?.status,
    day: (t, s) => cur.get(key(t, s))?.day,
    due: (t, s) => { const i = cur.get(key(t, s)); return !!i && i.status === 'todo' && i.day <= today },
    toggleRead: (t, s) => {
      const i = cur.get(key(t, s))
      if (!i) return
      const read = i.status !== 'read'
      return run(supabase.from('pf_study_run_items').update({ status: read ? 'read' : 'todo', read_at: read ? new Date().toISOString() : null }).eq('id', i.id))
    },
    marked: (t, s) => marks.some((m) => m.topic === t && m.subtopic === s),
    toggleMark: (t, s) => {
      const m = marks.find((x) => x.topic === t && x.subtopic === s)
      return run(m ? supabase.from('pf_study_bookmarks').delete().eq('id', m.id) : supabase.from('pf_study_bookmarks').insert({ group_name: group, topic: t, subtopic: s }))
    },
  }
  return { runs, items, marks, active, cur, today, progress, track, run, group }
}

export function PlanSheet({ plan, flat, open, close }) {
  const { confirm } = useUI()
  const { active, cur, today, runs, items, marks, progress, run, group } = plan
  const [name, setName] = useState(`Run ${runs.length + 1}`)
  const [days, setDays] = useState(30)
  const [start, setStart] = useState(() => new Date().toLocaleDateString('en-CA'))
  const mine = active ? flat.map(([t, s]) => cur.get(key(t, s))).filter(Boolean) : []
  const patch = (it, p) => run(supabase.from('pf_study_run_items').update(p).eq('id', it.id))
  const doneAt = (it) => patch(it, { status: it.status === 'read' ? 'todo' : 'read', read_at: it.status === 'read' ? null : new Date().toISOString() })

  const begin = async () => {
    if (active && !(await confirm({ title: 'Start a new run?', body: `“${active.name}” is saved in the history with all its progress. The new run starts from zero.`, confirmLabel: 'Start new run' }))) return
    if (await run(supabase.rpc('pf_study_start_run', { p_group: group, p_name: name.trim() || 'Run', p_days: days, p_start: start }))) setName(`Run ${runs.length + 2}`)
  }
  const Row = ({ it }) => (
    <div className={`prow ${it.status}`} key={it.id}>
      <b>{it.subtopic}</b><small>{it.topic}</small>
      <span>
        Day <input type="number" min={1} max={active.days} defaultValue={it.day} onBlur={(e) => { const d = Math.max(1, Math.min(active.days, Number(e.target.value) || it.day)); if (d !== it.day) patch(it, { day: d }) }} />
        <button onClick={() => open(it.topic, it.subtopic)}>Open</button>
        <button onClick={() => doneAt(it)}>{it.status === 'read' ? '✓ Read' : 'Mark read'}</button>
        <button onClick={() => patch(it, { status: it.status === 'skipped' ? 'todo' : 'skipped' })}>{it.status === 'skipped' ? 'Count it' : 'Skip'}</button>
      </span>
    </div>
  )
  const due = mine.filter((i) => i.status === 'todo' && i.day <= today)
  return (
    <div className="over"><div className="sheet plan">
      <h2>Plan and progress</h2>
      {active ? <>
        <p><b>{active.name}</b> · {today ? `Day ${today} of ${active.days}` : `starts on ${active.started_on}`} · {progress.read} of {progress.total} read</p>
        <progress value={progress.read} max={Math.max(1, progress.total)} />
        <h3>Today</h3>
        {due.length ? due.map((it) => <Row key={it.id} it={it} />) : <p>Nothing due. You are on track.</p>}
        <details><summary>Whole plan ({mine.length} subtopics)</summary>{mine.map((it) => <Row key={it.id} it={it} />)}</details>
        <div className="prow-actions">
          <button className="btn" onClick={() => run(supabase.rpc('pf_study_sync_run', { p_run: active.id }))}>Add new subtopics</button>
          <button className="btn" onClick={() => run(supabase.from('pf_study_runs').update({ status: 'completed', ended_at: new Date().toISOString() }).eq('id', active.id))}>Finish this run</button>
        </div>
      </> : <p>No active run. Subtopics you only look up are never counted. Only the Mark as read buttons count.</p>}
      <h3>{active ? 'Start a fresh run' : 'Start a run'}</h3>
      <label>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label>Days to finish<input type="number" min={1} max={365} value={days} onChange={(e) => setDays(Number(e.target.value) || 1)} /></label>
      <label>Start date<input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
      <button className="btn primary" onClick={begin}>Start run</button>
      {runs.filter((r) => r.id !== active?.id).length > 0 && <h3>History</h3>}
      {runs.filter((r) => r.id !== active?.id).map((r) => {
        const its = items.filter((i) => i.run_id === r.id && i.status !== 'skipped')
        return <p key={r.id}><b>{r.name}</b> · {r.status} · {r.started_on}{r.ended_at ? ` to ${r.ended_at.slice(0, 10)}` : ''} · {its.filter((i) => i.status === 'read').length} of {its.length} read</p>
      })}
      {marks.length > 0 && <h3>Bookmarks</h3>}
      {marks.map((m) => <p key={m.id}><button className="linkish" onClick={() => open(m.topic, m.subtopic)}>{m.topic} / {m.subtopic}</button></p>)}
      <button className="btn" onClick={close}>Close</button>
    </div></div>
  )
}
