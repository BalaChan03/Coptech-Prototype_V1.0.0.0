// Copper procurement planning: monthly requirement sheets and the PNDL / DNPL booking book.
// A tiny shared store (kept in the browser for this prototype) so both pages see the same data.

import { useSyncExternalStore } from 'react'

const KEY = 'coptech.procurement.v1'

export const PRICING_TYPES = ['MASP', '1st Fortnight', '2nd Fortnight', 'Spot', 'LME CSP', 'Period Average']

export const STATUS = {
  draft: { label: 'Draft', tone: 'neutral' },
  pending: { label: 'Pending approval', tone: 'warn' },
  approved: { label: 'Approved', tone: 'good' },
  rejected: { label: 'Rejected', tone: 'bad' },
}

export const makeId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
export const unitKey = (division, size) => `${division}|${size || ''}`
export const unitLabel = (division, size) => (size ? `${division} - ${size}` : division)
export const num = (value) => (value === '' || value == null ? 0 : Number(value) || 0)
export const round = (value, digits = 3) => Math.round(value * 10 ** digits) / 10 ** digits
export const fmt = (value, digits = 2) => Number(round(value, digits)).toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: digits })
export const fmtRate = (value) => Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const decimalOnly = (raw, signed = false) => {
  const text = String(raw).replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1')
  const [whole, decimals] = text.split('.')
  const value = decimals === undefined ? whole : `${whole}.${decimals.slice(0, 3)}`
  return signed && String(raw).trim().startsWith('-') ? `-${value}` : value
}

