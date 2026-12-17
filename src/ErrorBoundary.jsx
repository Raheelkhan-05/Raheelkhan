import { Component } from 'react'

const box = { maxWidth: 560, margin: '12vh auto', padding: 24, font: '15px/1.5 system-ui, sans-serif', color: '#1b1915' }
const pre = { whiteSpace: 'pre-wrap', wordBreak: 'break-word', padding: 12, borderRadius: 8, background: '#f3f1ec', fontSize: 12, maxHeight: 200, overflow: 'auto' }
const btn = { padding: '8px 14px', borderRadius: 8, border: '1px solid #c9c4b8', background: '#fff', cursor: 'pointer', marginRight: 8 }

/** Shows what went wrong (and a way out) instead of a blank screen. `compact` keeps the rest of the page alive. */
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) { return { error } }

  componentDidCatch(error, info) { console.error('Screen error:', error, info?.componentStack) }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const text = `${error?.name || 'Error'}: ${error?.message || String(error)}\n${(error?.stack || '').split('\n').slice(1, 6).join('\n')}`
    const body = (
      <div role="alert" style={this.props.compact ? { font: '15px/1.5 system-ui, sans-serif' } : box}>
        <h2 style={{ marginTop: 0 }}>Something went wrong</h2>
        <p>{this.props.compact ? 'This screen hit a problem. The rest of the page is fine.' : 'The page hit a problem and could not draw itself.'}</p>
        <pre style={pre}>{text}</pre>
        <p>
          <button style={btn} onClick={() => (this.props.compact ? (this.setState({ error: null }), this.props.onReset?.()) : window.location.reload())}>
            {this.props.compact ? 'Close' : 'Reload page'}
          </button>
          <button style={btn} onClick={() => navigator.clipboard?.writeText(text)}>Copy details</button>
        </p>
      </div>
    )
    return this.props.compact ? <div className="over"><div className="sheet">{body}</div></div> : <main>{body}</main>
  }
}
