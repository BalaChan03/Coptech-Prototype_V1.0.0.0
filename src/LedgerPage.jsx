import { useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { Overlay, useModal } from './modal.jsx'
import { useToast } from './toast.jsx'
import { CREDIT_FIELDS, DEBIT_FIELDS, amount, cents, creditTotal, debitTotal, makeId, money, setLedger, slashDate, useLedger } from './ledger.js'
import { coilStrategy, decimalOnly, fmt, monthLabel, num, round, todayIso, useProcurement } from './procurement.js'
import './dashboard/ledger.css'

const tone = (value) => (value > 0 ? 'is-good' : value < 0 ? 'is-bad' : '')
const monthEndOf = (month) => { const [y, m] = month.split('-').map(Number); return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` }

function EntryDialog({ supplier, entry, defaultDate, onSave, onClose }) {
  const ref = useRef(null)
  const [form, setForm] = useState(() => ({ date: entry?.date || defaultDate, ...Object.fromEntries([...CREDIT_FIELDS, ...DEBIT_FIELDS].map((field) => [field.key, entry?.[field.key] ?? ''])) }))
  const [error, setError] = useState('')
  useModal(ref, onClose)
  const set = (key, value) => { setForm((current) => ({ ...current, [key]: value })); setError('') }
  const input = (field) => <div className="cd-dv-field" key={field.key}><label htmlFor={`lg-${field.key}`}>{field.label}</label>
    <input id={`lg-${field.key}`} className="cd-pr-select" type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" value={form[field.key]} onChange={(event) => set(field.key, decimalOnly(event.target.value))} /></div>

  return <Overlay>
    <div className="cd-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="cd-card cd-dialog cd-pr-dialog" role="dialog" aria-modal="true" aria-labelledby="lg-title" ref={ref} tabIndex={-1}>
        <form noValidate onSubmit={(event) => { event.preventDefault(); if (!form.date) { setError('Choose the date.'); return } onSave(form) }}>
          <div className="cd-dialog-head">
            <span className="cd-tile"><Icon name={entry ? 'pencil' : 'plus'} size={22} /></span>
            <div className="cd-section-titles"><p className="cd-eyebrow">{supplier} · ledger</p><h2 id="lg-title">{entry ? 'Edit ledger entry' : 'Add ledger entry'}</h2></div>
            <button className="cd-icon-button" type="button" onClick={onClose} aria-label="Close"><Icon name="close" size={18} /></button>
          </div>
          <div className="cd-pr-formgrid">
            <div className="cd-dv-field is-wide"><label htmlFor="lg-date">Date</label><input id="lg-date" className="cd-pr-select" type="date" value={form.date} onChange={(event) => set('date', event.target.value)} />{error && <p className="cd-dv-error" role="alert"><Icon name="warning" size={14} />{error}</p>}</div>
            <p className="cd-lg-group is-credit">Credit</p>
            {CREDIT_FIELDS.map(input)}
            <p className="cd-lg-group is-debit">Debit</p>
            {DEBIT_FIELDS.map(input)}
          </div>
          <div className="cd-dialog-actions"><button className="cd-button" type="button" onClick={onClose}>Cancel</button><button className="cd-button is-primary" type="submit">{entry ? 'Save changes' : 'Add entry'}</button></div>
        </form>
      </section>
    </div>
  </Overlay>
}

function DeleteDialog({ label, onConfirm, onClose }) {
  const ref = useRef(null)
  useModal(ref, onClose)
  return <Overlay>
    <div className="cd-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="cd-card cd-dialog cd-dv-dialog" role="alertdialog" aria-modal="true" aria-labelledby="lg-del" ref={ref} tabIndex={-1}>
        <div className="cd-dialog-head"><span className="cd-tile is-danger"><Icon name="trash" size={22} /></span><div className="cd-section-titles"><p className="cd-eyebrow">Delete entry</p><h2 id="lg-del">Delete the {label} entry?</h2><p className="cd-subtitle">The balances after it will be recalculated.</p></div></div>
        <div className="cd-dialog-actions"><button className="cd-button" type="button" onClick={onClose}>Cancel</button><button className="cd-button is-danger" type="button" onClick={onConfirm}><Icon name="trash" size={16} />Delete</button></div>
      </section>
    </div>
  </Overlay>
}

const short = (value) => { const abs = Math.abs(value); const sign = value < 0 ? '-' : ''; return abs >= 1e7 ? `${sign}₹${(abs / 1e7).toFixed(2)} Cr` : abs >= 1e5 ? `${sign}₹${(abs / 1e5).toFixed(2)} L` : `${sign}₹${Math.round(abs).toLocaleString('en-IN')}` }

/** Closing balance through the month: an area line, one point per ledger entry. */
function BalanceChart({ rows, opening }) {
  const points = [{ value: opening, date: '', label: 'Opening' }, ...rows.map((row) => ({ value: row.closing, date: row.entry.date, label: slashDate(row.entry.date) }))]
  const w = 640, h = 200, pad = { l: 10, r: 10, t: 18, b: 26 }
  const values = points.map((point) => point.value)
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = hi - lo || Math.abs(hi) || 1
  const x = (index) => pad.l + (points.length === 1 ? (w - pad.l - pad.r) / 2 : (index / (points.length - 1)) * (w - pad.l - pad.r))
  const y = (value) => pad.t + (1 - (value - (lo - span * 0.08)) / (span * 1.16)) * (h - pad.t - pad.b)
  const line = points.map((point, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ')
  const area = `${line} L${x(points.length - 1).toFixed(1)},${h - pad.b} L${x(0).toFixed(1)},${h - pad.b} Z`
  const first = points[0]
  const last = points.at(-1)
  const up = last.value >= first.value
  return <div className="cd-lg-chartwrap">
    <svg className={`cd-lg-chart ${up ? 'is-up' : 'is-down'}`} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Closing balance from ${short(first.value)} to ${short(last.value)}`}>
      <defs><linearGradient id="lg-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".32" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
      {[0, 0.5, 1].map((fraction) => <line key={fraction} x1={pad.l} x2={w - pad.r} y1={pad.t + fraction * (h - pad.t - pad.b)} y2={pad.t + fraction * (h - pad.t - pad.b)} className="cd-lg-grid" />)}
      <path d={area} fill="url(#lg-area)" />
      <path d={line} className="cd-lg-line" fill="none" />
      {points.map((point, index) => <circle key={index} cx={x(index)} cy={y(point.value)} r={index === points.length - 1 ? 5 : 3} className={index === points.length - 1 ? 'cd-lg-dot is-last' : 'cd-lg-dot'}><title>{`${point.label} · ₹${money(point.value)}`}</title></circle>)}
      <text x={pad.l} y={h - 6} className="cd-lg-axis">{rows.length ? slashDate(rows[0].entry.date).slice(0, 5) : ''}</text>
      <text x={w - pad.r} y={h - 6} textAnchor="end" className="cd-lg-axis">{rows.length ? slashDate(rows.at(-1).entry.date).slice(0, 5) : ''}</text>
      <text x={pad.l} y={12} className="cd-lg-axis">{short(hi)}</text>
    </svg>
    <p className="cd-lg-chartnote"><span>Low {short(lo)}</span><span>High {short(hi)}</span><span className={up ? 'is-up' : 'is-down'}>{up ? '▲' : '▼'} {short(last.value - first.value)} over the month</span></p>
  </div>
}
/** Supplier ledger statement for a month, and the fund blockage (SD / FA) as on a date. */
export default function LedgerPage({ permissions, suppliers = [] }) {
  const toast = useToast()
  const [ledger] = useLedger()
  const [data] = useProcurement()

  const supplierNames = useMemo(() => [...new Set([...ledger.entries.map((entry) => entry.supplier), ...suppliers.map((supplier) => supplier.name)])].filter(Boolean).sort(), [ledger.entries, suppliers])
  const [pickedSupplier, setPickedSupplier] = useState('')
  const supplier = supplierNames.includes(pickedSupplier) ? pickedSupplier : supplierNames[0] || ''
  const supplierEntries = useMemo(() => ledger.entries.filter((entry) => entry.supplier === supplier).sort((a, b) => a.date.localeCompare(b.date)), [ledger.entries, supplier])
  const months = useMemo(() => [...new Set([...supplierEntries.map((entry) => entry.date.slice(0, 7)), todayIso().slice(0, 7)])].sort().reverse(), [supplierEntries])
  const [pickedMonth, setPickedMonth] = useState('')
  const month = months.includes(pickedMonth) ? pickedMonth : months.find((value) => supplierEntries.some((entry) => entry.date.startsWith(value))) || months[0]
  const [asOnPick, setAsOnPick] = useState('')
  const asOn = asOnPick || (month === todayIso().slice(0, 7) ? todayIso() : monthEndOf(month))
  const [dialog, setDialog] = useState(null)
  const [deleting, setDeleting] = useState(null)

  // --- ledger statement: running balance across the month ---
  const base = amount(ledger.base[supplier])
  const opening = cents(base + supplierEntries.filter((entry) => entry.date < `${month}-01`).reduce((sum, entry) => sum + creditTotal(entry) - debitTotal(entry), 0))
  const rows = useMemo(() => {
    let running = opening
    return supplierEntries.filter((entry) => entry.date.startsWith(month)).map((entry) => {
      const credit = creditTotal(entry)
      const debit = debitTotal(entry)
      const row = { entry, opening: running, credit, debit, closing: cents(running + credit - debit) }
      running = row.closing
      return row
    })
  }, [supplierEntries, month, opening])
  const closing = rows.length ? rows.at(-1).closing : opening
  const sumField = (key) => cents(rows.reduce((sum, row) => sum + amount(row.entry[key]), 0))
  const totalCredit = cents(rows.reduce((sum, row) => sum + row.credit, 0))
  const totalDebit = cents(rows.reduce((sum, row) => sum + row.debit, 0))

  // --- fund blockage as on a date ---
  const sdRate = amount(ledger.rates.sd)
  const faRate = amount(ledger.rates.fa)
  const manual = ledger.blockage[supplier] || {}
  const blockage = useMemo(() => {
    const all = data.bookings.filter((entry) => entry.supplier === supplier)
    const coils = all.filter((entry) => entry.kind === 'dnpl' && (!entry.invoiceDate || entry.invoiceDate <= asOn))
    const pending = all.filter((entry) => entry.kind === 'pndl' && (!entry.status || entry.status === 'approved'))
      .reduce((sum, booking) => sum + Math.max(0, num(booking.tons) - coils.filter((coil) => coil.pndlId === booking.id).reduce((total, coil) => total + num(coil.tons), 0)), 0)
    const unpriced = coils.filter((coil) => !coilStrategy(coil, data.bookings)).reduce((sum, coil) => sum + num(coil.tons), 0)
    return { pbnd: round(pending, 3), dbnp: round(unpriced, 3) }
  }, [data.bookings, supplier, asOn])
  const blockRows = [
    { id: 'pbnd', name: 'PBND', hint: 'Priced, not delivered', qty: blockage.pbnd, rate: sdRate, kind: 'sd', manual: false },
    { id: 'dbnp', name: 'DBNP', hint: 'Delivered, not priced', qty: blockage.dbnp, rate: faRate, kind: 'fa', manual: false },
    { id: 'lbnf', name: 'DBNP - LBNF', hint: 'Enter quantity', qty: amount(manual.lbnf), rate: faRate, kind: 'fa', manual: true },
    { id: 'lbpp', name: 'DBNP - LBPP', hint: 'Enter quantity', qty: amount(manual.lbpp), rate: faRate, kind: 'fa', manual: true },
  ].map((row) => ({ ...row, total: cents(row.qty * row.rate) }))
  const blocked = cents(blockRows.reduce((sum, row) => sum + row.total, 0))

  function save(form) {
    const values = { date: form.date, ...Object.fromEntries([...CREDIT_FIELDS, ...DEBIT_FIELDS].map((field) => [field.key, form[field.key]])) }
    setLedger((state) => ({ ...state, entries: dialog.entry ? state.entries.map((entry) => (entry.id === dialog.entry.id ? { ...entry, ...values } : entry)) : [...state.entries, { id: makeId(), supplier, ...values }] }))
    setPickedMonth(form.date.slice(0, 7))
    setDialog(null)
    toast.show({ tone: 'success', title: dialog.entry ? 'Entry updated' : 'Entry added', message: `${supplier} · ${slashDate(form.date)}` })
  }

  function remove(entry) {
    setLedger((state) => ({ ...state, entries: state.entries.filter((item) => item.id !== entry.id) }))
    setDeleting(null)
    toast.show({ tone: 'danger', title: 'Entry deleted', message: `${slashDate(entry.date)} was removed.` })
  }

  const setBase = (value) => setLedger((state) => ({ ...state, base: { ...state.base, [supplier]: value } }))
  const setRate = (key) => (value) => setLedger((state) => ({ ...state, rates: { ...state.rates, [key]: value } }))
  const setManual = (key, value) => setLedger((state) => ({ ...state, blockage: { ...state.blockage, [supplier]: { ...(state.blockage[supplier] || {}), [key]: value } } }))
  const cell = (value) => (amount(value) ? money(amount(value)) : '')

  if (!supplier) return <div className="cd-lg"><div className="cd-card cd-pr-blank"><span className="cd-tile"><Icon name="file" size={22} /></span><h2>No supplier ledger yet</h2><p>Add a supplier in Supplier master to start a ledger.</p></div></div>

  const shareOf = (row) => (blocked > 0 ? (row.total / blocked) * 100 : 0)
  const fundColors = { pbnd: 'var(--cd-accent)', dbnp: 'var(--cd-warn)', lbnf: '#7aa7ff', lbpp: 'var(--cd-good)' }

  return <div className="cd-lg">
    <header className="cd-st-head">
      <span className="cd-tile"><Icon name="file" size={22} /></span>
      <div>
        <p className="cd-eyebrow">Procurement planning</p>
        <h1>Ledger</h1>
        <p className="cd-subtitle">Supplier ledger statement and fund blockage.</p>
      </div>
    </header>

    <section className="cd-card cd-pt-controls" aria-label="Ledger filters">
      <label className="cd-pt-field"><span>Supplier</span><select className="cd-pr-select" value={supplier} onChange={(event) => { setPickedSupplier(event.target.value); setPickedMonth(''); setAsOnPick('') }}>{supplierNames.map((name) => <option key={name}>{name}</option>)}</select></label>
      <label className="cd-pt-field"><span>Month</span><select className="cd-pr-select" value={month} onChange={(event) => { setPickedMonth(event.target.value); setAsOnPick('') }}>{months.map((value) => <option key={value} value={value}>{monthLabel(value)}</option>)}</select></label>
      <label className="cd-pt-field"><span>Fund blockage as on</span><input className="cd-pr-select" type="date" value={asOn} onChange={(event) => setAsOnPick(event.target.value)} /></label>
      <span className="cd-pt-divider" aria-hidden="true" />
      <label className="cd-pt-param"><span>Ledger opening balance</span><span className="cd-st-money"><input type="text" inputMode="decimal" autoComplete="off" value={ledger.base[supplier] ?? ''} placeholder="0.00" readOnly={!permissions.edit} onChange={(event) => setBase(decimalOnly(event.target.value))} /><em>₹</em></span></label>
    </section>

    <div className="cd-pt-kpis">
      <div className="cd-pt-kpi"><span className="cd-pt-kpi-icon"><Icon name="file" size={20} /></span><div><span>Opening balance</span><b>₹{money(opening)}</b><i>{monthLabel(month)}</i></div></div>
      <div className="cd-pt-kpi is-good"><span className="cd-pt-kpi-icon"><Icon name="trend" size={20} /></span><div><span>Total credit</span><b>₹{money(totalCredit)}</b><i>Discounts, pricing, payments</i></div></div>
      <div className="cd-pt-kpi is-bad"><span className="cd-pt-kpi-icon"><Icon name="receipt" size={20} /></span><div><span>Total debit</span><b>₹{money(totalDebit)}</b><i>Discounts, pricing, purchases</i></div></div>
      <div className={`cd-pt-kpi ${tone(closing)}`}><span className="cd-pt-kpi-icon"><Icon name="coins" size={20} /></span><div><span>Closing balance</span><b>₹{money(closing)}</b><i>Opening + credit − debit</i></div></div>
      <div className="cd-pt-kpi is-warn"><span className="cd-pt-kpi-icon"><Icon name="shield" size={20} /></span><div><span>Fund blocked</span><b>₹{money(blocked)}</b><i>As on {slashDate(asOn)}</i></div></div>
    </div>

    <div className="cd-lg-top">
      <section className="cd-card cd-lg-panel" aria-labelledby="lg-trend-title">
        <div className="cd-lg-panelhead"><div><h2 id="lg-trend-title">Closing balance</h2><p>{supplier} · {monthLabel(month)}</p></div></div>
        {rows.length ? <BalanceChart rows={rows} opening={opening} /> : <p className="cd-pr-empty">No entries for {monthLabel(month)} yet.</p>}
      </section>

      <section className="cd-card cd-lg-panel cd-lg-fund" aria-labelledby="lg-block-title">
        <div className="cd-lg-panelhead">
          <div><h2 id="lg-block-title">Fund blockage</h2><p>At {supplier} as on {slashDate(asOn)}</p></div>
          <strong className="cd-lg-fundtotal">₹{money(blocked)}</strong>
        </div>
        <div className="cd-lg-share" role="img" aria-label="Share of the blocked amount by category">
          {blockRows.map((row) => <i key={row.id} style={{ width: `${shareOf(row)}%`, background: fundColors[row.id] }} />)}
        </div>
        <ul className="cd-lg-funds">
          {blockRows.map((row) => <li key={row.id} style={{ '--dot': fundColors[row.id] }}>
            <span className="cd-lg-cat"><b>{row.name}</b><small>{row.hint}</small></span>
            <span className="cd-lg-fundqty">{row.manual
              ? <input className="cd-lg-qty" type="text" inputMode="decimal" autoComplete="off" placeholder="0.000" readOnly={!permissions.edit} value={manual[row.id] ?? ''} onChange={(event) => setManual(row.id, decimalOnly(event.target.value))} aria-label={`${row.name} quantity in tons`} />
              : <b>{fmt(row.qty, 3)}</b>}<small>T × ₹{money(row.rate)}</small></span>
            <span className="cd-lg-fundamt"><b>₹{money(row.total)}</b><small>{Math.round(shareOf(row))}%</small></span>
          </li>)}
        </ul>
        <div className="cd-lg-rates">
          <label><span>SD rate</span><span className="cd-st-money"><input type="text" inputMode="decimal" autoComplete="off" value={ledger.rates.sd} readOnly={!permissions.edit} onChange={(event) => setRate('sd')(decimalOnly(event.target.value))} aria-label="Security deposit rate per tonne" /><em>₹/T</em></span></label>
          <label><span>FA rate</span><span className="cd-st-money"><input type="text" inputMode="decimal" autoComplete="off" value={ledger.rates.fa} readOnly={!permissions.edit} onChange={(event) => setRate('fa')(decimalOnly(event.target.value))} aria-label="FA charges rate per tonne" /><em>₹/T</em></span></label>
        </div>
        <p className="cd-lg-note">PBND = pending quantity of approved PNDL bookings. DBNP = lifted coils with no price linked. Enter the LBNF and LBPP quantities by hand.</p>
      </section>
    </div>

    <section className="cd-card cd-pt-sheet" aria-labelledby="lg-sheet-title">
      <div className="cd-pt-sheethead cd-lg-sheethead">
        <h2 id="lg-sheet-title">Ledger statement · {monthLabel(month)}</h2>
        {permissions.create && <button type="button" className="cd-button is-primary" onClick={() => setDialog({})}><Icon name="plus" size={16} />Add entry</button>}
      </div>
      <div className="cd-pr-scroll cd-lg-scroll">
        <table className="cd-pr-table is-list cd-lg-table">
          <thead>
            <tr className="cd-pt-bands">
              <th rowSpan={2} className="is-left b-plain">Date</th><th rowSpan={2} className="b-plain">Opening balance</th>
              <th colSpan={5} className="b-credit">Credit</th><th colSpan={5} className="b-debit">Debit</th>
              <th rowSpan={2} className="b-plain">Closing balance</th><th rowSpan={2} className="b-plain"><span className="sr-only">Actions</span></th>
            </tr>
            <tr className="cd-lg-sub">
              {CREDIT_FIELDS.map((field) => <th key={field.key} className="b-credit-sub">{field.label}</th>)}<th className="b-credit-sub">Total</th>
              {DEBIT_FIELDS.map((field) => <th key={field.key} className="b-debit-sub">{field.label}</th>)}<th className="b-debit-sub">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={14} className="cd-pr-empty">No ledger entries for {monthLabel(month)}.</td></tr>}
            {rows.map((row) => <tr key={row.entry.id}>
              <th scope="row" className="is-left"><span className="cd-lg-date"><b>{slashDate(row.entry.date)}</b><small>{new Date(`${row.entry.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })}</small></span></th>
              <td className="is-num">{money(row.opening)}</td>
              {CREDIT_FIELDS.map((field) => <td key={field.key} className="is-num c-credit">{cell(row.entry[field.key])}</td>)}
              <td className="is-num is-strong c-credit">{money(row.credit)}</td>
              {DEBIT_FIELDS.map((field) => <td key={field.key} className="is-num c-debit">{cell(row.entry[field.key])}</td>)}
              <td className="is-num is-strong c-debit">{money(row.debit)}</td>
              <td className="is-num"><span className={`cd-lg-close ${row.closing >= row.opening ? 'is-up' : 'is-down'}`}>{row.closing >= row.opening ? '▲' : '▼'} {money(row.closing)}</span></td>
              <td className="is-action">
                {permissions.edit && <button type="button" className="cd-icon-button" onClick={() => setDialog({ entry: row.entry })} aria-label={`Edit ${slashDate(row.entry.date)}`} title="Edit"><Icon name="pencil" size={15} /></button>}
                {permissions.delete && <button type="button" className="cd-icon-button is-danger" onClick={() => setDeleting(row.entry)} aria-label={`Delete ${slashDate(row.entry.date)}`} title="Delete"><Icon name="trash" size={15} /></button>}
              </td>
            </tr>)}
          </tbody>
          {rows.length > 0 && <tfoot><tr>
            <th className="is-left">Total</th><td className="is-num">{money(opening)}</td>
            {CREDIT_FIELDS.map((field) => <td key={field.key} className="is-num">{money(sumField(field.key))}</td>)}<td className="is-num">{money(totalCredit)}</td>
            {DEBIT_FIELDS.map((field) => <td key={field.key} className="is-num">{money(sumField(field.key))}</td>)}<td className="is-num">{money(totalDebit)}</td>
            <td className="is-num">{money(closing)}</td><td />
          </tr></tfoot>}
        </table>
      </div>
    </section>

    {dialog && <EntryDialog supplier={supplier} entry={dialog.entry} defaultDate={month === todayIso().slice(0, 7) ? todayIso() : `${month}-01`} onSave={save} onClose={() => setDialog(null)} />}
    {deleting && <DeleteDialog label={slashDate(deleting.date)} onConfirm={() => remove(deleting)} onClose={() => setDeleting(null)} />}
  </div>
}
