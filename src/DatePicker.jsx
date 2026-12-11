import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './dashboard/dropdown.css'

const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
const MONTH_LONG = Array.from({ length: 12 }, (_, index) => new Date(2000, index, 1).toLocaleDateString('en-IN', { month: 'long' }))
const MONTH_SHORT = Array.from({ length: 12 }, (_, index) => new Date(2000, index, 1).toLocaleDateString('en-IN', { month: 'short' }))
const MIN_YEAR = 2000
const pad = (n) => String(n).padStart(2, '0')
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`
const parse = (value) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || ''); return m ? { y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) } : null }
const label = (value) => { const p = parse(value); return p ? `${pad(p.d)}-${pad(p.m + 1)}-${p.y}` : '' }
const Chevron = ({ dir }) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={dir === 'left' ? 'm15 6-6 6 6 6' : dir === 'right' ? 'm9 6 6 6-6 6' : 'm6 9 6 6 6-6'} /></svg>

/** Themed date picker. Drop-in for <input type="date">: value is YYYY-MM-DD and onChange receives { target: { value } }. */
const DatePicker = forwardRef(function DatePicker({ value = '', onChange, min, max, className = '', placeholder = 'dd-mm-yyyy', id, disabled, ...rest }, ref) {
  const now = new Date()
  const todayIso = iso(now.getFullYear(), now.getMonth(), now.getDate())
  const selected = parse(value)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState('days')
  const [cursor, setCursor] = useState({ y: selected?.y ?? now.getFullYear(), m: selected?.m ?? now.getMonth() })
  const [focusIso, setFocusIso] = useState(value || todayIso)
  const [rect, setRect] = useState(null)
  const trigger = useRef(null)
  const panel = useRef(null)
  useImperativeHandle(ref, () => trigger.current)

  const blocked = (date) => (min && date < min) || (max && date > max)
  const openPanel = () => {
    if (disabled) return
    const start = parse(value) || { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() }
    setCursor({ y: start.y, m: start.m }); setFocusIso(iso(start.y, start.m, start.d)); setView('days'); setOpen(true)
  }
  const close = (refocus = true) => { setOpen(false); if (refocus) trigger.current?.focus() }
  const choose = (date) => { if (blocked(date)) return; onChange?.({ target: { value: date } }); close() }
  const shiftMonth = (delta) => setCursor(({ y, m }) => { const d = new Date(y, m + delta, 1); return { y: d.getFullYear(), m: d.getMonth() } })

  useLayoutEffect(() => { if (open) setRect(trigger.current.getBoundingClientRect()) }, [open])
  useEffect(() => {
    if (!open) return undefined
    const away = (event) => { if (!trigger.current?.contains(event.target) && !panel.current?.contains(event.target)) close(false) }
    const move = (event) => { if (event.type === 'scroll' && panel.current?.contains(event.target)) return; close(false) }
    document.addEventListener('mousedown', away)
    window.addEventListener('resize', move)
    window.addEventListener('scroll', move, true)
    return () => { document.removeEventListener('mousedown', away); window.removeEventListener('resize', move); window.removeEventListener('scroll', move, true) }
  }, [open])
  useEffect(() => { if (open && view === 'days') panel.current?.querySelector('[data-focus="true"]')?.focus({ preventScroll: true }) }, [open, view, focusIso, cursor])

  const onTriggerKey = (event) => {
    if (event.key === 'Enter' && !open) {
      // Behave like a text input: Enter submits the surrounding form.
      event.preventDefault()
      trigger.current?.closest('form')?.requestSubmit()
    } else if ((event.key === 'ArrowDown' || event.key === ' ') && !open) { event.preventDefault(); openPanel() }
  }

  const onGridKey = (event) => {
    const p = parse(focusIso)
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]
    if (step) {
      event.preventDefault()
      const next = new Date(p.y, p.m, p.d + step)
      setFocusIso(iso(next.getFullYear(), next.getMonth(), next.getDate())); setCursor({ y: next.getFullYear(), m: next.getMonth() })
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault()
      const next = new Date(p.y, p.m + (event.key === 'PageUp' ? -1 : 1), p.d)
      setFocusIso(iso(next.getFullYear(), next.getMonth(), next.getDate())); setCursor({ y: next.getFullYear(), m: next.getMonth() })
    } else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(focusIso) }
    else if (event.key === 'Escape') { event.preventDefault(); close() }
  }

  const host = trigger.current?.closest('.cd-app') || document.body
  const width = 308
  const top = rect ? (rect.bottom + 8 + 372 > window.innerHeight && rect.top > 380 ? rect.top - 8 - 372 : rect.bottom + 8) : 0
  const left = rect ? Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) : 0
  const first = new Date(cursor.y, cursor.m, 1)
  const offset = (first.getDay() + 6) % 7
  const days = new Date(cursor.y, cursor.m + 1, 0).getDate()
  const cells = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, index) => { const d = index - offset + 1; return d < 1 || d > days ? null : d })
  const maxYear = Math.max(now.getFullYear() + 5, cursor.y)
  const years = Array.from({ length: maxYear - MIN_YEAR + 1 }, (_, index) => maxYear - index)

  return <>
    <button ref={trigger} id={id} type="button" className={`cd-dp-trigger ${className} ${open ? 'is-open' : ''} ${value ? '' : 'is-empty'}`} disabled={disabled} aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : openPanel())} onKeyDown={onTriggerKey} {...rest}>
      <span>{value ? label(value) : placeholder}</span>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /></svg>
    </button>
    {open && rect && createPortal(
      <div ref={panel} className="cd-cal cd-dp" role="dialog" aria-label="Choose date" style={{ top, left, width }}>
        <div className="cd-cal-head">
          <button type="button" className="cd-cal-nav" aria-label={view === 'days' ? 'Previous month' : 'Previous year'} onClick={() => (view === 'days' ? shiftMonth(-1) : setCursor((c) => ({ ...c, y: Math.max(MIN_YEAR, c.y - 1) })))}><Chevron dir="left" /></button>
          <button type="button" className="cd-cal-year" aria-label="Choose month and year" onClick={() => setView(view === 'days' ? 'months' : view === 'months' ? 'years' : 'days')}>
            {view === 'days' ? `${MONTH_LONG[cursor.m]} ${cursor.y}` : view === 'months' ? cursor.y : 'Select year'}<Chevron />
          </button>
          <button type="button" className="cd-cal-nav" aria-label={view === 'days' ? 'Next month' : 'Next year'} onClick={() => (view === 'days' ? shiftMonth(1) : setCursor((c) => ({ ...c, y: c.y + 1 })))}><Chevron dir="right" /></button>
        </div>
        {view === 'days' && <>
          <div className="cd-dp-week" aria-hidden="true">{WEEK.map((name) => <span key={name}>{name}</span>)}</div>
          <div className="cd-dp-days" role="grid" onKeyDown={onGridKey}>
            {cells.map((d, index) => {
              if (!d) return <span key={`b${index}`} />
              const date = iso(cursor.y, cursor.m, d)
              const off = blocked(date)
              return <button key={date} type="button" role="gridcell" tabIndex={date === focusIso ? 0 : -1} data-focus={date === focusIso} disabled={off} aria-selected={date === value} aria-label={`${d} ${MONTH_LONG[cursor.m]} ${cursor.y}`}
                className={`cd-dp-day ${date === value ? 'is-selected' : ''} ${date === todayIso ? 'is-today' : ''} ${index % 7 > 4 ? 'is-weekend' : ''}`} onClick={() => choose(date)}>{d}</button>
            })}
          </div>
        </>}
        {view === 'months' && <div className="cd-cal-grid">
          {MONTH_SHORT.map((name, index) => <button key={name} type="button" className={`cd-cal-cell ${selected && selected.y === cursor.y && selected.m === index ? 'is-selected' : ''} ${cursor.y === now.getFullYear() && index === now.getMonth() ? 'is-now' : ''}`} onClick={() => { setCursor((c) => ({ ...c, m: index })); setFocusIso(iso(cursor.y, index, 1)); setView('days') }}>{name}</button>)}
        </div>}
        {view === 'years' && <div className="cd-cal-grid is-years">
          {years.map((year) => <button key={year} type="button" className={`cd-cal-cell ${year === cursor.y ? 'is-selected' : ''} ${year === now.getFullYear() ? 'is-now' : ''}`} onClick={() => { setCursor((c) => ({ ...c, y: year })); setView('months') }}>{year}</button>)}
        </div>}
        <div className="cd-cal-foot">
          <button type="button" disabled={!value} onClick={() => { onChange?.({ target: { value: '' } }); close() }}>Clear</button>
          <button type="button" disabled={blocked(todayIso)} onClick={() => choose(todayIso)}>Today</button>
        </div>
      </div>, host)}
  </>
})

export default DatePicker