export const monthLabel = (month) => new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
export const monthShort = (month) => `${new Date(`${month}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short' })}'${month.slice(2, 4)}`
export const formatStamp = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '')

const ordinal = (day) => `${day}${[11, 12, 13].includes(day % 100) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[day % 10] || 'th')}`
const dayText = (iso, withMonth) => {
  const date = new Date(`${iso}T00:00:00`)
  return `${ordinal(date.getDate())}${withMonth ? ` ${monthShort(iso.slice(0, 7))}` : ''}`
}

/** "8th to 30th Apr'26" for one month, "28th Mar'26 to 5th Apr'26" across months. */
export function periodText(from, to) {
  if (!from || !to) return ''
  return from.slice(0, 7) === to.slice(0, 7) ? `${dayText(from, false)} to ${dayText(to, true)}` : `${dayText(from, true)} to ${dayText(to, true)}`
}

export function pricingText(entry) {
  const short = monthShort(entry.pricingMonth || entry.month)
  if (entry.pricingType === 'Period Average') {
    const period = periodText(entry.periodFrom, entry.periodTo) || entry.period
    return `Period Average${period ? ` (${period})` : ''}`
  }
  return `${short} - ${entry.pricingType}`
}

// --- Masters read from the other master pages ---------------------------------------------------

export function loadMasterLists() {
  try {
    const saved = JSON.parse(localStorage.getItem('coptech.divisionMaster.v1'))
    if (saved && Array.isArray(saved.divisions) && Array.isArray(saved.sizes)) {
      return { divisions: saved.divisions.map((item) => item.name), sizes: [...saved.sizes].sort((a, b) => parseFloat(a.name) - parseFloat(b.name)).map((item) => item.name) }
    }
  } catch { /* use defaults */ }
  return { divisions: ['Wire', 'Cable', 'Profile Rod', 'Solar PV Products', 'LWI'], sizes: ['1.6MM', '2.5MM', '8.0MM', '11.0MM'] }
}

/** Booking-strategy percentages folded into the four pricing columns of the sheet. */
export function strategyShares() {
  let saved = {}
  try { saved = JSON.parse(localStorage.getItem('coptech.bookingStrategy.v1')) || {} } catch { /* defaults */ }
  const pick = (id) => num(saved[id] ?? 20)
  const parts = { masp: pick('masp'), fort1: pick('fortnight1'), fort2: pick('fortnight2'), spot: pick('spot') + pick('csp') }
  const sum = parts.masp + parts.fort1 + parts.fort2 + parts.spot
  return sum > 0 ? Object.fromEntries(Object.entries(parts).map(([key, value]) => [key, value / sum])) : { masp: .25, fort1: .25, fort2: .25, spot: .25 }
}

export function autoSplit(finalQty) {
  if (finalQty <= 0) return { masp: '', fort1: '', fort2: '', spot: '' }
  const shares = strategyShares()
  const fort1 = round(finalQty * shares.fort1, 2)
  const fort2 = round(finalQty * shares.fort2, 2)
  const spot = round(finalQty * shares.spot, 2)
  const masp = Math.max(0, round(finalQty - fort1 - fort2 - spot, 2))
  return { masp: String(masp), fort1: String(fort1), fort2: String(fort2), spot: String(spot) }
}

// --- Calculations (same rules as the requirement sheet) ---------------------------------------

/**
 * PNDL entries are bookings; DNPL entries are coils lifted against them. A booking's balance (booked - lifted) is
 * what is still pending, and that pending quantity is the PNDL figure used on the requirement sheet.
 * Returns pndl (pending) and dnpl (lifted) by unit, gross (booked) by unit, and lifted quantity by PNDL entry id.
 */
export function bookedTotals(bookings, month) {
  const list = bookings.filter((entry) => entry.month === month)
  const lifted = {}
  list.filter((entry) => entry.kind === 'dnpl' && entry.pndlId).forEach((entry) => { lifted[entry.pndlId] = round((lifted[entry.pndlId] || 0) + num(entry.tons)) })
  const totals = { pndl: {}, dnpl: {}, gross: {}, awaiting: {}, liftedUnit: {}, priced: {}, lifted }
  const add = (target, key, value) => { target[key] = round((target[key] || 0) + value) }
  list.forEach((entry) => {
    const key = unitKey(entry.division, entry.size)
    if (entry.kind === 'pndl') {
      // Only bookings the approver has accepted count; a pending request just reserves quantity.
      if (isApproved(entry)) {
        add(totals.gross, key, num(entry.tons))
        add(totals.pndl, key, num(entry.tons) - (lifted[entry.id] || 0))
        add(totals.liftedUnit, key, lifted[entry.id] || 0)
      } else if (entry.status === 'pending') add(totals.awaiting, key, num(entry.tons))
    } else if (entry.pndlId) {
      // Lifted against a booking: priced at that booking's strategy, so it is neither PNDL nor DNPL any more.
    } else if (entry.strategyType) add(totals.priced, key, num(entry.tons))
    else add(totals.dnpl, key, num(entry.tons)) // delivered, not priced
  })
  return totals
}

// --- Lift / link deadlines and the carry-forward penalty ------------------------------------------------------
// Booked on or before the 23rd: lift the coils and link the price by the end of that month.
// Booked after the 23rd: by the end of the next month.
// Quantity not done by then pays the carry-forward penalty and is carried one more month. If it is still not
// lifted or priced by the end of that month, the LME closing price on that last day becomes the final price.
export const CF_PENALTY_USD_PER_MT = 25
export const CUTOFF_DAY = 23
const isoDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const lastDayOf = (year, monthIndex) => isoDay(new Date(year, monthIndex + 1, 0))
export const todayIso = () => isoDay(new Date())
export const bookingDateOf = (entry) => entry.bookingDate || (entry.requestedAt ? entry.requestedAt.slice(0, 10) : `${entry.month}-01`)

export function deadlinesFor(bookingDate) {
  const [year, month, day] = bookingDate.split('-').map(Number)
  const shift = day <= CUTOFF_DAY ? 0 : 1
  return { deadline: lastDayOf(year, month - 1 + shift), carryUntil: lastDayOf(year, month + shift) }
}

/** Where a booking stands against its deadlines on `today`. `coils` are the coils lifted against it. */
export function lifecycle(entry, coils, today = todayIso()) {
  const bookingDate = bookingDateOf(entry)
  const { deadline, carryUntil } = deadlinesFor(bookingDate)
  const own = coils.filter((coil) => coil.pndlId === entry.id)
  const tons = num(entry.tons)
  const pending = Math.max(0, round(tons - own.reduce((sum, coil) => sum + num(coil.tons), 0)))
  const late = round(own.filter((coil) => coil.invoiceDate && coil.invoiceDate > deadline).reduce((sum, coil) => sum + num(coil.tons), 0))
  const overdue = today > deadline
  const penaltyTons = overdue ? round(pending + late) : late
  let stage = 'on-time'
  if (pending <= 0 && !late) stage = 'complete'
  else if (pending <= 0) stage = 'complete-late'
  else if (today <= deadline) stage = 'on-time'
  else if (today <= carryUntil) stage = 'carry-forward'
  else stage = 'closed-out'
  const days = Math.round((new Date(`${deadline}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000)
  return { bookingDate, deadline, carryUntil, pending, late, penaltyTons, penaltyUsd: round(penaltyTons * CF_PENALTY_USD_PER_MT, 2), stage, daysLeft: days }
}

