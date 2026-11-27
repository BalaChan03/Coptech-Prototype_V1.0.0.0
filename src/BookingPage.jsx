import { useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { Overlay, useModal } from './modal.jsx'
import { useToast } from './toast.jsx'
import { BOOKING_GROUPS, BOOKING_STATUS, CF_PENALTY_USD_PER_MT, CUTOFF_DAY, PRICING_TYPES, bookingDateOf, deadlinesFor, lifecycle, todayIso, bookedTotals, calcRow, coilStrategy, decimalOnly, fmt, fmtDate, fmtKg, fmtRate, formatStamp, groupOf, isApproved, loadMasterLists, makeId, monthLabel, num, periodText, pricingText, round, setProcurement, strategyKey, strategyTitle, unitKey, unitLabel, useProcurement } from './procurement.js'
import { FORECAST_STRATEGIES, forecastStrategies, makeContext, previousFortnightPrice, priceKg, strategyPrice, termsFor, weekdays } from './pricing.js'
import { dateText, useMarket } from './market.js'
import './dashboard/procurement.css'

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const inr = (value) => `₹ ${fmtRate(value)}`

function Field({ id, label, error, wide = false, children }) {
  return <div className={`cd-dv-field ${wide ? 'is-wide' : ''}`}><label htmlFor={id}>{label}</label>{children}{error && <p className="cd-dv-error" role="alert"><Icon name="warning" size={14} />{error}</p>}</div>
}

function StatusBadge({ status }) {
  const meta = BOOKING_STATUS[status || 'approved']
  return <span className={`cd-pr-badge is-${meta.tone}`}><i aria-hidden="true" />{meta.label}</span>
}

function Dialog({ labelId, onClose, children, wide = false }) {
  const ref = useRef(null)
  useModal(ref, onClose)
  return <Overlay>
    <div className="cd-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className={`cd-card cd-dialog ${wide ? 'cd-pr-dialog' : 'cd-dv-dialog'}`} role="dialog" aria-modal="true" aria-labelledby={labelId} ref={ref} tabIndex={-1}>{children}</section>
    </div>
  </Overlay>
}

function DialogHead({ icon, eyebrow, title, subtitle, id, onClose, danger = false }) {
  return <div className="cd-dialog-head">
    <span className={`cd-tile ${danger ? 'is-danger' : ''}`}><Icon name={icon} size={22} /></span>
    <div className="cd-section-titles"><p className="cd-eyebrow">{eyebrow}</p><h2 id={id}>{title}</h2>{subtitle && <p className="cd-subtitle">{subtitle}</p>}</div>
    {onClose && <button className="cd-icon-button" type="button" onClick={onClose} aria-label="Close"><Icon name="close" size={18} /></button>}
  </div>
}

// --- PNDL booking request ---------------------------------------------------------------------------

function PndlDialog({ month, entry, suppliers, unitsLeft, isApprover, onSave, onClose }) {
  const [form, setForm] = useState({ supplier: entry?.supplier || '', pricingMonth: entry?.pricingMonth || month, pricingType: entry?.pricingType || 'MASP', periodFrom: entry?.periodFrom || '', periodTo: entry?.periodTo || '', rate: entry?.rate || '', bookingDate: entry ? bookingDateOf(entry) : todayIso() })
  const [group, setGroup] = useState(entry ? groupOf(entry.division) : '')
  const [qty, setQty] = useState(entry?.tons || '')
  const [qtyTouched, setQtyTouched] = useState(Boolean(entry))
  const [errors, setErrors] = useState({})
  const set = (key, value) => { setForm((current) => ({ ...current, [key]: value })); setErrors((current) => ({ ...current, [key]: '' })) }

  // The quantity defaults to what is left of the approved quantity for the division group, shared across its units.
  const parts = entry ? [] : unitsLeft.filter((unit) => groupOf(unit.division) === group && unit.left > 0)
  const autoTotal = round(parts.reduce((sum, unit) => sum + unit.left, 0))
  const qtyValue = qtyTouched ? qty : autoTotal > 0 ? String(autoTotal) : ''
  const qtyNumber = num(qtyValue)
  const allocations = (() => {
    if (entry || !group) return []
    let remaining = qtyNumber
    return parts.map((unit) => { const take = Math.min(unit.left, Math.max(remaining, 0)); remaining = round(remaining - take); return { division: unit.division, size: unit.size, label: unit.label, tons: round(take) } }).filter((row) => row.tons > 0)
  })()
  const year = new Date().getFullYear()
  const months = [...new Set([...Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`), form.pricingMonth].filter(Boolean))].sort()

  function submit(event) {
    event.preventDefault()
    const found = {}
    if (!form.supplier.trim()) found.supplier = 'Choose or enter the supplier.'
    if (!form.bookingDate) found.bookingDate = 'Choose the booking date.'
    if (!group) found.group = 'Choose the division.'
    else if (qtyNumber <= 0) found.qty = autoTotal > 0 || entry ? 'Enter the quantity to book.' : `Nothing is left to book for ${group}.`
    else if (!entry && qtyNumber > autoTotal) found.qty = `Only ${fmt(autoTotal, 3)} T is left to book for ${group}.`
    const isPeriod = form.pricingType === 'Period Average'
    if (isPeriod && !form.periodFrom) found.periodFrom = 'Choose the from date.'
    if (isPeriod && !form.periodTo) found.periodTo = 'Choose the to date.'
    else if (isPeriod && form.periodFrom && form.periodTo < form.periodFrom) found.periodTo = 'The to date must be on or after the from date.'
    setErrors(found)
    if (Object.keys(found).length) return
    const split = entry ? [{ division: entry.division, size: entry.size, tons: String(round(qtyNumber)) }] : allocations.map((row) => ({ division: row.division, size: row.size, tons: String(row.tons) }))
    onSave({ supplier: form.supplier.trim(), allocations: split, bookingDate: form.bookingDate, pricingMonth: form.pricingMonth, pricingType: form.pricingType, rate: form.rate, periodFrom: isPeriod ? form.periodFrom : '', periodTo: isPeriod ? form.periodTo : '', period: isPeriod ? periodText(form.periodFrom, form.periodTo) : '' })
  }

  return <Dialog labelId="bk-title" onClose={onClose} wide>
    <form onSubmit={submit} noValidate>
      <DialogHead icon={entry ? 'pencil' : 'plus'} eyebrow={`PNDL · ${monthLabel(month)}`} title={entry ? 'Edit booking request' : 'Add booking request'} id="bk-title" onClose={onClose}
        subtitle={isApprover ? 'As the approver, your booking is approved straight away.' : 'The approver must accept this request before the quantity counts in PNDL.'} />
      <div className="cd-pr-formgrid">
        <Field id="bk-supplier" label="Supplier" error={errors.supplier}>
          {suppliers.length
            ? <select id="bk-supplier" className="cd-pr-select" value={form.supplier} onChange={(event) => set('supplier', event.target.value)}><option value="">Choose supplier…</option>{[...new Set([...suppliers, form.supplier].filter(Boolean))].map((name) => <option key={name}>{name}</option>)}</select>
            : <input id="bk-supplier" className="cd-pr-select" type="text" value={form.supplier} onChange={(event) => set('supplier', event.target.value)} />}
        </Field>
        <Field id="bk-group" label="Division" error={errors.group}>
          {entry ? <p className="cd-pr-preview">{unitLabel(entry.division, entry.size)}</p>
            : <select id="bk-group" className="cd-pr-select" value={group} onChange={(event) => { setGroup(event.target.value); setQtyTouched(false); setErrors((current) => ({ ...current, group: '', qty: '' })) }}>
              <option value="">Choose division…</option>
              {BOOKING_GROUPS.map((item) => <option key={item.id} value={item.id}>{item.label} ({item.hint})</option>)}
            </select>}
        </Field>
        <Field id="bk-qty" label="Quantity to book (tons)" error={errors.qty}>
          <span className="cd-st-money cd-pr-qty"><input id="bk-qty" type="text" inputMode="decimal" autoComplete="off" placeholder={group ? '0.00' : 'Choose a division first'} disabled={!group} value={qtyValue} onChange={(event) => { setQty(decimalOnly(event.target.value)); setQtyTouched(true); setErrors((current) => ({ ...current, qty: '' })) }} /><em>T</em></span>
        </Field>
        <Field id="bk-pmonth" label={`Month (${year})`}>
          <select id="bk-pmonth" className="cd-pr-select" value={form.pricingMonth} onChange={(event) => set('pricingMonth', event.target.value)}>{months.map((value) => <option key={value} value={value}>{monthLabel(value)}</option>)}</select>
        </Field>
        {!entry && group && <div className="cd-dv-field is-wide cd-pr-breakdown" aria-live="polite">
          <label>Left to book for {group}{qtyTouched && autoTotal > 0 && qtyNumber !== autoTotal ? <button type="button" className="cd-link-button" onClick={() => setQtyTouched(false)}>Use {fmt(autoTotal, 3)} T</button> : null}</label>
          {parts.length
            ? <ul>{(allocations.length ? allocations : parts.map((unit) => ({ ...unit, tons: 0 }))).map((row) => <li key={`${row.division}|${row.size}`}><span>{row.label}</span><b>{fmt(row.tons, 3)} T</b></li>)}<li className="is-total"><span>Total</span><b>{fmt(qtyNumber, 3)} of {fmt(autoTotal, 3)} T</b></li></ul>
            : <p className="cd-pr-preview">Nothing is left to book for {group}.</p>}
        </div>}
        <Field id="bk-pricing" label="Booking strategy">
          <select id="bk-pricing" className="cd-pr-select" value={form.pricingType} onChange={(event) => set('pricingType', event.target.value)}>{PRICING_TYPES.map((name) => <option key={name}>{name}</option>)}</select>
        </Field>
        <Field id="bk-rate" label="Unit rate in ₹ (optional)">
          <input id="bk-rate" className="cd-pr-select" type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" value={form.rate} onChange={(event) => set('rate', decimalOnly(event.target.value))} />
        </Field>
        {form.pricingType === 'Period Average' && <>
          <Field id="bk-from" label="Period from" error={errors.periodFrom}><input id="bk-from" className="cd-pr-select" type="date" value={form.periodFrom} onChange={(event) => set('periodFrom', event.target.value)} /></Field>
          <Field id="bk-to" label="Period to" error={errors.periodTo}><input id="bk-to" className="cd-pr-select" type="date" min={form.periodFrom || undefined} value={form.periodTo} onChange={(event) => set('periodTo', event.target.value)} /></Field>
        </>}
        <Field id="bk-date" label="Booking date" error={errors.bookingDate}>
          <input id="bk-date" className="cd-pr-select" type="date" value={form.bookingDate} onChange={(event) => set('bookingDate', event.target.value)} />
        </Field>
        {form.bookingDate && (() => {
          const { deadline, carryUntil } = deadlinesFor(form.bookingDate)
          return <div className="cd-dv-field cd-pr-deadline" aria-live="polite">
            <label>Lift and link by</label>
            <p><b>{dateText(deadline)}</b><small>{Number(form.bookingDate.slice(8, 10)) <= CUTOFF_DAY ? `Booked on or before the ${CUTOFF_DAY}th: end of the same month.` : `Booked after the ${CUTOFF_DAY}th: end of next month.`} Later quantity pays ${CF_PENALTY_USD_PER_MT}/MT and carries forward to {dateText(carryUntil)}.</small></p>
          </div>
        })()}
        <div className="cd-dv-field is-wide"><label>Pricing shown as</label><p className="cd-pr-preview">{pricingText({ month, pricingMonth: form.pricingMonth, pricingType: form.pricingType, periodFrom: form.periodFrom, periodTo: form.periodTo })}</p></div>
      </div>
      <div className="cd-dialog-actions">
        <button className="cd-button" type="button" onClick={onClose}>Cancel</button>
        <button className="cd-button is-primary" type="submit">{entry ? 'Save changes' : isApprover ? 'Add booking' : 'Send for approval'}</button>
      </div>
    </form>
  </Dialog>
}

// --- Coil lifted against a booking, or lifted without a price (DNPL) -------------------------------------

function CoilDialog({ mode, month, entry, suppliers, bookingOptions, lockedBooking, settledFor, sellingDefault, onSave, onClose }) {
  const masters = loadMasterLists()
  const isLift = mode === 'lift'
  const [form, setForm] = useState({
    pndlId: entry?.pndlId || lockedBooking || '', supplier: entry?.supplier || '', division: entry?.division || '', size: entry?.size || '',
    coil: entry?.coil || '', invoiceNo: entry?.invoiceNo || '', invoiceDate: entry?.invoiceDate || '', kg: entry?.kg || '',
    settled: entry?.settledPrice ? String(entry.settledPrice) : '', sellingDate: entry?.sellingDate || '', sellingPrice: entry?.sellingPrice ? String(entry.sellingPrice) : '', diffQty: entry?.diffQty || '', remarks: entry?.remarks || '',
  })
  const [errors, setErrors] = useState({})
  const set = (key, value) => { setForm((current) => ({ ...current, [key]: value })); setErrors((current) => ({ ...current, [key]: '' })) }
  const booking = bookingOptions.find((option) => option.id === form.pndlId)
  const kg = num(form.kg)
  const settledAuto = isLift && booking && form.invoiceDate ? settledFor({ supplier: booking.supplier, pricingType: booking.pricingType, pricingMonth: booking.pricingMonth, periodFrom: booking.periodFrom, periodTo: booking.periodTo, refDate: form.invoiceDate }) : null
  const sellingAuto = isLift && booking && form.sellingDate ? sellingDefault(booking.supplier, form.sellingDate) : null

  function submit(event) {
    event.preventDefault()
    const found = {}
    if (isLift) {
      if (!booking) found.pndlId = bookingOptions.length ? 'Choose the approved booking this coil is lifted against.' : 'No approved booking for this strategy yet.'
    } else {
      if (!form.supplier.trim()) found.supplier = 'Choose or enter the supplier.'
      if (!form.division) found.division = 'Choose the division.'
    }
    if (!form.coil.trim()) found.coil = 'Enter the coil number.'
    if (!form.invoiceNo.trim()) found.invoiceNo = 'Enter the invoice number.'
    if (!form.invoiceDate) found.invoiceDate = 'Choose the invoice date.'
    if (kg <= 0) found.kg = 'Enter the quantity in kg.'
    else if (isLift && booking && kg > booking.availableKg) found.kg = `Only ${fmtKg(booking.availableKg)} kg is left on this booking.`
    setErrors(found)
    if (Object.keys(found).length) return
    const base = { invoiceNo: form.invoiceNo.trim(), invoiceDate: form.invoiceDate, coil: form.coil.trim(), kg: String(kg), tons: String(round(kg / 1000)) }
    if (!isLift) { onSave({ ...base, supplier: form.supplier.trim(), division: form.division, size: form.size }); return }
    const settled = form.settled !== '' ? { price: num(form.settled), provisional: false } : settledAuto ? { price: settledAuto.price, provisional: settledAuto.provisional } : { price: 0, provisional: false }
    onSave({
      ...base, pndlId: booking.id, supplier: booking.supplier, division: booking.division, size: booking.size,
      settledPrice: round(settled.price, 2), settledProvisional: settled.provisional,
      sellingDate: form.sellingDate, sellingPrice: form.sellingPrice !== '' ? num(form.sellingPrice) : sellingAuto ? round(sellingAuto, 2) : '',
      diffQty: form.diffQty, remarks: form.remarks.trim() || pricingText(booking),
    })
  }

  return <Dialog labelId="coil-title" onClose={onClose} wide>
    <form onSubmit={submit} noValidate>
      <DialogHead icon={entry ? 'pencil' : 'plus'} eyebrow={`${isLift ? 'Lifted at strategy price' : 'DNPL · delivered, not priced'} · ${monthLabel(month)}`} id="coil-title" onClose={onClose}
        title={isLift ? (entry ? 'Edit lifted coil' : 'Add lifted coil') : (entry ? 'Edit coil' : 'Lift a coil')}
        subtitle={isLift ? 'Priced at the booking strategy’s average price.' : 'No price yet. Link a price to it later from the DNPL tab.'} />
      <div className="cd-pr-formgrid">
        {isLift ? <Field id="cl-booking" label="Lift against booking" error={errors.pndlId} wide>
          <select id="cl-booking" className="cd-pr-select" value={form.pndlId} disabled={Boolean(lockedBooking) && !entry} onChange={(event) => set('pndlId', event.target.value)}>
            <option value="">Choose booking…</option>
            {bookingOptions.map((option) => <option key={option.id} value={option.id}>{option.label} · {fmtKg(option.availableKg)} kg left</option>)}
          </select>
        </Field> : <>
          <Field id="cl-supplier" label="Supplier" error={errors.supplier}>
            {suppliers.length
              ? <select id="cl-supplier" className="cd-pr-select" value={form.supplier} onChange={(event) => set('supplier', event.target.value)}><option value="">Choose supplier…</option>{[...new Set([...suppliers, form.supplier].filter(Boolean))].map((name) => <option key={name}>{name}</option>)}</select>
              : <input id="cl-supplier" className="cd-pr-select" type="text" value={form.supplier} onChange={(event) => set('supplier', event.target.value)} />}
          </Field>
          <Field id="cl-division" label="Unit" error={errors.division}>
            <div className="cd-pr-pair">
              <select id="cl-division" className="cd-pr-select" value={form.division} onChange={(event) => set('division', event.target.value)}><option value="">Division…</option>{masters.divisions.map((name) => <option key={name}>{name}</option>)}</select>
              <select className="cd-pr-select" value={form.size} onChange={(event) => set('size', event.target.value)} aria-label="Size (optional)"><option value="">Any size</option>{masters.sizes.map((name) => <option key={name}>{name}</option>)}</select>
            </div>
          </Field>
        </>}
        <Field id="cl-coil" label="Coil no" error={errors.coil}><input id="cl-coil" className="cd-pr-select" type="text" autoComplete="off" spellCheck="false" maxLength={30} value={form.coil} onChange={(event) => set('coil', event.target.value)} /></Field>
        <Field id="cl-kg" label="Invoice qty (kg)" error={errors.kg}><input id="cl-kg" className="cd-pr-select" type="text" inputMode="numeric" autoComplete="off" placeholder="0" value={form.kg} onChange={(event) => set('kg', event.target.value.replace(/\D/g, '').slice(0, 7))} /></Field>
        <Field id="cl-invoice" label="Invoice no" error={errors.invoiceNo}><input id="cl-invoice" className="cd-pr-select" type="text" autoComplete="off" spellCheck="false" maxLength={30} value={form.invoiceNo} onChange={(event) => set('invoiceNo', event.target.value.toUpperCase())} /></Field>
        <Field id="cl-date" label="Invoice date" error={errors.invoiceDate}><input id="cl-date" className="cd-pr-select" type="date" value={form.invoiceDate} onChange={(event) => set('invoiceDate', event.target.value)} /></Field>
        {isLift && <>
          <Field id="cl-settled" label="Settled price after discount (₹/kg)">
            <input id="cl-settled" className="cd-pr-select" type="text" inputMode="decimal" autoComplete="off" placeholder={settledAuto ? `Auto ${fmtRate(settledAuto.price)}${settledAuto.provisional ? ' (provisional)' : ''}` : 'Auto from the strategy'} value={form.settled} onChange={(event) => set('settled', decimalOnly(event.target.value))} />
          </Field>
          <Field id="cl-diff" label="Difference qty (kg, optional)"><input id="cl-diff" className="cd-pr-select" type="text" inputMode="numeric" autoComplete="off" value={form.diffQty} onChange={(event) => set('diffQty', event.target.value.replace(/[^\d-]/g, '').slice(0, 7))} /></Field>
          <Field id="cl-sdate" label="Selling date (optional)"><input id="cl-sdate" className="cd-pr-select" type="date" value={form.sellingDate} onChange={(event) => set('sellingDate', event.target.value)} /></Field>
          <Field id="cl-sprice" label="Selling price after discount (₹/kg)">
            <input id="cl-sprice" className="cd-pr-select" type="text" inputMode="decimal" autoComplete="off" disabled={!form.sellingDate} placeholder={sellingAuto ? `Previous fortnight avg ${fmtRate(sellingAuto)}` : 'Enter a selling date first'} value={form.sellingPrice} onChange={(event) => set('sellingPrice', decimalOnly(event.target.value))} />
          </Field>
          <Field id="cl-remarks" label="Remarks" wide><input id="cl-remarks" className="cd-pr-select" type="text" maxLength={80} placeholder={booking ? pricingText(booking) : ''} value={form.remarks} onChange={(event) => set('remarks', event.target.value)} /></Field>
        </>}
      </div>
      <div className="cd-dialog-actions">
        <button className="cd-button" type="button" onClick={onClose}>Cancel</button>
        <button className="cd-button is-primary" type="submit">{entry ? 'Save changes' : isLift ? 'Add lifted coil' : 'Add coil'}</button>
      </div>
    </form>
  </Dialog>
}

// --- Link a price to unpriced (DNPL) coils: selling date + price, forecast, pick a strategy --------------------

function LinkDialog({ coils, sellingDefault, forecast, onLink, onClose }) {
  const supplier = coils[0]?.supplier || ''
  const [sellingDate, setSellingDate] = useState(today())
  const [price, setPrice] = useState('')
  const [touched, setTouched] = useState(false)
  const [result, setResult] = useState(null) // null = not forecast yet, else [{ strategy, kind: 'lower' | 'equal' }]
  const [pick, setPick] = useState('')
  // The selling price starts at the previous fortnight's average for the selling date, and can be changed.
  const auto = sellingDate ? sellingDefault(supplier, sellingDate) : 0
  const priceValue = touched ? price : auto ? String(round(auto, 2)) : ''
  const totalKg = coils.reduce((sum, coil) => sum + num(coil.kg), 0)
  const reset = () => { setResult(null); setPick('') }

  function runForecast() {
    if (!sellingDate || num(priceValue) <= 0) return
    const list = forecast(supplier, sellingDate, num(priceValue))
    setResult(list)
    setPick(list[0]?.strategy || '')
  }

  const best = result?.[0] || null

  return <Dialog labelId="lk-title" onClose={onClose} wide>
    <DialogHead icon="spark" eyebrow="DNPL · link a price" title="Link a booking strategy" id="lk-title" onClose={onClose}
      subtitle={`${coils.length} coil${coils.length === 1 ? '' : 's'} · ${fmtKg(totalKg)} kg · ${supplier}`} />
    <div className="cd-pr-formgrid">
      <Field id="lk-date" label="Selling date"><input id="lk-date" className="cd-pr-select" type="date" value={sellingDate} onChange={(event) => { setSellingDate(event.target.value); setTouched(false); reset() }} /></Field>
      <Field id="lk-price" label="Selling price after discount (₹/kg)">
        <input id="lk-price" className="cd-pr-select" type="text" inputMode="decimal" autoComplete="off" value={priceValue} onChange={(event) => { setPrice(decimalOnly(event.target.value)); setTouched(true); reset() }} />
      </Field>
    </div>
    <div className="cd-lk-forecast">
      <button type="button" className="cd-button is-primary" onClick={runForecast} disabled={!sellingDate || num(priceValue) <= 0}><Icon name="trend" size={16} />Forecast</button>
    </div>
    {result && <div className="cd-lk-results" aria-live="polite">
      {best
        ? <p className={`cd-lk-title cd-lk-best-line is-${best.kind}`}><i aria-hidden="true" />Best booking strategy · {best.kind === 'lower' ? 'lower than' : 'equal to'} the selling price</p>
        : <p className="cd-pr-note is-warn"><Icon name="warning" size={16} /><span><b>Don't link this month.</b> No booking strategy is forecast to cost less than or equal to this selling price. Wait for next month.</span></p>}
      <p className="cd-lk-sub">{best ? 'The best one is selected. You can choose a different booking strategy.' : 'You can still choose a booking strategy yourself.'}</p>
      <div className="cd-lk-options" role="radiogroup" aria-label="Booking strategy">
        {FORECAST_STRATEGIES.map((strategy) => <label key={strategy} className={pick === strategy ? 'is-selected' : ''}>
          <input type="radio" name="lk-strategy" checked={pick === strategy} onChange={() => setPick(strategy)} />
          <strong>{strategy === 'MASP' ? 'Month Average (MASP)' : strategy}</strong>
          {best?.strategy === strategy && <em className="cd-lk-best">Best</em>}
        </label>)}
      </div>
    </div>}
    <div className="cd-dialog-actions">
      <button className="cd-button" type="button" onClick={onClose}>Cancel</button>
      <button className="cd-button is-primary" type="button" disabled={!pick} onClick={() => onLink({ strategyType: pick, sellingDate, sellingPrice: num(priceValue) })}>Link price to {coils.length} coil{coils.length === 1 ? '' : 's'}</button>
    </div>
  </Dialog>
}

function RejectDialog({ entry, onReject, onClose }) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  return <Dialog labelId="rj-title" onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); if (!note.trim()) { setError('Tell the requester why.'); return } onReject(note.trim()) }} noValidate>
      <DialogHead icon="warning" danger eyebrow="Booking request" title={`Reject ${entry.supplier} · ${fmt(num(entry.tons), 3)} T?`} id="rj-title" subtitle="The quantity stays out of PNDL and the requester sees your reason." />
      <div className="cd-dv-field"><label htmlFor="rj-note">Reason</label><textarea id="rj-note" className="cd-pr-textarea" rows={3} maxLength={300} value={note} onChange={(event) => { setNote(event.target.value); setError('') }} />{error && <p className="cd-dv-error" role="alert"><Icon name="warning" size={14} />{error}</p>}</div>
      <div className="cd-dialog-actions"><button className="cd-button" type="button" onClick={onClose}>Cancel</button><button className="cd-button is-danger" type="submit">Reject request</button></div>
    </form>
  </Dialog>
}

function DeadlineBadge({ life, final }) {
  const usd = (value) => `$${fmtRate(value)}`
  if (life.stage === 'complete') return <span className="cd-pr-badge is-good"><i aria-hidden="true" />Fully lifted</span>
  if (life.stage === 'complete-late') return <span className="cd-pr-badge is-warn"><i aria-hidden="true" />Lifted late · penalty {usd(life.penaltyUsd)}</span>
  if (life.stage === 'on-time') {
    const text = life.daysLeft === 0 ? 'Due today' : `${life.daysLeft} day${life.daysLeft === 1 ? '' : 's'} left`
    return <span className={`cd-pr-badge ${life.daysLeft <= 5 ? 'is-warn' : 'is-good'}`}><i aria-hidden="true" />{text} · {fmt(life.pending, 3)} T open</span>
  }
  if (life.stage === 'carry-forward') return <span className="cd-dl-stack"><span className="cd-pr-badge is-warn"><i aria-hidden="true" />Carried forward · penalty {usd(life.penaltyUsd)}</span><small>{fmt(life.pending, 3)} T open until {dateText(life.carryUntil)}</small></span>
  return <span className="cd-dl-stack"><span className="cd-pr-badge is-bad"><i aria-hidden="true" />Closed at month-end price</span><small>LME close {dateText(life.carryUntil)}: {final ? `${final.provisional ? '≈ ' : ''}₹ ${fmtRate(final.price)}/kg` : ''} · penalty {usd(life.penaltyUsd)}</small></span>
}

function DeleteDialog({ title, message, onConfirm, onClose }) {
  return <Dialog labelId="bk-del-title" onClose={onClose}>
    <DialogHead icon="trash" danger eyebrow="Delete entry" title={title} id="bk-del-title" subtitle={message} />
    <div className="cd-dialog-actions"><button className="cd-button" type="button" onClick={onClose}>Cancel</button><button className="cd-button is-danger" type="button" onClick={onConfirm}><Icon name="trash" size={16} />Delete</button></div>
  </Dialog>
}

// --- One lifting grid per booking strategy (like the Month Average sheet) ----------------------------------------

function statsOf(group) {
  const bookedKg = round(group.bookings.reduce((sum, booking) => sum + num(booking.tons) * 1000, 0))
  const liftedAgainst = group.coils.filter((coil) => coil.pndlId).reduce((sum, coil) => sum + num(coil.kg), 0)
  const linked = group.coils.filter((coil) => !coil.pndlId).reduce((sum, coil) => sum + num(coil.kg), 0)
  const gains = group.coils.map((coil) => (coil.sellingPrice !== '' && coil.sellingPrice != null && coil.settledPrice ? round((num(coil.sellingPrice) - num(coil.settledPrice)) * num(coil.kg), 2) : null))
  return { bookedKg, liftedAgainst, linked, balance: round(bookedKg - liftedAgainst), gains, totalGain: round(gains.reduce((sum, value) => sum + (value || 0), 0), 2), hasGain: gains.some((value) => value !== null) }
}
const money = (value) => `${value < 0 ? '-' : value > 0 ? '+' : ''}₹${fmtRate(Math.abs(value))}`

function StrategyGrid({ group, permissions, onAdd, onEdit, onDelete, onUnlink }) {
  const { bookedKg, liftedAgainst, linked, balance, gains, totalGain, hasGain } = statsOf(group)
  const progress = bookedKg > 0 ? Math.min(100, (liftedAgainst / bookedKg) * 100) : 0

  return <div className="cd-sg">
    <div className="cd-sg-head">
      <div><p className="cd-eyebrow">Lifted coils</p><h3>{strategyTitle(group.strategy)}</h3></div>
      {permissions.create && group.bookings.length > 0 && <button type="button" className="cd-button is-primary" onClick={onAdd}><Icon name="plus" size={16} />Add lifted coil</button>}
    </div>
    <div className="cd-sg-stats">
      <div className="is-booked"><span>Booked qty</span><b>{fmtKg(bookedKg)}<small>kg</small></b><i>{group.bookings.length} booking{group.bookings.length === 1 ? '' : 's'}</i></div>
      <div><span>Lifted qty</span><b>{fmtKg(liftedAgainst)}<small>kg</small></b><i>{linked ? `+ ${fmtKg(linked)} kg linked from DNPL` : `${Math.round(progress)}% of booked`}</i></div>
      <div className={balance < 0 ? 'is-bad' : balance === 0 && bookedKg > 0 ? 'is-good' : ''}><span>Balance qty</span><b>{fmtKg(balance)}<small>kg</small></b><i>Booked − lifted</i></div>
      <div className={hasGain ? (totalGain >= 0 ? 'is-good' : 'is-bad') : ''}><span>Gain / loss</span><b>{hasGain ? money(totalGain) : '—'}</b><i>{hasGain ? 'Selling − settled price' : 'Add selling prices'}</i></div>
    </div>
    <span className="cd-sg-bar" aria-hidden="true"><i style={{ width: `${progress}%` }} /></span>
    <div className="cd-pr-scroll cd-sg-scroll">
      <table className="cd-pr-table is-list cd-sg-table">
        <thead>
          <tr><th className="is-left">Coil no</th><th>Invoice qty (kg)</th><th className="is-left">Invoice no</th><th className="is-left">Invoice date</th><th>Settled price after discount</th><th className="is-left">Selling date</th><th>Selling price after discount</th><th>Difference qty</th><th>Quantified gain / loss</th><th className="is-left">Remarks</th><th><span className="sr-only">Actions</span></th></tr>
        </thead>
        <tbody>
          {group.coils.length === 0 && <tr><td colSpan={11} className="cd-pr-empty cd-sg-empty">
            <span className="cd-tile"><Icon name="package" size={22} /></span>
            <b>{group.bookings.length ? 'No coils lifted at this strategy yet' : 'No approved booking at this strategy yet'}</b>
            <span>{group.bookings.length ? 'Add a lifted coil to price it at this strategy.' : 'Send a PNDL booking request for it first. Once the approver accepts it, coils can be lifted here.'}</span>
          </td></tr>}
          {group.coils.map((coil, index) => {
            const gain = gains[index]
            return <tr key={coil.id}>
              <th scope="row" className="is-left">{coil.coil || '—'}</th>
              <td className="is-num">{fmtKg(coil.kg)}</td>
              <td className="is-left">{coil.invoiceNo || '—'}</td>
              <td className="is-left">{fmtDate(coil.invoiceDate) || '—'}</td>
              <td className="is-num">{coil.settledPrice ? `${coil.settledProvisional ? '≈ ' : ''}${fmtRate(coil.settledPrice)}` : '—'}</td>
              <td className="is-left">{fmtDate(coil.sellingDate) || '—'}</td>
              <td className="is-num">{coil.sellingPrice !== '' && coil.sellingPrice != null ? fmtRate(coil.sellingPrice) : '—'}</td>
              <td className="is-num">{coil.diffQty !== '' && coil.diffQty != null ? fmtKg(coil.diffQty) : '—'}</td>
              <td className="is-num">{gain === null ? '—' : <span className={`cd-sg-pill ${gain >= 0 ? 'is-good' : 'is-bad'}`}>{money(gain)}</span>}</td>
              <td className="is-left"><span className="cd-sg-remark">{coil.remarks || (coil.pndlId ? '' : 'Linked from DNPL')}</span></td>
              <td className="is-action">
                {!coil.pndlId && permissions.edit && <button type="button" className="cd-icon-button" onClick={() => onUnlink(coil)} aria-label={`Return coil ${coil.coil} to DNPL`} title="Return to DNPL"><Icon name="arrow" size={15} /></button>}
                {permissions.edit && coil.pndlId && <button type="button" className="cd-icon-button" onClick={() => onEdit(coil)} aria-label={`Edit coil ${coil.coil}`} title="Edit"><Icon name="pencil" size={15} /></button>}
                {permissions.delete && <button type="button" className="cd-icon-button is-danger" onClick={() => onDelete(coil)} aria-label={`Delete coil ${coil.coil}`} title="Delete"><Icon name="trash" size={15} /></button>}
              </td>
            </tr>
          })}
        </tbody>
        {group.coils.length > 0 && <tfoot><tr><th className="is-left">Total</th><td className="is-num">{fmtKg(group.coils.reduce((sum, coil) => sum + num(coil.kg), 0))}</td><td colSpan={6} /><td className="is-num">{hasGain ? <span className={`cd-sg-pill ${totalGain >= 0 ? 'is-good' : 'is-bad'}`}>{money(totalGain)}</span> : ''}</td><td colSpan={2} /></tr></tfoot>}
      </table>
    </div>
  </div>
}

/** Booking: approved requirement quantities, PNDL booking requests (approved by the approver), coils lifted at each
 *  booking strategy's price, and DNPL coils that get a price linked through a forecast. */
export default function BookingPage({ permissions, suppliers = [], user }) {
  const toast = useToast()
  const [data] = useProcurement()
  const [market] = useMarket()
  const isApprover = user?.role === 'approver'
  const supplierNames = suppliers.map((supplier) => supplier.name)
  const approved = data.requirements.filter((req) => req.status === 'approved').sort((a, b) => b.month.localeCompare(a.month))
  const [month, setMonth] = useState(approved[0]?.month || '')
  const [tab, setTab] = useState('overview')
  const [dialog, setDialog] = useState(null) // { type, entry?, booking? }
  const [deleting, setDeleting] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [gridKey, setGridKey] = useState('')
  const [gridMonth, setGridMonth] = useState('')
  const [selected, setSelected] = useState([]) // DNPL coil ids chosen for price linking
  const req = approved.find((item) => item.month === month) || approved[0]
  const activeMonth = req?.month || ''

  // --- price engine, using the LME / SBI TT history and the supplier's terms ---
  const ctx = useMemo(() => makeContext(market), [market])
  const termsOf = (name, date) => termsFor(suppliers.find((supplier) => supplier.name === name), date)
  const settledFor = ({ supplier, pricingType, pricingMonth, periodFrom, periodTo, refDate }) => {
    const terms = termsOf(supplier, refDate)
    if (pricingType === 'Period Average' && periodFrom && periodTo) {
      const days = weekdays(periodFrom, periodTo)
      const prices = (days.length ? days : [periodFrom]).map((day) => priceKg(ctx, day, 'Period Average', terms, true))
      return { price: prices.reduce((sum, value) => sum + value, 0) / prices.length, provisional: (days.length ? days : [periodFrom]).some((day) => day > ctx.lastDate) }
    }
    return strategyPrice(ctx, pricingType, pricingMonth || activeMonth, refDate, terms, true)
  }
  const sellingDefault = (supplier, date) => previousFortnightPrice(ctx, date, termsOf(supplier, date))
  const forecast = (supplier, date, price) => forecastStrategies(ctx, date, price, termsOf(supplier, date))

  // --- data for the active month ---
  const totals = useMemo(() => bookedTotals(data.bookings, activeMonth), [data.bookings, activeMonth])
  const monthEntries = data.bookings.filter((entry) => entry.month === activeMonth)
  const bookings = monthEntries.filter((entry) => entry.kind === 'pndl')
  const coils = monthEntries.filter((entry) => entry.kind === 'dnpl')
  const unpriced = coils.filter((coil) => !coil.pndlId && !coil.strategyType)
  // The DNPL register lists every lifted coil (like the DNPL Coil Details sheet), oldest invoice first.
  const coilRows = [...coils].sort((a, b) => `${a.invoiceDate || ''} ${a.coil || ''}`.localeCompare(`${b.invoiceDate || ''} ${b.coil || ''}`))
  const awaitingCount = bookings.filter((entry) => entry.status === 'pending').length

  const units = (req?.rows || []).map((row) => {
    const key = unitKey(row.division, row.size)
    const approvedQty = row.approvedFinal !== undefined && row.approvedFinal !== '' ? num(row.approvedFinal) : calcRow(row, totals).final
    const booked = totals.gross[key] || 0
    const awaiting = totals.awaiting[key] || 0
    return { row, label: unitLabel(row.division, row.size), approvedQty, booked, awaiting, lifted: totals.liftedUnit[key] || 0, pending: totals.pndl[key] || 0, unpriced: totals.dnpl[key] || 0, left: round(approvedQty - booked - awaiting) }
  })
  const sum = (pick) => round(units.reduce((total, unit) => total + pick(unit), 0))

  // --- lift / link deadlines, carry-forward penalty and the month-end final price ---
  const allCoils = data.bookings.filter((entry) => entry.kind === 'dnpl')
  const lifeOf = (entry) => lifecycle(entry, allCoils)
  const finalFor = (entry, life) => (life.stage === 'closed-out'
    ? { price: priceKg(ctx, life.carryUntil, 'LME CSP', termsOf(entry.supplier, life.carryUntil), true), lme: ctx.value(life.carryUntil).lme, provisional: life.carryUntil > ctx.lastDate }
    : null)
  const approvedBookings = bookings.filter((entry) => isApproved(entry))
  const lives = approvedBookings.map(lifeOf)
  const penaltyTotal = round(lives.reduce((total, life) => total + life.penaltyUsd, 0), 2)
  const carriedCount = lives.filter((life) => life.stage === 'carry-forward').length
  const closedCount = lives.filter((life) => life.stage === 'closed-out').length
  const dueSoon = lives.filter((life) => life.stage === 'on-time' && life.pending > 0 && life.daysLeft >= 0 && life.daysLeft <= 5).length
  const approvedTotal = sum((unit) => unit.approvedQty)
  const pndlTotal = sum((unit) => unit.pending)
  const dnplTotal = sum((unit) => unit.unpriced)
  const diffTotal = round(pndlTotal - dnplTotal)
  const sd = data.sd[activeMonth] ?? ''

  // --- strategy grids: approved bookings and priced coils, grouped by strategy ---
  const groups = useMemo(() => {
    const map = new Map()
    const ensure = (strategy) => { const key = strategyKey(strategy); if (!map.has(key)) map.set(key, { key, strategy, bookings: [], coils: [] }); return map.get(key) }
    // The grids cover the selected booking month and the month before it (for example December and November),
    // and every strategy of those two months always has a grid, even before anything is booked.
    const [year, monthNumber] = (activeMonth || '1970-01').split('-').map(Number)
    const before = new Date(year, monthNumber - 2, 1)
    const previous = `${before.getFullYear()}-${String(before.getMonth() + 1).padStart(2, '0')}`
    const shown = [activeMonth, previous]
    shown.forEach((pricingMonth) => FORECAST_STRATEGIES.forEach((pricingType) => ensure({ pricingMonth, pricingType, periodFrom: '', periodTo: '' })))
    data.bookings.filter((entry) => entry.month === activeMonth && entry.kind === 'pndl' && isApproved(entry)).forEach((entry) => ensure({ pricingMonth: entry.pricingMonth || entry.month, pricingType: entry.pricingType, periodFrom: entry.periodFrom || '', periodTo: entry.periodTo || '' }).bookings.push(entry))
    data.bookings.filter((entry) => entry.month === activeMonth && entry.kind === 'dnpl').forEach((coil) => { const strategy = coilStrategy(coil, data.bookings); if (strategy) ensure(strategy).coils.push(coil) })
    const order = [...FORECAST_STRATEGIES, 'Period Average']
    return [...map.values()].filter((group) => shown.includes(group.strategy.pricingMonth)).sort((a, b) => b.strategy.pricingMonth.localeCompare(a.strategy.pricingMonth) || order.indexOf(a.strategy.pricingType) - order.indexOf(b.strategy.pricingType) || a.key.localeCompare(b.key))
  }, [data.bookings, activeMonth])
  const groupMonths = [...new Set(groups.map((group) => group.strategy.pricingMonth))]
  const shownMonth = groupMonths.includes(gridMonth) ? gridMonth : groupMonths[0]
  const monthGroups = groups.filter((group) => group.strategy.pricingMonth === shownMonth)
  const activeGroup = monthGroups.find((group) => group.key === gridKey) || monthGroups[0]
  const pricedCount = groups.reduce((total, group) => total + group.coils.length, 0)

  const bookingOptionsFor = (group) => bookings.filter((entry) => isApproved(entry)).filter((entry) => !group || strategyKey({ pricingMonth: entry.pricingMonth || entry.month, pricingType: entry.pricingType, periodFrom: entry.periodFrom || '', periodTo: entry.periodTo || '' }) === group.key).map((entry) => ({
    id: entry.id, supplier: entry.supplier, pricingMonth: entry.pricingMonth || entry.month, pricingType: entry.pricingType, periodFrom: entry.periodFrom, periodTo: entry.periodTo, month: entry.month, pricingMonthKey: entry.pricingMonth,
    label: `${entry.supplier} · ${pricingText(entry)} · ${unitLabel(entry.division, entry.size)}`, availableKg: round(num(entry.tons) * 1000 - (totals.lifted[entry.id] || 0) * 1000),
  }))
  const optionsWithOwn = (group, editing) => bookingOptionsFor(group).map((option) => (editing?.pndlId === option.id ? { ...option, availableKg: round(option.availableKg + num(editing.kg)) } : option))
  const unitsLeft = units.map((unit) => ({ division: unit.row.division, size: unit.row.size, label: unit.label, left: unit.left }))

  // --- mutations ---
  const mutate = (updater) => setProcurement((state) => ({ ...state, bookings: updater(state.bookings) }))
  const stamp = () => new Date().toISOString()

  function saveBooking(input) {
    const editing = dialog.entry
    const { allocations, ...shared } = input
    const status = isApprover ? 'approved' : 'pending'
    const meta = { status, requestedBy: user.name, requestedAt: stamp(), reviewedBy: isApprover ? user.name : '', reviewedAt: isApprover ? stamp() : '', note: '' }
    mutate((list) => editing
      ? list.map((item) => (item.id === editing.id ? { ...item, ...shared, ...allocations[0], ...meta } : item))
      : [...list, ...allocations.map((part) => ({ id: makeId(), month: activeMonth, kind: 'pndl', ...shared, ...part, ...meta }))])
    setDialog(null)
    const totalTons = round(allocations.reduce((total, part) => total + num(part.tons), 0))
    toast.show({ tone: 'success', title: isApprover ? 'Booking added' : 'Sent for approval', message: `${shared.supplier} · ${fmt(totalTons, 3)} T${isApprover ? ' booked.' : ' is waiting for the approver.'}` })
  }

  function review(entry, status, note = '') {
    mutate((list) => list.map((item) => (item.id === entry.id ? { ...item, status, reviewedBy: user.name, reviewedAt: stamp(), note } : item)))
    setRejecting(null)
    toast.show({ tone: status === 'approved' ? 'success' : 'danger', title: status === 'approved' ? 'Booking approved' : 'Booking rejected', message: `${entry.supplier} · ${fmt(num(entry.tons), 3)} T ${status === 'approved' ? 'now counts in PNDL.' : 'stays out of PNDL.'}` })
  }

  function saveCoil(values) {
    const editing = dialog.entry
    // Payment tracking needs the date the price was linked: a booking's date for coils lifted against it.
    const source = values.pndlId ? bookings.find((item) => item.id === values.pndlId) : null
    const extra = source && !editing ? { linkedOn: bookingDateOf(source) } : {}
    mutate((list) => (editing ? list.map((item) => (item.id === editing.id ? { ...item, ...values } : item)) : [...list, { id: makeId(), month: activeMonth, kind: 'dnpl', ...values, ...extra }]))
    setDialog(null)
    toast.show({ tone: 'success', title: editing ? 'Coil updated' : dialog.type === 'lift' ? 'Coil lifted' : 'Coil added to DNPL', message: `${values.coil} · ${fmtKg(values.kg)} kg.` })
  }

  function linkPrice({ strategyType, sellingDate, sellingPrice }) {
    const ids = new Set(selected)
    const pricingMonth = sellingDate.slice(0, 7)
    mutate((list) => list.map((item) => {
      if (!ids.has(item.id)) return item
      const settled = settledFor({ supplier: item.supplier, pricingType: strategyType, pricingMonth, refDate: sellingDate })
      return { ...item, strategyType, strategyMonth: pricingMonth, linkedOn: todayIso(), sellingDate, sellingPrice: round(sellingPrice, 2), settledPrice: round(settled.price, 2), settledProvisional: settled.provisional, remarks: strategyTitle({ pricingMonth, pricingType: strategyType }) }
    }))
    setDialog(null)
    setSelected([])
    setGridMonth(pricingMonth)
    setGridKey(strategyKey({ pricingMonth, pricingType: strategyType, periodFrom: '', periodTo: '' }))
    setTab('lifted')
    toast.show({ tone: 'success', title: 'Price linked', message: `${ids.size} coil${ids.size === 1 ? '' : 's'} moved to the ${strategyTitle({ pricingMonth, pricingType: strategyType })} grid.` })
  }

  function unlink(coil) {
    mutate((list) => list.map((item) => (item.id === coil.id ? { ...item, strategyType: '', strategyMonth: '', sellingDate: '', sellingPrice: '', settledPrice: '', settledProvisional: false, remarks: '' } : item)))
    toast.show({ tone: 'success', title: 'Back in DNPL', message: `Coil ${coil.coil} has no price linked again.` })
  }

  function remove(entry) {
    mutate((list) => list.filter((item) => item.id !== entry.id))
    setDeleting(null)
    setSelected((current) => current.filter((id) => id !== entry.id))
    toast.show({ tone: 'danger', title: 'Entry deleted', message: `${entry.kind === 'dnpl' && entry.coil ? `Coil ${entry.coil}` : entry.supplier} · ${fmt(num(entry.tons), 3)} T was removed.` })
  }

  const tabs = [
    { id: 'overview', label: 'Overview', count: units.length },
    { id: 'pndl', label: 'PNDL', count: bookings.length, alert: awaitingCount },
    { id: 'lifted', label: 'Lifted · by strategy', count: pricedCount },
    { id: 'dnpl', label: 'DNPL', count: coils.length },
  ]
  const toggleSelect = (id) => setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  const selectedCoils = unpriced.filter((coil) => selected.includes(coil.id))
  const allSelected = unpriced.length > 0 && unpriced.every((coil) => selected.includes(coil.id))

  return <div className="cd-st cd-pr">
    <header className="cd-st-head">
      <span className="cd-tile"><Icon name="receipt" size={22} /></span>
      <div>
        <p className="cd-eyebrow">Procurement planning</p>
        <h1>Booking (PNDL &amp; DNPL)</h1>
        <p className="cd-subtitle">Approved quantities, booked by division.</p>
      </div>
    </header>

    {!req ? <div className="cd-pr-body"><div className="cd-card cd-pr-blank"><span className="cd-tile"><Icon name="clock" size={22} /></span><h2>Nothing to book yet</h2><p>Quantities appear here once the approver approves a monthly requirement.</p></div></div> : <div className="cd-pr-body">
      <div className="cd-pr-toolbar">
        <div className="cd-pr-month">
          <label htmlFor="bk-select">Month</label>
          <select id="bk-select" className="cd-pr-select" value={activeMonth} onChange={(event) => { setMonth(event.target.value); setSelected([]) }}>
            {approved.map((item) => <option key={item.id} value={item.month}>{monthLabel(item.month)}</option>)}
          </select>
          <span className="cd-pr-badge is-good"><i aria-hidden="true" />Requirement approved{req.decidedBy ? ` by ${req.decidedBy}` : ''}{req.decidedAt ? ` · ${formatStamp(req.decidedAt)}` : ''}</span>
          {awaitingCount > 0 && <span className="cd-pr-badge is-warn"><i aria-hidden="true" />{awaitingCount} booking{awaitingCount === 1 ? '' : 's'} awaiting approval</span>}
        </div>
      </div>

      <div className="cd-pr-stats cd-pr-kpis">
        <div><span>Approved qty</span><b>{fmt(approvedTotal)}<small>T</small></b></div>
        <div className="is-accent"><span>PNDL · pending</span><b>{fmt(pndlTotal)}<small>T</small></b></div>
        <div className="is-accent"><span>DNPL · unpriced</span><b>{fmt(dnplTotal)}<small>T</small></b></div>
        <div className={diffTotal < 0 ? 'is-bad' : 'is-good'}><span>PNDL − DNPL</span><b>{diffTotal > 0 ? '+' : ''}{fmt(diffTotal)}<small>T</small></b></div>
        <label className="cd-pr-kpi-input"><span>Available for SD</span>
          <span className="cd-pr-sdwrap"><input type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" value={sd} readOnly={!permissions.edit} onChange={(event) => { const value = decimalOnly(event.target.value); setProcurement((state) => ({ ...state, sd: { ...state.sd, [activeMonth]: value } })) }} /><small>T</small></span>
        </label>
      </div>

      <section className="cd-card cd-pr-sheetcard" aria-label="Booking">
        <div className="cd-pr-tabbar">
          <div className="cd-pr-ptabs" role="tablist" aria-label="Booking views">
            {tabs.map((item) => <button key={item.id} type="button" role="tab" id={`bk-tab-${item.id}`} aria-selected={tab === item.id} aria-controls="bk-panel" className={tab === item.id ? 'is-selected' : ''} onClick={() => setTab(item.id)}>{item.label}<b>{item.count}</b>{item.alert ? <i className="cd-pr-dot" title={`${item.alert} awaiting approval`} /> : null}</button>)}
          </div>
          {tab === 'pndl' && permissions.create && <button type="button" className="cd-button is-primary" onClick={() => setDialog({ type: 'pndl' })}><Icon name="plus" size={16} />Add booking request</button>}
          {tab === 'dnpl' && <div className="cd-pr-tabactions">
            {permissions.create && <button type="button" className="cd-button" onClick={() => setDialog({ type: 'dnpl' })}><Icon name="plus" size={16} />Lift a coil</button>}
            {permissions.edit && <button type="button" className="cd-button is-primary" disabled={!selectedCoils.length} onClick={() => setDialog({ type: 'link' })}><Icon name="trend" size={16} />Link price{selectedCoils.length ? ` (${selectedCoils.length})` : ''}</button>}
          </div>}
        </div>

        <div className="cd-pr-scroll" role="tabpanel" id="bk-panel" aria-labelledby={`bk-tab-${tab}`}>
          {tab === 'overview' && <table className="cd-pr-table is-list">
            <thead><tr><th className="is-left">Unit</th><th>Approved qty</th><th>Booked (PNDL)</th><th>Awaiting approval</th><th>Lifted at price</th><th>Pending PNDL</th><th>DNPL unpriced</th><th>Left to book</th><th className="is-left">Booked</th></tr></thead>
            <tbody>
              {units.length === 0 && <tr><td colSpan={9} className="cd-pr-empty">This requirement has no units.</td></tr>}
              {units.map((unit) => {
                const pct = unit.approvedQty > 0 ? Math.min(100, (unit.booked / unit.approvedQty) * 100) : 0
                return <tr key={unit.row.id}>
                  <th scope="row" className="is-left">{unit.label}</th>
                  <td className="is-num is-strong">{fmt(unit.approvedQty)}</td>
                  <td className="is-num">{fmt(unit.booked)}</td>
                  <td className="is-num">{unit.awaiting ? fmt(unit.awaiting) : '—'}</td>
                  <td className="is-num">{fmt(unit.lifted, 3)}</td>
                  <td className={`is-num ${unit.pending < 0 ? 'is-bad' : ''}`}>{fmt(unit.pending, 3)}</td>
                  <td className="is-num">{fmt(unit.unpriced, 3)}</td>
                  <td className={`is-num is-strong ${unit.left < 0 ? 'is-bad' : ''}`}>{fmt(unit.left)}</td>
                  <td className="is-left cd-pr-progresscell"><span className="cd-pr-track" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span><em>{Math.round(pct)}%</em></td>
                </tr>
              })}
            </tbody>
            {units.length > 0 && <tfoot><tr><th className="is-left">Total</th><td className="is-num">{fmt(approvedTotal)}</td><td className="is-num">{fmt(sum((unit) => unit.booked))}</td><td className="is-num">{fmt(sum((unit) => unit.awaiting))}</td><td className="is-num">{fmt(sum((unit) => unit.lifted), 3)}</td><td className="is-num">{fmt(pndlTotal, 3)}</td><td className="is-num">{fmt(dnplTotal, 3)}</td><td className="is-num">{fmt(sum((unit) => unit.left))}</td><td /></tr></tfoot>}
          </table>}

          {tab === 'pndl' && <>
            <div className="cd-dl-summary">
              <p className="cd-dl-rule"><Icon name="clock" size={16} /><span>Booked on or before the <b>{CUTOFF_DAY}th</b>: lift and link the price by that month's last day. Booked after the {CUTOFF_DAY}th: by next month's last day. Quantity not done in time pays <b>${CF_PENALTY_USD_PER_MT}/MT</b> and carries forward one more month; after that, the LME closing price on that month's last day is the final price.</span></p>
              {(dueSoon > 0 || carriedCount > 0 || closedCount > 0 || penaltyTotal > 0) && <div className="cd-dl-chips">
                {dueSoon > 0 && <span className="is-warn"><b>{dueSoon}</b> due within 5 days</span>}
                {carriedCount > 0 && <span className="is-warn"><b>{carriedCount}</b> carried forward</span>}
                {closedCount > 0 && <span className="is-bad"><b>{closedCount}</b> closed at month-end price</span>}
                {penaltyTotal > 0 && <span className="is-bad">Penalty <b>${fmtRate(penaltyTotal)}</b></span>}
              </div>}
            </div>
            <table className="cd-pr-table is-list">
            <thead><tr><th className="is-left">SI.No</th><th className="is-left">Supplier</th><th className="is-left">Status</th><th>Booked (T)</th><th>Lifted (T)</th><th>Balance (T)</th><th className="is-left">Booked on</th><th className="is-left">Lift / link by</th><th className="is-left">Deadline status</th><th className="is-left">Pricing</th><th>Unit rate in ₹</th><th className="is-left">Qty belongs to unit</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {bookings.length === 0 && <tr><td colSpan={10} className="cd-pr-empty">No booking requests for this month yet.</td></tr>}
              {bookings.map((entry, index) => {
                const live = isApproved(entry)
                const lifted = totals.lifted[entry.id] || 0
                const balance = round(num(entry.tons) - lifted)
                return <tr key={entry.id}>
                  <td className="is-left is-index">{index + 1}</td>
                  <th scope="row" className="is-left">{entry.supplier}</th>
                  <td className="is-left"><StatusBadge status={entry.status} />{entry.status === 'rejected' && entry.note ? <small className="cd-pr-reason" title={entry.note}>{entry.note}</small> : null}</td>
                  <td className="is-num">{fmt(num(entry.tons), 3)}</td>
                  <td className="is-num">{live ? (lifted ? fmt(lifted, 3) : '—') : '—'}</td>
                  <td className={`is-num is-strong ${balance < 0 ? 'is-bad' : ''}`}>{live ? fmt(balance, 3) : '—'}</td>
                  <td className="is-left">{dateText(bookingDateOf(entry))}</td>
                  <td className="is-left">{live ? dateText(lifeOf(entry).deadline) : '—'}</td>
                  <td className="is-left">{live ? <DeadlineBadge life={lifeOf(entry)} final={finalFor(entry, lifeOf(entry))} /> : '—'}</td>
                  <td className="is-left">{pricingText(entry)}</td>
                  <td className="is-num">{num(entry.rate) > 0 ? fmtRate(num(entry.rate)) : '—'}</td>
                  <td className="is-left"><span className="cd-pr-unit">{unitLabel(entry.division, entry.size)}</span></td>
                  <td className="is-action">
                    {isApprover && entry.status === 'pending' && <>
                      <button type="button" className="cd-icon-button is-good" onClick={() => review(entry, 'approved')} aria-label={`Approve ${entry.supplier} booking`} title="Approve"><Icon name="check" size={15} /></button>
                      <button type="button" className="cd-icon-button is-danger" onClick={() => setRejecting(entry)} aria-label={`Reject ${entry.supplier} booking`} title="Reject"><Icon name="close" size={15} /></button>
                    </>}
                    {permissions.edit && <button type="button" className="cd-icon-button" onClick={() => setDialog({ type: 'pndl', entry })} aria-label={`Edit ${entry.supplier} booking`} title="Edit"><Icon name="pencil" size={15} /></button>}
                    {permissions.delete && <button type="button" className="cd-icon-button is-danger" onClick={() => setDeleting(entry)} aria-label={`Delete ${entry.supplier} booking`} title="Delete"><Icon name="trash" size={15} /></button>}
                  </td>
                </tr>
              })}
            </tbody>
            {bookings.length > 0 && <tfoot><tr><td /><th className="is-left" colSpan={2}>Approved bookings</th><td className="is-num">{fmt(sum((unit) => unit.booked), 3)}</td><td className="is-num">{fmt(sum((unit) => unit.lifted), 3)}</td><td className="is-num">{fmt(pndlTotal, 3)}</td><td colSpan={7} /></tr></tfoot>}
          </table></>}

          {tab === 'lifted' && (groups.length === 0
            ? <p className="cd-pr-empty">No approved bookings yet. Once the approver accepts a PNDL booking, its strategy grid appears here.</p>
            : <>
              <div className="cd-sg-picker">
                <div className="cd-sg-months" role="tablist" aria-label="Pricing month">
                  {groupMonths.map((value) => <button key={value} type="button" role="tab" aria-selected={shownMonth === value} className={shownMonth === value ? 'is-selected' : ''} onClick={() => { setGridMonth(value); setGridKey('') }}>{monthLabel(value)}</button>)}
                </div>
                <div className="cd-sg-cards" role="tablist" aria-label="Booking strategies">
                  {monthGroups.map((group) => {
                    const stats = statsOf(group)
                    const pct = stats.bookedKg > 0 ? Math.min(100, (stats.liftedAgainst / stats.bookedKg) * 100) : 0
                    return <button key={group.key} type="button" role="tab" aria-selected={activeGroup?.key === group.key} className={`cd-sg-card ${activeGroup?.key === group.key ? 'is-selected' : ''}`} onClick={() => setGridKey(group.key)}>
                      <strong>{group.strategy.pricingType === 'MASP' ? 'Month Average' : group.strategy.pricingType === 'Period Average' ? strategyTitle(group.strategy).replace('Period Average ', '') && 'Period Average' : group.strategy.pricingType}</strong>
                      <span className="cd-sg-card-qty">{stats.bookedKg ? <><b>{fmtKg(stats.liftedAgainst)}</b> / {fmtKg(stats.bookedKg)} kg</> : 'No booking yet'}</span>
                      <span className="cd-sg-card-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                      <em>{group.coils.length} coil{group.coils.length === 1 ? '' : 's'}</em>
                    </button>
                  })}
                </div>
              </div>
              {activeGroup && <StrategyGrid key={activeGroup.key} group={activeGroup} permissions={permissions}
                onAdd={() => setDialog({ type: 'lift', booking: activeGroup })}
                onEdit={(coil) => setDialog({ type: 'lift', entry: coil, booking: activeGroup })}
                onDelete={(coil) => setDeleting(coil)} onUnlink={unlink} />}
            </>)}

          {tab === 'dnpl' && <table className="cd-pr-table is-list">
            <thead><tr><th className="is-left cd-pr-check"><input type="checkbox" checked={allSelected} disabled={!unpriced.length || !permissions.edit} onChange={() => setSelected(allSelected ? [] : unpriced.map((coil) => coil.id))} aria-label="Select all unpriced coils" /></th><th className="is-left">Supplier</th><th className="is-left">Invoice no</th><th className="is-left">Invoice date</th><th className="is-left">Coil details</th><th>Qty in Kg's</th><th>Total qty in tons</th><th className="is-left">Unit</th><th className="is-left">Price</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {coilRows.length === 0 && <tr><td colSpan={10} className="cd-pr-empty">No coils lifted yet. Every coil you lift, against a booking or on its own, is listed here.</td></tr>}
              {coilRows.map((coil) => {
                const strategy = coilStrategy(coil, data.bookings)
                const isPriced = Boolean(strategy)
                return <tr key={coil.id} className={`${selected.includes(coil.id) ? 'is-selected' : ''} ${isPriced ? 'is-linked' : ''}`}>
                  <td className="is-left cd-pr-check">{isPriced
                    ? <span className="cd-pr-linked" title="Price already linked" role="img" aria-label={`Coil ${coil.coil}: price already linked`}><Icon name="checkCircle" size={20} /></span>
                    : <input type="checkbox" checked={selected.includes(coil.id)} disabled={!permissions.edit} onChange={() => toggleSelect(coil.id)} aria-label={`Select coil ${coil.coil}`} />}</td>
                  <th scope="row" className="is-left">{coil.supplier}</th>
                  <td className="is-left">{coil.invoiceNo || '—'}</td>
                  <td className="is-left">{fmtDate(coil.invoiceDate) || '—'}</td>
                  <td className="is-left">{coil.coil || '—'}</td>
                  <td className="is-num">{coil.kg ? fmtKg(coil.kg) : '—'}</td>
                  <td className="is-num is-strong">{fmt(num(coil.tons), 3)}</td>
                  <td className="is-left"><span className="cd-pr-unit">{unitLabel(coil.division, coil.size)}</span></td>
                  <td className="is-left">{isPriced ? <span className="cd-pr-badge is-good"><i aria-hidden="true" />{strategyTitle(strategy)}</span> : <span className="cd-pr-badge is-warn"><i aria-hidden="true" />Not priced</span>}</td>                  <td className="is-action">
                    {permissions.edit && <button type="button" className="cd-icon-button" onClick={() => setDialog(coil.pndlId ? { type: 'lift', entry: coil } : { type: 'dnpl', entry: coil })} aria-label={`Edit coil ${coil.coil}`} title="Edit"><Icon name="pencil" size={15} /></button>}
                    {permissions.delete && <button type="button" className="cd-icon-button is-danger" onClick={() => setDeleting(coil)} aria-label={`Delete coil ${coil.coil}`} title="Delete"><Icon name="trash" size={15} /></button>}
                  </td>
                </tr>
              })}
            </tbody>
            {coilRows.length > 0 && <tfoot><tr><td /><th className="is-left" colSpan={4}>Total lifted{unpriced.length ? ` · ${unpriced.length} not priced yet` : ''}</th><td className="is-num">{fmtKg(coilRows.reduce((total, coil) => total + num(coil.kg), 0))}</td><td className="is-num">{fmt(round(coilRows.reduce((total, coil) => total + num(coil.tons), 0)), 3)}</td><td colSpan={3} /></tr></tfoot>}
          </table>}
        </div>
      </section>
    </div>}

    {dialog?.type === 'pndl' && <PndlDialog month={activeMonth} entry={dialog.entry} suppliers={supplierNames} unitsLeft={unitsLeft} isApprover={isApprover} onSave={saveBooking} onClose={() => setDialog(null)} />}
    {dialog?.type === 'lift' && <CoilDialog mode="lift" month={activeMonth} entry={dialog.entry} suppliers={supplierNames} bookingOptions={optionsWithOwn(dialog.booking, dialog.entry)} lockedBooking={!dialog.entry && dialog.booking?.bookings.length === 1 ? dialog.booking.bookings[0].id : ''} settledFor={settledFor} sellingDefault={sellingDefault} onSave={saveCoil} onClose={() => setDialog(null)} />}
    {dialog?.type === 'dnpl' && <CoilDialog mode="dnpl" month={activeMonth} entry={dialog.entry} suppliers={supplierNames} bookingOptions={[]} settledFor={settledFor} sellingDefault={sellingDefault} onSave={saveCoil} onClose={() => setDialog(null)} />}
    {dialog?.type === 'link' && <LinkDialog coils={selectedCoils} sellingDefault={sellingDefault} forecast={forecast} onLink={linkPrice} onClose={() => setDialog(null)} />}
    {rejecting && <RejectDialog entry={rejecting} onReject={(note) => review(rejecting, 'rejected', note)} onClose={() => setRejecting(null)} />}
    {deleting && <DeleteDialog title={deleting.kind === 'dnpl' ? `Delete coil ${deleting.coil || ''}?` : `Delete ${deleting.supplier} · ${fmt(num(deleting.tons), 3)} T?`} message="This entry will be removed and the totals will update." onConfirm={() => remove(deleting)} onClose={() => setDeleting(null)} />}
  </div>
}
