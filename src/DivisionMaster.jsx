import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon.jsx'
import { useToast } from './toast.jsx'
import './dashboard/division.css'

const STORAGE_KEY = 'coptech.divisionMaster.v1'
const DEFAULT_DIVISIONS = ['Wire', 'Cable', 'Profile Rod', 'Solar PV Products', 'LWI']
const DEFAULT_SIZES = ['1.6MM', '2.5MM', '8.0MM', '11.0MM']

const KINDS = {
  division: {
    label: 'Division', plural: 'Divisions', icon: 'cube', max: 40, placeholder: 'e.g. Wire',
    help: 'Product divisions used across suppliers, bookings and reports.',
    normalise: (value) => value.replace(/\s+/g, ' ').trim(),
    validate: (value) => (value ? '' : 'Enter a division name.'),
  },
  size: {
    label: 'Size', plural: 'Sizes', icon: 'grid', max: 12, placeholder: 'e.g. 1.6MM',
    help: 'Wire / rod sizes in millimetres, written like 1.6MM, with the discount for each size.',
    normalise: (value) => value.replace(/\s+/g, '').toUpperCase(),
    validate: (value) => (!value ? 'Enter a size.' : /^\d+(\.\d+)?MM$/.test(value) ? '' : 'Use a number followed by MM, e.g. 1.6MM.'),
  },
}

const makeId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
const sizeValue = (name) => parseFloat(name) || 0

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (saved && Array.isArray(saved.divisions) && Array.isArray(saved.sizes)) return saved
  } catch { /* fall through to defaults */ }
  return {
    divisions: DEFAULT_DIVISIONS.map((name) => ({ id: makeId(), name })),
    sizes: DEFAULT_SIZES.map((name) => ({ id: makeId(), name })),
  }
}

function Overlay({ children }) {
  return createPortal(children, document.getElementById('cd-overlay-root') || document.body)
}

/** Focus trap, Escape to close, focus restored on close. */
function useModal(ref, onClose) {
  useEffect(() => {
    const previous = document.activeElement
    const dialog = ref.current
    const focusable = () => [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    ;(focusable()[0] || dialog).focus()
    const onKeyDown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return }
      if (event.key !== 'Tab') return
      const items = focusable()
      if (!items.length) return
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1).focus() }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0].focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}

const formatDiscount = (value) => `$${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} per MT`

