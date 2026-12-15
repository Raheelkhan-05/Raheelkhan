import Markdown from './Markdown.jsx'

const LABEL = { explanation: 'Explanation', example: 'Example', scenario: 'Applied scenario', question: 'Question', revision: 'Revision notes' }

export default function Reader({ rows, num, onRevise, onEdit, onDelete, onMove, readOnly, track }) {
  let topic, subtopic, q = 0
  return rows.map((r) => {
    const newTopic = r.topic !== topic
    const newSub = newTopic || r.subtopic !== subtopic
    if (newSub) q = 0
    topic = r.topic
    subtopic = r.subtopic
    if (r.kind === 'question') q++
    return (
      <div key={r.id}>
        {newTopic && <header className="topic" data-topic={r.topic}><span>Topic {num.get(r.topic)}</span><h1>{r.topic}</h1></header>}
        {newSub && <h2 className="subtopic" data-topic={r.topic} data-sub={r.subtopic}><span>{num.get(`${r.topic}\n${r.subtopic}`)}</span>{r.subtopic}</h2>}
        {newSub && track && (() => {
          const st = track.status(r.topic, r.subtopic)
          const marked = track.marked(r.topic, r.subtopic)
          return (
            <div className="trackbar">
              {!st && track.tracked && <span className="day skipped">Not in your plan</span>}
              {st && <span className={`day ${st}`}>{st === 'skipped' ? 'Skipped in this run' : `Day ${track.day(r.topic, r.subtopic)}`}</span>}
              {st && <button className={st === 'read' ? 'on' : ''} onClick={() => track.toggleRead(r.topic, r.subtopic)}>{st === 'read' ? '✓ Read' : 'Mark as read'}</button>}
              <button className={marked ? 'on' : ''} onClick={() => track.toggleMark(r.topic, r.subtopic)}>{marked ? '★ Bookmarked' : '☆ Bookmark'}</button>
            </div>
          )
        })()}
        <article id={`b-${r.id}`} className={`block ${r.kind}`}>
          <p className="label">
            {LABEL[r.kind]}{r.kind === 'question' && ` ${q}`}
            {r.level && <em className={r.level}>{r.level}</em>}
          </p>
          {r.title && <h3>{r.title}</h3>}
          <Markdown text={r.body} />
          {r.answer && <details className="answer"><summary>Answer</summary><Markdown text={r.answer} /></details>}
          {!readOnly && <footer>
            <button className={r.revise ? 'marked' : ''} onClick={() => onRevise(r)}>{r.revise ? '★ To revise' : '☆ Revise later'}</button>
            <button onClick={() => onEdit(r)}>Edit or attach</button>
            {onMove && <><button aria-label="Move up" onClick={() => onMove(r, -1)}>↑</button><button aria-label="Move down" onClick={() => onMove(r, 1)}>↓</button></>}
            <button onClick={() => onDelete(r)}>Delete</button>
          </footer>}
        </article>
      </div>
    )
  })
}
