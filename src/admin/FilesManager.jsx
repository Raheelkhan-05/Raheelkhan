import { useEffect, useRef, useState } from 'react'
import { Download, FileText, Globe, Lock, Pencil, Star, Trash2, Upload } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { PRIVATE_BUCKET, PUBLIC_BUCKET, formatBytes, publicUrl, slugify } from '../lib/media.js'
import { Spinner } from './ui.jsx'
import { useUI } from './ui-context.js'

const MAX_BYTES = 20 * 1024 * 1024
const KINDS = [
  { value: 'resume', label: 'Resume' },
  { value: 'certificate', label: 'Certificate' },
  { value: 'other', label: 'Other' },
]
const ALLOWED = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/jpeg', 'image/png', 'image/webp']

const prettyName = (name) => name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim()
const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

function triggerDownload(url) {
  const a = document.createElement('a')
  a.href = url
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export default function FilesManager() {
  const { toast, confirm } = useUI()
  const [docs, setDocs] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [editing, setEditing] = useState(null) // {id,label,kind}

  // upload form
  const [file, setFile] = useState(null)
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState('resume')
  const [isPublic, setIsPublic] = useState(true)
  const [primaryChoice, setPrimaryChoice] = useState(null) // null = automatic
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const input = useRef(null)

  const load = async () => {
    const { data, error } = await supabase.from('pf_documents').select('*').order('created_at', { ascending: false })
    if (error) toast(`Couldn't load files: ${error.message}`, 'error')
    setDocs(data || [])
  }

  useEffect(() => {
    let alive = true
    supabase
      .from('pf_documents')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!alive) return
        if (error) toast(`Couldn't load files: ${error.message}`, 'error')
        setDocs(data || [])
      })
    return () => {
      alive = false
    }
  }, [toast])

  const hasPrimary = (docs || []).some((d) => d.is_primary)
  const canBePrimary = isPublic && kind === 'resume'
  const makePrimary = canBePrimary && (primaryChoice ?? !hasPrimary)

  const chooseFile = (f) => {
    if (!f) return
    if (f.size > MAX_BYTES) {
      toast('That file is over 20 MB. Please compress it first.', 'error')
      return
    }
    if (!ALLOWED.includes(f.type)) {
      toast('Use a PDF, Word document or image file.', 'error')
      return
    }
    setFile(f)
    setLabel(prettyName(f.name))
  }

  const resetForm = () => {
    setFile(null)
    setLabel('')
    setPrimaryChoice(null)
    if (input.current) input.current.value = ''
  }

  const upload = async (e) => {
    e.preventDefault()
    if (!file || !label.trim()) return
    setUploading(true)
    const bucket = isPublic ? PUBLIC_BUCKET : PRIVATE_BUCKET
    const ext = (file.name.split('.').pop() || 'bin').toLowerCase()
    const path = `${kind}/${Date.now()}-${slugify(file.name)}.${ext}`
    try {
      const up = await supabase.storage.from(bucket).upload(path, file, {
        contentType: file.type || 'application/octet-stream',
        cacheControl: '3600',
      })
      if (up.error) throw up.error
      const ins = await supabase
        .from('pf_documents')
        .insert({ label: label.trim(), kind, bucket, file_path: path, file_name: file.name, mime_type: file.type, size_bytes: file.size })
        .select()
        .single()
      if (ins.error) {
        await supabase.storage.from(bucket).remove([path])
        throw ins.error
      }
      if (makePrimary) {
        const r = await supabase.rpc('pf_set_primary_document', { p_id: ins.data.id })
        if (r.error) toast(`Uploaded, but couldn't set it as the site resume: ${r.error.message}`, 'error')
      }
      toast(makePrimary ? 'Uploaded. Visitors now download this file.' : 'File uploaded.')
      resetForm()
      await load()
    } catch (err) {
      toast(`Upload failed: ${err.message}`, 'error')
    } finally {
      setUploading(false)
    }
  }

  const act = async (id, fn) => {
    setBusyId(id)
    try {
      await fn()
    } catch (err) {
      toast(err.message || 'Something went wrong.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const download = (d) =>
    act(d.id, async () => {
      if (d.bucket === PUBLIC_BUCKET) {
        triggerDownload(publicUrl(d.file_path, { download: d.file_name }))
        return
      }
      const { data, error } = await supabase.storage.from(PRIVATE_BUCKET).createSignedUrl(d.file_path, 60, { download: d.file_name })
      if (error) throw error
      triggerDownload(data.signedUrl)
    })

  const setPrimary = (d) =>
    act(d.id, async () => {
      const { error } = await supabase.rpc('pf_set_primary_document', { p_id: d.id })
      if (error) throw error
      toast('Visitors will now download this file from the Resume button.')
      await load()
    })

  const toggleVisibility = async (d) => {
    const toPublic = d.bucket === PRIVATE_BUCKET
    const ok = await confirm({
      title: toPublic ? 'Make this file public?' : 'Make this file private?',
      body: toPublic
        ? 'Anyone with the link will be able to download it.'
        : d.is_primary
          ? 'This is your site resume. The Resume button will disappear until you choose another public file.'
          : 'Only you will be able to open it, after signing in.',
      confirmLabel: toPublic ? 'Make public' : 'Make private',
    })
    if (!ok) return
    act(d.id, async () => {
      const from = d.bucket
      const to = toPublic ? PUBLIC_BUCKET : PRIVATE_BUCKET
      const dl = await supabase.storage.from(from).download(d.file_path)
      if (dl.error) throw dl.error
      const up = await supabase.storage.from(to).upload(d.file_path, dl.data, { contentType: d.mime_type || dl.data.type, upsert: false })
      if (up.error) throw up.error
      const upd = await supabase.from('pf_documents').update({ bucket: to, is_primary: false }).eq('id', d.id)
      if (upd.error) {
        await supabase.storage.from(to).remove([d.file_path])
        throw upd.error
      }
      await supabase.storage.from(from).remove([d.file_path])
      toast(toPublic ? 'File is now public.' : 'File is now private.')
      await load()
    })
  }

  const saveEdit = () =>
    act(editing.id, async () => {
      if (!editing.label.trim()) throw new Error('Give the file a name.')
      const { error } = await supabase.from('pf_documents').update({ label: editing.label.trim(), kind: editing.kind }).eq('id', editing.id)
      if (error) throw error
      setEditing(null)
      toast('Saved.')
      await load()
    })

  const remove = async (d) => {
    const ok = await confirm({
      title: `Delete "${d.label}"?`,
      body: d.is_primary
        ? 'This is your site resume. The Resume button will disappear from the site until you pick another one.'
        : 'The file is removed permanently.',
      confirmLabel: 'Delete file',
      danger: true,
    })
    if (!ok) return
    act(d.id, async () => {
      const rm = await supabase.storage.from(d.bucket).remove([d.file_path])
      if (rm.error) throw rm.error
      const del = await supabase.from('pf_documents').delete().eq('id', d.id)
      if (del.error) throw del.error
      toast('File deleted.')
      await load()
    })
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Files</h1>
        <p className="lead">
          Upload your resumes and certificates. <strong>Public</strong> files can be downloaded by visitors. <strong>Private</strong> files
          stay locked and only you can open them here.
        </p>
      </div>

      <form className="panel" onSubmit={upload}>
        <h2>Upload a file</h2>
        <div
          className={`dropzone ${dragging ? 'drag' : ''} ${file ? 'has-file' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            chooseFile(e.dataTransfer.files?.[0])
          }}
        >
          <Upload size={22} />
          {file ? (
            <p>
              <strong>{file.name}</strong> · {formatBytes(file.size)}
            </p>
          ) : (
            <p>Drag a file here, or</p>
          )}
          <button type="button" className="btn" onClick={() => input.current?.click()}>
            {file ? 'Choose a different file' : 'Choose file'}
          </button>
          <span className="help">PDF, Word or image, up to 20 MB</span>
          <input ref={input} type="file" hidden accept=".pdf,.doc,.docx,image/jpeg,image/png,image/webp" onChange={(e) => chooseFile(e.target.files?.[0])} />
        </div>

        {file && (
          <div className="grid">
            <div className="field half">
              <label className="label" htmlFor="f-label">Name</label>
              <input id="f-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Software Engineer resume" />
            </div>
            <div className="field half">
              <label className="label" htmlFor="f-kind">Type</label>
              <select id="f-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
                {KINDS.map((k) => (
                  <option key={k.value} value={k.value}>{k.label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <span className="label">Who can download it?</span>
              <div className="segmented" role="radiogroup" aria-label="Visibility">
                <label className={isPublic ? 'on' : ''}>
                  <input type="radio" name="vis" checked={isPublic} onChange={() => setIsPublic(true)} />
                  <Globe size={16} /> Public
                </label>
                <label className={!isPublic ? 'on' : ''}>
                  <input type="radio" name="vis" checked={!isPublic} onChange={() => setIsPublic(false)} />
                  <Lock size={16} /> Private (only me)
                </label>
              </div>
            </div>
            {canBePrimary && (
              <div className="field inline">
                <label className="check">
                  <input type="checkbox" checked={makePrimary} onChange={(e) => setPrimaryChoice(e.target.checked)} />
                  <span>Use this for the Resume button on the site</span>
                </label>
              </div>
            )}
            <div className="form-actions">
              <button type="button" className="btn" onClick={resetForm} disabled={uploading}>Cancel</button>
              <button type="submit" className="btn primary" disabled={uploading || !label.trim()}>
                {uploading ? 'Uploading…' : 'Upload'}
              </button>
            </div>
          </div>
        )}
      </form>

      <section className="panel">
        <h2>Your files</h2>
        {docs === null ? (
          <Spinner />
        ) : docs.length === 0 ? (
          <p className="empty">No files yet. Upload your resume above to enable the Resume button on the site.</p>
        ) : (
          <ul className="files">
            {docs.map((d) => {
              const isPub = d.bucket === PUBLIC_BUCKET
              const busy = busyId === d.id
              return (
                <li key={d.id} className="file">
                  <FileText size={22} className="file-icon" />
                  <div className="file-main">
                    {editing?.id === d.id ? (
                      <div className="row wrap">
                        <input aria-label="File name" value={editing.label} onChange={(e) => setEditing({ ...editing, label: e.target.value })} />
                        <select aria-label="File type" value={editing.kind} onChange={(e) => setEditing({ ...editing, kind: e.target.value })}>
                          {KINDS.map((k) => (
                            <option key={k.value} value={k.value}>{k.label}</option>
                          ))}
                        </select>
                        <button type="button" className="btn primary" onClick={saveEdit} disabled={busy}>Save</button>
                        <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
                      </div>
                    ) : (
                      <>
                        <p className="file-title">
                          {d.label}
                          {d.is_primary && <span className="badge accent"><Star size={12} /> Site resume</span>}
                          <span className={`badge ${isPub ? 'pub' : 'priv'}`}>{isPub ? <Globe size={12} /> : <Lock size={12} />} {isPub ? 'Public' : 'Private'}</span>
                        </p>
                        <p className="file-meta">
                          {KINDS.find((k) => k.value === d.kind)?.label} · {formatBytes(d.size_bytes)} · {fmtDate(d.created_at)} · {d.file_name}
                        </p>
                      </>
                    )}
                  </div>
                  {editing?.id !== d.id && (
                    <div className="file-actions">
                      <button type="button" className="btn small" disabled={busy} onClick={() => download(d)}>
                        <Download size={14} /> Download
                      </button>
                      {isPub && !d.is_primary && (
                        <button type="button" className="btn small" disabled={busy} onClick={() => setPrimary(d)}>
                          <Star size={14} /> Use on site
                        </button>
                      )}
                      <button type="button" className="btn small" disabled={busy} onClick={() => toggleVisibility(d)}>
                        {isPub ? <Lock size={14} /> : <Globe size={14} />} {isPub ? 'Make private' : 'Make public'}
                      </button>
                      <button type="button" className="icon" aria-label="Rename" disabled={busy} onClick={() => setEditing({ id: d.id, label: d.label, kind: d.kind })}>
                        <Pencil size={16} />
                      </button>
                      <button type="button" className="icon danger" aria-label="Delete" disabled={busy} onClick={() => remove(d)}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
