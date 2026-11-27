import { useState } from 'react'
import Icon from './Icon.jsx'
import { useToast } from './toast.jsx'
import './dashboard/booking.css'

const STORAGE_KEY = 'coptech.bookingStrategy.v1'

export const STRATEGIES = [
  { id: 'masp', name: 'Monthly Average (MASP)', hint: 'Priced on the monthly average settlement price.' },
  { id: 'fortnight1', name: '1st Fortnight', hint: 'Priced on the average of the first half of the month.' },
  { id: 'fortnight2', name: '2nd Fortnight', hint: 'Priced on the average of the second half of the month.' },
  { id: 'spot', name: 'Spot', hint: 'Priced at the spot rate on the day of booking.' },
  { id: 'csp', name: 'LME CSP', hint: 'Priced on the LME cash settlement price.' },
]

const DEFAULTS = Object.fromEntries(STRATEGIES.map((strategy) => [strategy.id, '20']))

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (saved && STRATEGIES.every((strategy) => saved[strategy.id] !== undefined)) return Object.fromEntries(STRATEGIES.map((strategy) => [strategy.id, String(saved[strategy.id])]))
  } catch { /* use defaults */ }
  return { ...DEFAULTS }
}

const toNumber = (value) => (value === '' ? 0 : Number(value))
const round = (value) => Math.round(value * 100) / 100
const clean = (raw) => {
  const text = raw.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1')
  const [whole, decimals] = text.split('.')
  const trimmed = decimals === undefined ? whole : `${whole}.${decimals.slice(0, 2)}`
  return Number(trimmed) > 100 ? '100' : trimmed
}

/** Percentage of the quantity to book under each strategy. permissions: { view, create, edit, delete }. */
export default function BookingStrategy({ permissions }) {
  const toast = useToast()
  const [saved, setSaved] = useState(load)
  const [draft, setDraft] = useState(saved)
  const canEdit = permissions.edit

  const values = STRATEGIES.map((strategy) => toNumber(draft[strategy.id]))
  const total = round(values.reduce((sum, value) => sum + value, 0))
  const dirty = STRATEGIES.some((strategy) => toNumber(draft[strategy.id]) !== toNumber(saved[strategy.id]))

  const set = (id, value) => setDraft((current) => ({ ...current, [id]: value }))

  function save() {
    const next = Object.fromEntries(STRATEGIES.map((strategy) => [strategy.id, String(round(toNumber(draft[strategy.id])))]))
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* storage unavailable */ }
    setSaved(next)
    setDraft(next)
    toast.show({ tone: 'success', title: 'Booking strategy saved', message: 'The quantity split was updated.' })
  }

  return <div className="cd-st cd-bs">
    <header className="cd-st-head">
      <span className="cd-tile"><Icon name="trend" size={22} /></span>
      <div>
        <p className="cd-eyebrow">Master management</p>
        <h1>Booking strategy</h1>
        <p className="cd-subtitle">What percentage of the quantity to book under each pricing strategy.</p>
      </div>
    </header>

    <section className="cd-card cd-section cd-bs-panel" aria-labelledby="bs-title">
      <div className="cd-bs-panelhead">
        <div>
          <h2 id="bs-title">Quantity to book by strategy</h2>
        </div>
      </div>

      <table className="cd-bs-table">
        <thead><tr>
          <th scope="col" className="is-index">#</th>
          <th scope="col">Strategy</th>
          <th scope="col" className="is-share">Share of total</th>
          <th scope="col" className="is-input">Percentage</th>
        </tr></thead>
        <tbody>
          {STRATEGIES.map((strategy, index) => {
            const value = draft[strategy.id]
            return <tr key={strategy.id}>
              <td className="is-index">{index + 1}</td>
              <td><label htmlFor={`bs-${strategy.id}`}><strong>{strategy.name}</strong><small>{strategy.hint}</small></label></td>
              <td className="is-share"><input className="cd-bs-range" type="range" min="0" max="100" step="1" value={Math.min(100, values[index])} style={{ '--bs-fill': `${Math.min(100, values[index])}%` }} disabled={!canEdit} onChange={(event) => set(strategy.id, event.target.value)} aria-label={`${strategy.name} percentage`} /></td>
              <td className="is-input">
                <div className="cd-st-money cd-bs-input">
                  <input id={`bs-${strategy.id}`} type="text" inputMode="decimal" autoComplete="off" placeholder="0" value={value} readOnly={!canEdit} onChange={(event) => set(strategy.id, clean(event.target.value))} onBlur={() => { if (value === '') set(strategy.id, '0') }} />
                  <em>%</em>
                </div>
              </td>
            </tr>
          })}
        </tbody>
        <tfoot><tr>
          <td />
          <th scope="row">Total</th>
          <td className="is-share"></td>
          <td className="is-input"><b className="cd-bs-sum" aria-live="polite">{total}%</b></td>
        </tr></tfoot>
      </table>

    </section>

    {canEdit
      ? <div className="cd-st-savebar">
        <span className={dirty ? 'is-dirty' : ''}>{dirty ? 'You have unsaved changes' : 'All changes saved'}</span>
        <button type="button" className="cd-button" onClick={() => setDraft(saved)} disabled={!dirty}>Discard</button>
        <button type="button" className="cd-button is-primary" onClick={save} disabled={!dirty}>Save strategy</button>
      </div>
      : <p className="cd-bs-viewonly">View only for your role</p>}
  </div>
}
