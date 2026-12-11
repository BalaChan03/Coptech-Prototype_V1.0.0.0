// Reports: the data layer for the Reports pages and the Excel export.
// Every report turns the stored procurement, market, supplier and ledger data into rows. Most reports are built from "facts"
// (one line per coil, booking or requirement row) that are filtered and then grouped by the chosen view (Date-wise, Month-wise ...).

import { CF_PENALTY_USD_PER_MT, PRICING_TYPES, bookingDateOf, coilStrategy, deadlinesFor, isApproved, lifecycle, loadMasterLists, monthLabel, num, round, strategyTitle, todayIso, unitLabel } from './procurement.js'
import { FORECAST_STRATEGIES, linkedPriceFor, makeContext, previousFortnightPrice, strategyPrice, strategyTT, termsFor, windowDays } from './pricing.js'

// Workbook constants, the same ones the Payment tracking page uses.
const FA_PER_KG = 40
const DEFAULT_INTEREST = 10
const DEFAULT_GST = 18
const NOT_RECORDED = 'Not recorded'

export const CATEGORIES = [
  { id: 'all', label: 'All reports', icon: 'file', blurb: 'Every report in one place. Pick one, set its filters and export it to Excel.' },
  { id: 'pending', label: 'Pending quantities', icon: 'package', blurb: 'Copper delivered but not priced, and priced but not yet delivered.' },
  { id: 'purchase', label: 'Purchase & pricing', icon: 'coins', blurb: 'What was bought, how it was linked and at what provisional and final prices.' },
  { id: 'pl', label: 'Credit, debit & P&L', icon: 'trend', blurb: 'Credit and debit from price linking, gain or loss and the consolidated profit and loss.' },
  { id: 'planning', label: 'Requirement & contract', icon: 'bars', blurb: 'Requirement against booking and lifting, contract quantities and supplier term revisions.' },
  { id: 'market', label: 'Market trends', icon: 'trend', blurb: 'LME copper and SBI TT: opening, closing, low and high.' },
  { id: 'charges', label: 'Charges & blockage', icon: 'shield', blurb: 'Interest, carry forward, backwardation, discounts and the money blocked in SD and FA.' },
  { id: 'alerts', label: 'Alerts & sales', icon: 'bell', blurb: 'Where there is a price benefit or a loss to act on, and customer sales.' },
]

export const VIEW_LABEL = { date: 'Date-wise', month: 'Month-wise', year: 'Year-wise', division: 'Division-wise', supplier: 'Supplier-wise', invoice: 'Invoice-wise', coil: 'Coil-wise', customer: 'Customer-wise', price: 'Price-wise', detail: 'Detail' }

// --- Small helpers ----------------------------------------------------------------------------------------------

const r2 = (value) => Math.round(value * 100) / 100
const r3 = (value) => Math.round(value * 1000) / 1000
const dayDiff = (from, to) => Math.max(0, Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 86400000))
const valid = (iso) => typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso)
const orDash = (value) => (value === undefined || value === null || value === '' ? '—' : value)
const inrOf = (charge, tons, tt) => {
  if (!charge || !num(charge.value)) return 0
  return String(charge.unit || 'INR/MT').startsWith('USD') ? num(charge.value) * tons * tt : num(charge.value) * tons
}

// --- Base data: every report starts from this ---------------------------------------------------------------------

