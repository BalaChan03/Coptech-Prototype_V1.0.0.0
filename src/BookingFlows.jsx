import { useState } from 'react'
import DatePicker from './DatePicker.jsx'
import GuidedFlow from './GuidedFlow.jsx'
import Icon from './Icon.jsx'
import { BOOKING_GROUPS, CF_PENALTY_USD_PER_MT, CUTOFF_DAY, PRICING_TYPES, deadlinesFor, decimalOnly, fmt, fmtDate, fmtKg, fmtRate, groupOf, loadMasterLists, monthLabel, num, periodText, pricingText, round, strategyTitle, todayIso, unitLabel } from './procurement.js'
import { FORECAST_STRATEGIES } from './pricing.js'
import { dateText } from './market.js'

const strategyLabel = (name) => (name === 'MASP' ? 'Month Average (MASP)' : name)
const STRATEGY_HINT = {
  MASP: 'Average of the whole month’s prices.', '1st Fortnight': 'Average of the 1st to 15th.', '2nd Fortnight': 'Average of the 16th to month end.',
  Spot: 'The price on the day.', 'LME CSP': 'LME closing settlement price.', 'Period Average': 'Average between two dates you choose.',
}
const supplierQuestion = (names, section, help) => ({
  key: 'supplier', section, label: 'Supplier', question: 'Which supplier is this with?', help, requiredMessage: 'Choose the supplier.',
  ...(names.length ? { type: 'select', options: names.map((name) => ({ value: name, label: name })), placeholder: 'Choose supplier…' } : { type: 'text', placeholder: 'Supplier name' }),
})

// --- Book PNDL ------------------------------------------------------------------------------------------------

const MAX_BOOKINGS = 10
const newBooking = (supplier = '') => ({ id: Math.random().toString(36).slice(2, 9), group: '', qty: '', supplier, type: 'MASP', from: '', to: '', month: '', rate: '' })

