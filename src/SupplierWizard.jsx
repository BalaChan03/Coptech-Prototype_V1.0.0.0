import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import DatePicker from './DatePicker.jsx'
import Icon from './Icon.jsx'
import { BW_WINDOW_MONTHS, FA_FORMULA_LABEL, PRICE_UNITS, QUESTIONS, SECTIONS, backwardationWindow, calculateFa, displayAnswer, formatAmount, formatDate, normalizeCode, normalizeSupplier, storeSupplierDraft, validateQuestion, validateSupplier } from './supplier.js'
import './dashboard/onboarding.css'
import './dashboard/supplier.css'

const REVIEW = QUESTIONS.length
// Two questions answered on one screen. The second one has no screen of its own and always directly follows the first.
const PAIRS = {
  contractStart: { with: ['contractEnd'], title: 'What are the contract start and end dates?', help: 'The contract must end after it starts.', label: 'Contract start & end dates', fields: ['Start date', 'End date'] },
  annualQty: { with: ['annualDiscount', 'monthlyDiscount'], title: 'What are the annual contract quantity and its discounts?', help: 'The MT committed for the contract year, the discount on that annual quantity, and the discount on the monthly quantity. Enter 0 for no discount.', label: 'Annual quantity & discounts', fields: ['Annual contract quantity', 'Annual quantity discount', 'Monthly quantity discount'] },
}
const INDEX_OF = Object.fromEntries(QUESTIONS.map((question, index) => [question.key, index]))
const SECONDARY = new Set(Object.values(PAIRS).flatMap((pair) => pair.with.map((key) => INDEX_OF[key])))
const partnersOf = (index) => (PAIRS[QUESTIONS[index]?.key]?.with || []).map((key) => INDEX_OF[key])
const VISIBLE = QUESTIONS.map((_, index) => index).filter((index) => !SECONDARY.has(index))
const norm = (index) => { let i = index; while (SECONDARY.has(i)) i -= 1; return i }
const DONE = QUESTIONS.length + 1
const sectionIndex = (id) => SECTIONS.findIndex((section) => section.id === id)
const decimalOnly = (text, allowNegative = false) => text.replace(allowNegative ? /[^\d.,-]/g : /[^\d.,]/g, '')
// Questions whose heading is not a single <label> (several inputs on one screen).
const GROUPED_TYPES = ['choice', 'rolling', 'address', 'schedule', 'formula', 'amount']

/** USD/MT ↔ INR/MT switch shared by amounts and rate schedules. */
function PriceUnitToggle({ value, onChange, name }) {
  return <div className="cd-sw-segment" role="radiogroup" aria-label="Unit">
    {PRICE_UNITS.map((unit) => <label key={unit} className={value === unit ? 'is-selected' : ''}>
      <input type="radio" name={`${name}-unit`} checked={value === unit} onChange={() => onChange(unit)} />
      <span>{unit}</span>
    </label>)}
  </div>
}

/** Live example of the FA formula; the figures are not saved. */
function FaCalculator({ currency }) {
  const [price, setPrice] = useState('')
  const [quantity, setQuantity] = useState('')
  const result = calculateFa(price, quantity)
  return <div className="cd-sw-formula">
    <p className="cd-sw-formula-line" aria-label={`F A equals ${FA_FORMULA_LABEL}`}>
      <b>FA</b><span>=</span><em>Provisional price</em><span>×</span><em>Quantity lifted</em>
    </p>
    <div className="cd-sw-formula-try">
      <span className="cd-sw-formula-tag">Try it · not saved</span>
      <label className="cd-sw-mini"><span>Provisional price</span><span className="cd-sw-mini-input"><input type="text" inputMode="decimal" placeholder="e.g. 9450" value={price} onChange={(event) => setPrice(decimalOnly(event.target.value))} /><em>{currency}/MT</em></span></label>
      <span className="cd-sw-formula-op" aria-hidden="true">×</span>
      <label className="cd-sw-mini"><span>Quantity lifted</span><span className="cd-sw-mini-input"><input type="text" inputMode="decimal" placeholder="e.g. 25" value={quantity} onChange={(event) => setQuantity(decimalOnly(event.target.value))} /><em>MT</em></span></label>
      <span className="cd-sw-formula-op" aria-hidden="true">=</span>
      <div className="cd-sw-mini"><span>FA</span><output className="cd-sw-mini-input is-readonly is-result" aria-live="polite">{Number.isFinite(result) ? `${formatAmount(result, 2)} ${currency}` : '—'}</output></div>
    </div>
  </div>
}

