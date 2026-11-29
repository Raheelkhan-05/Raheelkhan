import { useId, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2, X } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { PUBLIC_BUCKET, formatBytes, optimizeImage, publicUrl, slugify } from '../lib/media.js'

function Wrap({ id, field, error, children, inline }) {
  return (
    <div className={`field ${field.half ? 'half' : ''} ${inline ? 'inline' : ''} ${error ? 'has-error' : ''}`}>
      {!inline && (
        <label htmlFor={id} className="label">
          {field.label}
          {field.required && <span className="req" aria-hidden="true"> *</span>}
        </label>
      )}
      {children}
      {field.help && !error && <p className="help">{field.help}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function LinesField({ id, value, onChange, rows }) {
  // Keep the raw text locally so blank lines can be typed; only clean lines go up.
  const [text, setText] = useState((value || []).join('\n'))
  return (
    <textarea
      id={id}
      rows={rows || 6}
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        onChange(e.target.value.split('\n'))
      }}
    />
  )
}

function TagsField({ id, value, onChange }) {
  const [draft, setDraft] = useState('')
  const tags = value || []
  const commit = (raw) => {
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean)
    if (!parts.length) return
    const next = [...tags]
    for (const p of parts) if (!next.some((t) => t.toLowerCase() === p.toLowerCase())) next.push(p)
    onChange(next)
    setDraft('')
  }
  return (
    <div className="tags">
      {tags.map((t) => (
        <span className="tag" key={t}>
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}>
            <X size={12} />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        placeholder={tags.length ? 'Add another…' : 'Type and press Enter'}
        onChange={(e) => (e.target.value.endsWith(',') ? commit(e.target.value) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commit(draft)
          } else if (e.key === 'Backspace' && !draft && tags.length) {
            onChange(tags.slice(0, -1))
          }
        }}
        onBlur={() => commit(draft)}
      />
    </div>
  )
}

function ImageField({ id, field, value, onChange, tracker, toast }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)

  const pick = async (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast('Please choose an image file (JPG, PNG or WebP).', 'error')
      return
    }
    setBusy(true)
    try {
      const optimized = await optimizeImage(file)
      const ext = optimized.type === 'image/webp' ? 'webp' : (file.name.split('.').pop() || 'jpg').toLowerCase()
      const path = `${field.prefix || 'images'}/${Date.now()}-${slugify(file.name)}.${ext}`
      const { error } = await supabase.storage.from(PUBLIC_BUCKET).upload(path, optimized, {
        contentType: optimized.type || file.type,
        cacheControl: '31536000',
      })
      if (error) throw error
      tracker?.track(path)
      onChange(path)
      toast(`Uploaded (${formatBytes(optimized.size)}). Save to publish it.`)
    } catch (err) {
      toast(`Upload failed: ${err.message}`, 'error')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="image-field">
      <div className="image-preview">
        {value ? <img src={publicUrl(value)} alt="" /> : <span>No image</span>}
      </div>
      <div className="row">
        <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()} id={id}>
          <ImagePlus size={16} /> {busy ? 'Uploading…' : value ? 'Replace' : 'Upload image'}
        </button>
        {value && !busy && (
          <button type="button" className="btn ghost" onClick={() => onChange(null)}>
            Remove
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  )
}

function RepeaterField({ field, value, onChange }) {
  const rows = value || []
  const setRow = (i, key, v) => onChange(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)))
  const move = (i, d) => {
    const j = i + d
    if (j < 0 || j >= rows.length) return
    const next = [...rows]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }
  const blank = Object.fromEntries(field.sub.map((s) => [s.key, '']))
  return (
    <div className="repeater">
      {rows.map((row, i) => (
        <div className="repeater-row" key={i}>
          <div className="repeater-fields">
            {field.sub.map((s) => (
              <div className="field" key={s.key}>
                <label className="label small">{s.label}</label>
                {s.type === 'textarea' ? (
                  <textarea rows={s.rows || 2} value={row[s.key] || ''} onChange={(e) => setRow(i, s.key, e.target.value)} />
                ) : (
                  <input
                    type={s.type === 'url' ? 'url' : 'text'}
                    value={row[s.key] || ''}
                    placeholder={s.placeholder}
                    onChange={(e) => setRow(i, s.key, e.target.value)}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="repeater-actions">
            <button type="button" className="icon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp size={16} />
            </button>
            <button type="button" className="icon" aria-label="Move down" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
              <ArrowDown size={16} />
            </button>
            <button type="button" className="icon danger" aria-label="Remove" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      ))}
      <button type="button" className="btn" onClick={() => onChange([...rows, { ...blank }])}>
        <Plus size={16} /> Add {field.noun || 'row'}
      </button>
    </div>
  )
}

/** Renders one input for a schema field. `ctx` carries docs, tracker and toast. */
export function Field({ field, value, onChange, error, ctx = {} }) {
  const id = useId()
  const common = { id, 'aria-invalid': Boolean(error) || undefined }

  if (field.type === 'bool') {
    return (
      <Wrap id={id} field={field} error={error} inline>
        <label className="check" htmlFor={id}>
          <input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
          <span>{field.label}</span>
        </label>
      </Wrap>
    )
  }

  let control
  switch (field.type) {
    case 'textarea':
      control = <textarea {...common} rows={field.rows || 4} value={value || ''} onChange={(e) => onChange(e.target.value)} />
      break
    case 'select':
      control = (
        <select {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          {field.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )
      break
    case 'lines':
      control = <LinesField id={id} value={value} onChange={onChange} rows={field.rows} />
      break
    case 'tags':
      control = <TagsField id={id} value={value} onChange={onChange} />
      break
    case 'image':
      control = <ImageField id={id} field={field} value={value} onChange={onChange} tracker={ctx.tracker} toast={ctx.toast} />
      break
    case 'repeater':
      control = <RepeaterField field={field} value={value} onChange={onChange} />
      break
    case 'doc':
      control = (
        <select {...common} value={value || ''} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">None</option>
          {(ctx.docs || []).map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      )
      break
    default:
      control = (
        <input
          {...common}
          type={field.type === 'email' ? 'email' : field.type === 'url' ? 'url' : 'text'}
          value={value || ''}
          placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )
  }
  return (
    <Wrap id={id} field={field} error={error}>
      {control}
    </Wrap>
  )
}
