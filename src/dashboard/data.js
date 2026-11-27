// Coptech dashboard view model.
//
// Everything the dashboard renders comes from getDashboardData({ supplier, period }).
// Today it is computed from synthetic workbook figures; swap this module for an API
// client returning the same shape and the UI does not change.
//
// The April 2026 reference period reproduces the Apr'26 workbook figures used in the
// design mock exactly. Other periods are deterministic, internally consistent variants
// (lifted <= booked, priced <= lifted, product and division splits sum to totals).

export const SUPPLIERS = ['Hindalco', 'Vedanta']
export const PRODUCTS = ['PP Wire', 'Cable', 'Rod']
export const DIVISIONS = ['Wire', 'Rod', 'Copper']
export const DIVISION_SERIES = [
  { key: 'requirement', label: 'Requirement' },
  { key: 'booking', label: 'Booking' },
  { key: 'lifting', label: 'Lifting' },
  { key: 'linking', label: 'Price linking' },
]
export const CHARGE_LABELS = {
  interest: 'Interest',
  carryForward: 'Carryforward charge',
  backwardation: 'Backwardation charge',
  securityDeposit: 'Security deposit',
  faCharges: 'FA charges',
}

export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const REFERENCE_PERIOD = Object.freeze({ year: 2026, month: 3 })
const FIRST_PERIOD = Object.freeze({ year: 2024, month: 3 })

// ---------------------------------------------------------------------------
// Period helpers (month is 0-based; fiscal year runs April to March)

const toIndex = (period) => period.year * 12 + period.month
const fromIndex = (index) => ({ year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 })

export const addMonths = (period, count) => fromIndex(toIndex(period) + count)
export const monthsBetween = (from, to) => toIndex(to) - toIndex(from)
export const samePeriod = (a, b) => toIndex(a) === toIndex(b)
export const periodKey = (period) => `${period.year}-${String(period.month + 1).padStart(2, '0')}`
export const parsePeriodKey = (key) => {
  const [year, month] = key.split('-').map(Number)
  return { year, month: month - 1 }
}
export const periodLabel = (period) => `${MONTH_SHORT[period.month]}'${String(period.year).slice(-2)}`
export const fiscalYearOf = (period) => (period.month >= 3 ? period.year : period.year - 1)
export const fiscalYearLabel = (fy) => `${fy}-${String(fy + 1).slice(-2)}`
const daysInMonth = (period) => new Date(period.year, period.month + 1, 0).getDate()

/** Latest period with data: the current calendar month, never earlier than the reference period. */
export function latestPeriod(now = new Date()) {
  const current = { year: now.getFullYear(), month: now.getMonth() }
  return toIndex(current) < toIndex(REFERENCE_PERIOD) ? REFERENCE_PERIOD : current
}

/** Newest first, from the latest period back to April 2024. */
export function periodOptions(latest = latestPeriod()) {
  const options = []
  for (let index = toIndex(latest); index >= toIndex(FIRST_PERIOD); index -= 1) options.push(fromIndex(index))
  return options
}

export function fiscalYearOptions(latest = latestPeriod()) {
  const years = []
  for (let fy = fiscalYearOf(latest); fy >= fiscalYearOf(FIRST_PERIOD); fy -= 1) years.push(fy)
  return years
}

/** Same month in another fiscal year, clamped to the available range. */
export function periodInFiscalYear(period, fy, latest = latestPeriod()) {
  const year = period.month >= 3 ? fy : fy + 1
  const candidate = { year, month: period.month }
  if (toIndex(candidate) > toIndex(latest)) return latest
  if (toIndex(candidate) < toIndex(FIRST_PERIOD)) return FIRST_PERIOD
  return candidate
}

// ---------------------------------------------------------------------------
// Deterministic variation

