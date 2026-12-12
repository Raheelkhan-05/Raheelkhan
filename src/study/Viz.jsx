import { useEffect, useMemo, useState } from 'react'

const KEEP = ['cells', 'tree', 'nodes', 'edges', 'directed']
const key = (a) => (Array.isArray(a) ? a.join(',') : String(a))
const keys = (list) => new Set((list || []).map(key))

function Cells({ s, list }) {
  const W = list ? 88 : 64
  const [hi, done, dim] = [s.hi, s.done, s.dim].map((l) => new Set((l || []).map(Number)))
  const unique = new Set(s.cells.map(String)).size === s.cells.length // unique values slide when swapped
  const rows = {}
  const ptrs = Object.entries(s.ptr || {}).map(([name, at]) => {
    const idx = Math.max(0, Math.min(Number(at) || 0, s.cells.length - 1))
    rows[idx] = (rows[idx] ?? -1) + 1
    return { name, idx, row: rows[idx] }
  })
  const height = 70 + Math.max(1, ...Object.values(rows).map((r) => r + 1)) * 22
  return (
    <div className="stage" style={{ width: s.cells.length * W, height }}>
      {s.cells.map((c, k) => (
        <div key={unique ? String(c) : k} style={{ left: k * W }} className={`cell ${hi.has(k) ? 'hi' : ''} ${done.has(k) ? 'done' : ''} ${dim.has(k) ? 'dim' : ''}`}>
          <small>{k}</small>{String(c)}
        </div>
      ))}
      {list && s.cells.map((_, k) => <span key={`a${k}`} className="arrow" style={{ left: k * W + 58 }}>{k < s.cells.length - 1 ? '→' : '∅'}</span>)}
      {ptrs.map((p) => <div key={p.name} className="ptr" style={{ left: p.idx * W, top: 62 + p.row * 22 }}>▲ {p.name}</div>)}
    </div>
  )
}

function Grid({ s }) {
  const g = s.cells.slice(0, 12).map((r) => r.slice(0, 12))
  const [hi, done, dim] = [s.hi, s.done, s.dim].map(keys)
  const badge = {}
  Object.entries(s.ptr || {}).forEach(([n, at]) => { badge[key(at)] = [...(badge[key(at)] || []), n] })
  return (
    <div className="grid" style={{ gridTemplateColumns: `repeat(${g[0]?.length || 1}, 50px)` }}>
      {g.flatMap((row, r) => row.map((c, k) => {
        const id = `${r},${k}`
        return <div key={id} className={`cell ${hi.has(id) ? 'hi' : ''} ${done.has(id) ? 'done' : ''} ${dim.has(id) ? 'dim' : ''}`}>{String(c)}{badge[id] && <em>{badge[id].join(',')}</em>}</div>
      }))}
    </div>
  )
}

function Svg({ s, tree }) {
  const [hi, done, dim] = [s.hi, s.done, s.dim].map((l) => new Set((l || []).map(Number)))
  let pts = [], lines = [], w, h
  if (tree) {
    const t = s.tree.slice(0, 31), pos = {}
    let x = 0, maxD = 0
    const walk = (i, d) => { if (i >= t.length || t[i] == null) return; walk(2 * i + 1, d + 1); pos[i] = { x: x++, d }; maxD = Math.max(maxD, d); walk(2 * i + 2, d + 1) }
    walk(0, 0)
    pts = Object.entries(pos).map(([i, p]) => ({ id: Number(i), label: t[i], x: p.x * 54 + 30, y: p.d * 72 + 30 }))
    lines = pts.flatMap((p) => [2 * p.id + 1, 2 * p.id + 2].map((c) => [p, pts.find((q) => q.id === c)]).filter(([, q]) => q))
    w = x * 54 + 6; h = (maxD + 1) * 72 + 20
  } else {
    const n = s.nodes.slice(0, 12).length
    pts = s.nodes.slice(0, 12).map((label, i) => ({ id: i, label, x: 150 + 110 * Math.cos((2 * Math.PI * i) / n - Math.PI / 2), y: 140 + 105 * Math.sin((2 * Math.PI * i) / n - Math.PI / 2) }))
    lines = (s.edges || []).map(([a, b, wt]) => [pts[a], pts[b], wt]).filter(([a, b]) => a && b)
    w = 300; h = 285
  }
  const hiE = keys((s.hiEdges || []).flatMap(([a, b]) => (s.directed ? [`${a},${b}`] : [`${a},${b}`, `${b},${a}`])))
  const names = {}
  Object.entries(s.ptr || {}).forEach(([n, at]) => { names[at] = [...(names[at] || []), n] })
  return (
    <svg className="vsvg" width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <defs><marker id="ah" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8z" fill="#8a8574" /></marker></defs>
      {lines.map(([a, b, wt], i) => {
        const on = hiE.has(`${a.id},${b.id}`)
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, r = s.directed ? 22 : 0
        return (
          <g key={i}>
            <line className={on ? 'edge on' : 'edge'} x1={a.x} y1={a.y} x2={b.x - (dx / len) * r} y2={b.y - (dy / len) * r} markerEnd={s.directed ? 'url(#ah)' : undefined} />
            {wt != null && <text className="wt" x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 4}>{wt}</text>}
          </g>
        )
      })}
      {pts.map((p) => (
        <g key={p.id}>
          <circle className={`node ${hi.has(p.id) ? 'hi' : ''} ${done.has(p.id) ? 'done' : ''} ${dim.has(p.id) ? 'dim' : ''}`} cx={p.x} cy={p.y} r="20" />
          <text className="lbl" x={p.x} y={p.y + 5}>{String(p.label)}</text>
          {(names[p.id] || []).map((n, i) => <text key={n} className="pl" x={p.x} y={p.y + 36 + i * 13}>▲ {n}</text>)}
        </g>
      ))}
    </svg>
  )
}

