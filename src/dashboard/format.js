// Display formatters shared by the dashboard. All Indian-rupee figures use en-IN grouping.

const LAKH = 100000

function fixed(value, digits) {
  return Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

function isWhole(value, digits = 2) {
  return Math.abs(value - Math.round(value)) < 0.5 / 10 ** digits
}

/** 70 → "70", 29.43 → "29.43" (whole numbers drop their decimals, everything else keeps two). */
export function quantity(value, digits = 2) {
  return isWhole(value, digits) ? fixed(Math.round(value), 0) : fixed(value, digits)
}

export function mt(value, digits = 2) {
  return `${quantity(value, digits)} MT`
}

/** Contract and product tables use three fixed decimals, as in the workbook. */
export function mt3(value) {
  return `${fixed(value, 3)} MT`
}

export function plain3(value) {
  return fixed(value, 3)
}

/** Values already expressed in lakh: 50 → "₹50 L", 34.3 → "₹34.30 L". */
export function lakhs(value) {
  return `₹${quantity(value)} L`
}

/** Full rupees with Indian grouping: 149375 → "₹1,49,375". */
export function rupees(value) {
  return `₹${fixed(Math.round(value), 0)}`
}

/** Rupees below one lakh stay whole; larger amounts switch to lakh. Sign is kept for deltas. */
export function rupeesSmart(value, { signed = false } = {}) {
  const sign = value < 0 ? '-' : signed && value > 0 ? '+' : ''
  const absolute = Math.abs(value)
  const body = absolute < LAKH ? rupees(absolute) : lakhs(absolute / LAKH)
  return `${sign}${body}`
}

export function usd(value, digits = 2) {
  return `$${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

export function inr(value, digits = 2) {
  return `₹${fixed(value, digits)}`
}

export function percent(value, digits = 1) {
  return `${fixed(value, digits)}%`
}

export function clockTime(date) {
  return date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()
}

export function relativeTime(from, now = new Date()) {
  const minutes = Math.floor((now - from) / 60000)
  if (minutes < 1) return 'Updated just now'
  if (minutes === 1) return 'Updated 1 min ago'
  if (minutes < 60) return `Updated ${minutes} min ago`
  return `Updated at ${clockTime(from)}`
}
