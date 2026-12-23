import { useCallback, useEffect, useState } from 'react'
import { useUI } from '../admin/ui-context.js'
import { supabase } from '../lib/supabase.js'

const key = (t, s) => `${t}\n${s}`
const todayISO = () => new Date().toLocaleDateString('en-CA')
const dayNumber = (date) => {
  const t = new Date()
  t.setHours(0, 0, 0, 0)
  return Math.floor((t - new Date(`${date}T00:00:00`)) / 864e5) + 1 // 1 on the start date, 0 or less before it
}

async function all(make) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await make().range(from, from + 999)
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}

/** Rounds, the day-by-day plan and bookmarks for one group. Only the buttons ever write progress: just opening a topic never counts. */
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
  const current = runs.find((r) => r.status === 'draft' || r.status === 'active')
  const active = current?.status === 'active' ? current : undefined
  const mine = items.filter((i) => i.run_id === current?.id)
  const cur = new Map(mine.map((i) => [key(i.topic, i.subtopic), i]))
  const totalDays = Math.max(0, ...mine.map((i) => i.day))
  const today = active ? Math.max(0, dayNumber(active.started_on)) : 0
  const counted = mine.filter((i) => i.status !== 'skipped')
  const progress = { read: counted.filter((i) => i.status === 'read').length, total: counted.length }
  const track = {
    tracked: !!active,
    status: (t, s) => cur.get(key(t, s))?.status,
    day: (t, s) => cur.get(key(t, s))?.day,
    due: (t, s) => { const i = cur.get(key(t, s)); return !!active && !!i && i.status === 'todo' && i.day <= today },
    toggleRead: (t, s) => {
      const i = cur.get(key(t, s))
      if (!i || !active) return
      const read = i.status !== 'read'
      return run(supabase.from('pf_study_run_items').update({ status: read ? 'read' : 'todo', read_at: read ? new Date().toISOString() : null }).eq('id', i.id))
    },
    marked: (t, s) => marks.some((m) => m.topic === t && m.subtopic === s),
    toggleMark: (t, s) => {
      const m = marks.find((x) => x.topic === t && x.subtopic === s)
      return run(m ? supabase.from('pf_study_bookmarks').delete().eq('id', m.id) : supabase.from('pf_study_bookmarks').insert({ group_name: group, topic: t, subtopic: s }))
    },
  }
  return { runs, items, marks, current, active, mine, cur, totalDays, today, progress, track, run, group }
}

