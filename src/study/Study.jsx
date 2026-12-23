import { useCallback, useEffect, useRef, useState } from 'react'
import Admin from '../admin/Admin.jsx'
import { useUI } from '../admin/ui-context.js'
import { supabase } from '../lib/supabase.js'
import { optimizeImage, slugify } from '../lib/media.js'
import Markdown from './Markdown.jsx'
import Reader from './Reader.jsx'
import ShareDialog from './ShareDialog.jsx'
import ErrorBoundary from '../ErrorBoundary.jsx'
import { SearchBox, terms, useFind } from './Search.jsx'
import { JumpPalette, NavTree } from './Nav.jsx'
import { PlanSheet, usePlan } from './Plan.jsx'
import { parse, serialize } from './format.js'
import { reorder } from './order.js'
import { DSA_PROMPT, PROMPT } from './prompt.js'
import './study.css'

const KINDS = { explanation: 'Explanations', example: 'Examples', scenario: 'Scenarios', question: 'Questions', revision: 'Revision notes' }

async function loadAll() {
  const page = (k, count) => supabase.from('pf_study').select('*', count ? { count: 'exact' } : undefined).order('pos').order('id').range(k * 1000, k * 1000 + 999)
  const first = await page(0, true)
  if (first.error) throw first.error
  const pages = Math.ceil((first.count ?? first.data.length) / 1000)
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, k) => page(k + 1)))
  const bad = rest.find((r) => r.error)
  if (bad) throw bad.error
  return [first.data, ...rest.map((r) => r.data)].flat()
}

