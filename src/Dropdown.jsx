import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './dashboard/dropdown.css'

/** Themed select. options: [{ value, label }]. Menu renders inside .cd-app so theme tokens apply and no parent clips it. */
export default function Dropdown({ value, options, onChange, label, disabled, minWidth = 0 }) {
  const [open, setOpen] = useState(false)
  const [rect, setRect] = useState(null)
  const [cursor, setCursor] = useState(0)
  const button = useRef(null)
  const menu = useRef(null)
  const selected = options.findIndex((option) => option.value === value)
  const current = options[selected]

  const openMenu = () => { if (disabled) return; setCursor(Math.max(0, selected)); setOpen(true) }
  const close = (refocus = true) => { setOpen(false); if (refocus) button.current?.focus() }
  const pick = (option) => { onChange(option.value); close() }

  useLayoutEffect(() => { if (open) setRect(button.current.getBoundingClientRect()) }, [open])
  useEffect(() => {
    if (!open) return undefined
    const away = (event) => { if (!button.current?.contains(event.target) && !menu.current?.contains(event.target)) close(false) }
    const move = (event) => { if (event.type === 'scroll' && menu.current?.contains(event.target)) return; close(false) }
    document.addEventListener('mousedown', away)
    window.addEventListener('resize', move)
    window.addEventListener('scroll', move, true)
    return () => { document.removeEventListener('mousedown', away); window.removeEventListener('resize', move); window.removeEventListener('scroll', move, true) }
  }, [open])
  useEffect(() => { if (open) menu.current?.querySelector('[data-cursor="true"]')?.scrollIntoView({ block: 'nearest' }) }, [open, cursor])

  const onKey = (event) => {
    if (!open) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) { event.preventDefault(); openMenu() } return }
    if (event.key === 'Escape') { event.preventDefault(); close() }
    else if (event.key === 'ArrowDown') { event.preventDefault(); setCursor((i) => Math.min(options.length - 1, i + 1)) }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setCursor((i) => Math.max(0, i - 1)) }
    else if (event.key === 'Home') { event.preventDefault(); setCursor(0) }
    else if (event.key === 'End') { event.preventDefault(); setCursor(options.length - 1) }
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(options[cursor]) }
    else if (event.key === 'Tab') close(false)
  }

  const host = button.current?.closest('.cd-app') || document.body
  return <>
    <button ref={button} type="button" className={`cd-dd ${open ? 'is-open' : ''}`} style={{ minWidth }} disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => (open ? close() : openMenu())} onKeyDown={onKey}>
      <span>{current ? current.label : '—'}</span>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </button>
    {open && rect && createPortal(
      <ul ref={menu} className="cd-dd-menu" role="listbox" aria-label={label} style={{ ...(rect.bottom + 6 + 280 > window.innerHeight && rect.top > 290 ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }), left: Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 140) - 8)), minWidth: Math.max(rect.width, 140), maxWidth: window.innerWidth - 16 }}>
        {options.map((option, index) => <li key={option.value} role="option" aria-selected={option.value === value} data-cursor={index === cursor} className={`${option.value === value ? 'is-selected' : ''} ${index === cursor ? 'is-cursor' : ''}`} onMouseEnter={() => setCursor(index)} onMouseDown={(event) => { event.preventDefault(); pick(option) }}>
          <span>{option.label}</span>
          {option.value === value && <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>}
        </li>)}
      </ul>, host)}
  </>
}