/**
 * Guided supplier form: one question per screen, then review, then a confirmation.
 * mode 'create' keeps an auto-saved draft; mode 'edit' opens on the review screen.
 * onSave(values) returns { error } or { record }.
 */
export default function SupplierWizard({ mode, initialDraft, initialStep = 0, resumed = false, supplier, suppliers, onSave, onExit, onAddAnother }) {
  const editing = mode === 'edit'
  const [draft, setDraft] = useState(initialDraft)
  const [step, setStep] = useState(editing ? REVIEW : norm(Math.min(Math.max(initialStep, 0), REVIEW)))
  const [furthest, setFurthest] = useState(editing ? REVIEW : norm(Math.min(Math.max(initialStep, 0), REVIEW)))
  const [returnToReview, setReturnToReview] = useState(false)
  const [showError, setShowError] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [direction, setDirection] = useState('forward')
  const [saved, setSaved] = useState(null)
  const [confirmExit, setConfirmExit] = useState(false)
  const [showResumed, setShowResumed] = useState(resumed)
  const inputRef = useRef(null)
  const headingRef = useRef(null)
  const advanceTimer = useRef(0)

  // After saving, the new record is in `suppliers`; exclude it so its own code isn't flagged as taken.
  const context = useMemo(() => ({ suppliers, editingId: saved?.id || supplier?.id }), [suppliers, saved?.id, supplier?.id])
  const errors = useMemo(() => validateSupplier(draft, context), [draft, context])
  const current = QUESTIONS[step]
  const section = current ? SECTIONS[sectionIndex(current.section)] : null
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(initialDraft), [draft, initialDraft])
  const progress = step >= REVIEW ? 100 : Math.round((step / QUESTIONS.length) * 100)

  // Auto-save the new-supplier draft so a reload or "Exit" never loses answers.
  useEffect(() => {
    if (editing || step === DONE) return
    storeSupplierDraft({ draft, step, savedAt: new Date().toISOString() })
  }, [draft, step, editing])

  useEffect(() => () => window.clearTimeout(advanceTimer.current), [])

  // Rate schedules usually start on the contract start date: prefill an empty first row.
  useEffect(() => {
    if (current?.type !== 'schedule' || !draft.contractStart) return
    const schedule = draft[current.key]
    if (schedule.rows.length && !schedule.rows[0].from) setDraft((previous) => ({ ...previous, [current.key]: { ...schedule, rows: [{ ...schedule.rows[0], from: previous.contractStart }, ...schedule.rows.slice(1)] } }))
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const preferInput = current && window.matchMedia?.('(pointer: fine)').matches && inputRef.current
    const target = preferInput ? inputRef.current : headingRef.current
    target?.focus({ preventScroll: true })
    if (preferInput && typeof inputRef.current.value === 'string') {
      try { inputRef.current.setSelectionRange(inputRef.current.value.length, inputRef.current.value.length) } catch { /* not a text input */ }
    }
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  function go(target) {
    const next = norm(target)
    window.clearTimeout(advanceTimer.current)
    setDirection(next >= step ? 'forward' : 'back')
    setShowError(false)
    setSaveError('')
    setConfirmExit(false)
    setStep(next)
    setFurthest((value) => Math.max(value, next))
  }

  function setValue(value) {
    setDraft((previous) => ({ ...previous, [current.key]: value }))
    setShowError(false)
  }

  function advance(nextDraft = draft) {
    if (step < REVIEW) {
      const partners = partnersOf(step)
      const error = [current, ...partners.map((index) => QUESTIONS[index])].map((question) => validateQuestion(question, nextDraft, context)).find(Boolean)
      if (error) { setShowError(true); inputRef.current?.focus?.(); return }
      if (returnToReview) { setReturnToReview(false); go(REVIEW); return }
      go(step + 1 + partners.length)
      return
    }
    if (step === REVIEW) {
      const firstInvalid = QUESTIONS.findIndex((question) => errors[question.key])
      if (firstInvalid >= 0) { setReturnToReview(true); go(firstInvalid); setShowError(true); return }
      const result = onSave(normalizeSupplier(draft))
      if (result.error) { setSaveError(result.error); return }
      if (!editing) storeSupplierDraft(null)
      setSaved(result.record)
      go(DONE)
    }
  }

  function submit(event) {
    event.preventDefault()
    advance()
  }

  function back() {
    if (returnToReview) { setReturnToReview(false); go(REVIEW); return }
    if (step > 0) go(step - 1)
  }

  function jumpTo(index) {
    if (step === DONE || index > furthest) return
    if (furthest >= REVIEW && index < REVIEW) setReturnToReview(true)
    go(index)
  }

  /** Choice cards: select, then move on (pointer only, so keyboard users can review). */
  function choose(value, viaPointer) {
    const nextDraft = { ...draft, [current.key]: value }
    setDraft(nextDraft)
    setShowError(false)
    if (viaPointer) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = window.setTimeout(() => advance(nextDraft), 260)
    }
  }

  function requestExit() {
    if (step === DONE) { onExit(); return }
    if (editing && dirty && !confirmExit) { setConfirmExit(true); return }
    onExit()
  }

  const partnerQuestions = current ? partnersOf(step).map((index) => QUESTIONS[index]) : []
  const fieldError = showError && current ? errors[current.key] : ''
  const partnerErrors = partnerQuestions.map((question) => (showError ? errors[question.key] : ''))
  const describedBy = fieldError ? 'sw-error sw-help' : 'sw-help'

  // --- Question renderers --------------------------------------------------------

  function renderInput(question) {
    const value = draft[question.key]
    const common = { 'aria-invalid': Boolean(fieldError), 'aria-describedby': describedBy, 'aria-required': 'true' }

    switch (question.type) {
      case 'choice':
        return <div className="cd-sw-choices" role="radiogroup" aria-labelledby="sw-question" aria-describedby={describedBy} onKeyDown={(event) => {
          // Enter continues; 1–4 picks an option.
          if (event.key === 'Enter') { event.preventDefault(); advance(); return }
          const picked = question.options[Number(event.key) - 1]
          if (picked && !event.altKey && !event.ctrlKey && !event.metaKey) { event.preventDefault(); choose(picked.value, false) }
        }}>
          {question.options.map((option, index) => <label key={option.value} className={`cd-sw-choice ${value === option.value ? 'is-selected' : ''}`}>
            <input ref={value === option.value || (!value && index === 0) ? inputRef : undefined} type="radio" name={question.key} value={option.value} checked={value === option.value} onChange={() => choose(option.value, false)} onClick={(event) => { if (event.detail > 0) choose(option.value, true) }} />
            <span className="cd-sw-choice-key" aria-hidden="true">{index + 1}</span>
            <span className="cd-sw-choice-copy"><strong>{option.label}</strong><small>{option.hint}</small></span>
            <i className="cd-role-radio" aria-hidden="true" />
          </label>)}
        </div>

      case 'address': {
        const domestic = draft.type !== 'international'
        const part = (key, label, props = {}) => <label className={`cd-sw-mini ${props.wide ? 'is-wide' : ''}`}>
          <span>{label}{props.optional && <small>optional</small>}</span>
          <span className="cd-sw-mini-input"><input ref={props.first ? inputRef : undefined} id={props.first ? 'sw-input' : undefined} type="text" autoComplete={props.autoComplete} inputMode={props.inputMode} maxLength={props.maxLength || 120} placeholder={props.placeholder} value={value[key]} onChange={(event) => setValue({ ...value, [key]: event.target.value })} aria-describedby={describedBy} aria-required={props.optional ? undefined : 'true'} /></span>
        </label>
        return <fieldset className="cd-sw-address" aria-labelledby="sw-question">
          {part('line1', 'Building and street', { wide: true, first: true, autoComplete: 'address-line1', placeholder: 'e.g. No. 4, 4th Street' })}
          {part('line2', 'Area / locality', { wide: true, optional: true, autoComplete: 'address-line2', placeholder: 'e.g. Koramangala' })}
          {part('city', 'City', { autoComplete: 'address-level2', placeholder: domestic ? 'e.g. Bengaluru' : 'e.g. Santiago' })}
          {part('state', domestic ? 'State' : 'State / region', { optional: !domestic, autoComplete: 'address-level1', placeholder: domestic ? 'e.g. Karnataka' : '' })}
          {part('postalCode', domestic ? 'PIN code' : 'Postal code', { autoComplete: 'postal-code', inputMode: domestic ? 'numeric' : undefined, maxLength: domestic ? 6 : 10, placeholder: domestic ? '560034' : '' })}
          {domestic
            ? <div className="cd-sw-mini"><span>Country</span><span className="cd-sw-mini-input is-readonly">India</span></div>
            : part('country', 'Country', { autoComplete: 'country-name', placeholder: 'e.g. Chile' })}
        </fieldset>
      }

      case 'amount':
        return <div className="cd-sw-compound">
          <div className={`cd-onb-input cd-sw-number ${fieldError ? 'is-invalid' : ''}`}>
            <input ref={inputRef} id="sw-input" type="text" inputMode="decimal" autoComplete="off" placeholder={question.placeholder} value={value.value} onChange={(event) => setValue({ value: decimalOnly(event.target.value), unit: 'USD/MT' })} aria-label={`${question.label} in USD/MT`} {...common} />
            <span className="cd-sw-unit">USD/MT</span>
          </div>
        </div>

      case 'schedule': {
        const updateRow = (index, patch) => setValue({ ...value, rows: value.rows.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row) })
        const addRow = () => setValue({ ...value, rows: [...value.rows, { from: '', value: '' }] })
        const removeRow = (index) => setValue({ ...value, rows: value.rows.filter((_, rowIndex) => rowIndex !== index) })
        return <div className="cd-sw-compound">
          <div className="cd-sw-schedule" role="group" aria-label={`${question.label} by date`}>
            <div className="cd-sw-schedule-head" aria-hidden="true"><span>Effective from</span><span>{question.key === 'multiplicationFactor' ? 'Factor' : 'Value'}</span><span /></div>
            <ol>
              {value.rows.map((row, index) => <li key={index}>
                <span className="cd-sw-mini-input"><DatePicker ref={index === 0 ? inputRef : undefined} id={index === 0 ? 'sw-input' : undefined} value={row.from} min={draft.contractStart || undefined} max={draft.contractEnd || undefined} onChange={(event) => updateRow(index, { from: event.target.value })} aria-label={`Row ${index + 1} effective from`} aria-describedby={describedBy} /></span>
                <span className="cd-sw-mini-input"><input type="text" inputMode="decimal" autoComplete="off" placeholder={question.key === 'multiplicationFactor' ? '1.0000' : '0.00'} value={row.value} onChange={(event) => updateRow(index, { value: decimalOnly(event.target.value, question.allowNegative) })} aria-label={`Row ${index + 1} value${question.key === 'multiplicationFactor' ? '' : ` in ${value.unit}`}`} aria-describedby={describedBy} />{question.key !== 'multiplicationFactor' && <em>{value.unit}</em>}</span>
                <button type="button" className="cd-icon-button is-danger" onClick={() => removeRow(index)} disabled={value.rows.length === 1} aria-label={`Remove row ${index + 1}`} title="Remove"><Icon name="trash" size={15} /></button>
              </li>)}
            </ol>
            {question.key === 'multiplicationFactor' || question.key === 'conversionCost' || question.key === 'premium' ? null
              : <button type="button" className="cd-button is-small cd-sw-add-row" onClick={addRow} disabled={value.rows.length >= 24}><Icon name="calendar" size={15} />Add another date</button>}
          </div>
        </div>
      }

      case 'formula':
        return <FaCalculator currency={draft.currency} />

      case 'date':
        return <div className={`cd-onb-input cd-sw-date ${fieldError ? 'is-invalid' : ''}`}>
          <Icon name="calendar" size={24} />
          <DatePicker ref={inputRef} id="sw-input" value={value} min={question.key === 'contractEnd' ? draft.contractStart || undefined : undefined} onChange={(event) => setValue(event.target.value)} {...common} />
        </div>

      case 'number':
        return <div className={`cd-onb-input cd-sw-number ${fieldError ? 'is-invalid' : ''}`}>
          {question.prefix && <span className="cd-sw-unit" style={{ borderLeft: 0, paddingLeft: 0, paddingRight: 8 }}>{question.prefix}</span>}
          <input ref={inputRef} id="sw-input" type="text" inputMode="decimal" autoComplete="off" placeholder={question.placeholder} value={value} onChange={(event) => setValue(event.target.value.replace(/[^\d.,-]/g, ''))} {...common} />
          <span className="cd-sw-unit">{question.unit(draft)}</span>
        </div>

      case 'rolling': {
        const window = backwardationWindow()
        return <div className="cd-sw-compound">
          <div className="cd-sw-period">
            <label className="cd-sw-mini">
              <span>Charge <small>optional</small></span>
              <span className={`cd-sw-mini-input ${fieldError ? 'is-invalid' : ''}`}><input ref={inputRef} id="sw-input" type="text" inputMode="decimal" autoComplete="off" placeholder="Leave blank if none" value={value} onChange={(event) => setValue(decimalOnly(event.target.value))} aria-describedby={describedBy} /><em>{question.unit(draft)}</em></span>
            </label>
            <div className="cd-sw-mini">
              <span>From <small>today</small></span>
              <span className="cd-sw-mini-input is-readonly" aria-label={`From ${formatDate(window.from)}`}><Icon name="calendar" size={17} />{formatDate(window.from)}</span>
            </div>
            <div className="cd-sw-mini">
              <span>To <small>+{BW_WINDOW_MONTHS} months</small></span>
              <span className="cd-sw-mini-input is-readonly" aria-label={`To ${formatDate(window.to)}`}><Icon name="calendar" size={17} />{formatDate(window.to)}</span>
            </div>
          </div>
        </div>
      }

      default: {
        const isCode = question.type === 'code'
        return <div className={`cd-onb-input ${fieldError ? 'is-invalid' : ''}`}>
          <input ref={inputRef} id="sw-input" className={isCode ? 'is-code' : ''}
            type={question.type === 'email' ? 'email' : question.type === 'phone' ? 'tel' : 'text'}
            inputMode={question.type === 'email' ? 'email' : question.type === 'phone' ? 'tel' : undefined}
            autoComplete={question.autoComplete || (question.type === 'email' ? 'email' : question.type === 'phone' ? 'tel' : 'off')}
            autoCapitalize={isCode ? 'characters' : question.type === 'email' ? 'none' : 'words'} spellCheck="false"
            maxLength={isCode ? 20 : question.max || 254} placeholder={question.placeholder} value={value}
            onChange={(event) => setValue(isCode ? normalizeCode(event.target.value) : question.type === 'phone' ? event.target.value.replace(/[^\d+\s()-]/g, '') : event.target.value)} {...common} />
        </div>
      }
    }
  }

  /** Two questions side by side on one screen. */
  function renderPair(first, others, labels) {
    const field = (question, label, error, isFirst) => {
      const setOne = (value) => { setDraft((previous) => ({ ...previous, [question.key]: value })); setShowError(false) }
      const value = draft[question.key]
      const id = `sw-${question.key}`
      const aria = { 'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-error` : undefined, 'aria-required': 'true' }
      return <div className="cd-sw-pairfield">
        <label htmlFor={id}>{label}</label>
        {question.type === 'date'
          ? <div className={`cd-onb-input cd-sw-date ${error ? 'is-invalid' : ''}`}>
            <Icon name="calendar" size={22} />
            <DatePicker ref={isFirst ? inputRef : undefined} id={id} value={value} min={question.key === 'contractEnd' ? draft.contractStart || undefined : undefined} onChange={(event) => setOne(event.target.value)} {...aria} />
          </div>
          : <div className={`cd-onb-input cd-sw-number ${error ? 'is-invalid' : ''}`}>
            <input ref={isFirst ? inputRef : undefined} id={id} type="text" inputMode="decimal" autoComplete="off" placeholder={question.placeholder} value={value} onChange={(event) => setOne(event.target.value.replace(/[^\d.,-]/g, ''))} {...aria} />
            <span className="cd-sw-unit">{question.unit(draft)}</span>
          </div>}
        {error && <p className="cd-onb-error" id={`${id}-error`} role="alert"><Icon name="warning" size={15} />{error}</p>}
      </div>
    }
    return <div className={`cd-sw-pair ${others.length > 1 ? 'is-triple' : ''}`} role="group" aria-labelledby="sw-question">
      {field(first, labels[0], fieldError, true)}
      {others.map((question, i) => <Fragment key={question.key}>{field(question, labels[i + 1], partnerErrors[i], false)}</Fragment>)}
    </div>
  }

  function hintFor(question) {
    if (question.type === 'rolling') return 'Not mandatory. The dates are not saved; they are recalculated every day, so the window always runs from today to 3 months ahead.'
    if (question.type === 'choice') return 'Click an option, or use the arrow keys and press Enter.'
    if (question.type === 'address') return draft.type === 'international' ? 'Fill in each part, then press Enter.' : 'Fill in each part, then press Enter. Country is India for domestic suppliers.'
    if (question.type === 'schedule') return draft.contractStart && draft.contractEnd ? `Dates must fall within the contract: ${formatDate(draft.contractStart)} – ${formatDate(draft.contractEnd)}.` : ''
    if (question.type === 'formula') return 'Nothing to enter. FA is calculated automatically at each lifting.'
    return ''
  }

  // --- Stage -----------------------------------------------------------------------

  let stage
  if (current) {
    const pair = PAIRS[current.key]
    const inSection = VISIBLE.filter((index) => QUESTIONS[index].section === current.section)
    const positionInSection = inSection.indexOf(step) + 1
    const sectionSize = inSection.length
    stage = <form className="cd-onb-form cd-sw-form" onSubmit={submit} noValidate>
      <p className="cd-onb-count" aria-live="polite">{section.label} · {positionInSection} of {sectionSize}<span className="cd-sw-overall">Question {VISIBLE.indexOf(step) + 1} of {VISIBLE.length}</span></p>
      <h1 ref={headingRef} tabIndex={-1} id="sw-question">{pair ? pair.title : GROUPED_TYPES.includes(current.type) ? current.question : <label htmlFor="sw-input">{current.question}</label>}</h1>
      <p className="cd-onb-help" id="sw-help">{pair ? pair.help : current.help}</p>
      {pair ? renderPair(current, partnerQuestions, pair.fields) : renderInput(current)}
      <div className="cd-onb-under">
        {fieldError && !pair ? <p className="cd-onb-error" id="sw-error" role="alert"><Icon name="warning" size={15} />{fieldError}</p> : <p className="cd-onb-hint">{hintFor(current) || ' '}</p>}
      </div>
      <div className="cd-onb-actions">
        <button className="cd-button cd-onb-back" type="button" onClick={back} disabled={step === 0 && !returnToReview}><Icon name="arrow" size={17} />Back</button>
        <span className="cd-onb-enter" aria-hidden="true">Press <kbd>Enter ↵</kbd></span>
        <button className="cd-button is-primary is-large" type="submit">{returnToReview ? 'Save and review' : step === QUESTIONS.length - 1 ? 'Review supplier' : 'Continue'}<Icon name="arrow" size={18} /></button>
      </div>
    </form>
  } else if (step === REVIEW) {
    const missing = QUESTIONS.filter((question) => errors[question.key]).length
    stage = <form className="cd-sw-review" onSubmit={submit} noValidate>
      <div className="cd-sw-review-head">
        <div>
          <p className="cd-onb-count">{editing ? `Editing ${supplier.code}` : 'Final check'}</p>
          <h1 ref={headingRef} tabIndex={-1}>{editing ? 'Review and update the supplier' : 'Does everything look right?'}</h1>
          <p className="cd-onb-help">{missing ? `${missing} answer${missing === 1 ? ' needs' : 's need'} attention before you can save.` : 'Select Edit on any row to change it. You will come straight back here.'}</p>
        </div>
      </div>
      <div className="cd-sw-review-grid">
        {SECTIONS.map((group) => <section key={group.id} className="cd-sw-review-card" aria-labelledby={`sw-review-${group.id}`}>
          <h2 id={`sw-review-${group.id}`}><Icon name={group.icon} size={16} />{group.label}</h2>
          <dl>
            {QUESTIONS.map((question, index) => question.section !== group.id ? null : <div key={question.key} className={errors[question.key] ? 'is-missing' : ''}>
              <dt>{question.label}</dt>
              <dd title={displayAnswer(question, draft)}>{errors[question.key] ? <span className="cd-sw-missing"><Icon name="warning" size={13} />{displayAnswer(question, draft) ? 'Needs fixing' : 'Missing'}</span> : displayAnswer(question, draft)}</dd>
              <dd className="cd-sw-row-edit"><button type="button" className="cd-icon-button" onClick={() => { setReturnToReview(true); go(index) }} aria-label={`Edit ${question.label}`} title={`Edit ${question.label}`}><Icon name="pencil" size={14} /></button></dd>
            </div>)}
          </dl>
        </section>)}
      </div>
      {saveError && <p className="cd-form-error" role="alert"><Icon name="warning" size={16} />{saveError}</p>}
      <div className="cd-onb-actions cd-sw-review-actions">
        {!editing && <button className="cd-button cd-onb-back" type="button" onClick={back}><Icon name="arrow" size={17} />Back</button>}
        <button className="cd-button is-primary is-large" type="submit" disabled={editing && !dirty}><Icon name="check" size={18} />{editing ? 'Save changes' : 'Save supplier'}</button>
      </div>
    </form>
  } else {
    stage = <div className="cd-onb-done cd-sw-done">
      <span className="cd-onb-burst" aria-hidden="true"><Icon name="check" size={34} /></span>
      <h1 ref={headingRef} tabIndex={-1}>{editing ? 'Supplier updated' : 'Supplier added'}</h1>
      <p className="cd-onb-help">{saved.name} is {editing ? 'up to date' : 'now in the supplier master'}.</p>
      <article className="cd-onb-company cd-sw-summary" aria-label="Supplier summary">
        <header>
          <span className="cd-onb-monogram" aria-hidden="true">{saved.name.replace(/\b(pvt|private|ltd|limited|llp|inc|s\.?a\.?|co)\b\.?/gi, '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || 'SU'}</span>
          <div><h2>{saved.name}</h2><p>{saved.code} · {displayAnswer(QUESTIONS[2], saved)}</p></div>
          <span className={`cd-sw-status is-${saved.status}`}><i />{displayAnswer(QUESTIONS[3], saved)}</span>
        </header>
        <dl>
          <div><dt><Icon name="calendar" size={15} />Contract</dt><dd>{formatDate(saved.contractStart)} – {formatDate(saved.contractEnd)}</dd></div>
          <div><dt><Icon name="package" size={15} />Annual quantity</dt><dd>{displayAnswer(QUESTIONS.find((q) => q.key === 'annualQty'), saved)}</dd></div>
          <div><dt><Icon name="userCircle" size={15} />Contact</dt><dd>{saved.contactPerson} · {displayAnswer(QUESTIONS.find((q) => q.key === 'contactNumber'), saved)}</dd></div>
          <div><dt><Icon name="coins" size={15} />Premium</dt><dd>{displayAnswer(QUESTIONS.find((q) => q.key === 'premium'), saved)}</dd></div>
        </dl>
      </article>
      <div className="cd-onb-actions is-center">
        {!editing && <button className="cd-button is-large" type="button" onClick={onAddAnother}><Icon name="userPlus" size={18} />Add another</button>}
        <button className="cd-button is-primary is-large" type="button" onClick={onExit} autoFocus>Back to suppliers<Icon name="arrow" size={18} /></button>
      </div>
    </div>
  }

  // --- Rail ------------------------------------------------------------------------

  const currentSection = current ? current.section : null
  return <div className="cd-sw">
    <aside className="cd-card cd-onb-rail cd-sw-rail" aria-label="Supplier form progress">
      <div className="cd-sw-rail-head">
        <p className="cd-eyebrow">Supplier master</p>
        <h2>{editing ? `Edit ${supplier.code}` : 'New supplier'}</h2>
        <p className="cd-onb-rail-lede">{editing ? supplier.name : `${VISIBLE.length} questions in ${SECTIONS.length} sections. Your answers are saved as a draft as you go.`}</p>
      </div>
      <ol className="cd-sw-sections">
        {SECTIONS.map((group, index) => {
          const items = QUESTIONS.map((question, questionIndex) => ({ question, questionIndex })).filter(({ question, questionIndex }) => question.section === group.id && !SECONDARY.has(questionIndex))
          const answered = items.filter(({ question, questionIndex }) => !errors[question.key] && !partnersOf(questionIndex).some((index) => errors[QUESTIONS[index].key]) && (questionIndex < furthest || step >= REVIEW)).length
          const complete = answered === items.length
          const active = group.id === currentSection
          return <li key={group.id} className={`${complete ? 'is-done' : ''} ${active ? 'is-active' : ''}`}>
            <button type="button" className="cd-sw-section" disabled={step === DONE || items[0].questionIndex > furthest} aria-current={active ? 'step' : undefined} onClick={() => jumpTo(items[0].questionIndex)}>
              <span className="cd-onb-dot" aria-hidden="true">{complete ? <Icon name="check" size={14} /> : index + 1}</span>
              <span className="cd-onb-step-copy"><strong>{group.label}</strong><small>{complete ? 'Complete' : active ? `${answered} of ${items.length} answered` : group.summary}</small></span>
            </button>
            {active && <ul className="cd-sw-questions">
              {items.map(({ question, questionIndex }) => <li key={question.key}>
                <button type="button" className={questionIndex === step ? 'is-current' : ''} disabled={questionIndex > furthest} aria-current={questionIndex === step ? 'step' : undefined} onClick={() => jumpTo(questionIndex)}>
                  <i aria-hidden="true" className={!errors[question.key] && questionIndex < step ? 'is-done' : ''} />{PAIRS[question.key]?.label || question.label}
                </button>
              </li>)}
            </ul>}
          </li>
        })}
        <li className={`${step === DONE ? 'is-done' : ''} ${step === REVIEW ? 'is-active' : ''}`}>
          <button type="button" className="cd-sw-section" disabled={furthest < REVIEW || step === DONE} aria-current={step === REVIEW ? 'step' : undefined} onClick={() => go(REVIEW)}>
            <span className="cd-onb-dot" aria-hidden="true">{step === DONE ? <Icon name="check" size={14} /> : <Icon name="checkCircle" size={14} />}</span>
            <span className="cd-onb-step-copy"><strong>Review &amp; save</strong><small>{step === DONE ? 'Saved' : step === REVIEW ? 'In progress' : 'After all sections'}</small></span>
          </button>
        </li>
      </ol>
    </aside>

    <main className="cd-card cd-onb-stage cd-sw-stage" aria-labelledby={current ? 'sw-question' : undefined}>
      <div className="cd-onb-progress" role="progressbar" aria-label="Supplier form progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={step === DONE ? 100 : progress}><span style={{ width: `${step === DONE ? 100 : progress}%` }} /></div>
      <div className="cd-sw-toolbar">
        {showResumed && <p className="cd-sw-resumed" role="status"><Icon name="clock" size={14} />Resumed your unsaved draft.<button type="button" className="cd-link-button" onClick={() => { setShowResumed(false) }}>Dismiss</button></p>}
        {step !== DONE && (confirmExit
          ? <span className="cd-sw-confirm" role="alert">Discard your changes?<button type="button" className="cd-button is-small" onClick={() => setConfirmExit(false)}>Keep editing</button><button type="button" className="cd-button is-small is-danger" onClick={onExit}>Discard</button></span>
          : <button type="button" className="cd-button is-small cd-sw-exit" onClick={requestExit}><Icon name="close" size={15} />{editing ? 'Cancel' : 'Save draft & exit'}</button>)}
      </div>
      <div className={`cd-onb-slide cd-sw-slide is-${direction}`} key={step}>{stage}</div>
    </main>
  </div>
}