function App() {
  const { toast, confirm } = useUI()
  const [rows, setRows] = useState([])
  const [group, setGroup] = useState('')
  const [pick, setPick] = useState({})
  const [kind, setKind] = useState('')
  const [level, setLevel] = useState('')
  const [search, setSearch] = useState('')
  const [onlyRevise, setOnlyRevise] = useState(false)
  const [panel, setPanel] = useState(null) // 'import' or a row being edited
  const [limit, setLimit] = useState(60)
  const [menu, setMenu] = useState(false)
  const [jump, setJump] = useState(false)

  const reload = useCallback(() => loadAll().then(setRows).catch((e) => toast(e.message, 'error')), [toast])
  useEffect(() => { reload() }, [reload])

  const groups = [...new Set(rows.map((r) => r.group_name))]
  const current = groups.includes(group) ? group : groups[0]
  const inGroup = rows.filter((r) => r.group_name === current)
  const tree = new Map()
  inGroup.forEach((r) => tree.set(r.topic, (tree.get(r.topic) || new Set()).add(r.subtopic)))
  const q = search.toLowerCase()
  const T = terms(search)
  const topics = [...tree.keys()]
  const flat = topics.flatMap((t) => [...tree.get(t)].map((x) => [t, x]))
  const num = new Map(topics.flatMap((t, i) => [[t, i + 1], ...[...tree.get(t)].map((x, j) => [`${t}\n${x}`, `${i + 1}.${j + 1}`])]))
  const plan = usePlan(current)
  const restored = useRef('')
  useEffect(() => {
    if (!current || restored.current === current || !tree.size) return
    restored.current = current
    try {
      const last = JSON.parse(localStorage.getItem(`study-last:${current}`) || 'null')
      if (last?.topic && tree.get(last.topic) && (!last.subtopic || tree.get(last.topic).has(last.subtopic))) setPick(last)
    } catch { /* ignore */ }
  }, [current, tree])
  useEffect(() => {
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setJump(true) } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
  const recent = (() => { try { return JSON.parse(localStorage.getItem(`study-recent:${current}`) || '[]') } catch { return [] } })()
  const order = new Map([...tree].flatMap(([t, subs]) => [...subs].map((s) => `${t}\n${s}`)).map((k, i) => [k, i]))
  const pool = inGroup.filter((r) => (!kind || r.kind === kind) && (!level || r.level === level) && (!onlyRevise || r.revise))
  // While searching, the whole group is searched (every word must match somewhere); otherwise the selected topic is shown.
  const shown = pool
    .filter((r) => (T.length
      ? T.every((t) => `${r.topic} ${r.subtopic} ${r.title} ${r.body} ${r.answer}`.toLowerCase().includes(t))
      : (!pick.topic || r.topic === pick.topic) && (!pick.subtopic || r.subtopic === pick.subtopic)))
    .sort((a, b) => order.get(`${a.topic}\n${a.subtopic}`) - order.get(`${b.topic}\n${b.subtopic}`))

  const choose = (next) => {
    try {
      localStorage.setItem(`study-last:${current}`, JSON.stringify(next))
      if (next.topic) {
        const seen = JSON.parse(localStorage.getItem(`study-recent:${current}`) || '[]').filter((r) => !(r.topic === next.topic && r.subtopic === next.subtopic))
        localStorage.setItem(`study-recent:${current}`, JSON.stringify([next, ...seen].slice(0, 8)))
      }
    } catch { /* private mode */ }
    setPick(next); setLimit(60); setMenu(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const run = async (query, apply) => {
    const { error } = await query
    if (error) toast(error.message, 'error')
    else if (apply) setRows(apply)
    else await reload()
    return !error
  }
  const remove = async (r) => {
    if (await confirm({ title: 'Delete this block?', danger: true, confirmLabel: 'Delete' })) run(supabase.from('pf_study').delete().eq('id', r.id), (rs) => rs.filter((x) => x.id !== r.id))
  }

  const where = { group_name: current, ...pick }
  const scope = pick.subtopic ? 'subtopic' : pick.topic ? 'topic' : 'group'
  const pageRef = useRef(null)
  const find = useFind(pageRef, search, `${current}|${pick.topic}|${pick.subtopic}|${kind}|${level}|${shown.length}|${limit}`)
  const unfiltered = !kind && !level && !q && !onlyRevise
  const move = (target, d) => {
    const ids = reorder(inGroup, target, d)
    if (ids) run(supabase.rpc('pf_study_reorder', { p_ids: ids }), (rs) => { const at = new Map(ids.map((id, i) => [id, i + 1])); return rs.map((x) => (at.has(x.id) ? { ...x, pos: at.get(x.id) } : x)).sort((a, b) => a.pos - b.pos || a.id - b.id) })
  }
  const rename = async () => {
    const field = scope === 'group' ? 'group_name' : scope
    const name = window.prompt(`New ${scope} name`, where[field])?.trim()
    if (!name || name === where[field]) return
    const taken = scope === 'group' ? groups.includes(name)
      : inGroup.some((r) => r[field] === name && (scope === 'topic' || r.topic === pick.topic))
    if (taken && !(await confirm({ title: `Merge into “${name}”?`, confirmLabel: 'Merge' }))) return
    if (await run(supabase.from('pf_study').update({ [field]: name }).match(where), (rs) => rs.map((x) => (Object.entries(where).every(([k, v]) => x[k] === v) ? { ...x, [field]: name } : x)))) {
      if (scope === 'group') setGroup(name)
      else choose({ ...pick, [field]: name })
    }
  }
  const drop = async () => {
    const title = `Delete this ${scope} and everything in it?`
    if (!(await confirm({ title, body: 'Export a backup first if unsure.', danger: true, confirmLabel: 'Delete' }))) return
    if (await run(supabase.from('pf_study').delete().match(where), (rs) => rs.filter((x) => !Object.entries(where).every(([k, v]) => x[k] === v)))) choose({})
  }
  const markAll = () => {
    const ids = !inGroup.length ? [] : shown.map((r) => r.id)
    const revise = shown.some((r) => !r.revise)
    run(supabase.from('pf_study').update({ revise }).in('id', ids.slice(0, 300)), (rs) => { const hit = new Set(ids.slice(0, 300)); return rs.map((x) => (hit.has(x.id) ? { ...x, revise } : x)) })
  }
  const backup = () => {
    const list = [...inGroup].sort((a, b) => order.get(`${a.topic}\n${a.subtopic}`) - order.get(`${b.topic}\n${b.subtopic}`))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([serialize(list)], { type: 'text/markdown' }))
    a.download = `${slugify(current)}-backup.md`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const cleanFiles = async () => {
    try {
      const all = await loadAll() // never delete based on a stale or failed load
      const text = all.map((r) => r.body + r.answer).join()
      const bucket = supabase.storage.from('portfolio-study')
      const { data, error } = await bucket.list('', { limit: 1000 })
      if (error) throw error
      const unused = data.filter((x) => x.id && !text.includes(`study:${x.name}`)).map((x) => x.name)
      if (!unused.length) return toast('No unused files.')
      if (!(await confirm({ title: `Delete ${unused.length} unused files?`, danger: true, confirmLabel: 'Delete' }))) return
      const res = await bucket.remove(unused)
      if (res.error) throw res.error
      toast('Unused files deleted.')
    } catch (e) { toast(e.message, 'error') }
  }

  return (
    <div className="study">
      <div className={`scrim ${menu ? 'show' : ''}`} onClick={() => setMenu(false)} />
      <nav className={menu ? 'open' : ''}>
        <div className="navtop">
          <a href="/admin">← Admin</a>
          <select aria-label="Group" value={current || ''} onChange={(e) => { setGroup(e.target.value); choose({}) }}>
            {groups.map((g) => <option key={g}>{g}</option>)}
          </select>
          <div className="navbtns">
            <button className="btn primary small" onClick={() => setPanel('import')}>Add notes</button>
            <button className="btn small" onClick={() => setPanel('plan')}>Study plan</button>
            <button className="btn small" onClick={() => setJump(true)} title="Ctrl or Cmd + K">Jump to…</button>
          </div>
          {plan.current && <small className="planline">{plan.active ? (plan.today ? `${plan.current?.name} · Day ${Math.min(plan.today, plan.totalDays || 1)} of ${plan.totalDays} · ${plan.progress.read}/${plan.progress.total} read` : `Starts ${plan.current?.started_on}`) : `Planning · ${plan.mine.length} topics over ${plan.totalDays} days`}</small>}
        </div>
        <NavTree key={current} group={current} topics={topics} tree={tree} num={num} pick={pick} choose={choose} track={plan.track} total={inGroup.length} />
        <details className="manage">
          <summary>More and manage</summary>
          <button onClick={() => navigator.clipboard.writeText(PROMPT).then(() => toast('Study prompt copied'))}>Copy study prompt</button>
          <button onClick={() => navigator.clipboard.writeText(DSA_PROMPT).then(() => toast('DSA prompt copied'))}>Copy DSA prompt</button>
          {current && <>
            <button onClick={() => setPanel({ group_name: current, topic: pick.topic || '', subtopic: pick.subtopic || '', kind: 'explanation', level: '', title: '', body: '', answer: '' })}>New block</button>
            <button onClick={rename}>Rename {scope}</button>
            {scope !== 'group' && <><button onClick={() => move(pick, -1)}>Move {scope} up</button><button onClick={() => move(pick, 1)}>Move {scope} down</button></>}
            <button onClick={backup}>Export backup</button>
            <button onClick={() => setPanel('share')}>Share (view only)</button>
            <button onClick={cleanFiles}>Clean unused files</button>
            <button onClick={drop}>Delete {scope}</button>
          </>}
        </details>
      </nav>
      <main>
        <div className="bar">
          <button className="btn menu" onClick={() => setMenu(!menu)}>{menu ? 'Close' : 'Topics'}</button>
          <div className="tabs">
            {[['', 'All'], ...Object.entries(KINDS)].map(([k, v]) => (
              <button key={k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setLevel(''); setLimit(60) }}>{v}</button>
            ))}
          </div>
          <SearchBox value={search} onSearch={(v) => { setSearch(v); setLimit(60) }} find={find} pool={pool} tree={tree} pageRef={pageRef} limited={!!(kind || level || onlyRevise)} />
          {kind === 'question' && (
            <select aria-label="Difficulty" value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="">All levels</option>
              {['easy', 'medium', 'hard', 'senior'].map((l) => <option key={l}>{l}</option>)}
            </select>
          )}
          <label><input type="checkbox" checked={onlyRevise} onChange={(e) => setOnlyRevise(e.target.checked)} /> To revise</label>
          {shown.length > 0 && shown.length <= 300 && <button className="btn small" onClick={markAll}>{shown.some((r) => !r.revise) ? 'Mark all shown' : 'Unmark all shown'}</button>}
        </div>
        <div className="page" ref={pageRef} key={`${current}|${pick.topic}|${pick.subtopic}|${kind}`}>
          {!shown.length && <p className="empty">Nothing to show. Use “Add notes” or change the filters.</p>}
          <Reader rows={shown.slice(0, T.length ? 400 : limit)} num={num} track={plan.track} onEdit={setPanel} onDelete={remove} onMove={unfiltered ? move : null}
            onRevise={(r) => { const revise = !r.revise; return run(supabase.from('pf_study').update({ revise }).eq('id', r.id), (rs) => rs.map((x) => (x.id === r.id ? { ...x, revise } : x))) }} />
          {!T.length && shown.length > limit && <button className="btn block" onClick={() => setLimit(limit + 60)}>Show more</button>}
          {pick.subtopic && (
            <div className="pager">
              {[-1, 1].map((d) => {
                const next = flat[flat.findIndex(([t, x]) => t === pick.topic && x === pick.subtopic) + d]
                return next ? <button key={d} onClick={() => choose({ topic: next[0], subtopic: next[1] })}><small>{d < 0 ? 'Previous' : 'Next'}</small>{next[1]}</button> : <span key={d} />
              })}
            </div>
          )}
        </div>
      </main>
      {panel === 'import' && <Import group={current} run={run} close={() => setPanel(null)} saved={(g) => { setGroup(g); choose({}) }} />}
      {panel?.kind && <Edit row={panel} run={run} close={() => setPanel(null)} />}
      {panel === 'plan' && <ErrorBoundary compact onReset={() => setPanel(null)}><PlanSheet plan={plan} flat={flat} open={(t, x) => { choose({ topic: t, subtopic: x }); setPanel(null) }} close={() => setPanel(null)} /></ErrorBoundary>}
      {jump && <JumpPalette topics={topics} tree={tree} num={num} recent={recent} onPick={choose} onClose={() => setJump(false)} />}
      {panel === 'share' && <ShareDialog group={current} topic={pick.topic} subtopic={pick.subtopic} close={() => setPanel(null)} />}
    </div>
  )
}

function Import({ group, run, close, saved }) {
  const { confirm } = useUI()
  const [replace, setReplace] = useState(false)
  const [name, setName] = useState(group || '30-Day Engineering Upgrade')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const result = text ? parse(text) : { rows: [], errors: [] }
  const save = async () => {
    if (replace && !(await confirm({ title: 'Replace existing content?', body: 'Subtopics in this paste lose their current blocks.', confirmLabel: 'Replace', danger: true }))) return
    setBusy(true)
    const ok = await run(supabase.rpc('pf_study_import', { p_group: name.trim(), p_rows: result.rows, p_replace: replace }))
    setBusy(false)
    if (ok) { saved(name.trim()); close() }
  }
  return (
    <div className="over"><div className="sheet">
      <h2>Add notes</h2>
      <label>Group (type a new name to create one)<input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label>Or load a backup file<input type="file" accept=".md,.txt" onChange={(e) => e.target.files[0]?.text().then(setText)} /></label>
      <label><span><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Replace subtopics that already exist</span></label>
      <textarea rows={12} placeholder="Paste Claude’s reply here" value={text} onChange={(e) => setText(e.target.value)} />
      {result.errors.map((e, i) => <p className="error" key={i}>{e}</p>)}
      <p>{result.rows.length} blocks found in {new Set(result.rows.map((r) => r.subtopic)).size} subtopics.</p>
      <button className="btn primary" disabled={busy || !name.trim() || !result.rows.length || result.errors.length > 0} onClick={save}>Save notes</button>
      <button className="btn" onClick={close}>Cancel</button>
    </div></div>
  )
}

function Edit({ row, run, close }) {
  const { toast, confirm } = useUI()
  const start = { topic: row.topic, subtopic: row.subtopic, kind: row.kind, level: row.level, title: row.title, body: row.body, answer: row.answer }
  const [d, setD] = useState(start)
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const field = (key) => ({ value: d[key], onChange: (e) => setD((x) => ({ ...x, [key]: e.target.value })) })
  const attach = async (file) => {
    if (!file) return
    setBusy(true)
    const isImage = file.type.startsWith('image/')
    const data = isImage ? await optimizeImage(file) : file
    const ext = data !== file ? 'webp' : file.name.split('.').pop().toLowerCase()
    const path = `${Date.now()}-${slugify(file.name)}.${ext}`
    const { error } = await supabase.storage.from('portfolio-study').upload(path, data, { contentType: data.type || 'application/octet-stream' })
    setBusy(false)
    if (error) return toast(error.message, 'error')
    const link = `${isImage ? '!' : ''}[${file.name.replace(/[[\]]/g, '')}](study:${path})`
    setD((x) => ({ ...x, body: `${x.body}\n\n${link}` }))
  }
  const save = async () => {
    const next = { ...d, topic: d.topic.trim(), subtopic: d.subtopic.trim(), level: d.kind === 'question' ? d.level : '', answer: d.kind === 'question' ? d.answer : '' }
    if (!next.topic || !next.subtopic) return toast('Topic and subtopic are required.', 'error')
    const table = supabase.from('pf_study')
    if (await (row.id ? run(table.update(next).eq('id', row.id), (rs) => rs.map((x) => (x.id === row.id ? { ...x, ...next } : x))) : run(table.insert({ ...next, group_name: row.group_name })))) close()
  }
  const cancel = async () => {
    if (JSON.stringify(d) === JSON.stringify(start) || await confirm({ title: 'Discard your changes?', danger: true, confirmLabel: 'Discard' })) close()
  }
  return (
    <div className="over"><div className="sheet">
      <h2>{row.id ? 'Edit block' : 'New block'}</h2>
      <label>Topic<input {...field('topic')} /></label>
      <label>Subtopic<input {...field('subtopic')} /></label>
      <label>Type<select {...field('kind')}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      {d.kind === 'question' && <label>Difficulty<select {...field('level')}><option value="">None</option>{['easy', 'medium', 'hard', 'senior'].map((l) => <option key={l}>{l}</option>)}</select></label>}
      <label>Title<input {...field('title')} /></label>
      <button className="btn" onClick={() => setPreview(!preview)}>{preview ? 'Back to editing' : 'Preview'}</button>
      {preview ? <><Markdown text={d.body} />{d.kind === 'question' && <><h3>Answer</h3><Markdown text={d.answer} /></>}</> : <>
        <label>Content<textarea rows={10} {...field('body')} /></label>
        {d.kind === 'question' && <label>Answer<textarea rows={8} {...field('answer')} /></label>}
        <label>Attach an image or file (up to 20 MB)<input type="file" disabled={busy} onChange={(e) => attach(e.target.files[0])} /></label>
      </>}
      <button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Uploading…' : 'Save'}</button>
      <button className="btn" onClick={cancel}>Cancel</button>
    </div></div>
  )
}

export default function Study() {
  return <Admin View={App} />
}
