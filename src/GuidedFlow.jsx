import { useEffect, useRef, useState } from 'react'
import DatePicker from './DatePicker.jsx'
import MonthFilter from './MonthFilter.jsx'
import Icon from './Icon.jsx'
import ForecastLoader from './ForecastLoader.jsx'
import './dashboard/onboarding.css'
import './dashboard/supplier.css'
import './dashboard/journey.css'

/**
 * One question per screen, like Company onboarding and the Supplier master form: a progress rail, a question stage,
 * a review with Edit on every row, then a confirmation card. Pages describe their questions; this runs them.
 *
 * question: { key, section, label, question, help, type, ... }
 *   type 'text' | 'number' | 'date' | 'select' | 'choice' | 'custom' | 'group'
 *   'group' asks several fields on one screen: fields [{ key, label, type: 'text'|'number'|'date', maxLength, upper, integer, suffix, placeholder }];
 *   its validate(draft) returns { [fieldKey]: message } and display(draft) one line for the review
 *   optional: validate(draft) -> message, display(draft) -> text, skip(draft) -> bool, hint(draft) -> text,
 *   interstitial { title, subtitle(draft), steps(draft) [], chips [], continueLabel, result(draft) -> { title, help, body, nextLabel } }: runs an AI-forecast screen after the answer
 *   reviewBody(draft, { edit(key) }) replaces the default review cards with a custom layout
 *   placeholder, prefix, suffix, integer, optional, options [{ value, label, hint }], render({ draft, setDraft, setValue, inputRef, error })
 * onSubmit(draft) -> { error } | { done: { title, message, name, sub, summary: [{ icon, label, value, wide }], actions: [{ label, icon, primary, onClick }] } }
 */
