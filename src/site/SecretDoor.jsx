import { useRef, useState } from 'react'

// Hidden entry for the installed app: tap the bottom-left corner 5 times within 3 seconds.
export default function SecretDoor() {
  const taps = useRef([])
  const [open, setOpen] = useState(false)
  const tap = () => {
    const now = Date.now()
    taps.current = [...taps.current.filter((t) => now - t < 3000), now]
    if (taps.current.length >= 5) {
      taps.current = []
      setOpen(true)
      setTimeout(() => setOpen(false), 8000)
    }
  }
  const link = { padding: '10px 14px', borderRadius: 8, background: '#fff', color: '#111', textDecoration: 'none', font: '600 15px system-ui,sans-serif' }
  return (
    <>
      <button type="button" aria-hidden="true" tabIndex={-1} onClick={tap}
        style={{ position: 'fixed', left: 0, bottom: 0, width: 48, height: 48, opacity: 0, border: 0, padding: 0, background: 'none', zIndex: 30 }} />
      {open && (
        <div role="dialog" aria-label="Private links" style={{ position: 'fixed', left: 12, bottom: 12, zIndex: 40, display: 'flex', gap: 8, padding: 10, borderRadius: 12, background: '#111', boxShadow: '0 8px 30px #0006' }}>
          <a href="/study" style={link}>Study notes</a>
          <a href="/admin" style={link}>Admin</a>
          <button type="button" onClick={() => setOpen(false)} style={{ ...link, border: 0, cursor: 'pointer' }}>Close</button>
        </div>
      )}
    </>
  )
}