/** Turns the stored data into coil rows, booking rows and lists, with every figure the reports need worked out once. */
export function buildBase({ proc, market, suppliers = [], ledger }) {
  const ctx = makeContext(market)
  const today = todayIso()
  const bookings = proc.bookings || []
  const recordOf = (name) => suppliers.find((item) => item.name === name)
  const fromMaster = (value, fallback) => (value === undefined || value === null || value === '' ? fallback : num(value))
  const coilsRaw = bookings.filter((entry) => entry.kind === 'dnpl')

  const coils = coilsRaw.map((coil) => {
    const record = recordOf(coil.supplier)
    const strategy = coilStrategy(coil, bookings)
    const booking = coil.pndlId ? bookings.find((item) => item.id === coil.pndlId) : null
    const kg = num(coil.kg) || num(coil.tons) * 1000
    const tons = kg / 1000
    const linkedOn = coil.linkedOn || (booking ? bookingDateOf(booking) : coil.sellingDate || coil.invoiceDate) || ''
    const invoiceDate = coil.invoiceDate || linkedOn || `${coil.month}-01`
    const terms = termsFor(record, invoiceDate)
    const tt = strategy ? strategyTT(ctx, strategy, invoiceDate) : ctx.value(invoiceDate).tt
    const linked = strategy ? linkedPriceFor(ctx, strategy, terms, invoiceDate, false) : null
    const finalPrice = strategy ? linkedPriceFor(ctx, strategy, terms, invoiceDate, true) : null
    const provisionalFlag = strategy ? windowDays(strategy, invoiceDate).some((day) => day > ctx.lastDate) : false
    const provisional = coil.provisionalPrice !== undefined && coil.provisionalPrice !== '' ? num(coil.provisionalPrice) : booking && num(booking.rate) > 0 ? num(booking.rate) : null
    const gst = fromMaster(record?.taxPercent, DEFAULT_GST)
    const interestRate = fromMaster(record?.interest, DEFAULT_INTEREST)
    const diff = provisional !== null && linked !== null ? (provisional - linked) * kg * (1 + gst / 100) : null
    const delay = valid(linkedOn) ? dayDiff(invoiceDate, linkedOn) : 0
    const interest = ((FA_PER_KG * kg) * (interestRate / 100) / 365) * delay
    const deadline = booking ? deadlinesFor(bookingDateOf(booking)).deadline : ''
    const cfRate = num(record?.carryForwardPenalty) || CF_PENALTY_USD_PER_MT
    const late = Boolean(deadline) && invoiceDate > deadline
    const sellingPrice = num(coil.sellingPrice)
    const settledPrice = num(coil.settledPrice)
    return {
      raw: coil, id: coil.id, supplier: coil.supplier || '—', division: coil.division || '—', size: coil.size || '', invoice: coil.invoiceNo || '—', coil: coil.coil || '—',
      date: invoiceDate, invoiceDate, linkedOn, kg, tons, strategy, priced: Boolean(strategy), strategyText: strategy ? strategyTitle(strategy) : 'Unpriced', strategyType: strategy?.pricingType || '',
      linked, finalPrice, provisionalFlag, provisional, diff, delay, interest, tt, sd: num(coil.sdAmount), fa: FA_PER_KG * kg,
      monthly: ((tt * num(record?.monthlyDiscount)) / 1000) * kg, annual: ((tt * num(record?.annualDiscount)) / 1000) * kg,
      cf: late ? tons * cfRate * tt : 0, freight: inrOf(record?.freight, tons, tt), godown: inrOf(record?.godown, tons, tt),
      sellingDate: coil.sellingDate || '', sellingPrice, settledPrice, gain: sellingPrice > 0 && settledPrice > 0 ? (sellingPrice - settledPrice) * kg : null, customer: NOT_RECORDED, record, booking,
    }
  })

  // Approved PNDL bookings with what is still pending against them.
  const bookingRows = bookings.filter((entry) => entry.kind === 'pndl' && isApproved(entry)).map((entry) => {
    const record = recordOf(entry.supplier)
    const life = lifecycle(entry, coilsRaw, today)
    const tt = ctx.value(today).tt
    const cfRate = num(record?.carryForwardPenalty) || CF_PENALTY_USD_PER_MT
    const bwRate = record?.backwardation === null || record?.backwardation === undefined || record?.backwardation === '' ? 0 : num(record.backwardation)
    const overdue = today > life.deadline
    return {
      entry, id: entry.id, supplier: entry.supplier || '—', division: entry.division || '—', date: life.bookingDate, deadline: life.deadline,
      tons: num(entry.tons), lifted: r3(num(entry.tons) - life.pending), pending: life.pending, strategyText: strategyTitle({ pricingMonth: entry.pricingMonth || entry.month, pricingType: entry.pricingType, periodFrom: entry.periodFrom, periodTo: entry.periodTo }), strategyType: entry.pricingType,
      cf: overdue ? life.pending * cfRate * tt : 0, bw: bwRate ? life.pending * bwRate * (record?.currency === 'INR' ? 1 : tt) : 0, overdue,
    }
  })

  const masters = loadMasterLists()
  const supplierNames = [...new Set([...suppliers.map((item) => item.name), ...bookings.map((item) => item.supplier)].filter(Boolean))].sort()
  const divisions = [...new Set([...masters.divisions, ...bookings.map((item) => item.division)].filter(Boolean))]
  return { proc, market, suppliers, ledger, ctx, today, coils, coilsRaw, bookingRows, bookings, supplierNames, divisions, recordOf }
}

// --- Grouping engine ---------------------------------------------------------------------------------------------

const asc = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true })
const DIMS = {
  date: { columns: [{ key: 'date', label: 'Date', type: 'date' }], key: (f) => f.date, cells: (f, k) => ({ date: k }) },
  month: { columns: [{ key: 'month', label: 'Month', type: 'month' }], key: (f) => f.date.slice(0, 7), cells: (f, k) => ({ month: k }) },
  year: { columns: [{ key: 'year', label: 'Year', type: 'text' }], key: (f) => f.date.slice(0, 4), cells: (f, k) => ({ year: k }) },
  division: { columns: [{ key: 'division', label: 'Division', type: 'text' }], key: (f) => f.division, cells: (f, k) => ({ division: k }) },
  supplier: { columns: [{ key: 'supplier', label: 'Supplier', type: 'text' }], key: (f) => f.supplier, cells: (f, k) => ({ supplier: k }) },
  customer: { columns: [{ key: 'customer', label: 'Customer', type: 'text' }], key: (f) => f.customer || NOT_RECORDED, cells: (f, k) => ({ customer: k }) },
  price: { columns: [{ key: 'strategyText', label: 'Price strategy', type: 'text' }], key: (f) => f.strategyText, cells: (f, k) => ({ strategyText: k }) },
  invoice: {
    columns: [{ key: 'invoice', label: 'Invoice no', type: 'text' }, { key: 'coil', label: 'Coil no', type: 'text' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'supplier', label: 'Supplier', type: 'text' }, { key: 'division', label: 'Division', type: 'text' }],
    key: (f) => `${f.invoice}|${f.coil}|${f.supplier}`, cells: (f) => ({ invoice: f.invoice, coil: f.coil, date: f.date, supplier: f.supplier, division: f.division }),
  },
  coil: {
    columns: [{ key: 'coil', label: 'Coil no', type: 'text' }, { key: 'invoice', label: 'Invoice no', type: 'text' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'supplier', label: 'Supplier', type: 'text' }, { key: 'division', label: 'Division', type: 'text' }],
    key: (f) => `${f.coil}|${f.invoice}|${f.supplier}`, cells: (f) => ({ coil: f.coil, invoice: f.invoice, date: f.date, supplier: f.supplier, division: f.division }),
  },
}