/** PNDL booking requests: pick the date once, then fill in any number of bookings side by side on one screen. */
export function PndlFlow({ month, suppliers, unitsLeft, isApprover, onSave, onClose }) {
  const year = new Date().getFullYear()
  const months = [...new Set([...Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`), month])].sort()
  const leftOf = (group) => round(unitsLeft.filter((unit) => groupOf(unit.division) === group && unit.left > 0).reduce((sum, unit) => sum + unit.left, 0))
  const [initial] = useState(() => ({ date: todayIso(), rows: [newBooking()] }))

  const monthOf = (row) => row.month || month
  // Tons left for a booking's division after the bookings above it in this request.
  const leftFor = (d, index) => round(leftOf(d.rows[index].group) - d.rows.reduce((sum, row, j) => (j < index && row.group === d.rows[index].group ? sum + quantityOf(d, j) : sum), 0))
  const quantityOf = (d, index) => (d.rows[index].qty ? num(d.rows[index].qty) : leftFor(d, index))
  const pricingOf = (row) => pricingText({ month, pricingMonth: monthOf(row), pricingType: row.type, periodFrom: row.from, periodTo: row.to })
  const rowError = (d, index) => {
    const row = d.rows[index]
    if (!row.group) return 'Choose the division.'
    if (leftFor(d, index) <= 0) return `Nothing is left to book for ${row.group}.`
    if (quantityOf(d, index) <= 0) return 'Enter the quantity to book.'
    if (quantityOf(d, index) > leftFor(d, index)) return `Only ${fmt(leftFor(d, index), 3)} MT is left to book for ${row.group}.`
    if (!row.supplier.trim()) return 'Choose the supplier.'
    if (row.type === 'Period Average') {
      if (!row.from || !row.to) return 'Choose the pricing period dates.'
      if (row.to < row.from) return 'The period end must be on or after its start.'
    }
    return ''
  }
  const totalTons = (d) => round(d.rows.reduce((sum, _row, index) => sum + quantityOf(d, index), 0))

  const sections = [
    { id: 'dates', label: 'Booking date', icon: 'calendar', summary: 'Applies to all' },
    { id: 'bookings', label: 'Bookings', icon: 'receipt', summary: 'Fill in several at once' },
  ]

  function BookingsQuestion({ draft, setDraft, inputRef, error }) {
    const patch = (id, change) => setDraft((previous) => ({ ...previous, rows: previous.rows.map((row) => (row.id === id ? { ...row, ...change } : row)) }))
    const field = (label, control) => <label className="cd-pf-field"><span>{label}</span>{control}</label>
    return <>
      <ul className="cd-pf-lines">
        {draft.rows.map((row, index) => {
          const problem = error ? rowError(draft, index) : ''
          const left = row.group ? leftFor(draft, index) : null
          const period = row.type === 'Period Average'
          return <li key={row.id} className={`cd-pf-line ${problem ? 'is-invalid' : ''}`}>
            <div className="cd-pf-line-head">
              <strong>Booking {index + 1}</strong>
              {left !== null && <span>{fmt(left, 3)} MT left for {row.group}</span>}
              {draft.rows.length > 1 && <button type="button" className="cd-icon-button is-danger" onClick={() => setDraft((previous) => ({ ...previous, rows: previous.rows.filter((item) => item.id !== row.id) }))} aria-label={`Remove booking ${index + 1}`} title="Remove"><Icon name="trash" size={15} /></button>}
            </div>
            <div className="cd-pf-line-grid">
              {field('Division', <select ref={index === 0 ? inputRef : undefined} className="cd-pr-select" value={row.group} onChange={(event) => patch(row.id, { group: event.target.value })}><option value="">Choose…</option>{BOOKING_GROUPS.map((group) => <option key={group.id} value={group.id}>{group.label}</option>)}</select>)}
              {field('Quantity (MT)', <input className="cd-pr-select" type="text" inputMode="decimal" autoComplete="off" placeholder={left ? `All ${fmt(left, 3)}` : '0.00'} value={row.qty} onChange={(event) => patch(row.id, { qty: decimalOnly(event.target.value) })} />)}
              {field('Supplier', suppliers.length
                ? <select className="cd-pr-select" value={row.supplier} onChange={(event) => patch(row.id, { supplier: event.target.value })}><option value="">Choose…</option>{suppliers.map((name) => <option key={name}>{name}</option>)}</select>
                : <input className="cd-pr-select" type="text" value={row.supplier} onChange={(event) => patch(row.id, { supplier: event.target.value })} />)}
              {field('Price strategy', <select className="cd-pr-select" value={row.type} onChange={(event) => patch(row.id, { type: event.target.value })}>{PRICING_TYPES.map((name) => <option key={name} value={name}>{strategyLabel(name)}</option>)}</select>)}
              {period
                ? <>{field('Period from', <DatePicker className="cd-pr-select" value={row.from} onChange={(event) => patch(row.id, { from: event.target.value })} />)}{field('Period to', <DatePicker className="cd-pr-select" min={row.from || undefined} value={row.to} onChange={(event) => patch(row.id, { to: event.target.value })} />)}</>
                : field('Pricing month', <select className="cd-pr-select" value={monthOf(row)} onChange={(event) => patch(row.id, { month: event.target.value })}>{months.map((value) => <option key={value} value={value}>{monthLabel(value)}</option>)}</select>)}
              {field('Unit rate INR (optional)', <input className="cd-pr-select" type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" value={row.rate} onChange={(event) => patch(row.id, { rate: decimalOnly(event.target.value) })} />)}
            </div>
            {problem && <p className="cd-pf-line-error" role="alert"><Icon name="warning" size={14} />{problem}</p>}
          </li>
        })}
      </ul>
      <button type="button" className="cd-button cd-pf-add" disabled={draft.rows.length >= MAX_BOOKINGS} onClick={() => setDraft((previous) => ({ ...previous, rows: [...previous.rows, newBooking(previous.rows.at(-1)?.supplier || '')] }))}>
        <Icon name="plus" size={16} />Add another booking{draft.rows.length >= MAX_BOOKINGS ? ` (up to ${MAX_BOOKINGS})` : ''}
      </button>
    </>
  }

  const questions = () => [
    {
      key: 'date', section: 'dates', label: 'Booking date', question: 'What is the booking date?', type: 'date', requiredMessage: 'Choose the booking date.', display: (d) => fmtDate(d.date),
      help: `Booked on or before the ${CUTOFF_DAY}th: lift and link by the end of that month. After the ${CUTOFF_DAY}th: by the end of next month. It applies to every booking you add now.`,
      hint: (d) => { if (!d.date) return ''; const { deadline, carryUntil } = deadlinesFor(d.date); return `Lift and link by ${dateText(deadline)}. Later quantity pays $${CF_PENALTY_USD_PER_MT}/MT and carries forward to ${dateText(carryUntil)}.` },
    },
    {
      key: 'rows', section: 'bookings', label: 'Bookings', question: 'What do you want to book?', type: 'custom',
      help: 'Fill in as many bookings as you need, side by side. Each has its own division, MT, supplier and price strategy, and they are all sent together.',
      validate: (d) => { for (let index = 0; index < d.rows.length; index += 1) { const problem = rowError(d, index); if (problem) return `Booking ${index + 1}: ${problem}` } return '' },
      display: (d) => `${d.rows.length} booking${d.rows.length === 1 ? '' : 's'} · ${fmt(totalTons(d), 3)} MT`,
      hint: (d) => `${d.rows.length} booking${d.rows.length === 1 ? '' : 's'} · ${fmt(totalTons(d), 3)} MT in total`,
      render: (props) => BookingsQuestion(props),
    },
  ]

  const bookingsTable = (d) => <section className="cd-sw-review-card cd-pf-grid" aria-label="Bookings">
    <h2><Icon name="receipt" size={16} />Your bookings</h2>
    <div className="cd-pf-grid-scroll">
      <table className="cd-pr-table is-list">
        <thead><tr><th className="is-left">#</th><th className="is-left">Division</th><th>Qty (MT)</th><th className="is-left">Supplier</th><th className="is-left">Price strategy</th><th>Unit rate</th></tr></thead>
        <tbody>{d.rows.map((row, index) => <tr key={row.id}>
          <td className="is-left">{index + 1}</td><th scope="row" className="is-left">{row.group}</th><td className="is-num is-strong">{fmt(quantityOf(d, index), 3)}</td>
          <td className="is-left">{row.supplier}</td><td className="is-left">{pricingOf(row)}</td><td className="is-num">{row.rate ? fmtRate(num(row.rate)) : '—'}</td>
        </tr>)}</tbody>
        <tfoot><tr><th className="is-left" colSpan={2}>Total</th><td className="is-num">{fmt(totalTons(d), 3)}</td><td colSpan={3} /></tr></tfoot>
      </table>
    </div>
  </section>

  function submit(d) {
    // Each booking takes from the units' remaining quantity, so several bookings in one division never overbook it.
    const remainingByUnit = unitsLeft.map((unit) => ({ ...unit }))
    const inputs = d.rows.map((row, index) => {
      let remaining = quantityOf(d, index)
      const allocations = remainingByUnit.filter((unit) => groupOf(unit.division) === row.group && unit.left > 0).map((unit) => {
        const take = Math.min(unit.left, Math.max(remaining, 0)); remaining = round(remaining - take); unit.left = round(unit.left - take)
        return { division: unit.division, size: unit.size, tons: String(round(take)) }
      }).filter((part) => num(part.tons) > 0)
      const period = row.type === 'Period Average'
      return { supplier: row.supplier.trim(), allocations, bookingDate: d.date, pricingMonth: monthOf(row), pricingType: row.type, rate: row.rate, periodFrom: period ? row.from : '', periodTo: period ? row.to : '', period: period ? periodText(row.from, row.to) : '' }
    })
    onSave(inputs.length === 1 ? inputs[0] : inputs)
    const { deadline } = deadlinesFor(d.date)
    const many = inputs.length > 1
    return {
      done: {
        icon: 'receipt', title: isApprover ? (many ? 'Bookings added' : 'Booking added') : 'Sent for approval',
        message: isApprover ? 'The quantities now count in PNDL.' : `The approver must accept ${many ? 'these requests' : 'this request'} before the quantity counts in PNDL.`,
        name: many ? `${inputs.length} bookings · ${fmt(totalTons(d), 3)} MT` : d.rows[0].supplier, sub: many ? `Booked on ${fmtDate(d.date)}` : pricingOf(d.rows[0]),
        summary: [
          ...d.rows.map((row, index) => ({ icon: 'package', label: many ? `Booking ${index + 1}` : 'Booking', value: `${row.group} · ${fmt(quantityOf(d, index), 3)} MT · ${row.supplier} · ${pricingOf(row)}`, wide: true })),
          { icon: 'calendar', label: 'Booking date', value: fmtDate(d.date) }, { icon: 'clock', label: 'Lift & link by', value: dateText(deadline) },
          { icon: 'check', label: 'Status', value: isApprover ? 'Approved' : 'Waiting for the approver', wide: true },
        ],
        actions: [{ label: 'Back to booking', primary: true, onClick: onClose }],
      },
    }
  }

  return <GuidedFlow ariaLabel="Booking request" eyebrow={`PNDL · ${monthLabel(month)}`} title="Book PNDL" lede="Priced but not dispatched: fix the price strategy before the copper ships. Several bookings can be made at the same time."
    sections={sections} questions={questions} initialDraft={initial} onSubmit={submit} submitLabel={isApprover ? 'Add bookings' : 'Send for approval'} reviewTitle="Ready to book?" reviewExtra={bookingsTable} onExit={onClose} />
}

// --- Lift a coil (against a booking, or without a price) ------------------------------------------------------

export function CoilFlow({ mode, month, suppliers, bookingOptions, lockedBooking, settledFor, sellingDefault, onSave, onClose }) {
  const masters = loadMasterLists()
  const isLift = mode === 'lift'
  const [initial] = useState({ pndlId: lockedBooking || '', supplier: '', division: '', size: '', coil: '', invoiceNo: '', invoiceDate: '', kg: '', settled: '', sellingDate: '', sellingPrice: '', diffQty: '', remarks: '' })
  const bookingOf = (draft) => bookingOptions.find((option) => option.id === draft.pndlId)
  const settledAutoOf = (draft) => { const booking = bookingOf(draft); return isLift && booking && draft.invoiceDate ? settledFor({ supplier: booking.supplier, pricingType: booking.pricingType, pricingMonth: booking.pricingMonth, periodFrom: booking.periodFrom, periodTo: booking.periodTo, refDate: draft.invoiceDate }) : null }
  const sellingAutoOf = (draft) => { const booking = bookingOf(draft); return isLift && booking && draft.sellingDate ? sellingDefault(booking.supplier, draft.sellingDate) : null }

  const sections = [
    { id: 'booking', label: isLift ? 'Booking' : 'Supplier & unit', icon: isLift ? 'receipt' : 'building', summary: isLift ? 'Which booking' : 'Who and what' },
    { id: 'coil', label: 'Coil & invoice', icon: 'package', summary: 'Coil and invoice' },
    ...(isLift ? [{ id: 'price', label: 'Prices (optional)', icon: 'coins', summary: 'Settled and selling' }] : []),
  ]
  const questions = () => [
    ...(isLift ? [{
      key: 'pndlId', section: 'booking', label: 'Booking', question: 'Which booking is this coil lifted against?', help: 'Only approved bookings at this strategy with quantity left are listed.', type: 'choice', skip: () => Boolean(lockedBooking),
      options: bookingOptions.map((option) => ({ value: option.id, label: option.label, hint: `${fmtKg(option.availableKg)} KG left` })),
      validate: (d) => (bookingOf(d) ? '' : bookingOptions.length ? 'Choose the approved booking.' : 'No approved booking for this strategy yet.'),
      display: (d) => bookingOf(d)?.label || '',
    }] : [
      supplierQuestion(suppliers, 'booking', 'Who delivered the coil?'),
      { key: 'division', section: 'booking', label: 'Division', question: 'Which division is it for?', help: 'The unit that receives the coil.', type: 'select', options: masters.divisions.map((name) => ({ value: name, label: name })), placeholder: 'Choose division…', requiredMessage: 'Choose the division.' },
      { key: 'size', section: 'booking', label: 'Size', question: 'Which size?', help: 'Optional. Leave it as “Any size” if it does not matter.', type: 'select', optional: true, placeholder: 'Any size', options: masters.sizes.map((name) => ({ value: name, label: name })), display: (d) => d.size || 'Any size' },
    ]),
    {
      key: 'coilInvoice', section: 'coil', label: 'Coil & invoice', question: 'What are the coil and invoice details?', help: 'The coil number from the tag, and the number, date and quantity from the supplier’s invoice.', type: 'group',
      fields: [
        { key: 'coil', label: 'Coil no', type: 'text', maxLength: 30 },
        { key: 'invoiceNo', label: 'Invoice no', type: 'text', upper: true, maxLength: 30 },
        { key: 'invoiceDate', label: 'Invoice date', type: 'date' },
        { key: 'kg', label: 'Invoice qty', type: 'number', integer: true, suffix: 'KG', placeholder: '0' },
      ],
      validate: (d) => ({
        coil: d.coil.trim() ? '' : 'Enter the coil number.',
        invoiceNo: d.invoiceNo.trim() ? '' : 'Enter the invoice number.',
        invoiceDate: d.invoiceDate ? '' : 'Choose the invoice date.',
        kg: num(d.kg) <= 0 ? 'Enter the quantity in KG.' : isLift && bookingOf(d) && num(d.kg) > bookingOf(d).availableKg ? `Only ${fmtKg(bookingOf(d).availableKg)} KG is left on this booking.` : '',
      }),
      hint: (d) => (isLift && bookingOf(d) ? `${fmtKg(bookingOf(d).availableKg)} KG left on this booking` : ''),
      display: (d) => [d.coil, d.invoiceNo, fmtDate(d.invoiceDate), `${fmtKg(num(d.kg))} KG`].filter(Boolean).join(' · '),
      displayRows: (d) => [['Coil no', d.coil], ['Invoice no', d.invoiceNo], ['Invoice date', fmtDate(d.invoiceDate)], ['Invoice qty', `${fmtKg(num(d.kg))} KG`]],
    },
    ...(isLift ? [
      { key: 'settled', section: 'price', label: 'Settled price', question: 'Do you want to set the settled price yourself?', help: 'Optional. Leave it empty to use the strategy’s average price after discount.', type: 'number', optional: true, prefix: 'INR', placeholder: 'Automatic',
        hint: (d) => { const auto = settledAutoOf(d); return auto ? `Automatic: INR ${fmtRate(auto.price)}/KG${auto.provisional ? ' (provisional)' : ''}` : '' }, display: (d) => (d.settled ? `INR ${fmtRate(num(d.settled))}` : 'Automatic') },
      { key: 'sellingDate', section: 'price', label: 'Selling date', question: 'Has it been sold? When?', help: 'Optional. Add the selling date to compare against the settled price.', type: 'date', optional: true, display: (d) => (d.sellingDate ? fmtDate(d.sellingDate) : 'Not sold yet') },
      { key: 'sellingPrice', section: 'price', label: 'Selling price', question: 'What was the selling price after discount?', help: 'Optional. Leave it empty to use the previous fortnight’s average.', type: 'number', optional: true, prefix: 'INR', placeholder: 'Automatic', skip: (d) => !d.sellingDate,
        hint: (d) => { const auto = sellingAutoOf(d); return auto ? `Previous fortnight average: INR ${fmtRate(auto)}/KG` : '' }, display: (d) => (d.sellingPrice ? `INR ${fmtRate(num(d.sellingPrice))}` : 'Automatic') },
      { key: 'diffQty', section: 'price', label: 'Difference qty', question: 'Is there a difference in quantity?', help: 'Optional. In kg; use a minus sign for a shortfall.', type: 'text', optional: true, maxLength: 8, placeholder: '0', format: (value) => value.replace(/[^\d-]/g, '').slice(0, 8), display: (d) => (d.diffQty ? `${d.diffQty} KG` : 'None') },
      { key: 'remarks', section: 'price', label: 'Remarks', question: 'Any remarks?', help: 'Optional. Shown next to the coil.', type: 'text', optional: true, maxLength: 80, display: (d) => d.remarks || 'None' },
    ] : []),
  ]

  function submit(draft) {
    const kg = num(draft.kg)
    const base = { invoiceNo: draft.invoiceNo.trim(), invoiceDate: draft.invoiceDate, coil: draft.coil.trim(), kg: String(kg), tons: String(round(kg / 1000)) }
    let values
    if (!isLift) values = { ...base, supplier: draft.supplier.trim(), division: draft.division, size: draft.size }
    else {
      const booking = bookingOf(draft)
      const auto = settledAutoOf(draft)
      const settled = draft.settled !== '' ? { price: num(draft.settled), provisional: false } : auto ? { price: auto.price, provisional: auto.provisional } : { price: 0, provisional: false }
      const sellingAuto = sellingAutoOf(draft)
      values = { ...base, pndlId: booking.id, supplier: booking.supplier, division: booking.division, size: booking.size, settledPrice: round(settled.price, 2), settledProvisional: settled.provisional, sellingDate: draft.sellingDate, sellingPrice: draft.sellingPrice !== '' ? num(draft.sellingPrice) : sellingAuto ? round(sellingAuto, 2) : '', diffQty: draft.diffQty, remarks: draft.remarks.trim() || pricingText(booking) }
    }
    onSave(values)
    const booking = bookingOf(draft)
    return {
      done: {
        icon: 'truck', title: isLift ? 'Coil lifted' : 'Coil added to DNPL', message: isLift ? 'It is priced at the booking strategy’s average.' : 'No price yet. Link a price to it later from the DNPL step.',
        name: `Coil ${base.coil}`, sub: isLift ? booking?.label : `${draft.supplier} · ${unitLabel(draft.division, draft.size)}`,
        summary: [
          { icon: 'receipt', label: 'Invoice', value: `${base.invoiceNo} · ${fmtDate(base.invoiceDate)}` }, { icon: 'bars', label: 'Quantity', value: `${fmtKg(KG)} KG` },
          ...(isLift ? [{ icon: 'coins', label: 'Settled price', value: values.settledPrice ? `INR ${fmtRate(values.settledPrice)}/KG` : 'Automatic' }] : [{ icon: 'clock', label: 'Price', value: 'Not priced yet' }]),
        ],
        actions: [{ label: 'Back to booking', primary: true, onClick: onClose }],
      },
    }
  }

  return <GuidedFlow ariaLabel="Lift a coil" eyebrow={`${isLift ? 'Lifted at strategy price' : 'DNPL · delivered, not priced'} · ${monthLabel(month)}`} title={isLift ? 'Add lifted coil' : 'Lift a coil'}
    lede={isLift ? 'Priced at the booking strategy’s average price.' : 'No price yet. Link one later from the DNPL step.'}
    sections={sections} questions={questions} initialDraft={initial} onSubmit={submit} submitLabel={isLift ? 'Add lifted coil' : 'Add coil'} reviewTitle="Ready to add the coil?" onExit={onClose} />
}

// --- Link a price to unpriced (DNPL) coils --------------------------------------------------------------------

export function LinkFlow({ coils, sellingDefault, forecast, onLink, onClose }) {
  const [snapshot] = useState(coils)
  const supplier = snapshot[0]?.supplier || ''
  const totalKg = snapshot.reduce((sum, coil) => sum + num(coil.kg), 0)
  const [initial] = useState(() => { const auto = sellingDefault(supplier, todayIso()); return { sellingDate: todayIso(), sellingPrice: auto ? String(round(auto, 2)) : '', strategy: '' } })
  const forecastOf = (draft) => (draft.sellingDate && num(draft.sellingPrice) > 0 ? forecast(supplier, draft.sellingDate, num(draft.sellingPrice)) : [])
  const bestOf = (draft) => forecastOf(draft)[0] || null
  const pickOf = (draft) => draft.strategy || bestOf(draft)?.strategy || ''

  const sections = [
    { id: 'price', label: 'Selling price', icon: 'coins', summary: 'Date and price' },
    { id: 'strategy', label: 'Strategy', icon: 'trend', summary: 'Best forecast' },
  ]
  const questions = (draft) => {
    const found = forecastOf(draft)
    return [
    { key: 'sellingDate', section: 'price', label: 'Selling date', question: 'When are you selling these coils?', help: `${snapshot.length} coil${snapshot.length === 1 ? '' : 's'} · ${fmtKg(totalKg)} KG · ${supplier}`, type: 'date', requiredMessage: 'Choose the selling date.', display: (d) => fmtDate(d.sellingDate) },
    {
      key: 'sellingPrice', section: 'price', label: 'Selling price', question: 'What is the selling price after discount?', help: 'In INR per KG. It starts at the previous fortnight’s average and you can change it.', type: 'number', prefix: 'INR', placeholder: '0.00',
      hint: (d) => { const auto = d.sellingDate ? sellingDefault(supplier, d.sellingDate) : 0; return auto ? `Previous fortnight average: INR ${fmtRate(auto)}/KG` : '' },
      validate: (d) => (num(d.sellingPrice) > 0 ? '' : 'Enter the selling price.'), display: (d) => `INR ${fmtRate(num(d.sellingPrice))}/KG`,
      interstitial: {
        title: 'Forecasting your best strategy',
        subtitle: (d) => `INR ${fmtRate(num(d.sellingPrice))}/KG · ${fmtDate(d.sellingDate)} · ${supplier}`,
        continueLabel: 'Forecast with AI',
        nodes: FORECAST_STRATEGIES.map((name) => (name === 'MASP' ? 'MASP' : name)),
        steps: (d) => ['Reading the previous fortnight average', 'Loading MASP, fortnight, Spot and LME CSP price history', `Comparing ${FORECAST_STRATEGIES.length} strategies against INR ${fmtRate(num(d.sellingPrice))}/KG`, 'Ranking the strategies for your selling price'],
        result: (d, setAnswer) => {
          const picked = pickOf(d)
          const hits = forecastOf(d)
          const best = hits[0]
          const price = `INR ${fmtRate(num(d.sellingPrice))}/KG`
          return {
            title: best ? `Best fit: ${strategyLabel(best.strategy)}` : 'No strategy beats this selling price',
            help: best ? 'Want a different one? Select it below.' : 'Every strategy is forecast above your selling price. You can still select one below.',
            nextLabel: 'Use this strategy',
            nextDisabled: !picked,
            body: <div className="cd-fr">
              <div className={`cd-fr-best ${best ? '' : 'is-none'}`}>
                <span className="cd-fr-icon"><Icon name={best ? 'trend' : 'warning'} size={24} /></span>
                <div className="cd-fr-copy">
                  <small>{best ? 'Recommended strategy' : 'Not recommended'}</small>
                  <strong>{best ? strategyLabel(best.strategy) : 'Don’t link this month'}</strong>
                  <span>{best ? `Forecast ${best.kind === 'lower' ? 'lower than' : 'equal to'} your ${price} selling price.` : 'You can still pick one on the next screen.'}</span>
                </div>
              </div>
              <ul className="cd-fr-list" role="radiogroup" aria-label="Choose the booking strategy">
                {FORECAST_STRATEGIES.map((name, index) => <li key={name} style={{ '--i': index }} className={`${picked === name ? 'is-picked' : ''} ${best?.strategy === name ? 'is-best' : ''}`}>
                  <button type="button" role="radio" aria-checked={picked === name} onClick={() => setAnswer('strategy', name)}>
                    <span className="cd-fr-radio" aria-hidden="true" /><span className="cd-fr-name">{strategyLabel(name)}</span>
                    <em>{best?.strategy === name ? (picked === name ? 'Recommended' : 'Recommended · not selected') : picked === name ? 'Your choice' : ''}</em>
                  </button>
                </li>)}
              </ul>
              <p className="cd-fr-note"><Icon name="warning" size={13} />AI can make mistakes. Please verify the forecast before linking the price.</p>
            </div>,
          }
        },
      },
    },
    {
      key: 'strategy', section: 'strategy', skip: () => true, label: 'Booking strategy', question: 'Which booking strategy should the price link to?', type: 'choice',
      help: 'We forecast each strategy against your selling price. The best one is selected, and you can choose another.',
      options: FORECAST_STRATEGIES.map((name) => ({ value: name, label: strategyLabel(name), hint: (() => { const hit = found.find((item) => item.strategy === name); return hit ? `${hit === found[0] ? 'Best · ' : ''}${hit.kind === 'lower' ? 'lower than' : 'equal to'} the selling price` : 'Forecast above the selling price' })() })),
      defaultValue: (d) => pickOf(d), validate: (d) => (pickOf(d) ? '' : 'Choose a booking strategy.'),
      display: (d) => strategyLabel(pickOf(d)),
      hint: (d) => (bestOf(d) ? '' : 'Don’t link this month: no strategy is forecast to cost less than or equal to this selling price. You can still choose one.'),
    },
    ]
  }

  function submit(draft) {
    const strategyType = pickOf(draft)
    onLink({ strategyType, sellingDate: draft.sellingDate, sellingPrice: num(draft.sellingPrice) })
    return {
      done: {
        icon: 'trend', title: 'Price linked', message: `${snapshot.length} coil${snapshot.length === 1 ? '' : 's'} moved to the ${strategyLabel(strategyType)} grid.`,
        name: `${snapshot.length} coil${snapshot.length === 1 ? '' : 's'} · ${fmtKg(totalKg)} KG`, sub: supplier,
        summary: [
          { icon: 'trend', label: 'Strategy', value: strategyTitle({ pricingMonth: draft.sellingDate.slice(0, 7), pricingType: strategyType }) },
          { icon: 'calendar', label: 'Selling date', value: fmtDate(draft.sellingDate) }, { icon: 'coins', label: 'Selling price', value: `INR ${fmtRate(num(draft.sellingPrice))}/KG` },
        ],
        actions: [{ label: 'Back to booking', primary: true, onClick: onClose }],
      },
    }
  }

  return <GuidedFlow ariaLabel="Link a price" eyebrow="DNPL · link a price" title="Link a booking strategy" lede={`${snapshot.length} coil${snapshot.length === 1 ? '' : 's'} · ${fmtKg(totalKg)} KG · ${supplier}`}
    sections={sections} questions={questions} initialDraft={initial} reviewBody={(d, { edit }) => {
      const pick = pickOf(d)
      const best = bestOf(d)
      const price = `INR ${fmtRate(num(d.sellingPrice))}/KG`
      const recommended = Boolean(best) && best.strategy === pick
      const count = `${snapshot.length} coil${snapshot.length === 1 ? '' : 's'}`
      return <div className="cd-rv">
        <section className="cd-rv-hero" aria-label="Booking strategy">
          <span className="cd-rv-icon"><Icon name="trend" size={28} /></span>
          <div className="cd-rv-copy">
            <small>Booking strategy</small>
            <strong>{pick ? strategyLabel(pick) : 'Not chosen'}</strong>
            <span>{recommended ? `Forecast ${best.kind === 'lower' ? 'lower than' : 'equal to'} your ${price} selling price.` : 'Chosen by you.'}</span>
          </div>
          <span className={`cd-rv-tag ${recommended ? '' : 'is-user'}`}>{recommended ? <><Icon name="spark" size={14} />AI recommended</> : 'Your choice'}</span>
          <button type="button" className="cd-rv-change" onClick={() => edit('sellingPrice')}><Icon name="pencil" size={14} />Change</button>
        </section>
        <div className="cd-rv-tiles">
          <article className="cd-rv-tile">
            <span className="cd-rv-tile-icon"><Icon name="calendar" size={18} /></span>
            <div><small>Selling date</small><strong>{fmtDate(d.sellingDate)}</strong></div>
            <button type="button" className="cd-icon-button" onClick={() => edit('sellingDate')} aria-label="Edit selling date" title="Edit selling date"><Icon name="pencil" size={14} /></button>
          </article>
          <article className="cd-rv-tile">
            <span className="cd-rv-tile-icon"><Icon name="coins" size={18} /></span>
            <div><small>Selling price</small><strong>{price}</strong></div>
            <button type="button" className="cd-icon-button" onClick={() => edit('sellingPrice')} aria-label="Edit selling price" title="Edit selling price"><Icon name="pencil" size={14} /></button>
          </article>
          <article className="cd-rv-tile">
            <span className="cd-rv-tile-icon"><Icon name="package" size={18} /></span>
            <div><small>Coils</small><strong>{count} · {fmtKg(totalKg)} KG</strong><em>{supplier}</em></div>
          </article>
        </div>
        <p className="cd-fr-note"><Icon name="warning" size={13} />AI can make mistakes. Please verify before linking the price.</p>
      </div>
    }} onSubmit={submit} submitLabel={`Link price to ${snapshot.length} coil${snapshot.length === 1 ? '' : 's'}`} reviewTitle="Ready to link the price?" onExit={onClose} />
}
