// Supplier ledger: daily credit / debit entries (kept in the browser for this prototype), seeded with the April
// ledger statement, plus the manual fund-blockage quantities and the SD / FA rates.

import { useSyncExternalStore } from 'react'

const KEY = 'coptech.ledger.v1'

export const CREDIT_FIELDS = [
  { key: 'cDiscount', label: 'By Discount' },
  { key: 'cPricing', label: 'By Pricing' },
  { key: 'cTds', label: 'By Payment TDS' },
  { key: 'cPayment', label: 'By Payment' },
]
export const DEBIT_FIELDS = [
  { key: 'dDiscount', label: 'By Discount' },
  { key: 'dPricing', label: 'By Pricing' },
  { key: 'dPurchase', label: 'By Purchase' },
  { key: 'dTdsDiff', label: 'By TDS Diff' },
]

export const makeId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
export const amount = (value) => (value === '' || value == null ? 0 : Number(value) || 0)
export const cents = (value) => Math.round(value * 100) / 100
export const creditTotal = (entry) => cents(CREDIT_FIELDS.reduce((sum, field) => sum + amount(entry[field.key]), 0))
export const debitTotal = (entry) => cents(DEBIT_FIELDS.reduce((sum, field) => sum + amount(entry[field.key]), 0))
export const money = (value) => Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const slashDate = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB') : '')

function seed() {
  const entry = (date, cTds, cPayment, dPurchase, extra = {}) => ({ id: makeId(), supplier: 'Hindalco', date, cDiscount: '', cPricing: '', cTds: cTds === '' ? '' : String(cTds), cPayment: cPayment === '' ? '' : String(cPayment), dDiscount: '', dPricing: '', dPurchase: dPurchase === '' ? '' : String(dPurchase), dTdsDiff: '', ...extra })
  return {
    base: { Hindalco: '14032099.39' },
    entries: [
      entry('2026-04-01', '', '', ''),
      entry('2026-04-02', 17958, 17940377, 17473525.58),
      entry('2026-04-03', '', '', 1997914.08),
      entry('2026-04-04', 11887, 11875357, 11566331.72),
      entry('2026-04-06', 19631, 19611550, 23115357.22),
      entry('2026-04-07', 11855, 11842781, 11534603.62),
      entry('2026-04-09', 20526, 20505162.41, 20043712.6),
      entry('2026-04-10', 23641, 23616847.12, 23158622.8),
      entry('2026-04-11', 20243, 20222713.84, 20243207.94),
      entry('2026-04-13', 11883, 11870914.6, 11562005.16),
      entry('2026-04-15', 18881, 18861991.97, 18394446.12),
      entry('2026-04-16', 6213, 6206743.54, 6052892.68),
      entry('2026-04-17', 37113, 37075745.25, 36627179.5),
      entry('2026-04-20', 10834, 10822681.39, 12049866, { dPricing: '2613088.61' }),
      entry('2026-04-21', 6204, 6197445.05, 6043824.66),
      entry('2026-04-22', 6306, 6299728.47, 6143572.72),
      entry('2026-04-24', 33509, 33474840.66, 32642659.16),
      entry('2026-04-27', 18700, 18681699.3, 18268303.26),
      entry('2026-04-28', 27481, 27453833.78, 26952754.4),
      entry('2026-04-30', 12814, 12800786.4, 12493760, { cDiscount: '2179854.62', cPricing: '326400.28', dPricing: '11081979.72' }),
    ],
    blockage: {},
    rates: { sd: '40000', fa: '40000' },
  }
}

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    if (saved && Array.isArray(saved.entries)) return { base: {}, blockage: {}, rates: { sd: '40000', fa: '40000' }, ...saved }
  } catch { /* fall through */ }
  return seed()
}

let state = read()
const listeners = new Set()

export function setLedger(updater) {
  state = typeof updater === 'function' ? updater(state) : updater
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* storage unavailable */ }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener) => { listeners.add(listener); return () => listeners.delete(listener) }
export const useLedger = () => [useSyncExternalStore(subscribe, () => state), setLedger]