function unit(seed) {
  let hash = 2166136261
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return ((hash >>> 0) % 100000) / 100000
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const sum = (values) => values.reduce((total, value) => total + value, 0)

// ---------------------------------------------------------------------------
// Market references (supplier independent): LME copper close in USD/t, SBI TT in INR/USD

const LME_ANCHORS = { [-7]: 13180, [-6]: 13215, [-5]: 13236, [-4]: 13560, [-3]: 13512.3, [-2]: 13792.4, [-1]: 13730.62, 0: 14322.5 }

function lmeClose(offset) {
  if (LME_ANCHORS[offset] !== undefined) return LME_ANCHORS[offset]
  if (offset < -7) return LME_ANCHORS[-7] * 1.016 ** (offset + 7) * (1 + 0.012 * Math.sin(offset * 1.7))
  return LME_ANCHORS[0] * 1.006 ** offset * (1 + 0.01 * Math.sin(offset * 1.3))
}

function lmePreviousClose(offset) {
  if (offset === 0) return 14300.2
  return lmeClose(offset) * (1 + (unit(`prev-close|${offset}`) - 0.62) * 0.006)
}

function ttRate(offset) {
  if (offset === 0) return 94.01
  return 94.01 * 1.0021 ** offset * (1 + 0.002 * Math.sin(offset * 0.9))
}

function ttPreviousRate(offset) {
  if (offset === 0) return 93.88
  return ttRate(offset) * (1 - 0.0004 - 0.001 * unit(`prev-tt|${offset}`))
}

/** INR per kg of copper converted at the SBI TT rate. */
const ttCostOf = (closeUsdPerTonne, rate) => (closeUsdPerTonne / 1000) * rate

// ---------------------------------------------------------------------------
// Supplier workbook figures for the April 2026 reference period

const BASE = {
  Hindalco: {
    premium: 8.4, // INR/kg added to TT cost to reach landing cost
    position: { required: 120, booked: 70, lifted: 29.43, priced: 6.88, purchase: 62.03, ledger: 34.3, opening: 42.4, blocked: 50, securityShare: 24 / 50 },
    charges: { interest: 149375, carryForward: 18522, backwardation: 813148, securityDeposit: 40000, faCharges: 3813920 },
    contract: { quantity: 1924.295, lifted: 211.615, priced: 87.591 },
    productShares: {
      booked: [24.085 / 70, 33.713 / 70, 12.202 / 70],
      lifted: [0.42, 0.4, 0.18],
      linked: [0.47, 0.33, 0.2],
      blocked: [28 / 50, 14 / 50, 8 / 50],
    },
  },
  Vedanta: {
    premium: 9.15,
    position: { required: 96, booked: 58.4, lifted: 40, priced: 25.8, purchase: 53.82, ledger: 28.7, opening: 36.8, blocked: 32.4, securityShare: 15.6 / 32.4 },
    charges: { interest: 116250, carryForward: 24180, backwardation: 642300, securityDeposit: 32000, faCharges: 3241500 },
    contract: { quantity: 1560, lifted: 188.42, priced: 74.215 },
    productShares: {
      booked: [0.31, 0.46, 0.23],
      lifted: [0.33, 0.45, 0.22],
      linked: [0.36, 0.41, 0.23],
      blocked: [0.44, 0.36, 0.2],
    },
  },
}

const DIVISION_SHARES = {
  requirement: [0.38, 0.34, 0.28],
  booking: [0.36, 0.37, 0.27],
  lifting: [0.4, 0.35, 0.25],
  linking: [0.45, 0.3, 0.25],
}

function market(offset, premium) {
  const close = lmeClose(offset)
  const previous = lmePreviousClose(offset)
  const tt = ttRate(offset)
  const previousTt = ttPreviousRate(offset)
  const ttCost = ttCostOf(close, tt)
  const previousTtCost = ttCostOf(previous, previousTt)
  return {
    close,
    previous,
    average3m: (lmeClose(offset - 1) + lmeClose(offset - 2) + lmeClose(offset - 3)) / 3,
    tt,
    previousTt,
    ttCost,
    previousTtCost,
    landing: ttCost + premium,
    previousLanding: previousTtCost + premium,
  }
}

function position(supplier, period) {
  const base = BASE[supplier].position
  const isReference = samePeriod(period, REFERENCE_PERIOD)
  const seed = (name) => unit(`${supplier}|${periodKey(period)}|${name}`)
  const offset = monthsBetween(REFERENCE_PERIOD, period)
  const volume = isReference ? 1 : 0.8 + 0.34 * seed('volume')
  const liftRatio = isReference ? base.lifted / base.booked : clamp((base.lifted / base.booked) * (0.8 + 0.45 * seed('lift')), 0.15, 0.95)
  const priceRatio = isReference ? base.priced / base.lifted : clamp((base.priced / base.lifted) * (0.7 + 0.9 * seed('price')), 0.08, 1)
  const booked = base.booked * volume
  const lifted = booked * liftRatio
  const priced = lifted * priceRatio
  const purchase = isReference ? base.purchase : base.purchase * volume * (0.85 + 0.3 * seed('value')) * (lmeClose(offset) / lmeClose(0))
  const blocked = isReference ? base.blocked : base.blocked * (0.75 + 0.5 * seed('blocked'))
  const ledger = isReference ? base.ledger : purchase * (0.35 + 0.4 * seed('ledger'))
  return {
    required: isReference ? base.required : base.required * volume * (0.92 + 0.2 * seed('required')),
    booked,
    lifted,
    priced,
    pendingLift: booked - lifted,
    pendingPricing: lifted - priced,
    purchase,
    ledger,
    opening: isReference ? base.opening : ledger * (1.1 + 0.25 * seed('opening')),
    blocked,
    blockedSecurity: blocked * base.securityShare,
    blockedFa: blocked * (1 - base.securityShare),
    volume,
  }
}

function charges(supplier, period, volume) {
  const isReference = samePeriod(period, REFERENCE_PERIOD)
  return Object.fromEntries(Object.entries(BASE[supplier].charges).map(([key, value]) => [
    key,
    isReference ? value : value * volume * (0.8 + 0.4 * unit(`${supplier}|${periodKey(period)}|charge|${key}`)),
  ]))
}

function contract(supplier, period) {
  const base = BASE[supplier].contract
  const fy = fiscalYearOf(period)
  const monthsIntoYear = (period.month - 3 + 12) % 12
  const isReference = samePeriod(period, REFERENCE_PERIOD)
  const seed = (name) => unit(`${supplier}|${fy}|${monthsIntoYear}|contract|${name}`)
  const quantity = fy === fiscalYearOf(REFERENCE_PERIOD) ? base.quantity : base.quantity * (0.88 + 0.2 * unit(`${supplier}|${fy}|contract-size`))
  const baseProgress = base.lifted / base.quantity
  const progress = isReference ? baseProgress : clamp((baseProgress + 0.079 * monthsIntoYear) * (0.94 + 0.12 * seed('progress')), 0.04, 0.985)
  const lifted = quantity * progress
  const priced = isReference ? base.priced : lifted * (0.36 + 0.16 * seed('priced'))
  return { fiscalYear: fy, quantity, lifted, priced, pending: quantity - lifted, progress: progress * 100 }
}

function trendStatus(current, previous) {
  const change = previous ? ((current - previous) / previous) * 100 : 0
  if (Math.abs(change) < 0.75) return { label: 'Stable', tone: 'good', change }
  return change > 0 ? { label: 'Rising', tone: 'warn', change } : { label: 'Easing', tone: 'good', change }
}

function priceSeries(supplier, period) {
  const premium = BASE[supplier].premium
  const offset = monthsBetween(REFERENCE_PERIOD, period)
  const at = (monthOffset) => market(monthOffset, premium)

  // Day-wise: five fixings across the month, moving from last month's close to this month's.
  const lastDay = daysInMonth(period)
  const days = [3, 8, 15, 22, lastDay]
  const weights = [0, 0.2, 0.167, 0.417, 1]
  const start = at(offset - 1)
  const end = at(offset)
  const dayLabels = days.map((day) => `${String(day).padStart(2, '0')} ${MONTH_SHORT[period.month]}`)
  const between = (key) => weights.map((weight) => start[key] + (end[key] - start[key]) * weight)

  // Monthly: trailing twelve months ending with the selected period.
  const monthly = Array.from({ length: 12 }, (_, index) => {
    const monthPeriod = addMonths(period, index - 11)
    const values = at(offset + index - 11)
    return { label: periodLabel(monthPeriod), landing: values.landing, ttCost: values.ttCost }
  })

  // Yearly: fiscal-year averages for the last five fiscal years (current year to date).
  const fy = fiscalYearOf(period)
  const yearly = Array.from({ length: 5 }, (_, index) => {
    const year = fy - 4 + index
    const months = []
    for (let month = 0; month < 12; month += 1) {
      const monthPeriod = addMonths({ year, month: 3 }, month)
      if (toIndex(monthPeriod) > toIndex(period)) break
      months.push(at(monthsBetween(REFERENCE_PERIOD, monthPeriod)))
    }
    return {
      label: fiscalYearLabel(year),
      landing: sum(months.map((item) => item.landing)) / months.length,
      ttCost: sum(months.map((item) => item.ttCost)) / months.length,
    }
  })

  return {
    day: { labels: dayLabels, landing: between('landing'), ttCost: between('ttCost') },
    month: { labels: monthly.map((item) => item.label), landing: monthly.map((item) => item.landing), ttCost: monthly.map((item) => item.ttCost) },
    year: { labels: yearly.map((item) => item.label), landing: yearly.map((item) => item.landing), ttCost: yearly.map((item) => item.ttCost) },
  }
}

function core(supplier, period) {
  const offset = monthsBetween(REFERENCE_PERIOD, period)
  const prices = market(offset, BASE[supplier].premium)
  const pos = position(supplier, period)
  return {
    prices,
    position: pos,
    charges: charges(supplier, period, pos.volume),
    provisionalValue: pos.pendingPricing * 1000 * prices.ttCost,
  }
}

/**
 * @param {{ supplier: string, period: { year: number, month: number } }} filters
 */
export function getDashboardData({ supplier, period }) {
  if (!BASE[supplier]) throw new Error(`Unknown supplier: ${supplier}`)
  const current = core(supplier, period)
  const previous = core(supplier, addMonths(period, -1))
  const { prices, position: pos } = current
  const offset = monthsBetween(REFERENCE_PERIOD, period)
  const shares = BASE[supplier].productShares
  const contractView = contract(supplier, period)

  const products = PRODUCTS.map((name, index) => ({
    name,
    booked: pos.booked * shares.booked[index],
    lifted: pos.lifted * shares.lifted[index],
    linked: pos.priced * shares.linked[index],
    blocked: pos.blocked * shares.blocked[index],
  })).map((product) => ({ ...product, linkedShare: product.booked ? (product.linked / product.booked) * 100 : 0 }))

  const divisionTotals = { requirement: pos.required, booking: pos.booked, lifting: pos.lifted, linking: pos.priced }
  const divisions = DIVISIONS.map((name, index) => ({
    name,
    ...Object.fromEntries(DIVISION_SERIES.map(({ key }) => [key, divisionTotals[key] * DIVISION_SHARES[key][index]])),
  }))

  const landingStatus = trendStatus(prices.landing, prices.previousLanding)
  const ttStatus = trendStatus(prices.ttCost, prices.previousTtCost)

  return {
    supplier,
    period,
    market: {
      ...prices,
      sparkline: Array.from({ length: 8 }, (_, index) => ({ label: periodLabel(addMonths(period, index - 7)), value: lmeClose(offset + index - 7) })),
    },
    pndl: {
      pending: pos.pendingLift,
      booked: pos.booked,
      lifted: pos.lifted,
      required: pos.required,
      progress: pos.booked ? (pos.lifted / pos.booked) * 100 : 0,
    },
    dnpl: {
      pending: pos.pendingPricing,
      lifted: pos.lifted,
      booked: pos.booked,
      priced: pos.priced,
      required: pos.required,
      progress: pos.lifted ? (pos.priced / pos.lifted) * 100 : 0,
    },
    purchase: {
      total: pos.purchase,
      rows: [
        { key: 'sd', label: 'SD', value: current.charges.securityDeposit, delta: current.charges.securityDeposit - previous.charges.securityDeposit },
        { key: 'fa', label: 'FA', value: current.charges.faCharges, delta: current.charges.faCharges - previous.charges.faCharges },
        { key: 'provisional', label: 'Provisional price', value: current.provisionalValue, delta: current.provisionalValue - previous.provisionalValue },
      ],
      previousPeriod: addMonths(period, -1),
    },
    blocked: { total: pos.blocked, securityDeposit: pos.blockedSecurity, faRemaining: pos.blockedFa },
    ledger: { available: pos.ledger, opening: pos.opening, netPayment: pos.purchase, utilization: pos.purchase ? (pos.ledger / pos.purchase) * 100 : 0 },
    operating: { booking: pos.booked, lifting: pos.lifted, linking: pos.priced, purchase: pos.purchase, ledger: pos.ledger },
    prices: priceSeries(supplier, period),
    divisions,
    divisionTotals,
    products,
    contract: contractView,
    charges: current.charges,
    alerts: [
      { key: 'landing', label: 'Landing cost', value: prices.landing, unit: '/kg', status: landingStatus },
      { key: 'tt', label: 'TT cost', value: prices.ttCost, unit: '/kg', status: ttStatus },
      { key: 'exposure', label: 'Exposure risk', value: contractView.pending, unit: 'MT', status: { label: 'pending', tone: contractView.pending > 0 ? 'warn' : 'good', change: 0 } },
    ],
  }
}