function aggregate(facts, measure) {
  if (measure.agg === 'wavg') {
    const weight = measure.weight || 'kg'
    const used = facts.filter((f) => f[measure.key] !== null && f[measure.key] !== undefined)
    const total = used.reduce((sum, f) => sum + (f[weight] || 0), 0)
    return total > 0 ? r2(used.reduce((sum, f) => sum + f[measure.key] * (f[weight] || 0), 0) / total) : null
  }
  if (measure.agg === 'join') return [...new Set(facts.map((f) => f[measure.key]).filter(Boolean))].join(', ')
  const total = facts.reduce((sum, f) => sum + (Number(f[measure.key]) || 0), 0)
  return measure.type === 'mt' ? r3(total) : measure.type === 'int' ? Math.round(total) : r2(total)
}

/** Groups facts by a view and sums, averages or joins each measure. Adds a Total row. */
export function group(facts, view, measures) {
  const dim = DIMS[view] || DIMS.date
  const buckets = new Map()
  facts.forEach((fact) => { const key = dim.key(fact); const bucket = buckets.get(key) || { first: fact, list: [] }; bucket.list.push(fact); buckets.set(key, bucket) })
  const finish = (row) => { measures.filter((m) => m.derive).forEach((m) => { row[m.key] = m.derive(row) }); return row }
  const rows = [...buckets.keys()].sort(asc).map((key) => {
    const bucket = buckets.get(key)
    const row = { ...dim.cells(bucket.first, key) }
    measures.filter((m) => !m.derive).forEach((m) => { row[m.key] = aggregate(bucket.list, m) })
    return finish(row)
  })
  const totals = { [dim.columns[0].key]: 'Total' }
  measures.filter((m) => !m.derive && m.agg !== 'join').forEach((m) => { totals[m.key] = aggregate(facts, m) })
  finish(totals)
  return { columns: [...dim.columns, ...measures.map(({ key, label, type }) => ({ key, label, type }))], rows, totals: rows.length ? totals : null }
}

/** Applies the filters a report declares. */
export function applyFilters(facts, f, names) {
  return facts.filter((fact) => {
    if (names.includes('period') && ((f.from && fact.date < f.from) || (f.to && fact.date > f.to))) return false
    if (names.includes('supplier') && f.supplier && fact.supplier !== f.supplier) return false
    if (names.includes('division') && f.division && fact.division !== f.division) return false
    if (names.includes('strategy') && f.strategy && fact.strategyType !== f.strategy) return false
    if (names.includes('invoice') && f.invoice) {
      const needle = f.invoice.trim().toLowerCase()
      if (!`${fact.invoice} ${fact.coil}`.toLowerCase().includes(needle)) return false
    }
    return true
  })
}

const M = {
  coils: { key: 'coils', label: 'Coils', type: 'int' },
  kg: { key: 'kg', label: 'Qty (KG)', type: 'kg' },
  mt: { key: 'mt', label: 'Qty (MT)', type: 'mt' },
}
const measure = (key, label, type, extra = {}) => ({ key, label, type, ...extra })

// --- Fact builders shared by several reports ---------------------------------------------------------------------

const coilFact = (c, extra = {}) => ({ ...c, coils: 1, mt: c.tons, ...extra })

function chargeFacts(base) {
  const facts = base.coils.map((c) => coilFact(c, { date: valid(c.linkedOn) ? c.linkedOn : c.date, interestInr: c.interest, cfInr: c.cf, bwInr: 0, freightInr: c.freight, godownInr: c.godown }))
  // Quantity still pending against a booking: carry forward once it is overdue, backwardation when the supplier has it.
  base.bookingRows.filter((b) => b.pending > 0).forEach((b) => {
    const common = { supplier: b.supplier, division: b.division, invoice: '—', coil: '—', strategyText: b.strategyText, strategyType: b.strategyType, customer: NOT_RECORDED, coils: 0, mt: 0, kg: 0, interestInr: 0, freightInr: 0, godownInr: 0 }
    if (b.cf > 0) facts.push({ ...common, date: b.deadline, cfInr: b.cf, bwInr: 0 })
    if (b.bw > 0) facts.push({ ...common, date: b.date, cfInr: 0, bwInr: b.bw })
  })
  return facts.map((f) => ({ ...f, totalInr: f.interestInr + f.cfInr + f.bwInr + f.freightInr + f.godownInr }))
}

function alertFacts(base) {
  const month = base.today.slice(0, 7)
  return base.coils.filter((c) => !c.priced).map((c) => {
    const terms = termsFor(c.record, base.today)
    const selling = previousFortnightPrice(base.ctx, base.today, terms)
    const options = FORECAST_STRATEGIES.map((name) => ({ name, price: strategyPrice(base.ctx, name, month, base.today, terms, true).price }))
    const best = options.reduce((winner, item) => (item.price < winner.price ? item : winner))
    const gap = (selling - best.price) * c.kg
    return coilFact(c, { sellingPrice: r2(selling), bestPrice: r2(best.price), bestStrategy: best.name, benefit: gap > 0 ? r2(gap) : 0, loss: gap < 0 ? r2(-gap) : 0 })
  })
}

// --- Reports ----------------------------------------------------------------------------------------------------

/** A report built from facts: filter, then group by the chosen view. */
function viaFacts({ facts, measures, filters, views }) {
  return { views, filters, run: (base, f) => { const rows = applyFilters(facts(base), f, filters); return group(rows, f.view, measures) } }
}

