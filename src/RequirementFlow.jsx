import { useMemo, useRef } from 'react'
import Icon from './Icon.jsx'
import GuidedFlow from './GuidedFlow.jsx'
import { notify } from './notifications.js'
import { bookedTotals, calcRow, decimalOnly, fmt, loadMasterLists, makeId, monthLabel, num, round, setProcurement, splitFinal, strategyShares, unitKey, unitLabel, useProcurement } from './procurement.js'

const SECTIONS = [
  { id: 'month', label: 'Month', icon: 'calendar', summary: 'Which month' },
  { id: 'units', label: 'Units', icon: 'package', summary: 'Divisions and sizes' },
  { id: 'qty', label: 'Quantities', icon: 'bars', summary: 'MT per unit' },
  { id: 'booked', label: 'Booked position', icon: 'receipt', summary: 'PNDL and DNPL' },
  { id: 'split', label: 'Pricing split', icon: 'trend', summary: 'Spread by strategy' },
]
const newRow = (division, size) => ({ id: makeId(), division, size, required: '', lifted: '', rev1: '', rev2: '', masp: '', fort1: '', fort2: '', spot: '' })
const pct = (value) => `${Math.round(value * 1000) / 10}%`
const nextMonth = () => { const date = new Date(); date.setDate(1); date.setMonth(date.getMonth() + 1); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` }

/** Where to resume a half-finished requirement. */
function resumeStep(req) {
  if (!req || !req.rows.length) return 0
  const missing = req.rows.findIndex((row) => num(row.required) <= 0)
  if (missing >= 0) return 1 + missing
  // after the quantities come the PNDL and DNPL questions, then the split, then the review
  return req.rows.some((row) => num(row.masp) + num(row.fort1) + num(row.fort2) + num(row.spot) > 0) ? 4 + req.rows.length : 3 + req.rows.length
}

/** Requirement gathering as a guided journey: month, units, quantity per unit, pricing split, review, submit. */
export default function RequirementFlow({ req, user, onClose, onNew }) {
  const [data] = useProcurement()
  const masters = loadMasterLists()
  const shares = useMemo(() => strategyShares(), [])
  const idRef = useRef(req?.id || makeId())
  const takenMonths = data.requirements.filter((item) => item.id !== idRef.current).map((item) => item.month)
  const initial = useMemo(() => {
    const rows = (req?.rows || []).map((row) => ({ ...row }))
    return { month: req?.month || nextMonth(), rows, splitMode: rows.some((row) => num(row.masp) + num(row.fort1) + num(row.fort2) + num(row.spot) > 0) ? 'manual' : '' }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const startStep = useMemo(() => (req ? resumeStep(req) : 0), []) // eslint-disable-line react-hooks/exhaustive-deps

  // The split starts as the standard split. It stays automatic until the user types in a box, then it is theirs.
  const PCT_KEYS = [['masp', 'MASP'], ['fort1', '1st Fortnight'], ['fort2', '2nd Fortnight'], ['spot', 'Spot & LME CSP']]
  const sharesOf = (draft) => {
    const custom = draft.splitPct
    if (!custom) return shares
    const raw = Object.fromEntries(PCT_KEYS.map(([key]) => [key, num(custom[key])]))
    const sum = Object.values(raw).reduce((total, value) => total + value, 0)
    return sum > 0 ? Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, value / sum])) : shares
  }
  const standardRows = (draft) => {
    const totals = bookedTotals(data.bookings, draft.month)
    return draft.rows.map((row) => { const split = splitFinal(calcRow(row, totals, shares).final, sharesOf(draft)); return { ...row, masp: String(split.masp), fort1: String(split.fort1), fort2: String(split.fort2), spot: String(split.spot), overall: '', diff: '' } })
  }
  const resolved = (draft) => (draft.splitMode === 'manual' ? draft : { ...draft, rows: standardRows(draft) })
  const calcFor = (draft) => {
    const view = resolved(draft)
    const totals = bookedTotals(data.bookings, view.month)
    return view.rows.map((row) => calcRow(row, totals, shares))
  }
  const grandOf = (draft) => {
    const calc = calcFor(draft)
    const total = (pick) => round(calc.reduce((sum, item, index) => sum + pick(item, draft.rows[index]), 0))
    return { required: total((_, row) => num(row.required)), consolidated: total((item) => item.consolidated), final: total((item) => item.final), overall: total((item) => item.overall), diff: total((item) => item.diff) }
  }

  function persist(draft, extra = {}) {
    const id = idRef.current
    const base = { month: draft.month, rows: draft.rows, updatedAt: new Date().toISOString() }
    setProcurement((state) => (state.requirements.some((item) => item.id === id)
      ? { ...state, requirements: state.requirements.map((item) => (item.id === id ? { ...item, ...base, ...extra } : item)) }
      : { ...state, requirements: [...state.requirements, { id, status: 'draft', history: [], ...base, ...extra }] }))
  }
  const canSave = (draft) => Boolean(draft.month) && !takenMonths.includes(draft.month) && draft.rows.length > 0

  // --- custom questions ---------------------------------------------------------------------------------------
  function UnitsQuestion({ draft, setDraft, inputRef }) {
    const rows = draft.rows
    const setRows = (updater) => setDraft((previous) => ({ ...previous, rows: updater(previous.rows) }))
    const add = (division) => {
      const used = rows.filter((row) => row.division === division).map((row) => row.size)
      if (!used.length) { setRows((current) => [...current, newRow(division, '')]); return }
      const free = masters.sizes.find((size) => !used.includes(size))
      if (free !== undefined) setRows((current) => [...current, newRow(division, free)])
    }
    const changeSize = (row, size) => {
      if (rows.some((other) => other.id !== row.id && unitKey(other.division, other.size) === unitKey(row.division, size))) return
      setRows((current) => current.map((item) => (item.id === row.id ? { ...item, size } : item)))
    }
    return <>
      <div className="cd-wz-cards" role="group" aria-label="Divisions">
        {masters.divisions.map((division, index) => {
          const count = rows.filter((row) => row.division === division).length
          return <button key={division} ref={index === 0 ? inputRef : undefined} type="button" className={`cd-wz-card ${count ? 'is-on' : ''}`} onClick={() => add(division)}>
            <span className="cd-wz-card-icon"><Icon name={count ? 'check' : 'plus'} size={16} /></span>
            <strong>{division}</strong>
            <small>{count ? `${count} unit${count === 1 ? '' : 's'} · click to add another size` : 'Click to add'}</small>
          </button>
        })}
      </div>
      {rows.length > 0 && <ul className="cd-wz-units" aria-label="Chosen units">
        {rows.map((row) => <li key={row.id}>
          <strong>{row.division}</strong>
          <select className="cd-pr-select" value={row.size} onChange={(event) => changeSize(row, event.target.value)} aria-label={`${row.division} size`}>
            <option value="">Any size</option>
            {masters.sizes.map((size) => <option key={size}>{size}</option>)}
          </select>
          <button type="button" className="cd-icon-button is-danger" onClick={() => setRows((current) => current.filter((item) => item.id !== row.id))} aria-label={`Remove ${unitLabel(row.division, row.size)}`} title="Remove"><Icon name="trash" size={15} /></button>
        </li>)}
      </ul>}
    </>
  }

  function QtyQuestion({ draft, setDraft, inputRef, error, rowId }) {
    const index = draft.rows.findIndex((row) => row.id === rowId)
    const row = draft.rows[index]
    if (!row) return null
    const item = calcFor(draft)[index]
    const patch = (change) => setDraft((previous) => ({ ...previous, rows: previous.rows.map((value) => (value.id === rowId ? { ...value, ...change } : value)) }))
    return <>
      <div className={`cd-onb-input cd-sw-number ${error ? 'is-invalid' : ''}`}>
        <input ref={inputRef} id="gf-input" type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" value={row.required} onChange={(event) => patch({ required: decimalOnly(event.target.value) })} aria-label={`${unitLabel(row.division, row.size)} required MT`} aria-invalid={Boolean(error)} />
        <span className="cd-pf-suffix" aria-hidden="true">MT</span>
      </div>
      <p className="cd-wz-result cd-pf-result">Final quantity to price <b>{fmt(item.final)} MT</b></p>
      <details className="cd-pf-more">
        <summary>Lifted &amp; revisions (optional)</summary>
        <div className="cd-wz-more">
          {[['lifted', 'Lifted qty'], ['rev1', 'Revision-1'], ['rev2', 'Revision-2']].map(([key, label]) => <label key={key}><span>{label}</span>
            <input className="cd-pr-select" type="text" inputMode="decimal" autoComplete="off" placeholder="0" value={row[key]} onChange={(event) => patch({ [key]: decimalOnly(event.target.value) })} /></label>)}
        </div>
      </details>
    </>
  }

  /** PNDL (priced, not dispatched) or DNPL (dispatched, not priced) MT per unit. Empty = taken from Booking. */
  function BookedQuestion({ draft, setDraft, inputRef, kind }) {
    const calc = calcFor(draft)
    const patch = (id, change) => setDraft((previous) => ({ ...previous, rows: previous.rows.map((row) => (row.id === id ? { ...row, ...change } : row)) }))
    return <ul className="cd-wz-split cd-pf-split">
      {draft.rows.map((row, index) => {
        const item = calc[index]
        const manual = row[kind] !== '' && row[kind] != null
        return <li key={row.id}>
          <div className="cd-wz-split-head"><strong>{unitLabel(row.division, row.size)}</strong><span>Final to price <b>{fmt(item.final)} MT</b></span>
            <em className={manual ? 'is-warn' : 'is-good'}>{manual ? 'Entered by you' : 'From Booking'}</em></div>
          <label className="cd-onb-input cd-sw-number cd-pf-inline">
            <input ref={index === 0 ? inputRef : undefined} type="text" inputMode="decimal" autoComplete="off" placeholder={fmt(item[kind])} value={row[kind] ?? ''} onChange={(event) => patch(row.id, { [kind]: decimalOnly(event.target.value) })} aria-label={`${unitLabel(row.division, row.size)} ${kind.toUpperCase()} qty`} />
            <span className="cd-pf-suffix" aria-hidden="true">MT</span>
          </label>
        </li>
      })}
    </ul>
  }

  function SplitQuestion({ draft, setDraft, inputRef }) {
    const view = resolved(draft)
    const calc = calcFor(draft)
    const manual = draft.splitMode === 'manual'
    // The first edit freezes the standard split into the boxes, then only the edited box changes.
    const patch = (id, change) => setDraft((previous) => ({ ...previous, splitMode: 'manual', rows: resolved(previous).rows.map((row) => (row.id === id ? { ...row, ...change, overall: '', diff: '' } : row)) }))
    const defaults = () => Object.fromEntries(PCT_KEYS.map(([key]) => [key, String(round(shares[key] * 100, 1))]))
    const pctOf = (key) => (draft.splitPct ? draft.splitPct[key] : defaults()[key])
    const pctTotal = round(PCT_KEYS.reduce((total, [key]) => total + num(pctOf(key)), 0), 1)
    const clearSplit = (rows) => rows.map((row) => ({ ...row, masp: '', fort1: '', fort2: '', spot: '', overall: '', diff: '' }))
    // Changing a percentage re-applies the standard split to every unit with the new percentages.
    const setPct = (key, value) => setDraft((previous) => ({ ...previous, splitPct: { ...(previous.splitPct || defaults()), [key]: decimalOnly(value) }, splitMode: '', rows: clearSplit(previous.rows) }))
    const resetPct = () => setDraft((previous) => ({ ...previous, splitPct: null, splitMode: '', rows: clearSplit(previous.rows) }))
    const reset = () => setDraft((previous) => ({ ...previous, splitMode: '', rows: previous.rows.map((row) => ({ ...row, masp: '', fort1: '', fort2: '', spot: '', overall: '', diff: '' })) }))
    return <>
      <div className="cd-pf-splitbar" title="Applies to this requirement only. The default stays in Booking strategy.">
        <span className="cd-pf-splitlabel"><b>{manual ? 'Edited' : 'Standard'}</b></span>
        {PCT_KEYS.map(([key, label]) => <label key={key} className="cd-pf-pill" title={label}><span>{{ masp: 'MASP', fort1: '1st FN', fort2: '2nd FN', spot: 'Spot & CSP' }[key]}</span>
          <input type="text" inputMode="decimal" autoComplete="off" value={pctOf(key)} onFocus={(event) => event.target.select()} onMouseUp={(event) => event.preventDefault()} onChange={(event) => setPct(key, event.target.value)} aria-label={`${label} percentage`} /><em>%</em></label>)}
        {draft.splitPct && <button type="button" className="cd-pf-mini" onClick={resetPct}>Default %</button>}
        {manual && <button type="button" className="cd-pf-mini" onClick={reset}><Icon name="spark" size={12} />Standard split</button>}
        <span className={`cd-pf-total ${pctTotal === 100 ? 'is-good' : 'is-warn'}`}>Total {pctTotal}%{pctTotal === 100 ? '' : ' → 100%'}</span>
      </div>
      <ul className="cd-wz-split cd-pf-split">
        {view.rows.map((row, index) => {
          const item = calc[index]
          return <li key={row.id}>
            <div className="cd-wz-split-head"><strong>{unitLabel(row.division, row.size)}</strong><span>Final <b>{fmt(item.final)} MT</b></span>
              <em className={item.diff === 0 ? 'is-good' : item.diff > 0 ? 'is-warn' : 'is-bad'}>{item.diff === 0 ? 'Balanced' : item.diff > 0 ? `${fmt(item.diff)} MT left` : `${fmt(-item.diff)} MT over`}</em></div>
            <div className="cd-wz-split-fields">
              {[['masp', 'MASP'], ['fort1', '1st Fortnight'], ['fort2', '2nd Fortnight'], ['spot', 'Spot & LME CSP']].map(([key, label], column) => <label key={key}><span>{label}</span>
                <input ref={index === 0 && column === 0 ? inputRef : undefined} className="cd-pr-select" type="text" inputMode="decimal" autoComplete="off" placeholder="0" value={row[key]} onChange={(event) => patch(row.id, { [key]: decimalOnly(event.target.value) })} aria-label={`${unitLabel(row.division, row.size)} ${label}`} /></label>)}
            </div>
          </li>
        })}
      </ul>
    </>
  }

  const questions = (draft) => {
    const calc = calcFor(draft)
    const list = []
    if (!req) {
      list.push({
        key: 'month', section: 'month', label: 'Month', question: 'Which month is this requirement for?', help: 'There is one requirement per month. It goes to the approver once you submit it.', type: 'date', month: true,
        validate: (d) => (!d.month ? 'Choose the month.' : takenMonths.includes(d.month) ? `A requirement for ${monthLabel(d.month)} already exists.` : ''),
        display: (d) => (d.month ? monthLabel(d.month) : ''),
      })
    }
    list.push({
      key: 'units', section: 'units', label: 'Units', question: 'Which units need copper this month?', help: 'Pick every division you are planning for. Click a division again to plan another size of it.', type: 'custom',
      validate: (d) => (d.rows.length ? '' : 'Pick at least one unit to continue.'),
      display: (d) => d.rows.map((row) => unitLabel(row.division, row.size)).join(', '),
      hint: (d) => (d.rows.length ? `${d.rows.length} unit${d.rows.length === 1 ? '' : 's'} chosen` : ''),
      render: (props) => UnitsQuestion(props),
    })
    draft.rows.forEach((row, index) => {
      const label = unitLabel(row.division, row.size)
      list.push({
        key: `qty-${row.id}`, section: 'qty', label, question: `How many MT of ${label} do you need?`, help: 'Enter the required quantity in MT. Lifted quantity and revisions are optional.', type: 'custom',
        validate: (d) => (num(d.rows.find((item) => item.id === row.id)?.required) > 0 ? '' : 'Enter the required MT for this unit.'),
        display: () => (calc[index].final === num(row.required) ? `${fmt(num(row.required))} MT` : `${fmt(num(row.required))} MT → ${fmt(calc[index].final)} MT to price`),
        render: (props) => QtyQuestion({ ...props, rowId: row.id }),
      })
    })
    const effective = (key) => (d) => d.rows.map((row, index) => `${unitLabel(row.division, row.size)} ${fmt(num(row[key]) || calcFor(d)[index][key])}`).join(' · ')
    list.push({
      key: 'pndl', section: 'booked', label: 'PNDL qty', question: 'How many MT are PNDL (priced but not dispatched)?', help: 'MT already booked at a price but not yet dispatched, per unit. It is filled in from Booking; type a number to override it.', type: 'custom',
      display: effective('pndl'), hint: () => 'Leave a box empty to use the figure from Booking.', render: (props) => BookedQuestion({ ...props, kind: 'pndl' }),
    })
    list.push({
      key: 'dnpl', section: 'booked', label: 'DNPL qty', question: 'How many MT are DNPL (dispatched, not priced)?', help: 'MT already dispatched with no price linked yet, per unit. It is filled in from Booking; type a number to override it.', type: 'custom',
      display: effective('dnpl'), hint: () => 'Leave a box empty to use the figure from Booking.', render: (props) => BookedQuestion({ ...props, kind: 'dnpl' }),
    })
    list.push({
      key: 'split', section: 'split', label: 'Split', question: 'How should the final quantity be priced?', help: 'Each unit is already split across MASP, the fortnights and Spot & LME CSP using your standard split. Change any box to adjust it.', type: 'custom',
      display: (d) => `${d.splitMode === 'manual' ? 'Edited by you' : 'Standard split'} · ${grandOf(d).diff === 0 ? 'fully split' : `${fmt(Math.abs(grandOf(d).diff))} MT ${grandOf(d).diff > 0 ? 'unsplit' : 'over'}`}`,
      render: (props) => SplitQuestion(props),
    })
    return list
  }

  const gridPreview = (source) => {
    const draft = resolved(source)
    const calc = calcFor(draft)
    const grand = grandOf(draft)
    const sum = (key) => round(draft.rows.reduce((total, row) => total + num(row[key]), 0))
    return <section className="cd-sw-review-card cd-pf-grid" aria-label="Requirement grid">
      <h2><Icon name="bars" size={16} />Requirement grid · {monthLabel(draft.month)}</h2>
      <div className="cd-pf-grid-scroll">
        <table className="cd-pr-table is-list">
          <thead><tr><th className="is-left">Unit</th><th>Required</th><th>PNDL</th><th>DNPL</th><th>Final to price</th><th>MASP</th><th>1st Fortnight</th><th>2nd Fortnight</th><th>Spot &amp; LME CSP</th><th>Difference</th></tr></thead>
          <tbody>
            {draft.rows.map((row, index) => <tr key={row.id}>
              <th scope="row" className="is-left">{unitLabel(row.division, row.size)}</th>
              <td className="is-num">{fmt(num(row.required))}</td><td className="is-num">{fmt(calc[index].pndl)}</td><td className="is-num">{fmt(calc[index].dnpl)}</td><td className="is-num is-strong">{fmt(calc[index].final)}</td>
              <td className="is-num">{fmt(num(row.masp))}</td><td className="is-num">{fmt(num(row.fort1))}</td><td className="is-num">{fmt(num(row.fort2))}</td><td className="is-num">{fmt(num(row.spot))}</td>
              <td className={`is-num is-strong ${calc[index].diff === 0 ? 'is-good' : calc[index].diff > 0 ? 'is-warn' : 'is-bad'}`}>{fmt(calc[index].diff)}</td>
            </tr>)}
          </tbody>
          <tfoot><tr><th className="is-left">Total</th><td className="is-num">{fmt(grand.required)}</td><td className="is-num">{fmt(round(calc.reduce((t, i) => t + i.pndl, 0)))}</td><td className="is-num">{fmt(round(calc.reduce((t, i) => t + i.dnpl, 0)))}</td><td className="is-num">{fmt(grand.final)}</td><td className="is-num">{fmt(sum('masp'))}</td><td className="is-num">{fmt(sum('fort1'))}</td><td className="is-num">{fmt(sum('fort2'))}</td><td className="is-num">{fmt(sum('spot'))}</td><td className="is-num">{fmt(grand.diff)}</td></tr></tfoot>
        </table>
      </div>
    </section>
  }

  function submit(raw) {
    const draft = resolved(raw)
    const entry = { at: new Date().toISOString(), by: user.name, action: 'Submitted for approval', note: '' }
    const latest = data.requirements.find((item) => item.id === idRef.current)
    persist(draft, { status: 'pending', history: [...(latest?.history || req?.history || []), entry], note: '' })
    const grand = grandOf(draft)
    notify({ to: 'approver', from: user.role, title: 'Requirement waiting for approval', message: `${user.name} submitted the ${monthLabel(draft.month)} requirement (${fmt(grand.final)} MT to price).`, view: 'requirement-gathering', tone: 'warn' })
    return {
      done: {
        icon: 'file', title: 'Sent to the approver', message: `${monthLabel(draft.month)} is now waiting for approval. Once approved, the quantities open up in Booking.`,
        name: `${monthLabel(draft.month)} requirement`, sub: 'Pending approval',
        summary: [
          { icon: 'package', label: 'Units', value: draft.rows.length }, { icon: 'bars', label: 'Required', value: `${fmt(grand.required)} MT` },
          { icon: 'trend', label: 'Final to price', value: `${fmt(grand.final)} MT` }, { icon: 'check', label: 'Split', value: grand.diff === 0 ? 'Fully split' : `${fmt(Math.abs(grand.diff))} MT ${grand.diff > 0 ? 'unsplit' : 'over'}` },
        ],
        actions: [{ label: 'New requirement', icon: 'plus', onClick: onNew }, { label: 'View requirement', primary: true, onClick: () => onClose(draft.month) }],
      },
    }
  }

  return <GuidedFlow
    ariaLabel="Requirement"
    eyebrow="Requirement gathering"
    title={req ? `${monthLabel(req.month)} requirement` : 'New requirement'}
    lede={req ? 'Answer each question to update this requirement. Your answers are saved as a draft as you go.' : 'A few quick questions, then it goes to the approver. Your answers are saved as a draft as you go.'}
    sections={SECTIONS}
    questions={questions}
    initialDraft={initial}
    initialStep={startStep}
    onChange={(draft) => { if (canSave(draft)) persist(draft, req?.status === 'rejected' ? {} : { status: 'draft' }) }}
    onSubmit={submit}
    submitLabel="Confirm and submit"
    reviewTitle="Ready to send for approval?"
    reviewHelp="The grid shows exactly what the approver will see. Select Edit on any row to change it."
    reviewExtra={gridPreview}
    reviewHide={['units', 'qty', 'booked', 'split']}
    onExit={(draft) => onClose(canSave(draft) ? draft.month : undefined)}
    exitLabel="Save draft & exit"
    exitMode="save"
  />
}
