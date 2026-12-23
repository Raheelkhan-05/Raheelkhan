import { useEffect, useRef, useState } from 'react'
import { Marked, terms } from './Search.jsx'

const read = (k) => { try { return new Set(JSON.parse(localStorage.getItem(k) || '[]')) } catch { return new Set() } }

/** Height animation for opening and closing. The content stays mounted until the close animation ends. */
function Collapse({ open, children }) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(open)
  useEffect(() => {
    if (open) {
      setMounted(true)
      const f = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
      return () => cancelAnimationFrame(f)
    }
    setShown(false)
    const t = setTimeout(() => setMounted(false), 340)
    return () => clearTimeout(t)
  }, [open])
  if (!mounted) return null
  return <div className={`collapse ${shown ? 'open' : ''}`}><div>{children}</div></div>
}

/** Topic tree. One topic is open at a time (an accordion), so even 50 topics and 200 subtopics stay easy to scan. */
export function NavTree({ group, topics, tree, num, pick, choose, track, total }) {
  const storeKey = `study-open:${group}`
  const [open, setOpen] = useState(() => new Set([...read(storeKey)].slice(0, 1)))
  const [q, setQ] = useState('')
  const box = useRef(null)
  const T = terms(q)
  const save = (next) => {
    setOpen(next)
    try { localStorage.setItem(storeKey, JSON.stringify([...next])) } catch { /* private mode */ }
  }
  const toggle = (t) => save(open.has(t) ? new Set() : new Set([t]))
  const all = (s) => T.every((x) => s.toLowerCase().includes(x))

  // Choosing a topic from anywhere (here, search, Jump to) opens it and closes the previous one.
  // "Collapse all" is respected: it only changes when you choose something else.
  useEffect(() => { if (pick.topic) save(new Set([pick.topic])) }, [pick.topic]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const id = setTimeout(() => box.current?.querySelector('.s.on, .trow.on')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 120)
    return () => clearTimeout(id)
  }, [pick.topic, pick.subtopic])

  const items = topics.map((t) => {
    const subs = [...tree.get(t)]
    const hit = all(t)
    const shown = T.length ? (hit ? subs : subs.filter(all)) : subs
    if (T.length && !hit && !shown.length) return null
    const planned = subs.filter((s) => track.status(t, s) !== undefined)
    const done = planned.filter((s) => track.status(t, s) === 'read').length
    const opened = T.length > 0 || open.has(t)
    const here = pick.topic === t
    return (
      <section key={t} className={`tsec ${opened ? 'is-open' : ''} ${here ? 'is-here' : ''}`}>
        <div className={`trow ${here && !pick.subtopic ? 'on' : ''}`}>
          <button className="chev" aria-label={opened ? 'Collapse topic' : 'Expand topic'} aria-expanded={opened} onClick={() => toggle(t)}><span>›</span></button>
          <button className="t" onClick={() => choose({ topic: t })}>
            <span className="tn">{num.get(t)}</span>
            <span className="tt">
              <b><Marked text={t} T={T} /></b>
              {planned.length > 0
                ? <small>{done} of {planned.length} read<span className="pbar"><i style={{ width: `${Math.round((done / planned.length) * 100)}%` }} /></span></small>
                : <small>{subs.length} {subs.length === 1 ? 'subtopic' : 'subtopics'}</small>}
            </span>
            {subs.some((s) => track.due(t, s)) && <i className="due" title="Something is due">●</i>}
          </button>
        </div>
        <Collapse open={opened}>
          <div className="subs">
            {shown.map((x) => (
              <button key={x} className={`s ${here && pick.subtopic === x ? 'on' : ''}`} onClick={() => choose({ topic: t, subtopic: x })}>
                <span className="sn">{num.get(`${t}\n${x}`)}</span>
                <span className="st"><Marked text={x} T={T} /></span>
                {track.status(t, x) === 'read' && <i className="tick" title="Read">✓</i>}
                {track.due(t, x) && <i className="due" title="Due today or overdue">●</i>}
              </button>
            ))}
          </div>
        </Collapse>
      </section>
    )
  })

  return (
    <div className="toc" ref={box}>
      <div className="tfilter">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter topics…" aria-label="Filter topics" />
        <button type="button" title="Collapse all" aria-label="Collapse all topics" disabled={!open.size} onClick={() => save(new Set())}>⊟</button>
      </div>
      <button className={`all ${!pick.topic ? 'on' : ''}`} onClick={() => choose({})}>
        <span className="tt"><b>All topics</b><small>{total} blocks · {topics.length} topics</small></span>
      </button>
      {items}
      {T.length > 0 && items.every((x) => !x) && <p className="sub">No topics or subtopics match.</p>}
    </div>
  )
}

/** Ctrl or Cmd + K: type a few letters, press Enter. */
export function JumpPalette({ topics, tree, num, recent, onPick, onClose }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const list = useRef(null)
  const T = terms(q)
  const every = topics.flatMap((t) => [{ topic: t }, ...[...tree.get(t)].map((s) => ({ topic: t, sub: s }))])
  const rec = recent.filter((r) => tree.get(r.topic)).map((r) => ({ topic: r.topic, sub: r.subtopic }))
  const items = T.length
    ? every.filter((x) => T.every((w) => `${x.topic} ${x.sub || ''}`.toLowerCase().includes(w))).slice(0, 60)
    : (rec.length ? rec : every.slice(0, 30))
  const at = Math.min(i, Math.max(0, items.length - 1))
  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: 'nearest' }) }, [at])
  const go = (x) => { if (!x) return; onPick(x.sub ? { topic: x.topic, subtopic: x.sub } : { topic: x.topic }); onClose() }

  return (
    <div className="over" onClick={onClose}>
      <div className="sheet jump" role="dialog" aria-label="Jump to" onClick={(e) => e.stopPropagation()}>
        <input autoFocus value={q} placeholder="Jump to a topic or subtopic…" aria-label="Jump to"
          onChange={(e) => { setQ(e.target.value); setI(0) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(at + 1, items.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(at - 1, 0)) }
            else if (e.key === 'Enter') { e.preventDefault(); go(items[at]) }
            else if (e.key === 'Escape') onClose()
          }} />
        <p className="sub">{T.length ? `${items.length} ${items.length === 1 ? 'result' : 'results'}` : rec.length ? 'Recently opened' : 'Topics'} · ↑ ↓ to move, Enter to open, Esc to close</p>
        <div className="jlist" ref={list}>
          {items.map((x, k) => (
            <button key={`${x.topic}/${x.sub || ''}`} className={k === at ? 'on' : ''} onMouseEnter={() => setI(k)} onClick={() => go(x)}>
              <span>{x.sub ? num.get(`${x.topic}\n${x.sub}`) : num.get(x.topic)}</span>
              <b><Marked text={x.sub || x.topic} T={T} /></b>{x.sub && <small>{x.topic}</small>}
            </button>
          ))}
          {!items.length && <p className="sub">Nothing matches.</p>}
        </div>
      </div>
    </div>
  )
}