const TIME = ['date', 'month', 'year']

export const REPORTS = [
  {
    id: 1, category: 'pending', bare: true, title: 'Pending DBNP quantities', short: 'Delivered but not priced, by date, division and supplier.',
    note: 'DBNP is copper delivered but not yet priced. Coils with no booking strategy and no linked price are counted on their invoice date.',
    ...viaFacts({ views: ['date', 'division', 'supplier'], filters: ['period', 'supplier', 'division'], measures: [M.coils, M.kg, M.mt],
      facts: (base) => base.coils.filter((c) => !c.priced).map((c) => coilFact(c)) }),
  },
  {
    id: 2, category: 'pending', bare: true, title: 'Pending PBND quantities', short: 'Priced but not yet delivered, by date, division and supplier.',
    note: 'PBND is copper booked at a price but not yet lifted. Only approved bookings count; pending = booked MT minus lifted MT, shown on the booking date.',
    ...viaFacts({ views: ['date', 'division', 'supplier'], filters: ['period', 'supplier', 'division'],
      measures: [measure('bookings', 'Bookings', 'int'), measure('booked', 'Booked (MT)', 'mt'), measure('lifted', 'Lifted (MT)', 'mt'), measure('pendingMt', 'Pending (MT)', 'mt')],
      facts: (base) => base.bookingRows.filter((b) => b.pending > 0).map((b) => ({ ...b, invoice: '—', coil: '—', bookings: 1, booked: b.tons, lifted: b.lifted, pendingMt: b.pending })) }),
  },
  {
    id: 3, category: 'purchase', title: 'Copper purchase details', short: 'Coils purchased with quantity, price and value.',
    note: 'One line per coil on its invoice date. Price is the provisional price when there is one, otherwise the linked price. Value = price × KG.',
    ...viaFacts({ views: [...TIME, 'supplier'], filters: ['period', 'supplier', 'division'],
      measures: [M.coils, M.kg, M.mt, measure('unit', 'Avg price (INR/KG)', 'price', { agg: 'wavg' }), measure('value', 'Purchase value (INR)', 'inr')],
      facts: (base) => base.coils.map((c) => { const unit = c.provisional ?? c.linked; return coilFact(c, { unit, value: unit ? unit * c.kg : 0 }) }) }),
  },
  {
    id: 4, category: 'purchase', title: 'Copper price linking details', short: 'Coils with the strategy they were linked to and the linked price.',
    note: 'Priced coils on the date the price was linked. Linked price is the strategy average for its window (before supplier discounts); final price is after the monthly and annual discounts.',
    ...viaFacts({ views: [...TIME, 'supplier'], filters: ['period', 'supplier', 'division', 'strategy'],
      measures: [M.coils, M.kg, measure('linked', 'Linked price (INR/KG)', 'price', { agg: 'wavg' }), measure('finalPrice', 'Final price (INR/KG)', 'price', { agg: 'wavg' }), measure('strategies', 'Strategies', 'text', { agg: 'join' })],
      facts: (base) => base.coils.filter((c) => c.priced).map((c) => coilFact(c, { date: valid(c.linkedOn) ? c.linkedOn : c.date, strategies: c.strategyText })) }),
  },
  {
    id: 5, category: 'pl', title: 'Credit & debit on price linking', short: 'Provisional against linked price: what is credited or debited.',
    note: 'Difference = (provisional price − linked price) × KG × (1 + GST). A positive difference is a credit, a negative one a debit. GST comes from the supplier master (18% when not set).',
    ...viaFacts({ views: [...TIME, 'division', 'invoice', 'supplier'], filters: ['period', 'supplier', 'division', 'invoice', 'strategy'],
      measures: [M.kg, measure('provisional', 'Provisional price (INR/KG)', 'price', { agg: 'wavg' }), measure('linked', 'Linked price (INR/KG)', 'price', { agg: 'wavg' }), measure('credit', 'Credit (INR)', 'inr'), measure('debit', 'Debit (INR)', 'inr'), measure('net', 'Net (INR)', 'inr', { derive: (row) => r2((row.credit || 0) - (row.debit || 0)) })],
      facts: (base) => base.coils.filter((c) => c.diff !== null).map((c) => coilFact(c, { date: valid(c.linkedOn) ? c.linkedOn : c.date, credit: c.diff > 0 ? r2(c.diff) : 0, debit: c.diff < 0 ? r2(-c.diff) : 0 })) }),
  },
  {
    id: 6, category: 'planning', title: 'Requirement vs booking vs lifting', short: 'Copper required, booked and lifted side by side.',
    note: 'Requirement comes from approved monthly requirements (counted on the 1st of the month). Booked is approved PNDL quantity on the booking date; lifted is coil quantity on the invoice date. Balance = requirement − lifted.',
    ...viaFacts({ views: [...TIME, 'division'], filters: ['period', 'division'],
      measures: [measure('required', 'Requirement (MT)', 'mt'), measure('booked', 'Booked (MT)', 'mt'), measure('lifted', 'Lifted (MT)', 'mt'), measure('balance', 'Balance to lift (MT)', 'mt', { derive: (row) => r3((row.required || 0) - (row.lifted || 0)) })],
      facts: (base) => [
        ...base.proc.requirements.filter((req) => req.status === 'approved').flatMap((req) => req.rows.filter((row) => num(row.required) > 0).map((row) => ({ date: `${req.month}-01`, supplier: '—', division: row.division, invoice: '—', coil: '—', strategyText: '', strategyType: '', customer: NOT_RECORDED, required: num(row.required), booked: 0, lifted: 0 }))),
        ...base.bookingRows.map((b) => ({ ...b, invoice: '—', coil: '—', required: 0, booked: b.tons, lifted: 0 })),
        ...base.coils.map((c) => ({ ...c, required: 0, booked: 0, lifted: c.tons })),
      ] }),
  },
  {
    id: 7, category: 'purchase', title: 'Provisional price details', short: 'Provisional prices on lifted coils.',
    note: 'Provisional price is the figure entered on the coil, or the booking unit rate when none was entered. Value = provisional price × KG.',
    ...viaFacts({ views: [...TIME, 'supplier'], filters: ['period', 'supplier', 'division'],
      measures: [M.coils, M.kg, M.mt, measure('provisional', 'Provisional price (INR/KG)', 'price', { agg: 'wavg' }), measure('value', 'Provisional value (INR)', 'inr')],
      facts: (base) => base.coils.filter((c) => c.provisional !== null).map((c) => coilFact(c, { value: c.provisional * c.kg })) }),
  },
  {
    id: 8, category: 'purchase', title: 'Final price details', short: 'Final price by pricing month, supplier and strategy.',
    note: 'Final price is the strategy average for its pricing month after supplier discounts. Quantities are the coils priced at it. "Provisional" means some days in the window are projected, not yet in the market data.',
    ...viaFacts({ views: ['month', 'year', 'supplier', 'price'], filters: ['period', 'supplier', 'strategy'],
      measures: [M.coils, M.kg, measure('finalPrice', 'Final price (INR/KG)', 'price', { agg: 'wavg' }), measure('linked', 'Price before discounts (INR/KG)', 'price', { agg: 'wavg' }), measure('status', 'Status', 'text', { agg: 'join' })],
      facts: (base) => base.coils.filter((c) => c.priced).map((c) => coilFact(c, { date: `${c.strategy.pricingMonth}-01`, status: c.provisionalFlag ? 'Provisional' : 'Final' })) }),
  },
  {
    id: 9, category: 'pl', title: 'Gain or loss details', short: 'Selling price against the settled price on linked coils.',
    note: 'Only coils with a selling price are listed. Gain or loss = (selling price − settled price) × KG. Customer is not recorded in the app yet, so it shows "Not recorded".',
    ...viaFacts({ views: [...TIME, 'division', 'invoice', 'coil', 'customer', 'price'], filters: ['period', 'supplier', 'division', 'invoice', 'strategy'],
      measures: [M.coils, M.kg, measure('sellingPrice', 'Selling price (INR/KG)', 'price', { agg: 'wavg' }), measure('settledPrice', 'Settled price (INR/KG)', 'price', { agg: 'wavg' }), measure('gainInr', 'Gain (INR)', 'inr'), measure('lossInr', 'Loss (INR)', 'inr'), measure('netInr', 'Net (INR)', 'inr', { derive: (row) => r2((row.gainInr || 0) - (row.lossInr || 0)) })],
      facts: (base) => base.coils.filter((c) => c.gain !== null).map((c) => coilFact(c, { date: valid(c.sellingDate) ? c.sellingDate : c.date, gainInr: c.gain > 0 ? r2(c.gain) : 0, lossInr: c.gain < 0 ? r2(-c.gain) : 0 })) }),
  },
  {
    id: 10, category: 'planning', title: 'Annual contract quantity vs lifted and priced', short: 'Each supplier contract against what has been lifted and priced.',
    note: 'Lifted counts coils invoiced inside the contract period; priced counts those that already have a strategy or linked price.',
    views: ['supplier'], filters: ['supplier'],
    run: (base, f) => {
      const names = f.supplier ? [f.supplier] : base.supplierNames
      const rows = names.map((name) => {
        const record = base.recordOf(name)
        const inContract = (c) => c.supplier === name && (!record?.contractStart || c.date >= record.contractStart) && (!record?.contractEnd || c.date <= record.contractEnd)
        const lifted = r3(base.coils.filter(inContract).reduce((sum, c) => sum + c.tons, 0))
        const priced = r3(base.coils.filter((c) => inContract(c) && c.priced).reduce((sum, c) => sum + c.tons, 0))
        const annual = num(record?.annualQty)
        return { supplier: name, start: record?.contractStart || '', end: record?.contractEnd || '', annual, lifted, priced, balance: annual ? r3(annual - lifted) : null, pctLifted: annual ? r2((lifted / annual) * 100) : null, pctPriced: annual ? r2((priced / annual) * 100) : null }
      })
      const sum = (key) => r3(rows.reduce((total, row) => total + (row[key] || 0), 0))
      const annual = sum('annual')
      return {
        columns: [{ key: 'supplier', label: 'Supplier', type: 'text' }, { key: 'start', label: 'Contract start', type: 'date' }, { key: 'end', label: 'Contract end', type: 'date' }, { key: 'annual', label: 'Annual quantity (MT)', type: 'mt' }, { key: 'lifted', label: 'Lifted (MT)', type: 'mt' }, { key: 'priced', label: 'Priced (MT)', type: 'mt' }, { key: 'balance', label: 'Balance to lift (MT)', type: 'mt' }, { key: 'pctLifted', label: 'Lifted %', type: 'pct' }, { key: 'pctPriced', label: 'Priced %', type: 'pct' }],
        rows,
        totals: rows.length ? { supplier: 'Total', annual, lifted: sum('lifted'), priced: sum('priced'), balance: annual ? r3(annual - sum('lifted')) : null, pctLifted: annual ? r2((sum('lifted') / annual) * 100) : null, pctPriced: annual ? r2((sum('priced') / annual) * 100) : null } : null,
      }
    },
  },
  {
    id: 11, category: 'market', title: 'LME & SBI TT trends', short: 'Opening, closing, low and high for LME copper and SBI TT.',
    note: 'LME copper is in USD per MT and SBI TT in INR per USD. Opening is the first value of the period, closing the last, low and high the extremes. SBI TT has one rate a day, so its opening, closing, low and high come from those daily rates.',
    views: TIME, filters: ['period'],
    run: (base, f) => {
      const keyOf = (date) => (f.view === 'month' ? date.slice(0, 7) : f.view === 'year' ? date.slice(0, 4) : date)
      const inRange = (row) => (!f.from || row.date >= f.from) && (!f.to || row.date <= f.to)
      const stamp = (row) => `${row.date} ${row.time || '00:00'}`
      const buckets = new Map()
      const slot = (key) => { if (!buckets.has(key)) buckets.set(key, { lme: [], tt: [] }); return buckets.get(key) }
      base.market.lme.filter(inRange).forEach((row) => slot(keyOf(row.date)).lme.push(row))
      base.market.sbi.filter(inRange).forEach((row) => slot(keyOf(row.date)).tt.push(row))
      const rows = [...buckets.keys()].sort(asc).map((key) => {
        const lme = [...buckets.get(key).lme].sort((a, b) => stamp(a).localeCompare(stamp(b)))
        const tt = [...buckets.get(key).tt].sort((a, b) => stamp(a).localeCompare(stamp(b)))
        return {
          period: key,
          lmeOpen: lme.length ? lme[0].open : null, lmeClose: lme.length ? lme.at(-1).close : null, lmeLow: lme.length ? Math.min(...lme.map((x) => x.low)) : null, lmeHigh: lme.length ? Math.max(...lme.map((x) => x.high)) : null,
          ttOpen: tt.length ? tt[0].rate : null, ttClose: tt.length ? tt.at(-1).rate : null, ttLow: tt.length ? Math.min(...tt.map((x) => x.rate)) : null, ttHigh: tt.length ? Math.max(...tt.map((x) => x.rate)) : null,
        }
      })
      const type = f.view === 'month' ? 'month' : f.view === 'date' ? 'date' : 'text'
      return {
        columns: [{ key: 'period', label: f.view === 'month' ? 'Month' : f.view === 'year' ? 'Year' : 'Date', type },
          { key: 'lmeOpen', label: 'LME opening (USD/MT)', type: 'price' }, { key: 'lmeClose', label: 'LME closing (USD/MT)', type: 'price' }, { key: 'lmeLow', label: 'LME low (USD/MT)', type: 'price' }, { key: 'lmeHigh', label: 'LME high (USD/MT)', type: 'price' },
          { key: 'ttOpen', label: 'SBI TT opening (INR/USD)', type: 'price' }, { key: 'ttClose', label: 'SBI TT closing (INR/USD)', type: 'price' }, { key: 'ttLow', label: 'SBI TT low (INR/USD)', type: 'price' }, { key: 'ttHigh', label: 'SBI TT high (INR/USD)', type: 'price' }],
        rows, totals: null,
      }
    },
  },
  {
    id: 12, category: 'charges', title: 'Interest, carry forward & backwardation charges', short: 'Extra charges by date, division and invoice.',
    note: 'Interest = FA amount × rate ÷ 365 × delay days. Carry forward is charged on coils lifted after the booking deadline and on overdue pending quantity. Backwardation = pending MT × the supplier backwardation rate (shown only when the supplier has one).',
    ...viaFacts({ views: [...TIME, 'division', 'invoice'], filters: ['period', 'supplier', 'division', 'invoice'],
      measures: [measure('interestInr', 'Interest (INR)', 'inr'), measure('cfInr', 'Carry forward (INR)', 'inr'), measure('bwInr', 'Backwardation (INR)', 'inr'), measure('t', 'Total (INR)', 'inr', { derive: (row) => r2((row.interestInr || 0) + (row.cfInr || 0) + (row.bwInr || 0)) })],
      facts: (base) => chargeFacts(base) }),
  },
  {
    id: 13, category: 'charges', title: 'Blockage amount: security deposit & FA', short: 'Money blocked in SD and FA charges, with the quantities behind it.',
    note: 'PBND (priced, not delivered) is blocked at the SD rate; DBNP (delivered, not priced) and the manual LBNF and LBPP quantities at the FA rate. Rates and manual quantities come from the Ledger page.',
    views: ['supplier'], filters: ['asOn', 'supplier'],
    run: (base, f) => {
      const asOn = f.asOn || base.today
      const sdRate = num(base.ledger?.rates?.sd)
      const faRate = num(base.ledger?.rates?.fa)
      const names = (f.supplier ? [f.supplier] : base.supplierNames).filter((name) => base.bookings.some((b) => b.supplier === name) || base.ledger?.blockage?.[name])
      const rows = []
      names.forEach((name) => {
        const coils = base.coilsRaw.filter((c) => c.supplier === name && (!c.invoiceDate || c.invoiceDate <= asOn))
        const pbnd = base.bookings.filter((b) => b.kind === 'pndl' && b.supplier === name && isApproved(b)).reduce((sum, b) => sum + Math.max(0, num(b.tons) - coils.filter((c) => c.pndlId === b.id).reduce((total, c) => total + num(c.tons), 0)), 0)
        const dbnp = coils.filter((c) => !coilStrategy(c, base.bookings)).reduce((sum, c) => sum + num(c.tons), 0)
        const manual = base.ledger?.blockage?.[name] || {}
        const lines = [
          ['PBND', 'Priced, not delivered', pbnd, sdRate, 'Security deposit'], ['DBNP', 'Delivered, not priced', dbnp, faRate, 'FA charges'],
          ['DBNP - LBNF', 'Manual quantity', num(manual.lbnf), faRate, 'FA charges'], ['DBNP - LBPP', 'Manual quantity', num(manual.lbpp), faRate, 'FA charges'],
        ]
        lines.forEach(([code, hint, qty, rate, kind]) => rows.push({ supplier: name, code, hint, kind, qty: r3(qty), rate, amount: r2(qty * rate) }))
      })
      const totalAmount = r2(rows.reduce((sum, row) => sum + row.amount, 0))
      return {
        columns: [{ key: 'supplier', label: 'Supplier', type: 'text' }, { key: 'code', label: 'Category', type: 'text' }, { key: 'hint', label: 'Description', type: 'text' }, { key: 'kind', label: 'Blocked as', type: 'text' }, { key: 'qty', label: 'Quantity (MT)', type: 'mt' }, { key: 'rate', label: 'Rate (INR/MT)', type: 'inr' }, { key: 'amount', label: 'Blocked amount (INR)', type: 'inr' }],
        rows, totals: rows.length ? { supplier: 'Total', qty: r3(rows.reduce((sum, row) => sum + row.qty, 0)), amount: totalAmount } : null,
      }
    },
  },
  {
    id: 14, category: 'alerts', title: 'Alert: potential price benefit', short: 'Unpriced coils where linking now would gain.',
    note: 'For coils delivered but not priced: the selling price is the previous fortnight average, compared with the cheapest strategy price this month (after discounts). Benefit = (selling − cheapest) × KG, shown only where it is positive.',
    ...viaFacts({ views: ['date', 'division', 'invoice'], filters: ['period', 'supplier', 'division', 'invoice'],
      measures: [M.kg, measure('sellingPrice', 'Selling price (INR/KG)', 'price', { agg: 'wavg' }), measure('bestPrice', 'Best strategy price (INR/KG)', 'price', { agg: 'wavg' }), measure('bestStrategy', 'Best strategy', 'text', { agg: 'join' }), measure('benefit', 'Potential benefit (INR)', 'inr')],
      facts: (base) => alertFacts(base).filter((f) => f.benefit > 0) }),
  },
  {
    id: 15, category: 'alerts', title: 'Alert: potential loss', short: 'Unpriced coils where linking now would lose.',
    note: 'The same comparison as the benefit alert, listing coils where even the cheapest strategy price is above the selling price. Loss = (cheapest − selling) × KG.',
    ...viaFacts({ views: ['date', 'division', 'invoice'], filters: ['period', 'supplier', 'division', 'invoice'],
      measures: [M.kg, measure('sellingPrice', 'Selling price (INR/KG)', 'price', { agg: 'wavg' }), measure('bestPrice', 'Best strategy price (INR/KG)', 'price', { agg: 'wavg' }), measure('bestStrategy', 'Best strategy', 'text', { agg: 'join' }), measure('loss', 'Potential loss (INR)', 'inr')],
      facts: (base) => alertFacts(base).filter((f) => f.loss > 0) }),
  },
  {
    id: 16, category: 'alerts', title: 'Sales details', short: 'Coils sold with selling date, price and value.',
    note: 'Coils with a selling date and price. Value = selling price × KG. The app does not record customers yet, so the customer view groups everything under "Not recorded".',
    ...viaFacts({ views: [...TIME, 'price', 'customer'], filters: ['period', 'supplier', 'division', 'strategy'],
      measures: [M.coils, M.kg, M.mt, measure('sellingPrice', 'Selling price (INR/KG)', 'price', { agg: 'wavg' }), measure('value', 'Sales value (INR)', 'inr')],
      facts: (base) => base.coils.filter((c) => c.sellingPrice > 0).map((c) => coilFact(c, { date: valid(c.sellingDate) ? c.sellingDate : c.date, value: c.sellingPrice * c.kg })) }),
  },
  {
    id: 17, category: 'planning', title: 'Terms & conditions revisions', short: 'Premium, multiplication factor and conversion cost changes by supplier.',
    note: 'Each row is one dated change in a supplier rate schedule, plus the last time the supplier record was updated.',
    views: ['detail', ...TIME, 'supplier'], filters: ['period', 'supplier'],
    run: (base, f) => {
      const facts = []
      const TERMS = [['premium', 'Premium'], ['multiplicationFactor', 'Multiplication factor'], ['conversionCost', 'Conversion cost']]
      base.suppliers.forEach((record) => {
        TERMS.forEach(([key, label]) => (record[key]?.rows || []).forEach((row, index) => facts.push({ date: row.from, supplier: record.name, term: label, value: row.value, unit: record[key].unit || '', revision: index + 1, n: 1, division: '—', invoice: '—', coil: '—', customer: NOT_RECORDED, strategyText: '', strategyType: '' })))
        if (record.updatedAt) facts.push({ date: String(record.updatedAt).slice(0, 10), supplier: record.name, term: 'Supplier record updated', value: record.updatedBy ? `by ${record.updatedBy}` : '', unit: '', revision: '', n: 1, division: '—', invoice: '—', coil: '—', customer: NOT_RECORDED, strategyText: '', strategyType: '' })
      })
      const rows = applyFilters(facts, f, ['period', 'supplier'])
      if (f.view === 'detail') {
        const sorted = [...rows].sort((a, b) => `${a.supplier}${a.term}${a.date}`.localeCompare(`${b.supplier}${b.term}${b.date}`))
        return { columns: [{ key: 'supplier', label: 'Supplier', type: 'text' }, { key: 'term', label: 'Term', type: 'text' }, { key: 'date', label: 'Effective from', type: 'date' }, { key: 'value', label: 'Value', type: 'text' }, { key: 'unit', label: 'Unit', type: 'text' }, { key: 'revision', label: 'Revision no', type: 'text' }], rows: sorted, totals: null }
      }
      return group(rows, f.view, [measure('n', 'Revisions', 'int'), measure('term', 'Terms changed', 'text', { agg: 'join' })])
    },
  },
  {
    id: 18, category: 'pl', title: 'Consolidated P&L on copper purchase', short: 'All gains and losses together, with extra charges deducted.',
    note: 'Net = price-linking gain or loss + sales gain or loss + discounts received − extra charges (interest, carry forward, backwardation, freight, godown). Price-linking gain or loss is the credit or debit from provisional against linked price.',
    ...viaFacts({ views: [...TIME, 'division', 'supplier'], filters: ['period', 'supplier', 'division'],
      measures: [measure('linkGl', 'Price-linking gain / (loss)', 'inr'), measure('salesGl', 'Sales gain / (loss)', 'inr'), measure('discounts', 'Discounts received', 'inr'), measure('charges', 'Extra charges', 'inr'), measure('netPl', 'Net P&L (INR)', 'inr', { derive: (row) => r2((row.linkGl || 0) + (row.salesGl || 0) + (row.discounts || 0) - (row.charges || 0)) })],
      facts: (base) => chargeFacts(base).map((f) => ({ ...f, linkGl: f.diff || 0, salesGl: f.gain || 0, discounts: (f.monthly || 0) + (f.annual || 0), charges: f.totalInr })) }),
  },
  {
    id: 19, category: 'charges', title: 'Consolidated extra charges', short: 'Interest, carry forward, backwardation, freight and godown together.',
    note: 'Freight and godown come from the supplier master (per MT, USD converted at the SBI TT) on the lifted quantity. Interest, carry forward and backwardation follow the same rules as the charges report.',
    ...viaFacts({ views: [...TIME, 'division', 'supplier'], filters: ['period', 'supplier', 'division'],
      measures: [measure('interestInr', 'Interest (INR)', 'inr'), measure('cfInr', 'Carry forward (INR)', 'inr'), measure('bwInr', 'Backwardation (INR)', 'inr'), measure('freightInr', 'Freight (INR)', 'inr'), measure('godownInr', 'Godown (INR)', 'inr'), measure('t', 'Total extra charges (INR)', 'inr', { derive: (row) => r2((row.interestInr || 0) + (row.cfInr || 0) + (row.bwInr || 0) + (row.freightInr || 0) + (row.godownInr || 0)) })],
      facts: (base) => chargeFacts(base) }),
  },
  {
    id: 20, category: 'charges', title: 'Monthly & yearly discount details', short: 'Monthly and annual contract discounts received.',
    note: 'Discount = SBI TT × discount (USD per MT, from the supplier master) ÷ 1000 × KG, worked out for the monthly and the annual discount separately.',
    ...viaFacts({ views: [...TIME, 'division', 'supplier'], filters: ['period', 'supplier', 'division'],
      measures: [M.kg, measure('monthly', 'Monthly discount (INR)', 'inr'), measure('annual', 'Annual discount (INR)', 'inr'), measure('t', 'Total discount (INR)', 'inr', { derive: (row) => r2((row.monthly || 0) + (row.annual || 0)) })],
      facts: (base) => base.coils.map((c) => coilFact(c, { date: valid(c.linkedOn) ? c.linkedOn : c.date })) }),
  },
]

