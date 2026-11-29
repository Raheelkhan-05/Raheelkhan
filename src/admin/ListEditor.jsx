import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, Eye, EyeOff, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { PUBLIC_BUCKET } from '../lib/media.js'
import { removePublicFiles } from './storage.js'
import { Field } from './fields.jsx'
import { Spinner } from './ui.jsx'
import { useDirtyGuard, useUI, useUploadTracker } from './ui-context.js'
import { toPayload, validate } from './schemas.js'

/**
 * Generic editor for an ordered list stored in one table: list on the left,
 * form on the right (one screen at a time on phones).
 */
export default function ListEditor({ table, title, noun, intro, fields, blank, getTitle, getSubtitle, imageKey, needsDocs }) {
  const { toast, confirm } = useUI()
  const [items, setItems] = useState(null)
  const [docs, setDocs] = useState([])
  const [sel, setSel] = useState(null) // 'new' or an item id
  const [draft, setDraft] = useState(null)
  const [base, setBase] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [rev, setRev] = useState(0)
  const tracker = useUploadTracker(removePublicFiles)

  const dirty = Boolean(draft) && JSON.stringify(toPayload(fields, draft)) !== JSON.stringify(base)
  useDirtyGuard(dirty)

  useEffect(() => {
    let alive = true
    supabase
      .from(table)
      .select('*')
      .order('sort_order')
      .order('created_at')
      .then(({ data, error }) => {
        if (!alive) return
        if (error) toast(`Couldn't load ${title.toLowerCase()}: ${error.message}`, 'error')
        setItems(data || [])
      })
    if (needsDocs) {
      supabase
        .from('pf_documents')
        .select('id,label')
        .eq('bucket', PUBLIC_BUCKET)
        .order('label')
        .then(({ data }) => alive && setDocs(data || []))
    }
    return () => {
      alive = false
    }
  }, [table, title, needsDocs, toast])

  const confirmLeave = async () => {
    if (!dirty) return true
    return confirm({
      title: 'Leave without saving?',
      body: 'Your unsaved changes to this item will be lost.',
      confirmLabel: 'Discard changes',
      danger: true,
    })
  }

  const openForm = async (item) => {
    if (!(await confirmLeave())) return
    await tracker.cleanup(null)
    const source = item || blank
    setSel(item ? item.id : 'new')
    setDraft({ ...source })
    setBase(toPayload(fields, source))
    setErrors({})
    setRev((r) => r + 1)
  }

  const closeForm = async () => {
    if (!(await confirmLeave())) return
    await tracker.cleanup(null)
    setSel(null)
    setDraft(null)
  }

  const set = (key) => (value) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e))
  }

  const save = async (e) => {
    e?.preventDefault()
    const errs = validate(fields, draft)
    setErrors(errs)
    if (Object.keys(errs).length) {
      toast('Please fix the highlighted fields.', 'error')
      return
    }
    setSaving(true)
    const payload = toPayload(fields, draft)
    const isNew = sel === 'new'
    const previous = isNew ? null : items.find((i) => i.id === sel)
    const query = isNew
      ? supabase.from(table).insert({ ...payload, sort_order: Math.max(0, ...items.map((i) => i.sort_order)) + 10 })
      : supabase.from(table).update(payload).eq('id', sel)
    const { data: saved, error } = await query.select().single()
    setSaving(false)
    if (error) {
      toast(`Save failed: ${error.message}`, 'error')
      return
    }
    setItems((list) => (isNew ? [...list, saved] : list.map((i) => (i.id === saved.id ? saved : i))))
    const oldImage = imageKey ? previous?.[imageKey] : null
    await tracker.cleanup(imageKey ? payload[imageKey] : null, oldImage && oldImage !== payload[imageKey] ? [oldImage] : [])
    setSel(saved.id)
    setDraft({ ...saved })
    setBase(toPayload(fields, saved))
    toast('Saved. The site is updated.')
  }

  const discard = async () => {
    const ok = await confirm({ title: 'Discard your changes?', confirmLabel: 'Discard', danger: true })
    if (!ok) return
    await tracker.cleanup(imageKey ? base[imageKey] : null)
    const original = sel === 'new' ? blank : items.find((i) => i.id === sel)
    setDraft({ ...original })
    setErrors({})
    setRev((r) => r + 1)
  }

  const remove = async (item) => {
    const ok = await confirm({
      title: `Delete "${getTitle(item)}"?`,
      body: 'This removes it from the site and cannot be undone. To hide it temporarily, use the eye icon instead.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    const { error } = await supabase.from(table).delete().eq('id', item.id)
    if (error) {
      toast(`Delete failed: ${error.message}`, 'error')
      return
    }
    if (imageKey && item[imageKey]) removePublicFiles([item[imageKey]])
    setItems((list) => list.filter((i) => i.id !== item.id))
    if (sel === item.id) {
      await tracker.cleanup(null)
      setSel(null)
      setDraft(null)
    }
    toast('Deleted.')
  }

  const move = async (index, delta) => {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    const previous = items
    const next = [...items]
    ;[next[index], next[target]] = [next[target], next[index]]
    setItems(next)
    const { error } = await supabase.rpc('pf_reorder_items', { p_table: table, p_ids: next.map((i) => i.id) })
    if (error) {
      setItems(previous)
      toast(`Couldn't reorder: ${error.message}`, 'error')
    }
  }

  const toggleVisible = async (item) => {
    const visible = !item.visible
    const previous = items
    setItems((list) => list.map((i) => (i.id === item.id ? { ...i, visible } : i)))
    const { error } = await supabase.from(table).update({ visible }).eq('id', item.id)
    if (error) {
      setItems(previous)
      toast(`Couldn't update: ${error.message}`, 'error')
      return
    }
    if (sel === item.id) {
      setDraft((d) => ({ ...d, visible }))
      setBase((b) => ({ ...b, visible }))
    }
    toast(visible ? 'Now visible on the site.' : 'Hidden from the site.')
  }

  const ctx = { docs, tracker, toast }

  return (
    <div className={`list-editor ${draft ? 'editing' : ''}`}>
      <aside className="le-list">
        <div className="page-head">
          <h1>{title}</h1>
          {intro && <p className="lead">{intro}</p>}
        </div>
        <button type="button" className="btn primary block" onClick={() => openForm(null)}>
          <Plus size={16} /> Add {noun}
        </button>
        {items === null ? (
          <Spinner />
        ) : items.length === 0 ? (
          <p className="empty">Nothing here yet. Add your first {noun}.</p>
        ) : (
          <ul className="le-items">
            {items.map((item, i) => (
              <li key={item.id} className={sel === item.id ? 'active' : ''}>
                <button type="button" className="le-main" onClick={() => openForm(item)}>
                  <span className="le-title">{getTitle(item)}</span>
                  <span className="le-sub">{getSubtitle(item)}</span>
                  {!item.visible && <span className="badge">Hidden</span>}
                </button>
                <div className="le-actions">
                  <button type="button" className="icon" aria-label={item.visible ? 'Hide from site' : 'Show on site'} title={item.visible ? 'Hide from site' : 'Show on site'} onClick={() => toggleVisible(item)}>
                    {item.visible ? <Eye size={16} /> : <EyeOff size={16} />}
                  </button>
                  <button type="button" className="icon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp size={16} />
                  </button>
                  <button type="button" className="icon" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className="le-form">
        {draft ? (
          <form className="panel" onSubmit={save} key={rev} noValidate>
            <button type="button" className="back" onClick={closeForm}>
              <ChevronLeft size={18} /> Back to list
            </button>
            <h2>{sel === 'new' ? `New ${noun}` : `Edit ${noun}`}</h2>
            <div className="grid">
              {fields.map((f) => (
                <Field key={f.key} field={f} value={draft[f.key]} onChange={set(f.key)} error={errors[f.key]} ctx={ctx} />
              ))}
            </div>
            <div className="form-actions">
              {sel !== 'new' && (
                <button type="button" className="btn danger-ghost" onClick={() => remove(items.find((i) => i.id === sel))}>
                  <Trash2 size={16} /> Delete
                </button>
              )}
              <span className="spacer" />
              {dirty && (
                <button type="button" className="btn" onClick={discard} disabled={saving}>
                  Discard
                </button>
              )}
              <button type="submit" className="btn primary" disabled={saving || (!dirty && sel !== 'new')}>
                {saving ? 'Saving…' : sel === 'new' ? `Add ${noun}` : 'Save changes'}
              </button>
            </div>
          </form>
        ) : (
          <div className="le-placeholder">Pick an item to edit, or add a new one.</div>
        )}
      </section>
    </div>
  )
}