export function PlanSheet({ plan, flat, open, close }) {
  const { confirm } = useUI()
  const { runs, items, marks, current, active, mine, cur, totalDays, today, progress, run, group } = plan
  const [tab, setTab] = useState(active ? 'today' : 'plan')
  const [start, setStart] = useState(todayISO)
  const [per, setPer] = useState(3)
  const [name, setName] = useState('')
  const tabs = [...(active ? [['today', 'Today']] : []), ...(current ? [['plan', 'Plan']] : []), ['history', 'History']]
  const shown = tabs.some(([k]) => k === tab) ? tab : tabs[0][0]
  const unplanned = flat.filter(([t, s]) => !cur.has(key(t, s)))
  const dayChoices = Array.from({ length: totalDays + 1 }, (_, i) => i + 1)
  const roundName = name.trim() || `Round ${runs.length + 1}`

  const rid = current?.id // never read fields of a possibly missing round inside handlers
  const rname = current?.name
  const items$ = () => supabase.from('pf_study_run_items')
  const patch = (it, p) => run(items$().update(p).eq('id', it.id))
  const place = (t, s, day) => run(items$().upsert({ run_id: rid, topic: t, subtopic: s, day }, { onConflict: 'run_id,topic,subtopic' }))
  const createPlan = () => run(supabase.from('pf_study_runs').insert({ group_name: group, name: `Round ${runs.length + 1}`, status: 'draft' }))
  const begin = async () => { if (await run(supabase.from('pf_study_runs').update({ status: 'active', started_on: start }).eq('id', rid))) setTab('today') }
  const fill = () => run(supabase.rpc('pf_study_autofill', { p_run: rid, p_per_day: per }))
  const finish = () => run(supabase.from('pf_study_runs').update({ status: 'completed', ended_at: new Date().toISOString() }).eq('id', rid))
  const again = async () => {
    if (rid && !(await confirm({ title: 'Start again from the beginning?', body: `“${rname}” is saved in History exactly as it is. The new round uses the same day plan with nothing marked as read.`, confirmLabel: 'Start again' }))) return
    if (await run(supabase.rpc('pf_study_restart', { p_group: group, p_name: roundName, p_start: start }))) { setName(''); setTab('today') }
  }
  const dayOptions = () => dayChoices.map((d) => <option key={d} value={d}>{`Day ${d}${d > totalDays ? ' (new day)' : ''}`}</option>)

  const due = mine.filter((i) => i.status === 'todo' && i.day <= today).sort((a, b) => a.day - b.day)
  const next = mine.filter((i) => i.status === 'todo' && i.day > today).sort((a, b) => a.day - b.day)[0]
  const rowOrder = (a, b) => flat.findIndex(([t, s]) => t === a.topic && s === a.subtopic) - flat.findIndex(([t, s]) => t === b.topic && s === b.subtopic)

  return (
    <div className="over"><div className="sheet plan">
      <div className="phead"><h2>Study plan</h2><button className="btn small" onClick={close}>Close</button></div>
      <details className="help"><summary>How does this work?</summary>
        <ol>
          <li><b>Plan:</b> choose which topics to read on Day 1, Day 2 and so on. The total number of days comes from your plan.</li>
          <li><b>Read:</b> press Start. The Today tab then shows what is due. Tick each topic as you finish it.</li>
          <li><b>Start again any time:</b> your old progress stays in History, and the new round begins with nothing ticked.</li>
        </ol>
        <p>Topics you leave out of the plan are just for reference. They are never counted.</p>
      </details>

      {!runs.length && (
        <div className="empty">
          <h3>No plan for “{group}” yet</h3>
          <p>Make a plan by putting topics on days. For example, 3 topics on Day 1, 2 topics on Day 2.</p>
          <button className="btn primary" onClick={createPlan}>Create a plan</button>
        </div>
      )}

      {runs.length > 0 && <div className="ptabs">{tabs.map(([k, label]) => <button key={k} className={shown === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}</div>}

      {shown === 'today' && active && <>
        <p className="big">{today ? `Day ${Math.min(today, totalDays || 1)} of ${totalDays}` : `Starts on ${active?.started_on}`}<small> · {active?.name}</small></p>
        <progress value={progress.read} max={Math.max(1, progress.total)} />
        <p className="sub">{progress.read} of {progress.total} topics read</p>
        {due.length > 0 && <h3>Due now</h3>}
        {due.map((it) => (
          <div className="pitem" key={it.id}>
            <div><b>{it.subtopic}</b><small>{it.topic} · {it.day < today ? `was Day ${it.day}, overdue` : `Day ${it.day}`}</small></div>
            <span><button onClick={() => open(it.topic, it.subtopic)}>Open</button><button className="go" onClick={() => patch(it, { status: 'read', read_at: new Date().toISOString() })}>Mark as read</button></span>
          </div>
        ))}
        {!due.length && progress.total > 0 && progress.read === progress.total && <p>Everything in this plan is read. <button className="btn" onClick={finish}>Finish this round</button></p>}
        {!due.length && next && <p>Nothing is due. Next is Day {next.day}: {next.subtopic}.</p>}
        {!due.length && !next && !progress.total && <p>Your plan is empty. Add topics in the Plan tab.</p>}
      </>}

      {shown === 'plan' && current && <>
        <p className="big">{mine.length} topics over {totalDays} {totalDays === 1 ? 'day' : 'days'}<small> · {unplanned.length} not in the plan</small></p>
        {Array.from({ length: totalDays }, (_, k) => k + 1).map((d) => {
          const list = mine.filter((i) => i.day === d).sort(rowOrder)
          return (
            <section className="pday" key={d}>
              <h4>Day {d}<small>{list.length ? `${list.length} ${list.length === 1 ? 'topic' : 'topics'}` : 'Rest day'}</small></h4>
              {list.map((it) => (
                <div className={`pitem ${it.status}`} key={it.id}>
                  <div><b>{it.subtopic}</b><small>{it.topic}{it.status === 'read' ? ' · read' : it.status === 'skipped' ? ' · skipped' : ''}</small></div>
                  <span>
                    <select aria-label="Move to day" value={it.day} onChange={(e) => patch(it, { day: Number(e.target.value) })}>{dayOptions()}</select>
                    {active && <button onClick={() => patch(it, { status: it.status === 'skipped' ? 'todo' : 'skipped' })}>{it.status === 'skipped' ? 'Count it' : 'Skip'}</button>}
                    <button aria-label="Remove from plan" onClick={() => run(items$().delete().eq('id', it.id))}>✕</button>
                  </span>
                </div>
              ))}
            </section>
          )
        })}
        {unplanned.length > 0 && <>
          <h3>Not in the plan yet</h3>
          <p className="sub">Pick a day to add a topic. Choose “new day” to extend the plan.</p>
          {unplanned.map(([t, s]) => (
            <div className="pitem" key={key(t, s)}>
              <div><b>{s}</b><small>{t}</small></div>
              <span><select aria-label="Add to day" value="" onChange={(e) => place(t, s, Number(e.target.value))}><option value="" disabled>Add to day…</option>{dayOptions()}</select><button onClick={() => open(t, s)}>Open</button></span>
            </div>
          ))}
          <div className="pfill">Or add all of them automatically,
            <input type="number" min={1} max={50} value={per} onChange={(e) => setPer(Math.max(1, Number(e.target.value) || 1))} aria-label="Topics per day" /> topics per day
            <button className="btn" onClick={fill}>Fill the plan</button>
          </div>
        </>}
        {!active && <div className="pstart">
          <label>First day of reading<input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <button className="btn primary" disabled={!mine.length} onClick={begin}>Start reading</button>
          <p className="sub">You can still change the plan after you start.</p>
        </div>}
        {active && <button className="btn" onClick={finish}>Finish this round</button>}
      </>}

      {shown === 'history' && <>
        {runs.filter((r) => r.id !== current?.id).length === 0 && <p>No finished rounds yet. When you start again, the earlier round is kept here.</p>}
        {runs.filter((r) => r.id !== current?.id).map((r) => {
          const its = items.filter((i) => i.run_id === r.id && i.status !== 'skipped')
          const days = Math.max(0, ...items.filter((i) => i.run_id === r.id).map((i) => i.day))
          return <div className="pitem" key={r.id}><div><b>{r.name}</b><small>{r.started_on}{r.ended_at ? ` to ${r.ended_at.slice(0, 10)}` : ''} · {days} days · {its.filter((i) => i.status === 'read').length} of {its.length} read</small></div></div>
        })}
        {runs.length > 0 && <div className="pstart">
          <h3>Start again from the beginning</h3>
          <p className="sub">Begins a new round with the same day plan and nothing ticked. Your earlier rounds stay above, untouched.</p>
          <label>Round name<input value={name} onChange={(e) => setName(e.target.value)} placeholder={`Round ${runs.length + 1}`} /></label>
          <label>First day of reading<input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <button className="btn primary" onClick={again}>Start again</button>
          {!current && <button className="btn" onClick={createPlan}>Or make a new empty plan</button>}
        </div>}
        {marks.length > 0 && <><h3>Bookmarks</h3>{marks.map((m) => <p key={m.id}><button className="linkish" onClick={() => open(m.topic, m.subtopic)}>{m.topic} / {m.subtopic}</button></p>)}</>}
      </>}
    </div></div>
  )
}