export default function GuidedFlow({ eyebrow, title, lede, sections, questions, initialDraft, initialStep = 0, onChange, onSubmit, submitLabel = 'Confirm and submit', reviewTitle = 'Does everything look right?', reviewHelp = 'Select Edit on any row to change it. You will come straight back here.', reviewExtra, reviewBody, reviewHide = [], onExit, exitLabel = 'Cancel', exitMode = 'discard', ariaLabel = 'Guided form' }) {
  const [draft, setDraft] = useState(initialDraft)
  const [step, setStep] = useState(initialStep)
  const [furthest, setFurthest] = useState(initialStep)
  const [returnToReview, setReturnToReview] = useState(false)
  const [showError, setShowError] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [direction, setDirection] = useState('forward')
  const [done, setDone] = useState(null)
  const [confirmExit, setConfirmExit] = useState(false)
  const [phase, setPhase] = useState(null) // null | 'loading' | 'result' while a question's forecast runs
  const inputRef = useRef(null)
  const headingRef = useRef(null)
  const initialJson = useRef(JSON.stringify(initialDraft))

  const sectionList = typeof sections === 'function' ? sections(draft) : sections
  const list = questions(draft).filter((question) => !question.skip?.(draft))
  const REVIEW = list.length
  const at = Math.min(step, REVIEW)
  const current = done ? null : list[at]
  const dirty = JSON.stringify(draft) !== initialJson.current

  const valueOf = (question) => {
    const value = draft[question.key]
    return (value === '' || value == null) && question.defaultValue ? question.defaultValue(draft) : value
  }
  const groupErrors = (question) => { const result = question.validate?.(draft); return result && typeof result === 'object' ? result : {} }
  const errorOf = (question) => {
    if (question.type === 'group') return Object.values(groupErrors(question)).find(Boolean) || ''
    if (question.validate) return question.validate(draft) || ''
    if (question.type === 'custom' || question.optional) return ''
    const value = valueOf(question)
    return value === '' || value == null ? (question.requiredMessage || 'Answer this to continue.') : ''
  }
  const errors = Object.fromEntries(list.map((question) => [question.key, errorOf(question)]))
  const displayOf = (question) => {
    if (question.display) return question.display(draft)
    const value = valueOf(question)
    if (value === '' || value == null) return question.optional ? 'Not set' : ''
    const option = question.options?.find((item) => item.value === value)
    return option ? option.label : `${value}${question.suffix ? ` ${question.suffix}` : ''}`
  }

  useEffect(() => { if (!done) onChange?.(draft, at) }, [draft, at, done]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const preferInput = current && window.matchMedia?.('(pointer: fine)').matches && inputRef.current
    const target = preferInput ? inputRef.current : headingRef.current
    target?.focus?.({ preventScroll: true })
    if (preferInput && typeof inputRef.current.value === 'string') {
      try { inputRef.current.setSelectionRange(inputRef.current.value.length, inputRef.current.value.length) } catch { /* not a text input */ }
    }
  }, [at, !done]) // eslint-disable-line react-hooks/exhaustive-deps

  function go(next) {
    setDirection(next >= at ? 'forward' : 'back')
    setShowError(false)
    setSubmitError('')
    setConfirmExit(false)
    setPhase(null)
    setStep(next)
    setFurthest((value) => Math.max(value, next))
  }
  const setValue = (value) => { setDraft((previous) => ({ ...previous, [current.key]: value })); setShowError(false) }
  const jumpTo = (index) => {
    if (done || index > furthest) return
    if (furthest >= REVIEW && index < REVIEW) setReturnToReview(true)
    go(index)
  }

  async function advance(event) {
    event?.preventDefault()
    if (at < REVIEW) {
      if (errors[current.key]) { setShowError(true); inputRef.current?.focus?.(); return }
      if (current.interstitial) { setPhase('loading'); return }
      if (returnToReview) { setReturnToReview(false); go(REVIEW); return }
      go(at + 1)
      return
    }
    const firstInvalid = list.findIndex((question) => errors[question.key])
    if (firstInvalid >= 0) { setReturnToReview(true); go(firstInvalid); setShowError(true); return }
    const result = await onSubmit(draft)
    if (result?.error) { setSubmitError(result.error); return }
    setDone(result.done)
    setDirection('forward')
  }
  function afterForecast() {
    if (returnToReview) { setReturnToReview(false); go(REVIEW); return }
    go(at + 1)
  }
  function back() {
    if (at === 0 && !returnToReview) return
    if (returnToReview) { setReturnToReview(false); go(REVIEW); return }
    go(at - 1)
  }
  function requestExit() {
    if (exitMode === 'discard' && dirty && !done && !confirmExit) { setConfirmExit(true); return }
    onExit(draft, { done: Boolean(done), dirty })
  }

  const fieldError = showError && current ? errors[current.key] : ''
  const describedBy = fieldError ? 'gf-error gf-help' : 'gf-help'

  function renderInput(question) {
    const value = valueOf(question) ?? ''
    const common = { 'aria-invalid': Boolean(fieldError), 'aria-describedby': describedBy }
    switch (question.type) {
      case 'choice':
        return <div className={`cd-sw-choices ${question.options.length > 4 ? 'is-many' : ''}`} role="radiogroup" aria-labelledby="gf-question" aria-describedby={describedBy} onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); advance(); return }
          const picked = question.options[Number(event.key) - 1]
          if (picked && !event.altKey && !event.ctrlKey && !event.metaKey) { event.preventDefault(); setValue(picked.value) }
        }}>
          {question.options.map((option, index) => <label key={option.value} className={`cd-sw-choice ${value === option.value ? 'is-selected' : ''}`}>
            <input ref={value === option.value || (!value && index === 0) ? inputRef : undefined} type="radio" name={question.key} value={option.value} checked={value === option.value} onChange={() => setValue(option.value)} {...common} />
            <span className="cd-sw-choice-key" aria-hidden="true">{index + 1}</span>
            <span className="cd-sw-choice-copy"><strong>{option.label}</strong>{option.hint && <small>{option.hint}</small>}</span>
            <i className="cd-role-radio" aria-hidden="true" />
          </label>)}
        </div>
      case 'select':
        return <div className={`cd-onb-input cd-pf-select ${fieldError ? 'is-invalid' : ''}`}>
          <select ref={inputRef} id="gf-input" value={value} onChange={(event) => setValue(event.target.value)} {...common}>
            <option value="">{question.placeholder || 'Choose…'}</option>
            {question.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
      case 'date':
        return <div className={`cd-onb-input cd-sw-date ${fieldError ? 'is-invalid' : ''}`}>
          {question.month
            ? <MonthFilter month={value} months={[]} onChange={setValue} />
            : <DatePicker ref={inputRef} id="gf-input" min={question.min} max={question.max} value={value} onChange={(event) => setValue(event.target.value)} {...common} />}
        </div>
      case 'number':
        return <div className={`cd-onb-input cd-sw-number ${fieldError ? 'is-invalid' : ''} ${question.prefix ? 'has-prefix' : ''}`}>
          {question.prefix && <span className="cd-onb-prefix" aria-hidden="true">{question.prefix}</span>}
          <input ref={inputRef} id="gf-input" type="text" inputMode={question.integer ? 'numeric' : 'decimal'} autoComplete="off" placeholder={question.placeholder || '0'} value={value}
            onChange={(event) => setValue(question.integer ? event.target.value.replace(/\D/g, '').slice(0, 8) : event.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').replace(/^(\d*\.\d{0,3}).*$/, '$1'))} {...common} />
          {question.suffix && <span className="cd-pf-suffix" aria-hidden="true">{question.suffix}</span>}
        </div>
      case 'group': {
        const fieldErrors = showError ? groupErrors(question) : {}
        return <div className="cd-sw-pair" role="group" aria-labelledby="gf-question">
          {question.fields.map((field, index) => {
            const id = `gf-${field.key}`
            const error = fieldErrors[field.key]
            const fieldValue = draft[field.key] ?? ''
            const setOne = (next) => { setDraft((previous) => ({ ...previous, [field.key]: next })); setShowError(false) }
            const aria = { 'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-error` : undefined, 'aria-required': 'true' }
            return <div className="cd-sw-pairfield" key={field.key}>
              <label htmlFor={id}>{field.label}</label>
              {field.type === 'date'
                ? <div className={`cd-onb-input cd-sw-date ${error ? 'is-invalid' : ''}`}><DatePicker ref={index === 0 ? inputRef : undefined} id={id} value={fieldValue} onChange={(event) => setOne(event.target.value)} {...aria} /></div>
                : <div className={`cd-onb-input ${field.type === 'number' ? 'cd-sw-number' : ''} ${error ? 'is-invalid' : ''}`}>
                  <input ref={index === 0 ? inputRef : undefined} id={id} type="text" inputMode={field.type === 'number' ? (field.integer ? 'numeric' : 'decimal') : undefined} autoComplete="off" spellCheck="false" maxLength={field.maxLength || (field.integer ? 8 : 60)} placeholder={field.placeholder} value={fieldValue}
                    onChange={(event) => setOne(field.type === 'number' ? (field.integer ? event.target.value.replace(/\D/g, '').slice(0, 8) : event.target.value.replace(/[^\d.]/g, '')) : field.upper ? event.target.value.toUpperCase() : event.target.value)} {...aria} />
                  {field.suffix && <span className="cd-sw-unit">{field.suffix}</span>}
                </div>}
              {error && <p className="cd-onb-error" id={`${id}-error`} role="alert"><Icon name="warning" size={15} />{error}</p>}
            </div>
          })}
        </div>
      }
      case 'custom':
        return question.render({ draft, setDraft, setValue, inputRef, error: fieldError, advance })
      default:
        return <div className={`cd-onb-input ${fieldError ? 'is-invalid' : ''}`}>
          <input ref={inputRef} id="gf-input" type="text" autoComplete="off" spellCheck="false" maxLength={question.maxLength || 60} placeholder={question.placeholder} value={value} onChange={(event) => setValue(question.format ? question.format(event.target.value) : question.upper ? event.target.value.toUpperCase() : event.target.value)} {...common} />
        </div>
    }
  }

  // --- Stage -----------------------------------------------------------------------
  let stage
  if (done) {
    stage = <div className="cd-onb-done cd-sw-done">
      <span className="cd-onb-burst" aria-hidden="true"><Icon name="check" size={34} /></span>
      <h1 ref={headingRef} tabIndex={-1}>{done.title}</h1>
      <p className="cd-onb-help">{done.message}</p>
      <article className="cd-onb-company cd-sw-summary" aria-label="Summary">
        <header>
          <span className="cd-onb-monogram" aria-hidden="true"><Icon name={done.icon || 'checkCircle'} size={22} /></span>
          <div><h2>{done.name}</h2><p>{done.sub}</p></div>
        </header>
        <dl>{done.summary.map((item) => <div key={item.label} className={item.wide ? 'is-wide' : ''}><dt><Icon name={item.icon || 'file'} size={15} />{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
      </article>
      <div className="cd-onb-actions is-center">
        {done.actions.map((action) => <button key={action.label} type="button" className={`cd-button is-large ${action.primary ? 'is-primary' : ''}`} onClick={action.onClick} autoFocus={action.primary}>{action.icon && <Icon name={action.icon} size={18} />}{action.label}{action.primary && <Icon name="arrow" size={18} />}</button>)}
      </div>
    </div>
  } else if (current && phase === 'loading') {
    const info = current.interstitial
    stage = <ForecastLoader title={info.title} subtitle={info.subtitle?.(draft)} steps={info.steps(draft)} nodes={info.nodes} onDone={() => setPhase('result')} />
  } else if (current && phase === 'result') {
    const out = current.interstitial.result(draft, (key, value) => setDraft((previous) => ({ ...previous, [key]: value })))
    stage = <div className="cd-onb-form cd-sw-form">
      <p className="cd-onb-count">AI forecast · complete<span className="cd-sw-overall">Question {at + 1} of {REVIEW}</span></p>
      <h1 ref={headingRef} tabIndex={-1} id="gf-question">{out.title}</h1>
      <p className="cd-onb-help">{out.help}</p>
      {out.body}
      <div className="cd-onb-actions">
        <button className="cd-button cd-onb-back" type="button" onClick={() => setPhase(null)}><Icon name="arrow" size={17} />Edit price</button>
        <button className="cd-button" type="button" onClick={() => setPhase('loading')}><Icon name="spark" size={16} />Forecast again</button>
        <button className="cd-button is-primary is-large" type="button" onClick={afterForecast} disabled={out.nextDisabled} autoFocus>{out.nextLabel || 'Continue'}<Icon name="arrow" size={18} /></button>
      </div>
    </div>
  } else if (current) {
    const sectionItems = list.filter((question) => question.section === current.section)
    const position = sectionItems.findIndex((question) => question.key === current.key) + 1
    const section = sectionList.find((item) => item.id === current.section)
    stage = <form className="cd-onb-form cd-sw-form" onSubmit={advance} noValidate>
      <p className="cd-onb-count" aria-live="polite">{section?.label} · {position} of {sectionItems.length}<span className="cd-sw-overall">Question {at + 1} of {REVIEW}</span></p>
      <h1 ref={headingRef} tabIndex={-1} id="gf-question">{current.type === 'custom' || current.type === 'choice' || current.type === 'group' ? current.question : <label htmlFor="gf-input">{current.question}</label>}</h1>
      <p className="cd-onb-help" id="gf-help">{current.help}</p>
      {renderInput(current)}
      <div className="cd-onb-under">
        {fieldError && current.type !== 'group' ? <p className="cd-onb-error" id="gf-error" role="alert"><Icon name="warning" size={15} />{fieldError}</p> : <p className="cd-onb-hint">{current.hint?.(draft) || ' '}</p>}
      </div>
      <div className="cd-onb-actions">
        <button className="cd-button cd-onb-back" type="button" onClick={back} disabled={at === 0 && !returnToReview}><Icon name="arrow" size={17} />Back</button>
        <span className="cd-onb-enter" aria-hidden="true">Press <kbd>Enter ↵</kbd></span>
        <button className="cd-button is-primary is-large" type="submit">{current.interstitial ? <><Icon name="spark" size={17} />{current.interstitial.continueLabel || 'Forecast with AI'}</> : <>{returnToReview ? 'Save and review' : at === REVIEW - 1 ? 'Review' : 'Continue'}<Icon name="arrow" size={18} /></>}</button>
      </div>
    </form>
  } else {
    const missing = list.filter((question) => errors[question.key]).length
    stage = <form className="cd-sw-review cd-pf-review" onSubmit={advance} noValidate>
      <div className="cd-sw-review-head">
        <p className="cd-onb-count">Final check</p>
        <h1 ref={headingRef} tabIndex={-1}>{reviewTitle}</h1>
        <p className="cd-onb-help">{missing ? `${missing} answer${missing === 1 ? ' needs' : 's need'} attention before you can continue.` : reviewHelp}</p>
      </div>
      {reviewBody ? reviewBody(draft, { edit: (key) => { const at2 = list.findIndex((question) => question.key === key); if (at2 >= 0) { setReturnToReview(true); go(at2) } } }) : <div className="cd-sw-review-grid">
        {reviewExtra && <div className="cd-pf-extra">{reviewExtra(draft)}</div>}
        {sectionList.map((group) => {
          const items = list.map((question, index) => ({ question, index })).filter(({ question }) => question.section === group.id)
          if (!items.length || reviewHide.includes(group.id)) return null
          return <section key={group.id} className="cd-sw-review-card" aria-labelledby={`gf-review-${group.id}`}>
            <h2 id={`gf-review-${group.id}`}><Icon name={group.icon} size={16} />{group.label}</h2>
            <dl>
              {items.map(({ question, index }) => {
                const edit = <dd className="cd-sw-row-edit"><button type="button" className="cd-icon-button" onClick={() => { setReturnToReview(true); go(index) }} aria-label={`Edit ${question.label}`} title={`Edit ${question.label}`}><Icon name="pencil" size={14} /></button></dd>
                // A grouped screen lists each of its answers on its own line, in full.
                if (question.displayRows && !errors[question.key]) return question.displayRows(draft).map(([label, value]) => <div key={`${question.key}-${label}`}><dt>{label}</dt><dd title={value}>{value}</dd>{edit}</div>)
                return <div key={question.key} className={errors[question.key] ? 'is-missing' : ''}>
                  <dt>{question.label}</dt>
                  <dd title={displayOf(question)}>{errors[question.key] ? <span className="cd-sw-missing"><Icon name="warning" size={13} />{displayOf(question) ? 'Needs fixing' : 'Missing'}</span> : displayOf(question)}</dd>
                  {edit}
                </div>
              })}
            </dl>
          </section>
        })}
      </div>}
      {submitError && <p className="cd-form-error" role="alert"><Icon name="warning" size={16} />{submitError}</p>}
      <div className="cd-onb-actions cd-sw-review-actions">
        <button className="cd-button cd-onb-back" type="button" onClick={back}><Icon name="arrow" size={17} />Back</button>
        <button className="cd-button is-primary is-large" type="submit"><Icon name="check" size={18} />{submitLabel}</button>
      </div>
    </form>
  }

  const progress = done || at >= REVIEW ? 100 : Math.round((at / Math.max(REVIEW, 1)) * 100)
  const currentSection = current?.section
  return <div className="cd-sw cd-pf" role="region" aria-label={ariaLabel}>
    <aside className="cd-card cd-onb-rail cd-sw-rail" aria-label={`${ariaLabel} progress`}>
      <div className="cd-sw-rail-head">
        <p className="cd-eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        <p className="cd-onb-rail-lede">{lede}</p>
      </div>
      <ol className="cd-sw-sections">
        {sectionList.map((group, index) => {
          const items = list.map((question, questionIndex) => ({ question, questionIndex })).filter(({ question }) => question.section === group.id)
          if (!items.length) return null
          const answered = items.filter(({ question, questionIndex }) => !errors[question.key] && (questionIndex < furthest || at >= REVIEW || done)).length
          const complete = answered === items.length
          const active = group.id === currentSection
          return <li key={group.id} className={`${complete ? 'is-done' : ''} ${active ? 'is-active' : ''}`}>
            <button type="button" className="cd-sw-section" disabled={Boolean(done) || items[0].questionIndex > furthest} aria-current={active ? 'step' : undefined} onClick={() => jumpTo(items[0].questionIndex)}>
              <span className="cd-onb-dot" aria-hidden="true">{complete ? <Icon name="check" size={14} /> : index + 1}</span>
              <span className="cd-onb-step-copy"><strong>{group.label}</strong><small>{complete ? 'Complete' : active ? `${answered} of ${items.length} answered` : group.summary}</small></span>
            </button>
            {active && items.length > 1 && <ul className="cd-sw-questions">
              {items.map(({ question, questionIndex }) => <li key={question.key}>
                <button type="button" className={questionIndex === at ? 'is-current' : ''} disabled={questionIndex > furthest} aria-current={questionIndex === at ? 'step' : undefined} onClick={() => jumpTo(questionIndex)}>
                  <i aria-hidden="true" className={!errors[question.key] && questionIndex < at ? 'is-done' : ''} />{question.label}
                </button>
              </li>)}
            </ul>}
          </li>
        })}
        <li className={`${done ? 'is-done' : ''} ${!done && at >= REVIEW ? 'is-active' : ''}`}>
          <button type="button" className="cd-sw-section" disabled={Boolean(done) || furthest < REVIEW} aria-current={!done && at >= REVIEW ? 'step' : undefined} onClick={() => go(REVIEW)}>
            <span className="cd-onb-dot" aria-hidden="true">{done ? <Icon name="check" size={14} /> : <Icon name="checkCircle" size={14} />}</span>
            <span className="cd-onb-step-copy"><strong>Review &amp; confirm</strong><small>{done ? 'Done' : at >= REVIEW ? 'In progress' : 'After all sections'}</small></span>
          </button>
        </li>
      </ol>
    </aside>

    <main className="cd-card cd-onb-stage cd-sw-stage" aria-labelledby={current ? 'gf-question' : undefined}>
      <div className="cd-onb-progress" role="progressbar" aria-label={`${ariaLabel} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>
      <div className="cd-sw-toolbar">
        {!done && (confirmExit
          ? <span className="cd-sw-confirm" role="alert">Discard what you entered?<button type="button" className="cd-button is-small" onClick={() => setConfirmExit(false)}>Keep going</button><button type="button" className="cd-button is-small is-danger" onClick={() => onExit(draft, { done: false, dirty, discard: true })}>Discard</button></span>
          : <button type="button" className="cd-button is-small cd-sw-exit" onClick={requestExit}><Icon name="close" size={15} />{exitLabel}</button>)}
      </div>
      <div className={`cd-onb-slide cd-sw-slide is-${direction}`} key={`${done ? 'done' : at}-${phase || 'q'}`}>{stage}</div>
    </main>
  </div>
}
