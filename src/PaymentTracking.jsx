import { useMemo, useState } from 'react'
import Icon from './Icon.jsx'
import { bookingDateOf, coilStrategy, decimalOnly, fmtDate, fmtKg, fmtRate, groupOf, num, round, setProcurement, strategyTitle, todayIso, unitLabel, useProcurement } from './procurement.js'
import { linkedPriceFor, makeContext, strategyTT, termsFor } from './pricing.js'
import { useMarket } from './market.js'
import './dashboard/payment.css'

// Rule book / workbook constants (editable on the page): interest on the FA amount, FA charges per kg, GST on the price difference.
const DEFAULTS = { interest: 10, fa: 40, gst: 18 }
const days = (from, to) => Math.max(0, Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 86400000))
const signed = (value) => `${value < 0 ? '-' : ''}${fmtRate(Math.abs(value))}`
const tone = (value) => (value > 0 ? 'is-good' : value < 0 ? 'is-bad' : '')

function Param({ id, label, suffix, value, onChange }) {
  return <label className="cd-pt-param" htmlFor={id}><span>{label}</span>
    <span className="cd-st-money"><input id={id} type="text" inputMode="decimal" autoComplete="off" value={value} onChange={(event) => onChange(decimalOnly(event.target.value))} /><em>{suffix}</em></span>
  </label>
}

function Kpi({ icon, label, value, note, tone: kind = '' }) {
  return <div className={`cd-pt-kpi ${kind}`}><span className="cd-pt-kpi-icon"><Icon name={icon} size={20} /></span><div><span>{label}</span><b>{value}</b><i>{note}</i></div></div>
}

