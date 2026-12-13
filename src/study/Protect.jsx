import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import css from './study.css?inline'

const NOISE = 'amber orbit canvas marble quantum river lantern copper velvet signal harbor pixel cedar falcon meadow'.split(' ')
const noise = () => NOISE[Math.floor(Math.random() * NOISE.length)]
export const scramble = (text) =>
  text.split(/\s+/).filter(Boolean).flatMap((w) => (Math.random() < 0.8 ? [w, noise(), noise()] : [w])).join(' ')

/** Best-effort deterrents. The browser must hold the text to show it, so nothing here is unbreakable. */
export default function Protect({ label, children }) {
  const [blocked, setBlocked] = useState(false) // content is removed from the page
  const [away, setAway] = useState(false)       // window lost focus: blur
  const host = useRef(null)
  const mountRef = useRef(null)
  const [mount, setMount] = useState(null)
  const stamp = useMemo(() => new Date().toISOString().slice(0, 16).replace('T', ' '), [])
  const wm = useMemo(() => {
    const esc = (s) => s.replace(/[&<>"']/g, '')
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='340' height='200'><text x='20' y='110' transform='rotate(-25 170 100)' font-family='sans-serif' font-size='15' fill='rgba(90,90,90,0.4)' font-weight='600'>${esc(label)} ${stamp}</text></svg>`
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  }, [label, stamp])

  // The notes live inside a CLOSED shadow root: document.body.innerText, querySelector and
  // element.shadowRoot cannot reach them from the console.
  useEffect(() => {
    if (mountRef.current) return
    const shadow = host.current.attachShadow({ mode: 'closed' })
    const style = document.createElement('style')
    style.textContent = `${css}\n*{-webkit-user-select:none;user-select:none}.code button{display:none}img{pointer-events:none;-webkit-user-drag:none}`
    const div = document.createElement('div')
    shadow.append(style, div)
    mountRef.current = div
    setMount(div)
  }, [])

  useEffect(() => {
    let timer
    const hide = (ms) => { setBlocked(true); clearTimeout(timer); timer = setTimeout(() => setBlocked(false), ms) }
    const sample = () => {
      const w = (mountRef.current?.innerText || 'protected').split(/\s+/)
      const at = Math.floor(Math.random() * Math.max(1, w.length - 40))
      return w.slice(at, at + 40).join(' ')
    }
    const stop = (e) => e.preventDefault()
    const copy = (e) => {
      e.preventDefault()
      e.clipboardData?.setData('text/plain', scramble(String(window.getSelection()) || sample()))
    }
    const key = (e) => {
      const k = e.key.toLowerCase()
      const mod = e.ctrlKey || e.metaKey
      if (e.key === 'Meta' || e.key === 'PrintScreen' || (e.metaKey && e.shiftKey)) hide(5000) // Win/Cmd screenshot shortcuts
      if (e.key === 'F12' || (mod && 'cxaspu'.includes(k) && k.length === 1) || (mod && e.shiftKey && 'ijc'.includes(k))) {
        e.preventDefault()
        if (k === 'p') hide(3000)
      }
    }
    const keyup = (e) => {
      if (e.key === 'PrintScreen') {
        hide(5000)
        navigator.clipboard?.writeText(scramble('protected content')).catch(() => {})
      }
    }
    const lock = () => setAway(true)
    const unlock = () => setAway(document.hidden)
    const before = () => setBlocked(true)
    const after = () => setBlocked(false)
    const check = setInterval(() => {
      setAway(!document.hasFocus() || document.hidden)
      const mark = document.getElementById('wm')
      const tampered = !mark || getComputedStyle(mark).display === 'none' || Number(getComputedStyle(mark).opacity) < 0.5
      const tools = window.outerWidth - window.innerWidth > 200 || window.outerHeight - window.innerHeight > 220
      setBlocked((b) => (tampered || tools ? true : b && timer ? b : false))
    }, 1000)

    const on = [
      ['copy', copy], ['cut', copy], ['contextmenu', stop], ['dragstart', stop], ['selectstart', stop],
      ['keydown', key], ['keyup', keyup], ['beforeprint', before], ['afterprint', after],
    ]
    on.forEach(([n, f]) => document.addEventListener(n, f))
    window.addEventListener('blur', lock)
    window.addEventListener('focus', unlock)
    document.addEventListener('visibilitychange', unlock)
    return () => {
      on.forEach(([n, f]) => document.removeEventListener(n, f))
      window.removeEventListener('blur', lock)
      window.removeEventListener('focus', unlock)
      document.removeEventListener('visibilitychange', unlock)
      clearInterval(check)
      clearTimeout(timer)
    }
  }, [])

  return (
    <div className={`guard ${away ? 'away' : ''}`}>
      <div className="guard-scroll" ref={host}>
        {blocked && <p className="locked">Content hidden. Close developer tools or return to the page to continue.</p>}
        {mount && !blocked && createPortal(children, mount)}
      </div>
      <div id="wm" className="wm" style={{ backgroundImage: wm }} />
    </div>
  )
}
