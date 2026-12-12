const MARK = /^@@(topic|subtopic|explanation|example|scenario|question|answer|revision)\b[ \t]*(.*)$/

export function parse(text) {
  // Prefer what is inside four-backtick wrappers, if any.
  const wrapped = [...text.matchAll(/^````[\w-]*\r?\n([\s\S]*?)^````\s*$/gm)].map((m) => m[1]).filter((t) => /^@@topic /m.test(t))
  const lines = (wrapped.length ? wrapped.join('\n') : text).split(/\r?\n/)
  const rows = [], errors = []
  let topic = '', subtopic = '', row = null, field = 'body', fence = ''
  for (const line of lines) {
    const f = line.match(/^\s*(`{3,}|~{3,})(.*)$/)
    if (f) {
      if (!fence) fence = f[1]
      else if (f[1].startsWith(fence) && !f[2].trim()) fence = ''
    }
    const m = !fence && line.match(MARK)
    if (!m) { if (row) row[field] += line + '\n'; continue }
    const [, tag, rest] = m
    if (tag === 'answer') { field = 'answer'; continue }
    row = null
    if (tag === 'topic') { topic = rest.trim(); subtopic = '' }
    else if (tag === 'subtopic') subtopic = rest.trim()
    else if (!topic || !subtopic) errors.push(`"@@${tag}" needs a @@topic and @@subtopic above it.`)
    else {
      const q = tag === 'question' && rest.match(/^(easy|medium|hard|senior)\s*\|\s*(.*)$/i)
      row = { topic, subtopic, kind: tag, level: q ? q[1].toLowerCase() : '', title: (q ? q[2] : rest).trim(), body: '', answer: '' }
      field = 'body'
      rows.push(row)
    }
  }
  if (fence) errors.push('A code block is not closed.')
  if (!rows.length) errors.push('No content markers found.')
  rows.forEach((r) => { r.body = r.body.trim(); r.answer = r.answer.trim() })
  return { rows, errors }
}

export function serialize(rows) {
  let topic, subtopic
  return rows.map((r) => {
    let head = ''
    if (r.topic !== topic) { head += `@@topic ${r.topic}\n`; topic = r.topic; subtopic = null }
    if (r.subtopic !== subtopic) { head += `@@subtopic ${r.subtopic}\n`; subtopic = r.subtopic }
    const title = r.level ? `${r.level} | ${r.title}` : r.title
    return `${head}@@${r.kind} ${title}\n${r.body}${r.answer ? `\n@@answer\n${r.answer}` : ''}`
  }).join('\n')
}
