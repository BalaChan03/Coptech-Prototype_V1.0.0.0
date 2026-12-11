import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { Overlay, useModal } from './modal.jsx'
import { useToast } from './toast.jsx'
import { STATUS, splitFinal, strategyShares, bookedTotals, calcRow, decimalOnly, fmt, formatStamp, loadMasterLists, makeId, monthLabel, num, round, setProcurement, unitKey, unitLabel, useProcurement } from './procurement.js'
import { JourneyHero } from './Journey.jsx'
import MonthFilter from './MonthFilter.jsx'
import RequirementFlow from './RequirementFlow.jsx'
import { notify } from './notifications.js'
import './dashboard/procurement.css'

function StatusBadge({ status }) {
  const meta = STATUS[status]
  return <span className={`cd-pr-badge is-${meta.tone}`}><i aria-hidden="true" />{meta.label}</span>
}

function Cell({ value, onChange, editable, label }) {
  if (!editable) return <td className="is-num">{value === '' ? '' : fmt(value)}</td>
  return <td className="is-num is-input"><input type="text" inputMode="decimal" autoComplete="off" placeholder="0" value={value} onChange={(event) => onChange(decimalOnly(event.target.value))} aria-label={label} /></td>
}

/** Calculated column that can also be typed over. Blank = auto (the calculated value shows as the placeholder). */
function AutoCell({ value, auto, onChange, editable, label, tone = '', blankZero = false }) {
  if (!editable) return <td className={`is-num is-calc ${tone}`}>{blankZero && !auto ? '' : fmt(auto)}</td>
  const manual = value !== '' && value != null
  return <td className={`is-num is-input is-auto ${tone}`}>
    <input type="text" inputMode="decimal" autoComplete="off" className={manual ? 'is-manual' : ''} value={value ?? ''} placeholder={fmt(auto)} onChange={(event) => onChange(decimalOnly(event.target.value, true))} aria-label={`${label} (auto ${fmt(auto)})`} title={manual ? 'Entered manually. Clear to calculate again.' : 'Calculated. Type to override.'} />
  </td>
}

function ConfirmDialog({ tone, title, message, action, onConfirm, onClose }) {
  const ref = useRef(null)
  useModal(ref, onClose)
  return <Overlay>
    <div className="cd-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="cd-card cd-dialog cd-dv-dialog" role="alertdialog" aria-modal="true" aria-labelledby="rq-confirm-title" ref={ref} tabIndex={-1}>
        <div className="cd-dialog-head">
          <span className={`cd-tile ${tone === 'danger' ? 'is-danger' : ''}`}><Icon name={tone === 'danger' ? 'trash' : 'pencil'} size={22} /></span>
          <div className="cd-section-titles">
            <p className="cd-eyebrow">Requirement gathering</p>
            <h2 id="rq-confirm-title">{title}</h2>
            <p className="cd-subtitle">{message}</p>
          </div>
        </div>
        <div className="cd-dialog-actions">
          <button className="cd-button" type="button" onClick={onClose}>Cancel</button>
          <button className={`cd-button ${tone === 'danger' ? 'is-danger' : 'is-primary'}`} type="button" onClick={onConfirm}>{action}</button>
        </div>
      </section>
    </div>
  </Overlay>
}

