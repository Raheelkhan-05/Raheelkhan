import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { removePublicFiles } from './storage.js'
import { Field } from './fields.jsx'
import { Spinner } from './ui.jsx'
import { useDirtyGuard, useUI, useUploadTracker } from './ui-context.js'
import { profileGroups, toPayload, validate } from './schemas.js'

const fields = profileGroups.flatMap((g) => g.fields)

export default function ProfileEditor() {
  const { toast, confirm } = useUI()
  const [draft, setDraft] = useState(null)
  const [base, setBase] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [rev, setRev] = useState(0)
  const tracker = useUploadTracker(removePublicFiles)

  useEffect(() => {
    let alive = true
    supabase
      .from('pf_profile')
      .select('*')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return
        if (error) {
          toast(`Couldn't load profile: ${error.message}`, 'error')
          return
        }
        const row = data || {}
        setDraft(row)
        setBase(toPayload(fields, row))
      })
    return () => {
      alive = false
    }
  }, [toast])

  const dirty = useMemo(
    () => Boolean(draft) && JSON.stringify(toPayload(fields, draft)) !== JSON.stringify(base),
    [draft, base],
  )
  useDirtyGuard(dirty)

  if (!draft) return <Spinner />

  const set = (key) => (value) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e))
  }

  const save = async () => {
    const errs = validate(fields, draft)
    setErrors(errs)
    if (Object.keys(errs).length) {
      toast('Please fix the highlighted fields.', 'error')
      requestAnimationFrame(() => document.querySelector('.has-error')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
      return
    }
    setSaving(true)
    const payload = toPayload(fields, draft)
    const { error } = await supabase.from('pf_profile').upsert({ id: 1, ...payload })
    setSaving(false)
    if (error) {
      toast(`Save failed: ${error.message}`, 'error')
      return
    }
    const oldPhoto = base?.photo_path
    await tracker.cleanup(payload.photo_path, oldPhoto && oldPhoto !== payload.photo_path ? [oldPhoto] : [])
    setBase(payload)
    toast('Profile saved. The site is updated.')
  }

  const discard = async () => {
    const ok = await confirm({
      title: 'Discard your changes?',
      body: 'The form goes back to the last saved version.',
      confirmLabel: 'Discard',
      danger: true,
    })
    if (!ok) return
    await tracker.cleanup(base?.photo_path || null)
    setDraft({ ...draft, ...base })
    setErrors({})
    setRev((r) => r + 1)
  }

  const ctx = { tracker, toast }

  return (
    <div className="page" key={rev}>
      <div className="page-head">
        <h1>Profile</h1>
        <p className="lead">Your photo, headline, about text and contact details.</p>
      </div>
      {profileGroups.map((g) => (
        <section className="panel" key={g.title}>
          <h2>{g.title}</h2>
          {g.hint && <p className="help lead-help">{g.hint}</p>}
          <div className="grid">
            {g.fields.map((f) => (
              <Field key={f.key} field={f} value={draft[f.key]} onChange={set(f.key)} error={errors[f.key]} ctx={ctx} />
            ))}
          </div>
        </section>
      ))}
      <div className={`savebar ${dirty ? 'show' : ''}`} aria-hidden={!dirty}>
        <span>You have unsaved changes</span>
        <div className="row">
          <button type="button" className="btn" onClick={discard} disabled={saving || !dirty}>
            Discard
          </button>
          <button type="button" className="btn primary" onClick={save} disabled={saving || !dirty}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
    </div>
  )
}
