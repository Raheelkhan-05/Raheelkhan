import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export const terms = (q) => q.toLowerCase().split(/\s+/).filter(Boolean)
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const makeRe = (T) => new RegExp(T.map(esc).sort((a, b) => b.length - a.length).join('|'), 'gi')
const canPaint = typeof CSS !== 'undefined' && !!CSS.highlights && typeof Highlight !== 'undefined'

/** Finds every match on the page, paints them, and moves between them. `sig` changes when the page content changes. */
export function useFind(pageRef, q, sig) {
  const T = useMemo(() => terms(q), [q])
  const [ranges, setRanges] = useState([])
  const [cur, setCur] = useState(0)

  useEffect(() => {
    const compute = () => {
      const root = pageRef.current
      if (!root || !T.length) { setRanges([]); return }
      const re = makeRe(T)
      const out = []
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => (n.nodeValue.trim() && !n.parentElement?.closest('button,select,option,style,script,.viz') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
      })
      for (let n = walker.nextNode(); n && out.length < 3000; n = walker.nextNode()) {
        for (const m of n.nodeValue.matchAll(re)) {
          const r = new Range()
          r.setStart(n, m.index)
          r.setEnd(n, m.index + m[0].length)
          out.push(r)
        }
      }
      setRanges(out)
      setCur((c) => Math.min(c, Math.max(0, out.length - 1)))
    }
    compute()
    const late = setTimeout(compute, 700) // diagrams and images finish rendering after the first pass
    return () => clearTimeout(late)
  }, [pageRef, T, sig])

  useEffect(() => setCur(0), [T])

  useEffect(() => {
    if (!canPaint) return
    if (!ranges.length) { CSS.highlights.delete('find'); CSS.highlights.delete('find-current'); return }
    CSS.highlights.set('find', new Highlight(...ranges))
    CSS.highlights.set('find-current', new Highlight(ranges[Math.min(cur, ranges.length - 1)]))
  }, [ranges, cur])
  useEffect(() => () => { if (canPaint) { CSS.highlights.delete('find'); CSS.highlights.delete('find-current') } }, [])

  const go = useCallback((i) => {
    if (!ranges.length) return
    const k = (i + ranges.length) % ranges.length
    setCur(k)
    const el = ranges[k].startContainer.parentElement
    let d = el?.closest('details') // matches inside a closed answer open it
    while (d) { d.open = true; d = d.parentElement?.closest('details') }
    requestAnimationFrame(() => el?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }, [ranges])

  return { T, ranges, cur, total: ranges.length, go, next: () => go(cur + 1), prev: () => go(cur - 1) }
}

export function Marked({ text, T }) {
  if (!T.length) return text
  return text.split(new RegExp(`(${T.map(esc).sort((a, b) => b.length - a.length).join('|')})`, 'gi')).map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))
}

function snippet(row, T) {
  const text = `${row.title}. ${row.body} ${row.answer}`.replace(/[`*_>#|~]/g, '').replace(/\s+/g, ' ')
  const low = text.toLowerCase()
  const at = Math.min(...T.map((t) => { const k = low.indexOf(t); return k < 0 ? Infinity : k }))
  const from = Number.isFinite(at) ? Math.max(0, at - 40) : 0
  return `${from ? '…' : ''}${text.slice(from, from + 130)}…`
}

export function SearchBox({ value, onSearch, find, pool, tree, pageRef, limited }) {
  const [text, setText] = useState(value)
  const [open, setOpen] = useState(false)
  const input = useRef(null)
  const timer = useRef(0)
  const { T } = find
  const pending = text.trim() !== value.trim()

  const change = (v) => {
    setText(v)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => onSearch(v), 250)
  }
  const clear = () => { clearTimeout(timer.current); setText(''); onSearch(''); setOpen(false) }
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); input.current?.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const hits = useMemo(() => {
    if (!T.length) return null
    const all = (s) => T.every((t) => s.toLowerCase().includes(t))
    return {
      topics: [...tree.keys()].filter(all).map((topic) => ({ kind: 'topic', topic })),
      subs: [...tree].flatMap(([topic, set]) => [...set].filter(all).map((sub) => ({ kind: 'sub', topic, sub }))),
      content: pool.filter((r) => all(`${r.title} ${r.body} ${r.answer}`)).map((row) => ({ kind: 'content', row })),
    }
  }, [T, tree, pool])

  const jump = (h) => {
    const sel = h.kind === 'topic' ? `header.topic[data-topic="${CSS.escape(h.topic)}"]`
      : h.kind === 'sub' ? `h2.subtopic[data-topic="${CSS.escape(h.topic)}"][data-sub="${CSS.escape(h.sub)}"]`
        : `#b-${h.row.id}`
    const el = pageRef.current?.querySelector(sel)
    setOpen(false)
    if (!el) return
    const i = find.ranges.findIndex((r) => el.contains(r.startContainer))
    if (i >= 0) find.go(i)
    else el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
  const section = (title, list, render) => list.length > 0 && (
    <div className="fsec"><h4>{title} <small>{list.length}</small></h4>{list.slice(0, 40).map(render)}{list.length > 40 && <small>…and {list.length - 40} more</small>}</div>
  )

  return (
    <div className="find">
      <input ref={input} type="search" placeholder="Search topics, subtopics and notes  ( / )" value={text} aria-label="Search"
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer.current); if (pending) onSearch(text); else (e.shiftKey ? find.prev : find.next)() }
          if (e.key === 'Escape') clear()
        }} />
      {text && <>
        <span className={`fcount ${T.length && !find.total && !pending ? 'none' : ''}`} aria-live="polite">
          {pending ? 'Searching…' : find.total ? `${find.cur + 1} of ${find.total}` : 'No matches'}
        </span>
        <button type="button" aria-label="Previous match" disabled={!find.total} onClick={find.prev}>▲</button>
        <button type="button" aria-label="Next match" disabled={!find.total} onClick={find.next}>▼</button>
        <button type="button" className={open ? 'on' : ''} onClick={() => setOpen(!open)} disabled={!hits}>Where?</button>
        <button type="button" aria-label="Clear search" onClick={clear}>✕</button>
      </>}
      {text && !pending && !find.total && <p className="fhint">No matches in the whole group{limited ? '. Your filters (content type, level or “to revise”) may be hiding results' : ''}.</p>}
      {open && hits && (
        <div className="fpanel">
          <p className="fnote">Searching the whole group{limited ? ', limited by your filters' : ''}. Tap a result to jump to it.</p>
          {section('Topics', hits.topics, (h) => <button key={h.topic} className="fhit" onClick={() => jump(h)}><b><Marked text={h.topic} T={T} /></b></button>)}
          {section('Subtopics', hits.subs, (h) => <button key={`${h.topic}/${h.sub}`} className="fhit" onClick={() => jump(h)}><b><Marked text={h.sub} T={T} /></b><small>{h.topic}</small></button>)}
          {section('In the content', hits.content, (h) => (
            <button key={h.row.id} className="fhit" onClick={() => jump(h)}>
              <small>{h.row.kind}{h.row.level ? `, ${h.row.level}` : ''} · {h.row.topic} / {h.row.subtopic}</small>
              <span><Marked text={snippet(h.row, T)} T={T} /></span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