function RejectDialog({ onReject, onClose }) {
  const ref = useRef(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  useModal(ref, onClose)
  function submit(event) {
    event.preventDefault()
    if (!note.trim()) { setError('Tell the requester what to change.'); return }
    onReject(note.trim())
  }
  return <Overlay>
    <div className="cd-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="cd-card cd-dialog cd-dv-dialog" role="dialog" aria-modal="true" aria-labelledby="rq-reject-title" ref={ref} tabIndex={-1}>
        <form onSubmit={submit} noValidate>
          <div className="cd-dialog-head">
            <span className="cd-tile is-danger"><Icon name="warning" size={22} /></span>
            <div className="cd-section-titles">
              <p className="cd-eyebrow">Requirement gathering</p>
              <h2 id="rq-reject-title">Send back for changes</h2>
              <p className="cd-subtitle">The requirement returns to draft with your note.</p>
            </div>
          </div>
          <div className="cd-dv-field">
            <label htmlFor="rq-note">Reason</label>
            <textarea id="rq-note" className="cd-pr-textarea" rows={4} maxLength={300} value={note} onChange={(event) => { setNote(event.target.value); setError('') }} aria-invalid={Boolean(error)} />
            {error && <p className="cd-dv-error" role="alert"><Icon name="warning" size={14} />{error}</p>}
          </div>
          <div className="cd-dialog-actions">
            <button className="cd-button" type="button" onClick={onClose}>Cancel</button>
            <button className="cd-button is-danger" type="submit">Send back</button>
          </div>
        </form>
      </section>
    </div>
  </Overlay>
}

function Sheet({ req, bookings, user, permissions, onStartFlow }) {
  const toast = useToast()
  const [rows, setRows] = useState(req.rows)
  const [addDivision, setAddDivision] = useState('')
  const [addSize, setAddSize] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const masters = loadMasterLists()
  const focusRow = useRef('')
  const sheetRef = useRef(null)

  const dirty = JSON.stringify(rows) !== JSON.stringify(req.rows)
  const canEdit = (req.status === 'draft' || req.status === 'rejected') && permissions.edit
  const [gridMode, setGridMode] = useState(false)
  const editable = canEdit && gridMode // direct editing in the grid; the guided questions are the main way to fill a requirement
  const canApprove = req.status === 'pending' && user.role === 'approver'
  const totals = useMemo(() => bookedTotals(bookings, req.month), [bookings, req.month])
  const shares = useMemo(() => strategyShares(), [])
  const calc = rows.map((row) => calcRow(row, totals, shares))
  const canEditLater = (req.status === 'pending' || req.status === 'approved') && permissions.edit
  const canDelete = (req.status === 'draft' || req.status === 'rejected') && permissions.delete
  const [confirm, setConfirm] = useState(null) // 'reopen' | 'delete'
  const sum = (pick) => round(calc.reduce((total, item, index) => total + pick(item, rows[index]), 0))
  const grand = {
    required: sum((_, row) => num(row.required)), lifted: sum((_, row) => num(row.lifted)), rev1: sum((_, row) => num(row.rev1)), rev2: sum((_, row) => num(row.rev2)),
    consolidated: sum((item) => item.consolidated), pndl: sum((item) => item.pndl), toBook: sum((item) => item.toBook), dnpl: sum((item) => item.dnpl), final: sum((item) => item.final),
    masp: sum((item) => item.masp), fort1: sum((item) => item.fort1), fort2: sum((item) => item.fort2), spot: sum((item) => item.spot),
    overall: sum((item) => item.overall), diff: sum((item) => item.diff),
  }
  // Share row, as in the sheet: MASP % = total MASP / total final qty (same for each strategy column),
  // Overall % = sum of the four percentages, Difference % = total difference / total final qty.
  const ratio = (value) => (grand.final > 0 ? value / grand.final : 0)
  const pct = (value) => (grand.final > 0 ? `${Math.round(value * 100)}%` : '–')
  const shares4 = { masp: ratio(grand.masp), fort1: ratio(grand.fort1), fort2: ratio(grand.fort2), spot: ratio(grand.spot) }
  const shareOverall = shares4.masp + shares4.fort1 + shares4.fort2 + shares4.spot
  const last = req.history.at(-1)

  const patch = (id, change) => setRows((current) => current.map((row) => (row.id === id ? { ...row, ...change } : row)))

  function persist(next, extra = {}) {
    setProcurement((state) => ({ ...state, requirements: state.requirements.map((item) => (item.id === req.id ? { ...item, ...next, updatedAt: new Date().toISOString(), ...extra } : item)) }))
  }
  const entry = (action, note = '') => [...req.history, { at: new Date().toISOString(), by: user.name, action, note }]

  function addUnit() {
    if (!addDivision) { toast.show({ tone: 'warn', title: 'Choose a division', message: 'Pick the division to add a row for.' }); return }
    if (rows.some((row) => unitKey(row.division, row.size) === unitKey(addDivision, addSize))) { toast.show({ tone: 'warn', title: 'Already added', message: `${unitLabel(addDivision, addSize)} is already in this requirement.` }); return }
    const id = makeId()
    focusRow.current = id
    setRows((current) => [...current, { id, division: addDivision, size: addSize, required: '', lifted: '', rev1: '', rev2: '', masp: '', fort1: '', fort2: '', spot: '' }])
    setAddDivision(''); setAddSize('')
  }

  // After adding a unit, bring it into view and put the cursor in its required quantity.
  useEffect(() => {
    if (!focusRow.current) return
    const input = sheetRef.current?.querySelector(`tr[data-unit="${focusRow.current}"] input`)
    focusRow.current = ''
    if (input) { input.scrollIntoView({ block: 'center', behavior: 'smooth' }); input.focus({ preventScroll: true }) }
  }, [rows.length])
  const canSplit = calc.some((item) => item.final > 0)
  function splitAll() {
    setRows((current) => current.map((row, index) => {
      const split = splitFinal(calc[index].final, shares)
      return { ...row, masp: String(split.masp), fort1: String(split.fort1), fort2: String(split.fort2), spot: String(split.spot), overall: '', diff: '' }
    }))
    toast.show({ tone: 'success', title: 'Split by booking strategy', message: 'Final quantities were spread using the Booking strategy percentages.' })
  }

  function reopen() {
    persist({ rows, status: 'draft', history: entry('Reopened for editing') })
    setConfirm(null)
    toast.show({ tone: 'success', title: 'Requirement reopened', message: 'You can edit it now. It needs approval again after you submit.' })
  }

  function remove() {
    setProcurement((state) => ({ ...state, requirements: state.requirements.filter((item) => item.id !== req.id) }))
    toast.show({ tone: 'danger', title: 'Requirement deleted', message: `${monthLabel(req.month)} requirement was removed.` })
  }

  function saveDraft() {
    persist({ rows, status: 'draft' })
    toast.show({ tone: 'success', title: 'Draft saved', message: `${monthLabel(req.month)} requirement saved.` })
  }

  function submit() {
    if (!rows.length) { toast.show({ tone: 'warn', title: 'Nothing to submit', message: 'Add at least one unit.' }); return }
    if (rows.some((row) => num(row.required) <= 0)) { toast.show({ tone: 'warn', title: 'Required quantity missing', message: 'Enter the required quantity for every unit.' }); return }
    persist({ rows, status: 'pending', history: entry('Submitted for approval') })
    notify({ to: 'approver', from: user.role, title: 'Requirement waiting for approval', message: `${user.name} submitted the ${monthLabel(req.month)} requirement (${fmt(grand.final)} MT to price).`, view: 'requirement-gathering', tone: 'warn' })
    toast.show({ tone: 'success', title: 'Submitted for approval', message: `${monthLabel(req.month)} requirement is with the approver.` })
  }

  function approve() {
    // Booking works from the Final qty to be priced as it stood at approval.
    const stamped = rows.map((row, index) => ({ ...row, approvedFinal: String(calc[index].final) }))
    persist({ rows: stamped }, { status: 'approved', decidedBy: user.name, decidedAt: new Date().toISOString(), history: entry('Approved') })
    notify({ to: 'admin', from: user.role, title: 'Requirement approved', message: `${user.name} approved the ${monthLabel(req.month)} requirement. The quantities are ready in Booking.`, view: 'booking', tone: 'good' })
    toast.show({ tone: 'success', title: 'Requirement approved', message: 'The approved quantities are now available in Booking.' })
  }

  function reject(note) {
    persist({}, { status: 'rejected', history: entry('Sent back for changes', note), note })
    setRejecting(false)
    notify({ to: 'admin', from: user.role, title: 'Requirement sent back', message: `${user.name} sent the ${monthLabel(req.month)} requirement back: ${note}`, view: 'requirement-gathering', tone: 'bad' })
    toast.show({ tone: 'danger', title: 'Sent back', message: 'The requirement returned to draft with your note.' })
  }

  return <>
    {canEdit && !gridMode && <section className="cd-card cd-jy-cta" aria-label="Fill in this requirement">
      <span className="cd-tile"><Icon name="spark" size={22} /></span>
      <div><h2>{req.status === 'rejected' ? 'Update and send it again' : rows.length ? 'Pick up where you left off' : 'Let’s fill in this requirement'}</h2><p>Answer one question at a time: units, MT per unit and how to split them. You will review everything before it goes to the approver.</p></div>
      <div className="cd-jy-cta-actions">
        <button type="button" className="cd-button is-primary is-large" onClick={() => onStartFlow(req.id)}>{rows.length ? 'Continue' : 'Start'} guided questions<Icon name="arrow" size={18} /></button>
        <button type="button" className="cd-button" onClick={() => setGridMode(true)}><Icon name="pencil" size={16} />Edit in grid</button>
      </div>
    </section>}
    {canEditLater && <div className="cd-pr-topbar">
      <span>{last ? `${last.action} by ${last.by} · ${formatStamp(last.at)}` : 'Approved'}</span>
      <button type="button" className="cd-button" onClick={() => setConfirm('reopen')}><Icon name="pencil" size={16} />Edit requirement</button>
    </div>}
    <div className="cd-pr-stats">
      <div><span>Required</span><b>{fmt(grand.required)}<small>MT</small></b></div>
      <div><span>Consolidated</span><b>{fmt(grand.consolidated)}<small>MT</small></b></div>
      <div><span>Final qty to be priced</span><b>{fmt(grand.final)}<small>MT</small></b></div>
      <div><span>Priced so far</span><b>{fmt(grand.overall)}<small>MT</small></b></div>
      <div className={grand.diff === 0 ? 'is-good' : grand.diff > 0 ? 'is-warn' : 'is-bad'}><span>Difference</span><b>{grand.diff > 0 ? '+' : ''}{fmt(grand.diff)}<small>MT</small></b></div>
    </div>

    {req.status === 'rejected' && req.note && <p className="cd-pr-note is-bad" role="status"><Icon name="warning" size={16} /><span><b>Sent back:</b> {req.note}</span></p>}

    <section className="cd-card cd-pr-sheetcard" aria-label="Requirement sheet" ref={sheetRef}>
      <p className="cd-pr-hint"><Icon name="spark" size={15} />{editable ? 'Fill in the columns up to Final qty, then press Split by booking strategy. Booking strategy' : 'Booking strategy'}: MASP <b>{Math.round(shares.masp * 1000) / 10}%</b> · 1st Fortnight <b>{Math.round(shares.fort1 * 1000) / 10}%</b> · 2nd Fortnight <b>{Math.round(shares.fort2 * 1000) / 10}%</b> · Spot &amp; LME CSP <b>{Math.round(shares.spot * 1000) / 10}%</b>{editable ? '. You can still edit each box after splitting.' : '.'}</p>
      {editable && <div className="cd-pr-addrow">
        <span>Add unit</span>
        <select className="cd-pr-select" value={addDivision} onChange={(event) => setAddDivision(event.target.value)} aria-label="Division"><option value="">Division…</option>{masters.divisions.map((name) => <option key={name}>{name}</option>)}</select>
        <select className="cd-pr-select" value={addSize} onChange={(event) => setAddSize(event.target.value)} aria-label="Size (optional)"><option value="">Any size</option>{masters.sizes.map((name) => <option key={name}>{name}</option>)}</select>
        <button type="button" className="cd-button is-small" onClick={addUnit}><Icon name="plus" size={15} />Add</button>
      </div>}
      <div className="cd-pr-scroll">
        <table className="cd-pr-table">
          <thead>
            <tr className="cd-pr-groups">
              <th colSpan={2} />
              <th colSpan={5} className="g-req">Requirement (MT)</th>
              <th colSpan={4} className="g-book">Booked position</th>
              <th colSpan={5} className="g-price">Pricing split</th>
              <th className="g-diff">Result</th>
              {editable && <th />}
            </tr>
            <tr>
              <th className="is-sticky-1">SI.No</th>
              <th className="is-sticky-2 is-left">Required unit</th>
              <th>Required qty</th><th>Lifted qty</th><th>Revision-1</th><th>Revision-2</th><th>Consolidated</th>
              <th>PNDL qty</th><th>To be booked</th><th>DNPL qty</th><th>Final qty to be priced</th>
              <th>MASP</th><th>1st Fortnight</th><th>2nd Fortnight</th><th>Spot &amp; LME CSP</th><th>Overall</th>
              <th>Difference in qty</th>
              {editable && <th><span className="sr-only">Remove</span></th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={editable ? 18 : 17} className="cd-pr-empty">{editable ? 'No units yet. Choose a division above and press Add.' : 'No units in this requirement.'}</td></tr>}
            {rows.map((row, index) => {
              const item = calc[index]
              const label = unitLabel(row.division, row.size)
              return <tr key={row.id} data-unit={row.id}>
                <td className="is-sticky-1 is-index">{index + 1}</td>
                <th scope="row" className="is-sticky-2 is-left">{label}</th>
                <Cell value={row.required} editable={editable} onChange={(value) => patch(row.id, { required: value })} label={`${label} required quantity`} />
                <Cell value={row.lifted} editable={editable} onChange={(value) => patch(row.id, { lifted: value })} label={`${label} lifted quantity`} />
                <Cell value={row.rev1} editable={editable} onChange={(value) => patch(row.id, { rev1: value })} label={`${label} revision 1`} />
                <Cell value={row.rev2} editable={editable} onChange={(value) => patch(row.id, { rev2: value })} label={`${label} revision 2`} />
                <AutoCell value={row.consolidated} auto={item.consolidated} editable={editable} onChange={(value) => patch(row.id, { consolidated: value })} label={`${label} consolidated`} />
                <AutoCell value={row.pndl} auto={item.pndl} editable={editable} blankZero onChange={(value) => patch(row.id, { pndl: value })} label={`${label} PNDL`} />
                <td className="is-num is-calc">{fmt(item.toBook)}</td>
                <AutoCell value={row.dnpl} auto={item.dnpl} editable={editable} blankZero onChange={(value) => patch(row.id, { dnpl: value })} label={`${label} DNPL`} />
                <td className="is-num is-calc is-strong">{fmt(item.final)}</td>
                <Cell value={row.masp} editable={editable} onChange={(value) => patch(row.id, { masp: value })} label={`${label} MASP`} />
                <Cell value={row.fort1} editable={editable} onChange={(value) => patch(row.id, { fort1: value })} label={`${label} 1st fortnight`} />
                <Cell value={row.fort2} editable={editable} onChange={(value) => patch(row.id, { fort2: value })} label={`${label} 2nd fortnight`} />
                <Cell value={row.spot} editable={editable} onChange={(value) => patch(row.id, { spot: value })} label={`${label} spot and LME CSP`} />
                <AutoCell value={row.overall} auto={item.overall} editable={editable} onChange={(value) => patch(row.id, { overall: value })} label={`${label} overall`} />
                <AutoCell value={row.diff} auto={item.diff} editable={editable} tone={`is-strong ${item.diff === 0 ? 'is-good' : item.diff > 0 ? 'is-warn' : 'is-bad'}`} onChange={(value) => patch(row.id, { diff: value })} label={`${label} difference`} />
                {editable && <td className="is-action"><button type="button" className="cd-icon-button is-danger" onClick={() => setRows((current) => current.filter((value) => value.id !== row.id))} aria-label={`Remove ${label}`} title="Remove"><Icon name="trash" size={15} /></button></td>}
              </tr>
            })}
          </tbody>
          {rows.length > 0 && <tfoot>
            <tr>
              <td className="is-sticky-1" />
              <th className="is-sticky-2 is-left">Total qty in MT</th>
              <td className="is-num">{fmt(grand.required)}</td><td className="is-num">{fmt(grand.lifted)}</td><td className="is-num">{fmt(grand.rev1)}</td><td className="is-num">{fmt(grand.rev2)}</td><td className="is-num">{fmt(grand.consolidated)}</td>
              <td className="is-num">{fmt(grand.pndl)}</td><td className="is-num">{fmt(grand.toBook)}</td><td className="is-num">{fmt(grand.dnpl)}</td><td className="is-num">{fmt(grand.final)}</td>
              <td className="is-num">{fmt(grand.masp)}</td><td className="is-num">{fmt(grand.fort1)}</td><td className="is-num">{fmt(grand.fort2)}</td><td className="is-num">{fmt(grand.spot)}</td><td className="is-num">{fmt(grand.overall)}</td>
              <td className={`is-num ${grand.diff === 0 ? 'is-good' : grand.diff > 0 ? 'is-warn' : 'is-bad'}`}>{fmt(grand.diff)}</td>
              {editable && <td />}
            </tr>
            <tr className="cd-pr-share">
              <td className="is-sticky-1" /><th className="is-sticky-2 is-left">Share of final qty</th>
              <td colSpan={9} />
              <td className="is-num">{pct(shares4.masp)}</td><td className="is-num">{pct(shares4.fort1)}</td><td className="is-num">{pct(shares4.fort2)}</td><td className="is-num">{pct(shares4.spot)}</td><td className="is-num">{pct(shareOverall)}</td>
              <td className="is-num">{pct(ratio(grand.diff))}</td>{editable && <td />}
            </tr>
          </tfoot>}
        </table>
      </div>
    </section>

    {!(canEditLater && !editable && !canApprove && !canDelete) && <div className="cd-st-savebar cd-pr-actions">
      <span className={dirty ? 'is-dirty' : ''}>
        {dirty ? 'You have unsaved changes' : last ? `${last.action} by ${last.by} · ${formatStamp(last.at)}` : req.status === 'approved' ? 'Approved' : 'No changes yet'}
      </span>
      {editable && <>
        <button type="button" className="cd-button" onClick={() => { saveDraft(); onStartFlow(req.id) }}><Icon name="spark" size={16} />Guided questions</button>
        <button type="button" className="cd-button" onClick={splitAll} disabled={!canSplit} title="Spread each unit's final qty across MASP, fortnights and Spot & LME CSP by the Booking strategy percentages"><Icon name="spark" size={16} />Split by booking strategy</button>
        <button type="button" className="cd-button" onClick={saveDraft} disabled={!dirty && req.status === 'draft'}>Save draft</button>
        <button type="button" className="cd-button is-primary" onClick={submit}>Submit for approval<Icon name="arrow" size={16} /></button>
      </>}
      {canApprove && <>
        <button type="button" className="cd-button is-danger" onClick={() => setRejecting(true)}>Send back</button>
        <button type="button" className="cd-button is-primary" onClick={approve}><Icon name="check" size={16} />Approve requirement</button>
      </>}
      {req.status === 'pending' && !canApprove && <em>Waiting for the approver</em>}
      {canDelete && <button type="button" className="cd-button is-danger" onClick={() => setConfirm('delete')}><Icon name="trash" size={16} />Delete</button>}
    </div>}
    {rejecting && <RejectDialog onReject={reject} onClose={() => setRejecting(false)} />}
    {confirm && <ConfirmDialog
      tone={confirm === 'delete' ? 'danger' : 'warn'}
      title={confirm === 'delete' ? `Delete ${monthLabel(req.month)} requirement?` : `Edit ${monthLabel(req.month)} requirement?`}
      message={confirm === 'delete' ? 'The requirement and everything entered in it will be removed.' : req.status === 'approved' ? 'It returns to draft and must be approved again. Until then its quantities are not available in Booking.' : 'It returns to draft, and you must submit it for approval again.'}
      action={confirm === 'delete' ? 'Delete requirement' : 'Edit requirement'}
      onConfirm={confirm === 'delete' ? remove : reopen} onClose={() => setConfirm(null)} />}
  </>
}

/** Monthly requirement sheet: drafted, submitted, then approved by the approver. */
export default function RequirementGathering({ user, permissions, onNavigate }) {
  const toast = useToast()
  const [data] = useProcurement()
  const months = data.requirements.map((req) => req.month).sort().reverse()
  const [picked, setMonth] = useState(months[0] || '')
  const [flow, setFlow] = useState(null) // { id, n } while the guided questions are open
  const month = /^[0-9]{4}-[0-9]{2}$/.test(picked) ? picked : months[0] || ''
  const req = data.requirements.find((item) => item.month === month)

  const status = req?.status
  const submitted = status === 'pending' || status === 'approved'
  const approvedNow = status === 'approved'
  const go = (id) => (onNavigate ? () => onNavigate(id) : undefined)
  const lockedMeta = approvedNow ? 'Ready in Booking' : 'Opens after approval'
  const steps = [
    { id: 'requirement', title: 'Requirement', icon: 'file', state: submitted ? 'done' : req ? 'progress' : 'todo', meta: !req ? 'Start a monthly draft' : status === 'rejected' ? 'Sent back for changes' : submitted ? 'Drafted and submitted' : 'Fill in your quantities', active: !submitted },
    { id: 'approved', title: 'Approval', icon: 'shield', state: approvedNow ? 'done' : status === 'pending' ? 'attention' : req ? 'todo' : 'locked', meta: approvedNow ? 'Quantities fixed' : status === 'pending' ? 'With the approver' : 'After you submit', active: status === 'pending' },
    { id: 'pndl', title: 'Book PNDL', icon: 'receipt', state: approvedNow ? 'todo' : 'locked', meta: lockedMeta, onClick: approvedNow ? go('booking') : undefined, active: approvedNow },
    { id: 'dnpl', title: 'DNPL - Lift', icon: 'trend', state: approvedNow ? 'todo' : 'locked', meta: lockedMeta, onClick: approvedNow ? go('booking') : undefined },
    { id: 'lift', title: 'Lift by strategy', icon: 'truck', state: approvedNow ? 'todo' : 'locked', meta: lockedMeta, onClick: approvedNow ? go('booking') : undefined },
  ]
  const doneCount = steps.filter((step) => step.state === 'done').length

  if (flow) {
    return <RequirementFlow key={`${flow.id || 'new'}-${flow.n}`} req={flow.id ? data.requirements.find((item) => item.id === flow.id) : null} user={user}
      onClose={(closedMonth) => { if (closedMonth) setMonth(closedMonth); setFlow(null) }} onNew={() => setFlow({ id: null, n: Date.now() })} />
  }

  return <div className="cd-st cd-pr cd-jy-page cd-jy-fit">
    <JourneyHero icon="file" eyebrow="Procurement planning" title="Requirement gathering" subtitle="Draft the monthly requirement, send it for approval and carry the fixed quantities into booking."
      ring={{ value: doneCount, total: 5, label: 'stages' }}
      action={permissions.create ? <button type="button" className="cd-button is-primary" onClick={() => setFlow({ id: null, n: Date.now() })}><Icon name="plus" size={16} />New requirement</button> : null}
      filters={<MonthFilter months={months} month={month} onChange={setMonth} />}
      steps={steps} />

    <div className="cd-pr-body">
      {req
        ? <Sheet key={req.id} req={req} bookings={data.bookings} user={user} permissions={permissions} onStartFlow={(id) => setFlow({ id, n: Date.now() })} />
        : <div className="cd-card cd-pr-blank"><span className="cd-tile"><Icon name="file" size={22} /></span><h2>No requirement yet</h2><p>{permissions.create ? 'Create the first monthly requirement to get started.' : 'Requirements created by the team will appear here.'}</p></div>}
    </div>
  </div>
}