export default function Viz({ src }) {
  const [i, setI] = useState(0)
  const [play, setPlay] = useState(false)
  const [speed, setSpeed] = useState(1)
  const spec = useMemo(() => {
    try {
      const s = JSON.parse(src)
      let prev = {}
      const steps = s.steps.slice(0, 60).map((x) => {
        KEEP.forEach((k) => { if (x[k] !== undefined) prev[k] = x[k] })
        return { ...x, ...prev }
      })
      return steps.length ? { ...s, steps } : null
    } catch { return null }
  }, [src])
  const n = spec?.steps.length ?? 0

  useEffect(() => {
    if (!play) return
    const t = setInterval(() => setI((x) => (x + 1 < n ? x + 1 : (setPlay(false), x))), 1600 / speed)
    return () => clearInterval(t)
  }, [play, n, speed])

  if (!spec) return <p className="error">This animation has invalid JSON.</p>
  const s = spec.steps[Math.min(i, n - 1)]
  const go = (k) => { setPlay(false); setI(Math.max(0, Math.min(n - 1, k))) }
  const kind = spec.type || 'array'
  const view = (kind === 'tree' && s.tree) ? <Svg s={s} tree />
    : (kind === 'graph' && s.nodes) ? <Svg s={s} />
      : (kind === 'grid' && s.cells) ? <Grid s={{ ...s, cells: s.cells.every(Array.isArray) ? s.cells : [s.cells] }} />
        : s.cells ? <Cells s={s} list={kind === 'list'} /> : <p className="error">This step has no data to draw.</p>

  return (
    <figure className="viz">
      <figcaption>{spec.title}</figcaption>
      <div className="vbody">
        <div className="scrollx">{view}</div>
        {Array.isArray(spec.code) && (
          <pre className="vcode">{spec.code.map((l, k) => <span key={k} className={k === s.line ? 'on' : ''}>{l}{'\n'}</span>)}</pre>
        )}
      </div>
      {s.vars && <div className="vars">{Object.entries(s.vars).map(([k, v]) => <span key={k}><b>{k}</b> = {String(v)}</span>)}</div>}
      {(s.aux || []).map((a) => (
        <div className="aux" key={a.name}><b>{a.name}</b>{(a.items || []).map((x) => <span key={String(x)}>{String(x)}</span>)}</div>
      ))}
      <p className="vnote" key={i}>{s.note}</p>
      <div className="ctrl">
        <button type="button" aria-label="First step" onClick={() => go(0)}>⏮</button>
        <button type="button" aria-label="Previous step" onClick={() => go(i - 1)}>◀</button>
        <button type="button" className="go" onClick={() => { if (!play && i >= n - 1) setI(0); setPlay(!play) }}>{play ? 'Pause' : 'Play'}</button>
        <button type="button" aria-label="Next step" onClick={() => go(i + 1)}>▶</button>
        <input type="range" min={0} max={n - 1} value={Math.min(i, n - 1)} onChange={(e) => go(Number(e.target.value))} aria-label="Step" />
        <span>{Math.min(i, n - 1) + 1} / {n}</span>
        <select aria-label="Speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          <option value={0.5}>0.5x</option><option value={1}>1x</option><option value={2}>2x</option>
        </select>
      </div>
    </figure>
  )
}