/** A booking counts once the approver has accepted it (older entries without a status count too). */
export const isApproved = (entry) => entry.kind !== 'pndl' || !entry.status || entry.status === 'approved'
export const BOOKING_STATUS = {
  pending: { label: 'Awaiting approval', tone: 'warn' },
  approved: { label: 'Approved', tone: 'good' },
  rejected: { label: 'Rejected', tone: 'bad' },
}

/** The pricing strategy a lifted coil is priced at: its booking's, or the one it was linked to from DNPL. */
export function coilStrategy(coil, bookings) {
  if (coil.pndlId) {
    const booking = bookings.find((item) => item.id === coil.pndlId)
    return booking ? { pricingMonth: booking.pricingMonth || booking.month, pricingType: booking.pricingType, periodFrom: booking.periodFrom || '', periodTo: booking.periodTo || '' } : null
  }
  if (coil.strategyType) return { pricingMonth: coil.strategyMonth || coil.month, pricingType: coil.strategyType, periodFrom: coil.periodFrom || '', periodTo: coil.periodTo || '' }
  return null
}
export const strategyKey = (strategy) => `${strategy.pricingMonth}|${strategy.pricingType}|${strategy.periodFrom || ''}|${strategy.periodTo || ''}`
export const strategyTitle = (strategy) => (strategy.pricingType === 'Period Average'
  ? pricingText({ month: strategy.pricingMonth, pricingMonth: strategy.pricingMonth, pricingType: 'Period Average', periodFrom: strategy.periodFrom, periodTo: strategy.periodTo })
  : `${monthShort(strategy.pricingMonth)} - ${strategy.pricingType === 'MASP' ? 'Month Average' : strategy.pricingType}`)

/** Bookings are made for two groups: Cable, and Wire (PP Wire, Profile Rod, Solar PV Products, LWI and the rest). */
export const BOOKING_GROUPS = [
  { id: 'Wire', label: 'Wire', hint: 'PP Wire, Profile Rod, Solar PV Products, LWI' },
  { id: 'Cable', label: 'Cable', hint: 'Cable' },
]
export const groupOf = (division) => (division === 'Cable' ? 'Cable' : 'Wire')

export const fmtDate = (iso) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('.') : iso || '')
export const fmtKg = (value) => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })

/** Final quantity spread across the four pricing columns by the Booking strategy shares (remainder goes to MASP). */
export function splitFinal(finalQty, shares) {
  if (finalQty <= 0) return { masp: 0, fort1: 0, fort2: 0, spot: 0 }
  const fort1 = round(finalQty * shares.fort1, 2)
  const fort2 = round(finalQty * shares.fort2, 2)
  const spot = round(finalQty * shares.spot, 2)
  return { masp: Math.max(0, round(finalQty - fort1 - fort2 - spot, 2)), fort1, fort2, spot }
}

/**
 * To be booked and Final qty are always calculated. Consolidated, PNDL, DNPL, Overall and Difference are
 * calculated too, but can be typed over; a blank value means "calculate it".
 */
export function calcRow(row, totals, shares = strategyShares()) {
  const key = unitKey(row.division, row.size)
  const pick = (name, auto) => (row[name] === '' || row[name] == null || row[name] === '-' ? auto : num(row[name]))
  const consolidated = pick('consolidated', round(num(row.required) - num(row.lifted) + num(row.rev1) + num(row.rev2)))
  const pndl = pick('pndl', totals.pndl[key] || 0)
  const dnpl = pick('dnpl', totals.dnpl[key] || 0)
  const toBook = round(consolidated - pndl)
  const final = round(toBook + dnpl)
  // The pricing columns are entered by hand, or filled in by the "Split by booking strategy" button.
  const masp = num(row.masp)
  const fort1 = num(row.fort1)
  const fort2 = num(row.fort2)
  const spot = num(row.spot)
  const overall = pick('overall', round(masp + fort1 + fort2 + spot))
  return { consolidated, pndl, dnpl, toBook, final, masp, fort1, fort2, spot, overall, diff: pick('diff', round(final - overall)) }
}

