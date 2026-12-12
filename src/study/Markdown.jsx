import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import hljs from 'highlight.js/lib/common'
import { supabase } from '../lib/supabase.js'
import Viz from './Viz.jsx'

const HOST = 'https://study.invalid/'
marked.use({ extensions: [{
  name: 'mark', level: 'inline',
  start: (s) => s.indexOf('=='),
  tokenizer(s) {
    const m = /^==(?=\S)([^\n]*?\S)==/.exec(s)
    if (m) return { type: 'mark', raw: m[0], tokens: this.lexer.inlineTokens(m[1]) }
  },
  renderer(t) { return `<mark>${this.parser.parseInline(t.tokens)}</mark>` },
}] })

export default function Markdown({ text }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    const roots = []
    el.innerHTML = DOMPurify.sanitize(marked.parse((text || '').replaceAll('](study:', `](${HOST}`)))
    el.querySelectorAll('table').forEach((t) => {
      const box = document.createElement('div'); box.className = 'scroll'; t.replaceWith(box); box.append(t)
    })
    el.querySelectorAll(`[src^="${HOST}"],[href^="${HOST}"]`).forEach(async (n) => {
      const attr = n.hasAttribute('src') ? 'src' : 'href'
      const path = decodeURIComponent(n.getAttribute(attr).slice(HOST.length))
      n.removeAttribute(attr)
      const { data } = await supabase.storage.from('portfolio-study').createSignedUrl(path, 3600)
      if (data) n.setAttribute(attr, data.signedUrl)
      if (attr === 'href') { n.target = '_blank'; n.rel = 'noopener' }
    })
    el.querySelectorAll('pre code').forEach(async (code, i) => {
      if (code.classList.contains('language-viz')) {
        const box = document.createElement('div')
        code.parentElement.replaceWith(box)
        const root = createRoot(box)
        roots.push(root)
        root.render(<Viz src={code.textContent} />)
        return
      }
      if (!code.classList.contains('language-mermaid')) {
        const lang = code.className.match(/language-(\w+)/)?.[1] || 'code'
        hljs.highlightElement(code)
        const box = document.createElement('div'); box.className = 'code'
        const head = document.createElement('div'); head.textContent = lang
        const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = 'Copy'
        copy.onclick = () => navigator.clipboard.writeText(code.textContent).then(() => { copy.textContent = 'Copied' })
        head.append(copy)
        code.parentElement.replaceWith(box)
        const pre = document.createElement('pre'); pre.append(code); box.append(head, pre)
        return
      }
      try {
        const { default: mermaid } = await import('mermaid')
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral' })
        const { svg } = await mermaid.render(`m${crypto.randomUUID()}${i}`, code.textContent)
        const box = document.createElement('div'); box.className = 'scroll'; box.innerHTML = svg
        code.parentElement.replaceWith(box)
      } catch { code.parentElement.title = 'This diagram has a syntax error' }
    })
    return () => queueMicrotask(() => roots.forEach((r) => r.unmount()))
  }, [text])
  return <div className="md" ref={ref} />
}
