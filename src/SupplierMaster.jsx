import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon.jsx'
import Glyph from './dashboard/glyphs.jsx'
import SupplierWizard from './SupplierWizard.jsx'
import { useToast } from './toast.jsx'
import { QUESTIONS, QUESTION_BY_KEY, SECTIONS, STATUSES, daysUntil, displayAnswer, emptyDraft, formatAmount, formatDate, scheduleEntryOn, loadSupplierDraft, nextSupplierCode, storeSupplierDraft, toDraft } from './supplier.js'
import './dashboard/supplier.css'

const EXPIRY_WARNING_DAYS = 60

function Overlay({ children }) {
  return createPortal(children, document.getElementById('cd-overlay-root') || document.body)
}

/** Focus trap, Escape to close, focus restored on close. */
function useModal(ref, onClose) {
  useEffect(() => {
    const previous = document.activeElement
    const dialog = ref.current
    const focusable = () => [...dialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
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

function StatusBadge({ status }) {
  return <span className={`cd-sw-status is-${status}`}><i aria-hidden="true" />{STATUSES.find((option) => option.value === status)?.label || status}</span>
}

function ContractCell({ supplier }) {
  const days = daysUntil(supplier.contractEnd)
  let badge = null
  if (days !== null && days < 0) badge = <span className="cd-sm-expiry is-ended">Ended</span>
  else if (days !== null && days <= EXPIRY_WARNING_DAYS) badge = <span className="cd-sm-expiry">Ends in {days} day{days === 1 ? '' : 's'}</span>
  return <><span className="cd-sm-period"><span>{formatDate(supplier.contractStart)} –</span><span>{formatDate(supplier.contractEnd)}</span></span>{badge}</>
}

/** Premium in force today (rate schedules change by date). */
function PremiumCell({ supplier }) {
  const entry = scheduleEntryOn(supplier.premium)
  if (!entry) return <small>—</small>
  return <span className="cd-sm-two is-right">
    <span>{formatAmount(entry.value, 2)} <small>{supplier.premium.unit}</small></span>
    {entry.upcoming ? <small>from {formatDate(entry.from)}</small> : supplier.premium.rows.length > 1 ? <small>{supplier.premium.rows.length} dated rates</small> : null}
  </span>
}

function SupplierDetail({ supplier, permissions, onEdit, onDelete, onClose }) {
  const ref = useRef(null)
  useModal(ref, onClose)
  return <Overlay>
    <div className="cd-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="cd-card cd-dialog cd-sm-detail" role="dialog" aria-modal="true" aria-labelledby="sm-detail-title" ref={ref} tabIndex={-1}>
        <div className="cd-dialog-head">
          <span className="cd-tile"><Glyph name="badge" /></span>
          <div className="cd-section-titles">
            <p className="cd-eyebrow">{supplier.code}</p>
            <h2 id="sm-detail-title">{supplier.name}</h2>
            <p className="cd-subtitle">Last updated {new Date(supplier.updatedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} by {supplier.updatedBy}</p>
          </div>
          <button className="cd-icon-button" type="button" onClick={onClose} aria-label="Close supplier details"><Icon name="close" size={18} /></button>
        </div>
        <div className="cd-sm-detail-grid">
          {SECTIONS.map((section) => <section key={section.id} className="cd-sw-review-card">
            <h3><Icon name={section.icon} size={16} />{section.label}</h3>
            <dl>{QUESTIONS.filter((question) => question.section === section.id).map((question) => <div key={question.key}><dt>{question.label}</dt><dd>{question.key === 'status' ? <StatusBadge status={supplier.status} /> : displayAnswer(question, supplier, { full: true })}</dd></div>)}</dl>
          </section>)}
        </div>
        <div className="cd-dialog-actions">
          {permissions.delete && <button className="cd-button is-danger cd-sm-delete" type="button" onClick={onDelete}><Icon name="trash" size={16} />Delete</button>}
          <button className="cd-button" type="button" onClick={onClose}>Close</button>
          {permissions.edit && <button className="cd-button is-primary" type="button" onClick={onEdit}><Icon name="pencil" size={16} />Edit supplier</button>}
        </div>
      </section>
    </div>
  </Overlay>
}

function ConfirmDelete({ supplier, onConfirm, onClose }) {
  const ref = useRef(null)
  useModal(ref, onClose)
  return <Overlay>
    <div className="cd-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="cd-card cd-dialog cd-sm-confirm" role="alertdialog" aria-modal="true" aria-labelledby="sm-delete-title" aria-describedby="sm-delete-desc" ref={ref} tabIndex={-1}>
        <div className="cd-dialog-head">
          <span className="cd-tile is-danger"><Icon name="trash" size={22} /></span>
          <div className="cd-section-titles">
            <p className="cd-eyebrow">Delete supplier</p>
            <h2 id="sm-delete-title">Delete {supplier.name}?</h2>
            <p className="cd-subtitle" id="sm-delete-desc">{supplier.code} and all its contract terms will be removed. This can’t be undone. To keep the history, set the status to Inactive instead.</p>
          </div>
        </div>
        <div className="cd-dialog-actions">
          <button className="cd-button" type="button" onClick={onClose}>Cancel</button>
          <button className="cd-button is-danger" type="button" onClick={onConfirm}><Icon name="trash" size={16} />Delete supplier</button>
        </div>
      </section>
    </div>
  </Overlay>
}

/**
 * Supplier master list. permissions: { view, create, edit, delete } for Master Management.
 * onSave(values, id?) returns { error } or { record }; onDelete(id) / onRestore(record, index)
 * return '' or an error. Add, edit and delete are confirmed with toasts; delete offers Undo.
 */
export default function SupplierMaster({ suppliers, permissions, onSave, onDelete, onRestore }) {
  const toast = useToast()
  const [mode, setMode] = useState(null) // null | { kind: 'create', draft, step, resumed } | { kind: 'edit', supplier }
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [detailId, setDetailId] = useState(null)
  const [deleteId, setDeleteId] = useState(null)
  const [message, setMessage] = useState(null)
  const [draftInfo, setDraftInfo] = useState(() => loadSupplierDraft())
  const searchRef = useRef(null)

  const counts = useMemo(() => ({
    all: suppliers.length,
    active: suppliers.filter((supplier) => supplier.status === 'active').length,
    'on-hold': suppliers.filter((supplier) => supplier.status === 'on-hold').length,
    inactive: suppliers.filter((supplier) => supplier.status === 'inactive').length,
    expiring: suppliers.filter((supplier) => { const days = daysUntil(supplier.contractEnd); return days !== null && days >= 0 && days <= EXPIRY_WARNING_DAYS }).length,
  }), [suppliers])

  const visible = useMemo(() => {
    const text = query.trim().toLowerCase()
    return suppliers
      .filter((supplier) => statusFilter === 'all' || supplier.status === statusFilter)
      .filter((supplier) => !text || [supplier.code, supplier.name, supplier.contactPerson, supplier.email].some((value) => value?.toLowerCase().includes(text)))
      .sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }))
  }, [suppliers, query, statusFilter])

  const detail = suppliers.find((supplier) => supplier.id === detailId)
  const toDelete = suppliers.find((supplier) => supplier.id === deleteId)

  function startCreate(resume) {
    const saved = resume ? loadSupplierDraft() : null
    if (!resume) storeSupplierDraft(null)
    const draft = saved?.draft || { ...emptyDraft(), code: nextSupplierCode(suppliers) }
    setMode({ kind: 'create', draft, step: saved?.step || 0, resumed: Boolean(saved), key: Date.now() })
    setMessage(null)
  }

  function exitWizard() {
    setMode(null)
    setDraftInfo(loadSupplierDraft())
  }

  function save(values, id) {
    const result = onSave(values, id)
    if (result.record) toast.show({ tone: 'success', title: id ? 'Supplier updated' : 'Supplier added', message: `${result.record.name} (${result.record.code}) ${id ? 'has been updated' : 'was added to the supplier master'}.` })
    return result
  }

  function confirmDelete() {
    const supplier = toDelete
    const index = suppliers.findIndex((item) => item.id === supplier.id)
    const error = onDelete(supplier.id)
    setDeleteId(null)
    setDetailId(null)
    if (error) { setMessage({ tone: 'bad', text: error }); return }
    setMessage(null)
    toast.show({
      tone: 'danger',
      title: 'Supplier deleted',
      message: `${supplier.name} (${supplier.code}) was removed.`,
      action: permissions.delete ? {
        label: 'Undo',
        onClick: () => {
          const restoreError = onRestore(supplier, index)
          toast.show(restoreError ? { tone: 'warn', title: 'Could not restore supplier', message: restoreError } : { tone: 'success', title: 'Supplier restored', message: `${supplier.name} (${supplier.code}) is back in the list.` })
        },
      } : undefined,
    })
  }

  if (mode) {
    return <SupplierWizard
      key={mode.key || mode.supplier?.id}
      mode={mode.kind}
      initialDraft={mode.kind === 'edit' ? toDraft(mode.supplier) : mode.draft}
      initialStep={mode.step}
      resumed={mode.resumed}
      supplier={mode.supplier}
      suppliers={suppliers}
      onSave={(values) => save(values, mode.supplier?.id)}
      onExit={exitWizard}
      onAddAnother={() => startCreate(false)} />
  }

  const draftName = draftInfo?.draft?.name?.trim()
  return <div className="cd-sm">
    <section className="cd-card cd-section cd-sm-head" aria-labelledby="sm-title">
      <div className="cd-section-head">
        <span className="cd-tile"><Glyph name="badge" /></span>
        <div className="cd-section-titles">
          <p className="cd-eyebrow">Master management</p>
          <h1 id="sm-title">Supplier master</h1>
          <p className="cd-subtitle">Suppliers, their contracts and commercial terms.</p>
        </div>
        <div className="cd-section-actions">
          {permissions.create && <button className="cd-button is-primary" type="button" onClick={() => startCreate(false)}><Icon name="userPlus" size={17} />Add supplier</button>}
        </div>
      </div>
      <div className="cd-sm-stats">
        <div><span>Total suppliers</span><b>{counts.all}</b></div>
        <div className="is-good"><span>Active</span><b>{counts.active}</b></div>
        <div className="is-warn"><span>On hold</span><b>{counts['on-hold']}</b></div>
        <div className={counts.expiring ? 'is-bad' : ''}><span>Contracts ending ≤ {EXPIRY_WARNING_DAYS} days</span><b>{counts.expiring}</b></div>
      </div>
    </section>

    {draftInfo && permissions.create && <p className="cd-um-message is-warn cd-sm-draft" role="status">
      <Icon name="clock" size={16} />
      <span>You have an unfinished supplier{draftName ? <> — <b>{draftName}</b></> : ''}{draftInfo.savedAt ? `, saved ${new Date(draftInfo.savedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}.</span>
      <button type="button" className="cd-link-button" onClick={() => startCreate(true)}>Resume</button>
      <button type="button" className="cd-link-button" onClick={() => { storeSupplierDraft(null); setDraftInfo(null) }}>Discard</button>
    </p>}

    {message && <p className={`cd-um-message is-${message.tone}`} role={message.tone === 'bad' ? 'alert' : 'status'}>
      <Icon name={message.tone === 'good' ? 'checkCircle' : 'warning'} size={16} /><span>{message.text}</span>
      <button type="button" aria-label="Dismiss message" onClick={() => setMessage(null)}><Icon name="close" size={14} /></button>
    </p>}

    <section className="cd-card cd-section cd-sm-list" aria-labelledby="sm-list-title">
      <h2 id="sm-list-title" className="sr-only">Suppliers</h2>
      <div className="cd-sm-filters">
        <label className="cd-sm-search">
          <Icon name="search" size={17} />
          <span className="sr-only">Search suppliers</span>
          <input ref={searchRef} type="search" placeholder="Search code, name, contact or email" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <div className="cd-sm-tabs" role="radiogroup" aria-label="Filter by status">
          {[{ value: 'all', label: 'All' }, ...STATUSES].map((option) => <label key={option.value} className={statusFilter === option.value ? 'is-selected' : ''}>
            <input type="radio" name="sm-status" checked={statusFilter === option.value} onChange={() => setStatusFilter(option.value)} />
            {option.label}<b>{counts[option.value]}</b>
          </label>)}
        </div>
      </div>

      {visible.length ? <div className="cd-sm-table-wrap">
        <table className="cd-table cd-sm-table">
          <thead><tr>
            <th scope="col">Code</th><th scope="col">Supplier</th><th scope="col">Contact</th><th scope="col">Contract period</th>
            <th scope="col" className="is-num">Annual qty</th><th scope="col" className="is-num">Premium</th><th scope="col">Status</th>
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr></thead>
          <tbody>
            {visible.map((supplier) => <tr key={supplier.id}>
              <td className="cd-sm-code">{supplier.code}</td>
              <td className="is-wrap"><button type="button" className="cd-sm-name" onClick={() => setDetailId(supplier.id)}><strong>{supplier.name}</strong><small>{displayAnswer(QUESTION_BY_KEY.type, supplier)}</small></button></td>
              <td><span className="cd-sm-two"><span>{supplier.contactPerson}</span><small>{displayAnswer(QUESTION_BY_KEY.contactNumber, supplier)}</small></span></td>
              <td className="is-wrap"><span className="cd-sm-two"><ContractCell supplier={supplier} /></span></td>
              <td className="is-num">{supplier.annualQty.toLocaleString('en-IN', { maximumFractionDigits: 3 })} MT</td>
              <td className="is-num"><PremiumCell supplier={supplier} /></td>
              <td><StatusBadge status={supplier.status} /></td>
              <td className="cd-sm-actions">
                <button type="button" className="cd-icon-button" onClick={() => setDetailId(supplier.id)} aria-label={`View ${supplier.name}`} title="View"><Icon name="eye" size={16} /></button>
                {permissions.edit && <button type="button" className="cd-icon-button" onClick={() => setMode({ kind: 'edit', supplier })} aria-label={`Edit ${supplier.name}`} title="Edit"><Icon name="pencil" size={16} /></button>}
                {permissions.delete && <button type="button" className="cd-icon-button is-danger" onClick={() => setDeleteId(supplier.id)} aria-label={`Delete ${supplier.name}`} title="Delete"><Icon name="trash" size={16} /></button>}
              </td>
            </tr>)}
          </tbody>
        </table>
      </div> : <div className="cd-sm-empty">
        <span className="cd-tile"><Icon name="search" size={22} /></span>
        <h3>{suppliers.length ? 'No suppliers match' : 'No suppliers yet'}</h3>
        <p>{suppliers.length ? 'Try a different search or status.' : permissions.create ? 'Add your first supplier to get started.' : 'Suppliers added by an administrator will appear here.'}</p>
        {suppliers.length ? <button type="button" className="cd-button" onClick={() => { setQuery(''); setStatusFilter('all'); searchRef.current?.focus() }}>Clear filters</button>
          : permissions.create && <button type="button" className="cd-button is-primary" onClick={() => startCreate(false)}><Icon name="userPlus" size={17} />Add supplier</button>}
      </div>}
      <p className="cd-sm-foot">Showing <b>{visible.length}</b> of <b>{suppliers.length}</b> suppliers{!permissions.create && !permissions.edit ? ' · View only for your role' : ''}</p>
    </section>

    {detail && <SupplierDetail supplier={detail} permissions={permissions} onClose={() => setDetailId(null)} onEdit={() => { setDetailId(null); setMode({ kind: 'edit', supplier: detail }) }} onDelete={() => { setDetailId(null); setDeleteId(detail.id) }} />}
    {toDelete && <ConfirmDelete supplier={toDelete} onClose={() => setDeleteId(null)} onConfirm={confirmDelete} />}
  </div>
}
