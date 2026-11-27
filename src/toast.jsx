import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'

// App-wide toast notifications.
//   const toast = useToast()
//   toast.show({ tone: 'success' | 'info' | 'danger', title, message?, action?: { label, onClick }, duration? })
// <ToastViewport /> renders the stack; place it inside the themed app shell.

const ToastContext = createContext(null)
const MAX_TOASTS = 4
const DEFAULT_DURATION = 5000

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const nextId = useRef(1)

  const dismiss = useCallback((id) => setToasts((current) => current.filter((toast) => toast.id !== id)), [])
  const show = useCallback((toast) => {
    const id = nextId.current++
    setToasts((current) => [...current, { tone: 'success', duration: toast.action ? 7000 : DEFAULT_DURATION, ...toast, id }].slice(-MAX_TOASTS))
    return id
  }, [])

  const value = useMemo(() => ({ toasts, show, dismiss }), [toasts, show, dismiss])
  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>
}

export function useToast() {
  const context = useContext(ToastContext)
  // Outside a provider (e.g. isolated tests) toasts are a no-op rather than a crash.
  return context || { toasts: [], show: () => 0, dismiss: () => {} }
}

const ICONS = { success: 'checkCircle', info: 'checkCircle', danger: 'trash', warn: 'warning' }

function Toast({ toast, onDismiss }) {
  const [paused, setPaused] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const remaining = useRef(toast.duration)
  const startedAt = useRef(0)
  const timer = useRef(0)

  const close = useCallback(() => {
    setLeaving(true)
    window.setTimeout(() => onDismiss(toast.id), window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 180)
  }, [onDismiss, toast.id])

  // Countdown that pauses while hovered or focused, so people have time to read or Undo.
  useEffect(() => {
    if (paused || leaving) return undefined
    startedAt.current = Date.now()
    timer.current = window.setTimeout(close, remaining.current)
    return () => {
      window.clearTimeout(timer.current)
      remaining.current -= Date.now() - startedAt.current
    }
  }, [paused, leaving, close])

  return <li className={`cd-toast-item is-${toast.tone} ${leaving ? 'is-leaving' : ''} ${paused ? 'is-paused' : ''}`}
    role={toast.tone === 'danger' || toast.tone === 'warn' ? 'alert' : 'status'}
    onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
    onFocus={() => setPaused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false) }}>
    <span className="cd-toast-icon" aria-hidden="true"><Icon name={ICONS[toast.tone] || 'checkCircle'} size={18} /></span>
    <div className="cd-toast-copy">
      <strong>{toast.title}</strong>
      {toast.message && <span>{toast.message}</span>}
    </div>
    {toast.action && <button type="button" className="cd-toast-action" onClick={() => { toast.action.onClick(); close() }}>{toast.action.label}</button>}
    <button type="button" className="cd-toast-close" aria-label="Dismiss notification" onClick={close}><Icon name="close" size={14} /></button>
    <i className="cd-toast-timer" aria-hidden="true" style={{ animationDuration: `${toast.duration}ms` }} />
  </li>
}

export function ToastViewport() {
  const { toasts, dismiss } = useToast()
  return <ol className="cd-toasts" aria-label="Notifications">
    {toasts.map((toast) => <Toast key={toast.id} toast={toast} onDismiss={dismiss} />)}
  </ol>
}
