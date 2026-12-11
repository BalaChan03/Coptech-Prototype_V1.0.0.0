import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './dashboard/dropdown.css'

const MIN_YEAR = 2000
const SHORT = Array.from({ length: 12 }, (_, index) => new Date(2000, index, 1).toLocaleDateString('en-IN', { month: 'short' }))
const LONG = Array.from({ length: 12 }, (_, index) => new Date(2000, index, 1).toLocaleDateString('en-IN', { month: 'long' }))
const keyOf = (year, index) => `${year}-${String(index + 1).padStart(2, '0')}`
const Chevron = ({ dir }) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={dir === 'left' ? 'm15 6-6 6 6 6' : dir === 'right' ? 'm9 6 6 6-6 6' : 'm6 9 6 6 6-6'} /></svg>

/** Month calendar: one trigger, a popover with year paging, a year grid (2000 to now) and a 12-month grid.
 *  months: months that already have data (shown with a dot, and used to extend the year range). */
export default function MonthFilter({ months = [], month, onChange }) {
  const today = new Date()
  const nowKey = keyOf(today.getFullYear(), today.getMonth())
  const maxYear = Math.max(today.getFullYear(), ...months.map((value) => Number(value.slice(0, 4))))
  const selectedYear = month ? Number(month.slice(0, 4)) : today.getFullYear()
  const selectedIndex = month ? Number(month.slice(5, 7)) - 1 : today.getMonth()

  const [open, setOpen] = useState(false)
  const [view, setView] = useState('months')
  const [year, setYear] = useState(selectedYear)
  const [rect, setRect] = useState(null)
  const trigger = useRef(null)
  const panel = useRef(null)

  const openPanel = () => { setYear(selectedYear); setView('months'); setOpen(true) }
  const close = (refocus = true) => { setOpen(false); if (refocus) trigger.current?.focus() }
  const pick = (value) => { onChange(value); close() }

  useLayoutEffect(() => { if (open) setRect(trigger.current.getBoundingClientRect()) }, [open])
  useEffect(() => {
    if (!open) return undefined
    const away = (event) => { if (!trigger.current?.contains(event.target) && !panel.current?.contains(event.target)) close(false) }
    const onKey = (event) => { if (event.key === 'Escape') close() }
    const move = (event) => { if (event.type === 'scroll' && panel.current?.contains(event.target)) return; close(false) }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', move)
    window.addEventListener('scroll', move, true)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', onKey); window.removeEventListener('resize', move); window.removeEventListener('scroll', move, true) }
  }, [open])
  useEffect(() => { if (open && view === 'years') panel.current?.querySelector('.is-selected')?.scrollIntoView({ block: 'center' }) }, [open, view])

  const host = trigger.current?.closest('.cd-app') || document.body
  const years = Array.from({ length: maxYear - MIN_YEAR + 1 }, (_, index) => maxYear - index)
  const hasData = new Set(months)
  const width = 300
  const left = rect ? Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) : 0

  return <>
    <button ref={trigger} type="button" className={`cd-cal-trigger ${open ? 'is-open' : ''}`} aria-haspopup="dialog" aria-expanded={open} aria-label={`Month: ${LONG[selectedIndex]} ${selectedYear}. Change`} onClick={() => (open ? close() : openPanel())}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /></svg>
      <span>{LONG[selectedIndex]} {selectedYear}</span>
      <Chevron />
    </button>
    {open && rect && createPortal(
      <div ref={panel} className="cd-cal" role="dialog" aria-label="Choose month" style={{ top: rect.bottom + 8, left, width }}>
        <div className="cd-cal-head">
          {view === 'months'
            ? <>
              <button type="button" className="cd-cal-nav" aria-label="Previous year" disabled={year <= MIN_YEAR} onClick={() => setYear(year - 1)}><Chevron dir="left" /></button>
              <button type="button" className="cd-cal-year" aria-label="Choose year" onClick={() => setView('years')}>{year}<Chevron /></button>
              <button type="button" className="cd-cal-nav" aria-label="Next year" disabled={year >= maxYear} onClick={() => setYear(year + 1)}><Chevron dir="right" /></button>
            </>
            : <>
              <span className="cd-cal-title">Select year</span>
              <button type="button" className="cd-cal-year" onClick={() => setView('months')}>Back</button>
            </>}
        </div>
        {view === 'months'
          ? <div className="cd-cal-grid">
            {SHORT.map((name, index) => {
              const value = keyOf(year, index)
              return <button key={value} type="button" className={`cd-cal-cell ${value === month ? 'is-selected' : ''} ${value === nowKey ? 'is-now' : ''}`} aria-pressed={value === month} aria-label={`${LONG[index]} ${year}`} onClick={() => pick(value)}>
                {name}{hasData.has(value) && <i aria-hidden="true" />}
              </button>
            })}
          </div>
          : <div className="cd-cal-grid is-years">
            {years.map((value) => <button key={value} type="button" className={`cd-cal-cell ${value === year ? 'is-selected' : ''} ${value === today.getFullYear() ? 'is-now' : ''}`} onClick={() => { setYear(value); setView('months') }}>{value}</button>)}
          </div>}
        <div className="cd-cal-foot">
          <span><i aria-hidden="true" />Has requirement</span>
          <button type="button" onClick={() => pick(nowKey)}>This month</button>
        </div>
      </div>, host)}
  </>
}