// --- Seed data (mirrors the April sheet) ------------------------------------------------------

const seedRow = (division, size, values) => ({ id: makeId(), division, size, required: '', lifted: '', rev1: '', rev2: '', masp: '', fort1: '', fort2: '', spot: '', ...values })

function seed() {
  const apr = '2026-04'
  const may = '2026-05'
  const booking = (month, kind, supplier, tons, pricingType, rate, division, extra = {}) => ({ id: makeId(), month, kind, supplier, tons: String(tons), pricingType, period: '', rate: String(rate), division, size: '', ...extra })
  return {
    requirements: [
      {
        id: makeId(), month: apr, status: 'approved', updatedAt: '2026-04-02T09:30:00', decidedBy: 'MD', decidedAt: '2026-04-03T11:05:00',
        rows: [
          seedRow('Wire', '', { required: '100', masp: '12', fort1: '36', fort2: '32', spot: '34.36' }),
          seedRow('Cable', '', { required: '112', masp: '60', fort1: '20', fort2: '10', spot: '19.45' }),
          seedRow('Profile Rod', '11.0MM', { required: '3', masp: '3' }),
          seedRow('Solar PV Products', '', { required: '6', masp: '6' }),
          seedRow('LWI', '', { required: '12', masp: '12' }),
        ],
        history: [{ at: '2026-04-02T09:30:00', by: 'Kumar', action: 'Submitted for approval', note: '' }, { at: '2026-04-03T11:05:00', by: 'MD', action: 'Approved', note: '' }],
      },
      {
        id: makeId(), month: may, status: 'draft', updatedAt: '2026-05-01T08:00:00',
        rows: [seedRow('Wire', '', { required: '110' }), seedRow('Cable', '', { required: '120' })],
        history: [],
      },
    ],
    bookings: (() => {
      const wire = booking(apr, 'pndl', 'Hindalco', 8.61, 'MASP', 1281.2, 'Wire')
      const cable = booking(apr, 'pndl', 'Hindalco', 32.96, 'MASP', 1281.2, 'Cable')
      const coil = (pndl, invoiceNo, invoiceDate, coilNo, kg) => ({ id: makeId(), month: apr, kind: 'dnpl', supplier: pndl.supplier, division: pndl.division, size: pndl.size, pndlId: pndl.id, invoiceNo, invoiceDate, coil: coilNo, kg: String(kg), tons: String(kg / 1000) })
      return [
        wire, cable,
        booking(apr, 'pndl', 'Hindalco', 0.59, '2nd Fortnight', 1310.1, 'Cable'),
        booking(apr, 'pndl', 'Hindalco', 4.03, 'Period Average', 1294.08, 'Wire', { period: '8th to 30th Apr\'26' }),
        coil(wire, 'TNZCB2610000062', '2026-04-10', '26-13044068', 4019),
        coil(cable, 'TNZCB2610000153', '2026-04-24', '27-310500195', 1835),
        coil(cable, 'TNZCB2610000154', '2026-04-24', '27-310500131', 1834),
      ]
    })(),
    sd: { [apr]: '49.17' },
  }
}

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    if (saved && Array.isArray(saved.requirements) && Array.isArray(saved.bookings)) return { sd: {}, ...saved }
  } catch { /* fall through */ }
  return seed()
}

let state = read()
const listeners = new Set()

// Another tab of this browser (for example the approver beside the administrator) saved a change.
if (typeof window !== 'undefined') window.addEventListener('storage', (event) => { if (event.key === KEY) { state = read(); listeners.forEach((listener) => listener()) } })

export function setProcurement(updater) {
  state = typeof updater === 'function' ? updater(state) : updater
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* storage unavailable */ }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener) => { listeners.add(listener); return () => listeners.delete(listener) }
export const useProcurement = () => [useSyncExternalStore(subscribe, () => state), setProcurement]