function EditDialog({ kind, item, existing, onSave, onClose }) {
  const ref = useRef(null)
  const config = KINDS[kind]
  const [value, setValue] = useState(item?.name || '')
  const [discount, setDiscount] = useState(item?.discount ? String(item.discount) : '')
  const [error, setError] = useState('')
  const [discountError, setDiscountError] = useState('')
  useModal(ref, onClose)

  function submit(event) {
    event.preventDefault()
    const name = config.normalise(value)
    const problem = config.validate(name)
      || (existing.some((other) => other.id !== item?.id && other.name.toLowerCase() === name.toLowerCase()) ? `${config.label} “${name}” already exists.` : '')
    if (problem) { setError(problem); return }
    if (kind === 'size') {
      const amount = discount.trim() === '' ? 0 : Number(discount)
      if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000) { setDiscountError('Enter a discount of 0 or more, e.g. 25.'); return }
      onSave(name, amount)
      return
    }
    onSave(name)
  }

  return <Overlay>
    <div className="cd-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="cd-card cd-dialog cd-dv-dialog" role="dialog" aria-modal="true" aria-labelledby="dv-dialog-title" ref={ref} tabIndex={-1}>
        <form onSubmit={submit} noValidate>
          <div className="cd-dialog-head">
            <span className="cd-tile"><Icon name={item ? 'pencil' : 'plus'} size={22} /></span>
            <div className="cd-section-titles">
              <p className="cd-eyebrow">{config.label} master</p>
              <h2 id="dv-dialog-title">{item ? `Edit ${config.label.toLowerCase()}` : `Add ${config.label.toLowerCase()}`}</h2>
              <p className="cd-subtitle">{config.help}</p>
            </div>
            <button className="cd-icon-button" type="button" onClick={onClose} aria-label="Close"><Icon name="close" size={18} /></button>
          </div>
          <div className="cd-dv-field">
            <label htmlFor="dv-name">{config.label} name</label>
            <input id="dv-name" type="text" autoComplete="off" spellCheck="false" maxLength={config.max} placeholder={config.placeholder} value={value}
              aria-invalid={Boolean(error)} aria-describedby={error ? 'dv-error' : undefined}
              onChange={(event) => { setValue(event.target.value); setError('') }} />
            {error && <p className="cd-dv-error" id="dv-error" role="alert"><Icon name="warning" size={14} />{error}</p>}
          </div>
          {kind === 'size' && <div className="cd-dv-field">
            <label htmlFor="dv-discount">Discount <small>per MT, optional</small></label>
            <div className="cd-dv-money" data-invalid={Boolean(discountError)}>
              <span aria-hidden="true">$</span>
              <input id="dv-discount" type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" value={discount}
                aria-invalid={Boolean(discountError)} aria-describedby={discountError ? 'dv-discount-error' : undefined}
                onChange={(event) => { setDiscount(event.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1')); setDiscountError('') }} />
              <em>per MT</em>
            </div>
            {discountError && <p className="cd-dv-error" id="dv-discount-error" role="alert"><Icon name="warning" size={14} />{discountError}</p>}
          </div>}
          <div className="cd-dialog-actions">
            <button className="cd-button" type="button" onClick={onClose}>Cancel</button>
            <button className="cd-button is-primary" type="submit">{item ? 'Save changes' : `Add ${config.label.toLowerCase()}`}</button>
          </div>
        </form>
      </section>
    </div>
  </Overlay>
}

function ConfirmDelete({ kind, item, onConfirm, onClose }) {
  const ref = useRef(null)
  const config = KINDS[kind]
  useModal(ref, onClose)
  return <Overlay>
    <div className="cd-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="cd-card cd-dialog cd-dv-dialog" role="alertdialog" aria-modal="true" aria-labelledby="dv-del-title" aria-describedby="dv-del-desc" ref={ref} tabIndex={-1}>
        <div className="cd-dialog-head">
          <span className="cd-tile is-danger"><Icon name="trash" size={22} /></span>
          <div className="cd-section-titles">
            <p className="cd-eyebrow">Delete {config.label.toLowerCase()}</p>
            <h2 id="dv-del-title">Delete {item.name}?</h2>
            <p className="cd-subtitle" id="dv-del-desc">This {config.label.toLowerCase()} will be removed from the master list.</p>
          </div>
        </div>
        <div className="cd-dialog-actions">
          <button className="cd-button" type="button" onClick={onClose}>Cancel</button>
          <button className="cd-button is-danger" type="button" onClick={onConfirm}><Icon name="trash" size={16} />Delete {config.label.toLowerCase()}</button>
        </div>
      </section>
    </div>
  </Overlay>
}

function MasterList({ kind, items, permissions, onAdd, onEdit, onDelete }) {
  const config = KINDS[kind]
  return <section className="cd-card cd-section cd-dv-list" aria-labelledby={`dv-${kind}-title`}>
    <div className="cd-section-head">
      <span className="cd-tile"><Icon name={config.icon} size={22} /></span>
      <div className="cd-section-titles">
        <p className="cd-eyebrow">{items.length} {items.length === 1 ? config.label.toLowerCase() : config.plural.toLowerCase()}</p>
        <h2 id={`dv-${kind}-title`}>{config.plural}</h2>
        <p className="cd-subtitle">{config.help}</p>
      </div>
      <div className="cd-section-actions">
        {permissions.create && <button className="cd-button is-primary" type="button" onClick={onAdd}><Icon name="plus" size={17} />Add {config.label.toLowerCase()}</button>}
      </div>
    </div>
    {items.length ? <ul className="cd-dv-items">
      {items.map((item, index) => <li key={item.id}>
        <span className="cd-dv-index" aria-hidden="true">{index + 1}</span>
        <strong>{item.name}</strong>
        {kind === 'size' && <span className="cd-dv-discount"><small>Discount</small><b>{formatDiscount(item.discount)}</b></span>}
        <span className="cd-dv-actions">
          {permissions.edit && <button type="button" className="cd-icon-button" onClick={() => onEdit(item)} aria-label={`Edit ${item.name}`} title="Edit"><Icon name="pencil" size={16} /></button>}
          {permissions.delete && <button type="button" className="cd-icon-button is-danger" onClick={() => onDelete(item)} aria-label={`Delete ${item.name}`} title="Delete"><Icon name="trash" size={16} /></button>}
        </span>
      </li>)}
    </ul> : <div className="cd-dv-empty">
      <p>No {config.plural.toLowerCase()} yet.{permissions.create ? ` Add your first ${config.label.toLowerCase()}.` : ''}</p>
    </div>}
    {!permissions.create && !permissions.edit && !permissions.delete && <p className="cd-dv-foot">View only for your role</p>}
  </section>
}

/** Division and size master. permissions: { view, create, edit, delete } for Master Management. */
export default function DivisionMaster({ permissions }) {
  const toast = useToast()
  const [data, setData] = useState(load)
  const [dialog, setDialog] = useState(null) // { type: 'edit' | 'delete', kind, item? }

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)) } catch { /* storage unavailable */ }
  }, [data])

  const listKey = (kind) => (kind === 'division' ? 'divisions' : 'sizes')
  const sorted = (kind) => (kind === 'size' ? [...data.sizes].sort((a, b) => sizeValue(a.name) - sizeValue(b.name)) : data.divisions)

  function save(kind, item, name, discount) {
    const key = listKey(kind)
    const extra = kind === 'size' ? { discount } : {}
    setData((current) => ({ ...current, [key]: item ? current[key].map((entry) => (entry.id === item.id ? { ...entry, name, ...extra } : entry)) : [...current[key], { id: makeId(), name, ...extra }] }))
    setDialog(null)
    toast.show({ tone: 'success', title: `${KINDS[kind].label} ${item ? 'updated' : 'added'}`, message: item ? `${item.name} is now ${name}.` : `${name} was added to the ${kind} master.` })
  }

  function remove(kind, item) {
    const key = listKey(kind)
    setData((current) => ({ ...current, [key]: current[key].filter((entry) => entry.id !== item.id) }))
    setDialog(null)
    toast.show({ tone: 'danger', title: `${KINDS[kind].label} deleted`, message: `${item.name} was removed.` })
  }

  return <div className="cd-dv">
    <h1 className="sr-only">Division master</h1>
    <div className="cd-dv-grid">
      {['division', 'size'].map((kind) => <MasterList key={kind} kind={kind} items={sorted(kind)} permissions={permissions}
        onAdd={() => setDialog({ type: 'edit', kind })}
        onEdit={(item) => setDialog({ type: 'edit', kind, item })}
        onDelete={(item) => setDialog({ type: 'delete', kind, item })} />)}
    </div>
    {dialog?.type === 'edit' && <EditDialog kind={dialog.kind} item={dialog.item} existing={data[listKey(dialog.kind)]} onSave={(name, discount) => save(dialog.kind, dialog.item, name, discount)} onClose={() => setDialog(null)} />}
    {dialog?.type === 'delete' && <ConfirmDelete kind={dialog.kind} item={dialog.item} onConfirm={() => remove(dialog.kind, dialog.item)} onClose={() => setDialog(null)} />}
  </div>
}
