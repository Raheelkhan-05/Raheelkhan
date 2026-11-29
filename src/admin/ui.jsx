import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import { UIContext } from './ui-context.js'

export function UIProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [dialog, setDialog] = useState(null)
  const dialogRef = useRef(null)
  const nextId = useRef(1)

  const toast = useCallback((message, type = 'ok') => {
    const id = nextId.current++
    setToasts((t) => [...t, { id, message, type }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'error' ? 7000 : 3500)
  }, [])

  const confirm = useCallback(
    (opts) => new Promise((resolve) => setDialog({ ...opts, resolve })),
    [],
  )

  useEffect(() => {
    const el = dialogRef.current
    if (dialog && el && !el.open) el.showModal()
  }, [dialog])

  const close = (answer) => {
    dialogRef.current?.close()
    dialog?.resolve(answer)
    setDialog(null)
  }

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm])

  return (
    <UIContext.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
            <span>{t.message}</span>
            <button type="button" aria-label="Dismiss" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
      {dialog && (
        <dialog ref={dialogRef} className="confirm" onCancel={() => close(false)}>
          <h2>{dialog.title}</h2>
          {dialog.body && <p>{dialog.body}</p>}
          <div className="row end">
            <button type="button" className="btn" onClick={() => close(false)}>
              {dialog.cancelLabel || 'Cancel'}
            </button>
            <button type="button" className={`btn ${dialog.danger ? 'danger' : 'primary'}`} onClick={() => close(true)}>
              {dialog.confirmLabel || 'Confirm'}
            </button>
          </div>
        </dialog>
      )}
    </UIContext.Provider>
  )
}

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="spinner-wrap" role="status" aria-label={label}>
      <span className="spinner" />
    </div>
  )
}
