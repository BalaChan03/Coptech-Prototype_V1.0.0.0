import { useEffect, useId, useRef, useState } from 'react'
import Icon from '../Icon.jsx'

/** Closes a popover on outside click or Escape, returning focus to the trigger. */
export function useDismiss(open, setOpen) {
  const anchorRef = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    function onPointerDown(event) {
      if (anchorRef.current && !anchorRef.current.contains(event.target)) setOpen(false)
    }
    function onKeyDown(event) {
      if (event.key !== 'Escape') return
      setOpen(false)
      anchorRef.current?.querySelector('[aria-haspopup]')?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, setOpen])
  return anchorRef
}

/** Native select styled as a filter chip: accessible and mobile friendly by default. */
export function FilterSelect({ label, value, options, onChange, icon, chevron = true, className = '' }) {
  return <label className={`cd-chip ${icon ? 'has-icon' : ''} ${chevron ? 'has-chevron' : ''} ${className}`}>
    <span className="sr-only">{label}</span>
    {icon && <Icon className="cd-chip-icon" name={icon} size={17} />}
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    {chevron && <Icon className="cd-chip-chevron" name="chevronDown" size={16} />}
  </label>
}

export function Segmented({ label, value, options, onChange, className = '' }) {
  return <div className={`cd-segmented ${className}`} role="radiogroup" aria-label={label}>
    {options.map((option) => <button key={option.value} type="button" role="radio" aria-checked={value === option.value} className={value === option.value ? 'is-selected' : ''} onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>
}

export function ProgressBar({ value, label, className = '' }) {
  const bounded = Math.min(100, Math.max(0, value))
  return <div className={`cd-progress ${className}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(bounded * 10) / 10}>
    <span style={{ width: `${bounded}%` }} />
  </div>
}

const MENU_ITEM_SELECTOR = '[role="menuitem"], [role="menuitemcheckbox"]'

/**
 * Accessible popover menu. `renderTrigger(props)` must spread props onto a <button>.
 * Items: { label, icon, onSelect, current?, checked?, hint? } or { separator: true }.
 */
export function PopoverMenu({ label, items, renderTrigger, header, className = '' }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useDismiss(open, setOpen)
  const menuId = useId()
  const menuRef = useRef(null)

  useEffect(() => {
    if (open) menuRef.current?.querySelector(MENU_ITEM_SELECTOR)?.focus()
  }, [open])

  function onMenuKeyDown(event) {
    const entries = Array.from(menuRef.current?.querySelectorAll(MENU_ITEM_SELECTOR) || [])
    const index = entries.indexOf(document.activeElement)
    if (event.key === 'ArrowDown') { event.preventDefault(); entries[(index + 1) % entries.length]?.focus() }
    if (event.key === 'ArrowUp') { event.preventDefault(); entries[(index - 1 + entries.length) % entries.length]?.focus() }
    if (event.key === 'Home') { event.preventDefault(); entries[0]?.focus() }
    if (event.key === 'End') { event.preventDefault(); entries[entries.length - 1]?.focus() }
    if (event.key === 'Tab') setOpen(false)
  }

  return <div className="cd-menu-anchor" ref={anchorRef}>
    {renderTrigger({ 'aria-haspopup': 'menu', 'aria-expanded': open, 'aria-controls': open ? menuId : undefined, onClick: () => setOpen((value) => !value) })}
    {open && <div className={`cd-popover cd-menu ${className}`} id={menuId} role="menu" aria-label={label} ref={menuRef} onKeyDown={onMenuKeyDown}>
      {header}
      {items.map((item, index) => item.separator
        ? <div key={`separator-${index}`} className="cd-menu-separator" role="separator" />
        : <button key={item.label} type="button" role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={item.checked} aria-current={item.current ? 'page' : undefined} className={item.current ? 'is-current' : ''} onClick={() => { setOpen(false); item.onSelect() }}>
          <Icon name={item.icon} size={17} /><span>{item.label}</span>{item.hint && <small>{item.hint}</small>}
        </button>)}
    </div>}
  </div>
}

export function CardMenu({ title, items }) {
  return <PopoverMenu label={`${title} options`} items={items} className="cd-card-menu" renderTrigger={(props) => <button className="cd-kebab" type="button" aria-label={`${title} options`} {...props}>
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.9" fill="currentColor" /><circle cx="12" cy="12" r="1.9" fill="currentColor" /><circle cx="12" cy="19" r="1.9" fill="currentColor" /></svg>
  </button>} />
}