/** Payment tracking: the set-off sheet for priced coils (interest, discounts to receive, debit / credit, SD and FA). */
export default function PaymentTracking({ permissions, suppliers = [] }) {
  const [data] = useProcurement()
  const [market] = useMarket()
  const ctx = useMemo(() => makeContext(market), [market])

  const supplierNames = useMemo(() => [...new Set(data.bookings.filter((entry) => entry.kind === 'dnpl').map((entry) => entry.supplier))].sort(), [data.bookings])
  const [picked, setPicked] = useState('')
  const supplier = supplierNames.includes(picked) ? picked : supplierNames[0] || ''
  const [asOn, setAsOn] = useState(todayIso())
  const record = suppliers.find((item) => item.name === supplier)
  const [params, setParams] = useState({ interest: String(Number(record?.interest) || DEFAULTS.interest), fa: String(DEFAULTS.fa), gst: String(DEFAULTS.gst) })
  const setParam = (key) => (value) => setParams((current) => ({ ...current, [key]: value }))
  const interestRate = num(params.interest)
  const faPerKg = num(params.fa)
  const gst = num(params.gst)
  const monthlyUsd = Number(record?.monthlyDiscount) || 0
  const annualUsd = Number(record?.annualDiscount) || 0

  const rows = useMemo(() => {
    const list = data.bookings.filter((entry) => entry.kind === 'dnpl' && entry.supplier === supplier)
    return list.map((coil) => {
      const strategy = coilStrategy(coil, data.bookings)
      if (!strategy) return null
      const booking = coil.pndlId ? data.bookings.find((item) => item.id === coil.pndlId) : null
      const linkedOn = coil.linkedOn || (booking ? bookingDateOf(booking) : coil.sellingDate || coil.invoiceDate)
      if (!linkedOn || linkedOn > asOn) return null
      const kg = num(coil.kg)
      const invoiceDate = coil.invoiceDate || linkedOn
      const delay = days(invoiceDate, linkedOn)
      const interest = ((faPerKg * kg) * (interestRate / 100) / 365) * delay
      const tt = strategyTT(ctx, strategy, invoiceDate)
      const linkedPrice = linkedPriceFor(ctx, strategy, termsFor(record, invoiceDate), invoiceDate, false)
      const provisional = coil.provisionalPrice !== undefined && coil.provisionalPrice !== '' ? num(coil.provisionalPrice) : booking && num(booking.rate) > 0 ? num(booking.rate) : null
      const diff = provisional === null ? null : (provisional - linkedPrice) * kg * (1 + gst / 100)
      const sd = num(coil.sdAmount)
      const faAmount = faPerKg * kg
      const lifted = booking ? data.bookings.filter((item) => item.kind === 'dnpl' && item.pndlId === booking.id).reduce((sum, item) => sum + num(item.tons), 0) : 0
      const monthly = ((tt * monthlyUsd) / 1000) * kg
      const annual = ((tt * annualUsd) / 1000) * kg
      return {
        coil, strategy, kg, invoiceDate, linkedOn, delay, interest, tt, linkedPrice, provisional, diff, sd, faAmount, total: faAmount + sd, monthly, annual,
        balanceKg: booking ? round(num(booking.tons) * 1000 - lifted * 1000) : null, group: groupOf(coil.division),
      }
    }).filter(Boolean).sort((a, b) => `${a.invoiceDate} ${a.coil.invoiceNo || ''}`.localeCompare(`${b.invoiceDate} ${b.coil.invoiceNo || ''}`))
  }, [data.bookings, supplier, asOn, ctx, record, faPerKg, interestRate, gst, monthlyUsd, annualUsd])

  const sum = (pick) => rows.reduce((total, row) => total + (pick(row) || 0), 0)
  const totals = { kg: sum((row) => row.kg), interest: sum((row) => row.interest), monthly: sum((row) => row.monthly), annual: sum((row) => row.annual), diff: sum((row) => row.diff), sd: sum((row) => row.sd), fa: sum((row) => row.faAmount) }
  const meanDelay = rows.length ? Math.round(sum((row) => row.delay) / rows.length) : 0

  function updateCoil(id, patch) {
    setProcurement((state) => ({ ...state, bookings: state.bookings.map((item) => (item.id === id ? { ...item, ...patch } : item)) }))
  }

  const provisionalInput = (row) => (permissions.edit
    ? <input type="text" inputMode="decimal" autoComplete="off" placeholder={row.provisional === null ? '0.00' : ''} defaultValue={row.provisional === null ? '' : String(row.provisional)} key={`${row.coil.id}-${row.provisional}`} onBlur={(event) => { const value = decimalOnly(event.target.value); if (value !== (row.provisional === null ? '' : String(row.provisional))) updateCoil(row.coil.id, { provisionalPrice: value }) }} aria-label={`Provisional price for ${row.coil.invoiceNo}`} />
    : row.provisional === null ? '—' : fmtRate(row.provisional))
  const sdInput = (row) => (permissions.edit
    ? <input type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" defaultValue={row.sd ? String(row.sd) : ''} key={`${row.coil.id}-sd-${row.sd}`} onBlur={(event) => { const value = decimalOnly(event.target.value); if (value !== (row.sd ? String(row.sd) : '')) updateCoil(row.coil.id, { sdAmount: value }) }} aria-label={`SD amount for ${row.coil.invoiceNo}`} />
    : fmtRate(row.sd))

  return <div className="cd-pt">
    <header className="cd-st-head">
      <span className="cd-tile"><Icon name="coins" size={22} /></span>
      <div>
        <p className="cd-eyebrow">Procurement planning</p>
        <h1>Payment tracking</h1>
        <p className="cd-subtitle">Set-off details for priced coils: interest, discounts, debit / credit and SD / FA.</p>
      </div>
    </header>

    {!supplierNames.length ? <div className="cd-card cd-pr-blank"><span className="cd-tile"><Icon name="coins" size={22} /></span><h2>Nothing to track yet</h2><p>Priced coils appear here once coils are lifted against a booking or a price is linked in Booking.</p></div> : <>
      <section className="cd-card cd-pt-controls" aria-label="Filters and rates">
        <label className="cd-pt-field"><span>Supplier</span>
          <select className="cd-pr-select" value={supplier} onChange={(event) => { setPicked(event.target.value); const next = suppliers.find((item) => item.name === event.target.value); setParams((current) => ({ ...current, interest: String(Number(next?.interest) || DEFAULTS.interest) })) }}>
            {supplierNames.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label className="cd-pt-field"><span>Set-off as on</span><input className="cd-pr-select" type="date" value={asOn} onChange={(event) => setAsOn(event.target.value)} /></label>
        <span className="cd-pt-divider" aria-hidden="true" />
        <Param id="pt-interest" label="Interest" suffix="% p.a." value={params.interest} onChange={setParam('interest')} />
        <Param id="pt-fa" label="FA charges" suffix="₹/kg" value={params.fa} onChange={setParam('fa')} />
        <Param id="pt-gst" label="GST on difference" suffix="%" value={params.gst} onChange={setParam('gst')} />
      </section>

      <div className="cd-pt-kpis">
        <Kpi icon="package" label="Priced qty" value={<>{fmtKg(totals.kg)}<small>kg</small></>} note={`${rows.length} coil${rows.length === 1 ? '' : 's'} set off`} />
        <Kpi icon="clock" tone="is-warn" label="Interest cost" value={`₹${fmtRate(totals.interest)}`} note={`Average delay ${meanDelay} days`} />
        <Kpi icon="coins" tone="is-good" label="Discounts to receive" value={`₹${fmtRate(totals.monthly + totals.annual)}`} note={`Monthly ${fmtRate(totals.monthly)} · Annual ${fmtRate(totals.annual)}`} />
        <Kpi icon="trend" tone={tone(totals.diff)} label="Debit / credit" value={`${totals.diff < 0 ? '-' : ''}₹${fmtRate(Math.abs(totals.diff))}`} note="Provisional vs linked price" />
        <Kpi icon="shield" tone="is-bad" label="SD + FA amount" value={`₹${fmtRate(totals.sd + totals.fa)}`} note={`SD ${fmtRate(totals.sd)} · FA ${fmtRate(totals.fa)}`} />
      </div>

      <section className="cd-card cd-pt-sheet" aria-labelledby="pt-title">
        <div className="cd-pt-sheethead">
          <h2 id="pt-title">Set-off as on {fmtDate(asOn)} · {supplier}</h2>
        </div>

        <div className="cd-pr-scroll cd-pt-scroll">
          <table className="cd-pr-table is-list cd-pt-table is-full">
            <thead>
              <tr className="cd-pt-bands">
                <th colSpan={7} className="b-setoff">Set-off details</th>
                <th colSpan={5} className="b-interest">Interest cost workings on priced quantities (₹)</th>
                <th colSpan={2} className="b-monthly">Monthly discount · {fmtRate(monthlyUsd)} USD/MT</th>
                <th className="b-annual">Annual discount · {fmtRate(annualUsd)} USD/MT</th>
                <th colSpan={3} className="b-debit">Debit / credit on priced qty</th>
                <th colSpan={3} className="b-sd">Security deposit / FA amount reversal</th>
              </tr>
              <tr>
                <th className="is-left is-sticky-1">Invoice no</th><th className="is-left">Invoice date</th><th>Qty in Kg's</th><th className="is-left">Set-off details</th><th>Balance qty</th><th>Wire</th><th>Cable</th>
                <th className="is-left">Date of purchase</th><th className="is-left">Date linked</th><th>Delays in days</th><th>Interest cost</th><th>Cost / kg</th>
                <th>TT</th><th>Amount in ₹</th><th>Amount in ₹</th>
                <th>Linked price / kg</th><th>Provisional price / kg</th><th>Diff. value in ₹</th>
                <th>SD amount in ₹</th><th>FA amount in ₹</th><th>Total amount in ₹</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={21} className="cd-pr-empty">No priced coils for {supplier} on or before {fmtDate(asOn)}.</td></tr>}
              {rows.map((row) => <tr key={row.coil.id}>
                <th scope="row" className="is-left is-sticky-1">{row.coil.invoiceNo || '—'}</th>
                <td className="is-left">{fmtDate(row.invoiceDate)}</td>
                <td className="is-num is-kg">{fmtKg(row.kg)}</td>
                <td className="is-left"><span className="cd-pt-strategy">{strategyTitle(row.strategy)}</span></td>
                <td className="is-num">{row.balanceKg === null ? '—' : fmtKg(row.balanceKg)}</td>
                <td className="is-num">{row.group === 'Wire' ? fmtKg(row.kg) : ''}</td>
                <td className="is-num">{row.group === 'Cable' ? fmtKg(row.kg) : ''}</td>
                <td className="is-left">{fmtDate(row.invoiceDate)}</td>
                <td className="is-left">{fmtDate(row.linkedOn)}</td>
                <td className="is-num">{row.delay}</td>
                <td className="is-num">{fmtRate(row.interest)}</td>
                <td className="is-num">{fmtRate(row.kg ? row.interest / row.kg : 0)}</td>
                <td className="is-num">{fmtRate(row.tt)}</td>
                <td className="is-num c-monthly">{fmtRate(row.monthly)}</td>
                <td className="is-num c-annual">{fmtRate(row.annual)}</td>
                <td className="is-num">{fmtRate(row.linkedPrice)}</td>
                <td className="is-num is-input">{provisionalInput(row)}</td>
                <td className={`is-num is-strong c-diff ${row.diff === null ? '' : tone(row.diff)}`}>{row.diff === null ? '—' : signed(row.diff)}</td>
                <td className="is-num is-input">{sdInput(row)}</td>
                <td className="is-num c-sd">{fmtRate(row.faAmount)}</td>
                <td className="is-num is-strong c-sd">{fmtRate(row.total)}</td>
              </tr>)}
            </tbody>
            {rows.length > 0 && <tfoot><tr>
              <th className="is-left is-sticky-1">Total</th><td /><td className="is-num">{fmtKg(totals.kg)}</td><td colSpan={4} />
              <td /><td /><td className="is-num">{meanDelay}</td><td className="is-num">{fmtRate(totals.interest)}</td><td className="is-num">{fmtRate(totals.kg ? totals.interest / totals.kg : 0)}</td>
              <td /><td className="is-num">{fmtRate(totals.monthly)}</td><td className="is-num">{fmtRate(totals.annual)}</td>
              <td /><td /><td className={`is-num ${tone(totals.diff)}`}>{signed(totals.diff)}</td>
              <td className="is-num">{fmtRate(totals.sd)}</td><td className="is-num">{fmtRate(totals.fa)}</td><td className="is-num">{fmtRate(totals.sd + totals.fa)}</td>
            </tr></tfoot>}
          </table>
        </div>
        <p className="cd-pt-foot"><Icon name="warning" size={14} />Interest = FA amount × rate ÷ 365 × delay days. Discount = TT × USD per tonne ÷ 1000 × kg. Diff. value = (provisional − linked price) × kg + GST. Provisional price defaults to the booking's unit rate; edit it or the SD amount in the sheet.</p>
      </section>
    </>}
  </div>
}


