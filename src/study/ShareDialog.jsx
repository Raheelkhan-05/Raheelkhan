import { useCallback, useEffect, useState } from 'react'
import { useUI } from '../admin/ui-context.js'
import { supabase } from '../lib/supabase.js'

export default function ShareDialog({ group, topic, subtopic, close }) {
  const { toast, confirm } = useUI()
  const [label, setLabel] = useState('')
  const [days, setDays] = useState(7)
  const [link, setLink] = useState('')
  const [list, setList] = useState([])
  const scope = subtopic ? `${topic} / ${subtopic}` : topic || 'Whole group'

  const load = useCallback(() => supabase.from('pf_study_shares').select('*').eq('group_name', group)
    .order('created_at', { ascending: false }).then(({ data }) => setList(data || [])), [group])
  useEffect(() => { load() }, [load])

  const create = async () => {
    const { data, error } = await supabase.rpc('pf_study_share_create', { p_label: label, p_group: group, p_topic: topic || null, p_subtopic: subtopic || null, p_days: days })
    if (error) return toast(error.message, 'error')
    setLink(`${window.location.origin}/shared#${data}`)
    setLabel('')
    load()
  }
  const revoke = async (s) => {
    if (!(await confirm({ title: `Revoke the link for ${s.label}?`, danger: true, confirmLabel: 'Revoke' }))) return
    await supabase.from('pf_study_shares').update({ revoked: true }).eq('id', s.id)
    load()
  }
  return (
    <div className="over"><div className="sheet">
      <h2>Share notes (view only)</h2>
      <p>Sharing: <b>{scope}</b></p>
      <label>Who is it for? (shown as a watermark)<input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Amit, amit@mail.com" /></label>
      <label>Link expires<select value={days} onChange={(e) => setDays(Number(e.target.value))}>
        <option value={1}>In 1 day</option><option value={7}>In 7 days</option><option value={30}>In 30 days</option><option value={0}>Never</option>
      </select></label>
      <button className="btn primary" disabled={!label.trim()} onClick={create}>Create link</button>
      {link && <p>Copy it now. It is shown only once.<input readOnly value={link} onFocus={(e) => e.target.select()} />
        <button className="btn" onClick={() => navigator.clipboard.writeText(link).then(() => toast('Link copied'))}>Copy link</button></p>}
      {list.map((s) => {
        const dead = s.revoked || (s.expires_at && new Date(s.expires_at) < new Date())
        return (
          <p key={s.id} className="shareRow">
            <b>{s.label}</b> · {s.topic ? (s.subtopic ? `${s.topic} / ${s.subtopic}` : s.topic) : 'Whole group'} · {s.views} views · {s.revoked ? 'revoked' : dead ? 'expired' : s.expires_at ? `until ${new Date(s.expires_at).toLocaleDateString()}` : 'no expiry'}
            {!s.revoked && <button onClick={() => revoke(s)}> Revoke</button>}
          </p>
        )
      })}
      <button className="btn" onClick={close}>Close</button>
    </div></div>
  )
}