export const reportById = (id) => REPORTS.find((item) => item.id === id)
export const defaultFilters = (report) => ({ view: report.views[0], from: '', to: '', supplier: '', division: '', invoice: '', strategy: '', asOn: '' })

/** Runs a report. Returns { columns, rows, totals }. */
export function runReport(report, base, filters) {
  const f = { ...defaultFilters(report), ...filters }
  if (!report.views.includes(f.view)) f.view = report.views[0]
  return report.run(base, f)
}

/** The filter summary printed on the Excel sheet. */
export function filterSummary(report, filters) {
  const f = { ...defaultFilters(report), ...filters }
  const parts = [`View: ${VIME(f.view)}`]
  if (report.filters.includes('period') && (f.from || f.to)) parts.push(`Period: ${f.from || 'start'} to ${f.to || 'today'}`)
  if (report.filters.includes('asOn') && f.asOn) parts.push(`As on: ${f.asOn}`)
  if (report.filters.includes('supplier') && f.supplier) parts.push(`Supplier: ${f.supplier}`)
  if (report.filters.includes('division') && f.division) parts.push(`Division: ${f.division}`)
  if (report.filters.includes('strategy') && f.strategy) parts.push(`Strategy: ${f.strategy}`)
  if (report.filters.includes('invoice') && f.invoice) parts.push(`Invoice / coil: ${f.invoice}`)
  return parts.join('  ·  ')
}
const VIME = (view) => VIEW_LABEL[view] || view

export { PRICING_TYPES, monthLabel, unitLabel, orDash }
