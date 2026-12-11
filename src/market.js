// Market data: LME copper (OHLC + 3-month future close, USD/MT) and the SBI TT rate (INR per USD).
// Kept in the browser for this prototype and seeded with a deterministic sample history.

import { useSyncExternalStore } from 'react'

const KEY = 'coptech.market.v1'

export const makeId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
export const n2 = (value, digits = 2) => Number(value).toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
export const dateText = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '')
export const dayLabel = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
export const stampOf = (row) => `${row.date} ${row.time || '00:00'}`
export const sortAsc = (rows) => [...rows].sort((a, b) => stampOf(a).localeCompare(stampOf(b)))

function mulberry32(seed) {
  let a = seed
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function weekdaysBefore(endIso, count) {
  const days = []
  const cursor = new Date(`${endIso}T00:00:00`)
  while (days.length < count) {
    if (cursor.getDay() !== 0 && cursor.getDay() !== 6) days.unshift(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`)
    cursor.setDate(cursor.getDate() - 1)
  }
  return days
}

function seed() {
  const random = mulberry32(2611)
  const days = weekdaysBefore('2026-11-26', 75)
  let close = 12150
  let tt = 93.6
  const lme = []
  const sbi = []
  days.forEach((date) => {
    const open = Math.round((close + (random() - 0.5) * 60) * 2) / 2
    const next = Math.round((open + (random() - 0.47) * 230) * 2) / 2
    const high = Math.round((Math.max(open, next) + 20 + random() * 80) * 2) / 2
    const low = Math.round((Math.min(open, next) - 20 - random() * 80) * 2) / 2
    lme.push({ id: makeId(), date, time: '18:30', open, high, low, close: next, future3m: Math.round((next + 35 + random() * 55) * 2) / 2 })
    close = next
    tt = Math.min(95.5, Math.max(92, tt + (random() - 0.5) * 0.5))
    sbi.push({ id: makeId(), date, time: '11:00', rate: Math.round(tt * 100) / 100 })
  })
  return { lme, sbi }
}

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    if (saved && Array.isArray(saved.lme) && Array.isArray(saved.sbi)) return saved
  } catch { /* fall through */ }
  return seed()
}

let state = read()
const listeners = new Set()

export function setMarket(updater) {
  state = typeof updater === 'function' ? updater(state) : updater
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* storage unavailable */ }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener) => { listeners.add(listener); return () => listeners.delete(listener) }
export const useMarket = () => [useSyncExternalStore(subscribe, () => state), setMarket]
