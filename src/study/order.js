const swap = (list, i, d) => {
  const j = i + d
  if (i < 0 || j < 0 || j >= list.length) return false
  ;[list[i], list[j]] = [list[j], list[i]]
  return true
}

/** New id order after moving a block, subtopic or topic by d (-1 up, 1 down). */
export function reorder(rows, { topic, subtopic, id }, d) {
  const tree = new Map()
  for (const r of rows) {
    const subs = tree.get(r.topic) || new Map()
    tree.set(r.topic, subs.set(r.subtopic, [...(subs.get(r.subtopic) || []), r]))
  }
  const topics = [...tree].map(([name, subs]) => [name, [...subs]])
  const ti = topics.findIndex((t) => t[0] === topic)
  const subs = topics[ti][1]
  const si = subs.findIndex((s) => s[0] === subtopic)
  const moved = id ? swap(subs[si][1], subs[si][1].findIndex((r) => r.id === id), d)
    : subtopic ? swap(subs, si, d) : swap(topics, ti, d)
  return moved ? topics.flatMap(([, s]) => s.flatMap(([, list]) => list.map((r) => r.id))) : null
}
