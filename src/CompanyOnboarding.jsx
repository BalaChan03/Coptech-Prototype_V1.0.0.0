import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import Glyph, { BrandMark, GlyphDefs } from './dashboard/glyphs.jsx'
import { ThemeSwitch, useTheme } from './CopperDashboard.jsx'
import { EMPTY_COMPANY, LIMITS, describeGstin, formatPhone, nationalPhone, normalizeCompany, normalizeGstin, validateCompany } from './company.js'
import './dashboard/onboarding.css'

const DRAFT_KEY = 'coptech.prototype.company-draft.v1'

/** One question per screen, in this order. */
const QUESTIONS = [
  { field: 'name', label: 'Company name', icon: 'building', question: 'What is your company’s registered name?', help: 'Use the legal name exactly as it appears on your GST certificate.', placeholder: 'e.g. Coptech Industries Pvt Ltd', autoComplete: 'organization' },
  { field: 'email', label: 'Email', icon: 'mail', question: 'Which email should we use for the company?', help: 'Used for supplier statements, alerts and account notices.', placeholder: 'accounts@company.com', autoComplete: 'email', type: 'email', inputMode: 'email' },
  { field: 'phone', label: 'Phone number', icon: 'phone', question: 'What is the company’s phone number?', help: 'An Indian mobile number, or STD code followed by the landline.', placeholder: '98765 43210', autoComplete: 'tel-national', type: 'tel', inputMode: 'tel' },
  { field: 'address', label: 'Address', icon: 'mapPin', question: 'Where is the company registered?', help: 'Building, street, area, city, state and PIN code, as on the GST certificate.', placeholder: 'No. 12, SIDCO Industrial Estate, Ambattur, Chennai, Tamil Nadu 600098', autoComplete: 'street-address', multiline: true },
  { field: 'gstin', label: 'GST number', icon: 'receipt', question: 'What is your company’s GSTIN?', help: 'The 15-character GST identification number. We check the format and check character as you type.', placeholder: 'e.g. 33AAACH7409R1Z8', autoComplete: 'off' },
]
const REVIEW = QUESTIONS.length
const DONE = QUESTIONS.length + 1

function readDraft(company) {
  const fallback = { draft: { ...EMPTY_COMPANY, ...(company ? { ...company, phone: formatPhone(company.phone) } : {}) }, step: 0 }
  try {
    const saved = JSON.parse(window.localStorage.getItem(DRAFT_KEY) || 'null')
    if (saved?.draft && typeof saved.draft === 'object') {
      const draft = Object.fromEntries(Object.keys(EMPTY_COMPANY).map((key) => [key, typeof saved.draft[key] === 'string' ? saved.draft[key] : '']))
      const step = Number.isInteger(saved.step) ? Math.min(Math.max(saved.step, 0), REVIEW) : 0
      return { draft, step }
    }
  } catch {
    // No saved progress.
  }
  return fallback
}

function writeDraft(value) {
  try {
    if (value) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(value))
    else window.localStorage.removeItem(DRAFT_KEY)
  } catch {
    // Progress just won't survive a reload.
  }
}

const displayValue = (field, value) => {
  if (!value) return ''
  if (field === 'phone') return `+91 ${formatPhone(nationalPhone(value))}`
  return value
}

const initialsOf = (name) => name.replace(/\b(pvt|private|ltd|limited|llp|inc|co)\b\.?/gi, '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || 'CO'

export default function CompanyOnboarding({ user, company, onSave, onFinish, onSignOut }) {
  const [theme, setTheme] = useTheme()
  const initial = useMemo(() => readDraft(company), []) // eslint-disable-line react-hooks/exhaustive-deps
  const [draft, setDraft] = useState(initial.draft)
  const [step, setStep] = useState(initial.step)
  const [returnToReview, setReturnToReview] = useState(false)
  const [showError, setShowError] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [direction, setDirection] = useState('forward')
  const inputRef = useRef(null)
  const headingRef = useRef(null)
  const firstName = user.name.trim().split(/\s+/)[0]

  const errors = useMemo(() => validateCompany(draft), [draft])
  const current = QUESTIONS[step]
  const answered = QUESTIONS.filter((item) => !errors[item.field]).length
  const progress = step >= REVIEW ? 100 : Math.round((step / QUESTIONS.length) * 100)
  const gstInfo = describeGstin(draft.gstin)

  useEffect(() => { if (step < DONE) writeDraft({ draft, step }) }, [draft, step])

  // Move focus to the new question; touch devices get the heading to avoid popping the keyboard.
  useEffect(() => {
    const target = current && window.matchMedia?.('(pointer: fine)').matches ? inputRef.current : headingRef.current
    target?.focus({ preventScroll: true })
    if (current && target === inputRef.current) {
      // Caret to the end when revisiting an answer. Email inputs do not support selection APIs.
      const length = inputRef.current.value.length
      try { inputRef.current.setSelectionRange(length, length) } catch { /* unsupported input type */ }
    }
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  function go(next) {
    setDirection(next > step ? 'forward' : 'back')
    setShowError(false)
    setSaveError('')
    setStep(next)
  }

  function update(value) {
    let next = value
    if (current.field === 'phone') {
      const digits = value.replace(/\D/g, '')
      next = formatPhone(digits.length > 10 ? nationalPhone(digits) : digits)
    }
    if (current.field === 'gstin') next = normalizeGstin(value)
    setDraft((previous) => ({ ...previous, [current.field]: next }))
    setShowError(false)
  }

  function next(event) {
    event?.preventDefault()
    if (step < REVIEW) {
      if (errors[current.field]) {
        setShowError(true)
        inputRef.current?.focus()
        return
      }
      if (current.field === 'name' || current.field === 'email') setDraft((previous) => ({ ...previous, [current.field]: previous[current.field].trim() }))
      if (returnToReview) {
        setReturnToReview(false)
        go(REVIEW)
      } else go(step + 1)
      return
    }
    if (step === REVIEW) {
      const firstInvalid = QUESTIONS.findIndex((item) => errors[item.field])
      if (firstInvalid >= 0) { setReturnToReview(true); go(firstInvalid); return }
      const result = onSave(normalizeCompany(draft))
      if (result) { setSaveError(result); return }
      writeDraft(null)
      go(DONE)
    }
  }

  function back() {
    if (step === 0 || step === DONE) return
    if (returnToReview) { setReturnToReview(false); go(REVIEW); return }
    go(step - 1)
  }

  function edit(index) {
    setReturnToReview(true)
    go(index)
  }

  function onKeyDown(event) {
  }

  const errorId = 'onb-error'
  const helpId = 'onb-help'
  const fieldError = showError ? errors[current?.field] : ''

  let stage
  if (current) {
    stage = <form className="cd-onb-form" onSubmit={next} noValidate>
      <p className="cd-onb-count" aria-live="polite">Question {step + 1} of {QUESTIONS.length}</p>
      <span className="cd-onb-icon" aria-hidden="true"><Icon name={current.icon} size={26} /></span>
      <h1 ref={headingRef} tabIndex={-1} id="onb-question"><label htmlFor="onb-input">{current.question}</label></h1>
      <p className="cd-onb-help" id={helpId}>{current.help}</p>
      <div className={`cd-onb-input ${current.multiline ? 'is-multiline' : ''} ${current.field === 'phone' ? 'has-prefix' : ''} ${fieldError ? 'is-invalid' : ''}`}>
        {current.field === 'phone' && <span className="cd-onb-prefix" aria-hidden="true">+91</span>}
        {current.multiline
          ? <input type="text" ref={inputRef} id="onb-input" name={current.autoComplete} autoComplete={current.autoComplete} maxLength={LIMITS.address.max} required aria-required="true" aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? `${errorId} ${helpId}` : helpId} placeholder={current.placeholder} value={draft.address} onChange={(event) => update(event.target.value)} onKeyDown={onKeyDown} />
          : <input ref={inputRef} id="onb-input" name={current.autoComplete === 'off' ? current.field : current.autoComplete} type={current.type || 'text'} inputMode={current.inputMode} autoComplete={current.autoComplete} autoCapitalize={current.field === 'gstin' ? 'characters' : current.field === 'email' ? 'none' : 'words'} spellCheck="false" required aria-required="true" aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? `${errorId} ${helpId}` : helpId} maxLength={current.field === 'gstin' ? 15 : current.field === 'name' ? LIMITS.name.max : current.field === 'email' ? LIMITS.email.max : undefined} className={current.field === 'gstin' ? 'is-code' : ''} placeholder={current.placeholder} value={draft[current.field]} onChange={(event) => update(event.target.value)} />}
        {current.field === 'gstin' && gstInfo && <span className="cd-onb-ok" title="Valid GSTIN"><Icon name="checkCircle" size={22} /><span className="sr-only">Valid GSTIN</span></span>}
      </div>
      <div className="cd-onb-under">
        {fieldError
          ? <p className="cd-onb-error" id={errorId} role="alert"><Icon name="warning" size={15} />{fieldError}</p>
          : current.field === 'gstin' && gstInfo ? <p className="cd-onb-derived"><span>State <b>{gstInfo.state} ({gstInfo.stateCode})</b></span><span>PAN <b>{gstInfo.pan}</b></span></p>
          : current.field === 'gstin' ? <p className="cd-onb-hint">{draft.gstin.length}/15 characters</p>
          : current.multiline ? <p className="cd-onb-hint">{draft.address.length}/{LIMITS.address.max}</p>
          : <p className="cd-onb-hint">&nbsp;</p>}
      </div>
      <div className="cd-onb-actions">
        <button className="cd-button cd-onb-back" type="button" onClick={back} disabled={step === 0}><Icon name="arrow" size={17} />Back</button>
        <span className="cd-onb-enter" aria-hidden="true">Press <kbd>Enter ↵</kbd></span>
        <button className="cd-button is-primary is-large" type="submit">{returnToReview ? 'Save and review' : step === QUESTIONS.length - 1 ? 'Review details' : 'Continue'}<Icon name="arrow" size={18} /></button>
      </div>
    </form>
  } else if (step === REVIEW) {
    stage = <form className="cd-onb-form cd-onb-review" onSubmit={next} noValidate>
      <p className="cd-onb-count">Final check</p>
      <h1 ref={headingRef} tabIndex={-1}>Does everything look right?</h1>
      <p className="cd-onb-help">These details are shared by everyone in your workspace. You can change them later from Profile.</p>
      <dl className="cd-onb-summary">
        {QUESTIONS.map((item, index) => <div key={item.field} className={errors[item.field] ? 'is-missing' : ''}>
          <dt><Icon name={item.icon} size={17} />{item.label}</dt>
          <dd className={item.field === 'gstin' ? 'is-code' : ''}>{displayValue(item.field, draft[item.field]) || 'Missing'}</dd>
          <dd className="cd-onb-edit"><button type="button" className="cd-link-button" onClick={() => edit(index)} aria-label={`Edit ${item.label}`}><Icon name="pencil" size={15} />Edit</button></dd>
        </div>)}
      </dl>
      {saveError && <p className="cd-form-error" role="alert"><Icon name="warning" size={16} />{saveError}</p>}
      <div className="cd-onb-actions">
        <button className="cd-button cd-onb-back" type="button" onClick={back}><Icon name="arrow" size={17} />Back</button>
        <button className="cd-button is-primary is-large" type="submit"><Icon name="check" size={18} />Confirm and save</button>
      </div>
    </form>
  } else {
    const saved = normalizeCompany(draft)
    const info = describeGstin(saved.gstin)
    stage = <div className="cd-onb-done">
      <span className="cd-onb-burst" aria-hidden="true"><Icon name="check" size={34} /></span>
      <h1 ref={headingRef} tabIndex={-1}>You’re all set, {firstName}</h1>
      <p className="cd-onb-help">Your workspace is ready. Here is how your company appears across Coptech.</p>
      <article className="cd-onb-company" aria-label="Company details">
        <header>
          <span className="cd-onb-monogram" aria-hidden="true">{initialsOf(saved.name)}</span>
          <div><h2>{saved.name}</h2><p>{info ? `${info.state} · GST registered` : 'GST registered'}</p></div>
          <span className="cd-onb-verified"><Icon name="checkCircle" size={15} />Verified format</span>
        </header>
        <dl>
          <div><dt><Icon name="mail" size={15} />Email</dt><dd>{saved.email}</dd></div>
          <div><dt><Icon name="phone" size={15} />Phone</dt><dd>+91 {formatPhone(saved.phone)}</dd></div>
          <div className="is-wide"><dt><Icon name="mapPin" size={15} />Address</dt><dd>{saved.address}</dd></div>
          <div><dt><Icon name="receipt" size={15} />GSTIN</dt><dd className="is-code">{saved.gstin}</dd></div>
          <div><dt><Icon name="file" size={15} />PAN</dt><dd className="is-code">{info?.pan}</dd></div>
        </dl>
      </article>
      <div className="cd-onb-actions is-center">
        <button className="cd-button is-primary is-large" type="button" onClick={onFinish} autoFocus>Open dashboard<Icon name="arrow" size={18} /></button>
      </div>
    </div>
  }

  return <div className="cd-app cd-onb" data-theme={theme}>
    <GlyphDefs />
    <header className="cd-onb-top">
      <div className="cd-onb-brand"><BrandMark /><span className="cd-wordmark" aria-hidden="true"><span>COP</span><span>TECH</span></span><span className="sr-only">Coptech</span></div>
      <div className="cd-onb-top-actions">
        <ThemeSwitch theme={theme} onToggle={() => setTheme(theme === 'light' ? 'dark' : 'light')} />
        <span className="cd-onb-user"><span className="cd-avatar" aria-hidden="true">{user.initials}</span><span><strong>{user.name}</strong><small>{user.role === 'admin' ? 'Administrator' : 'Approver'}</small></span></span>
        <button className="cd-button is-small" type="button" aria-label="Sign out" onClick={onSignOut}><Icon name="logout" size={16} /><span className="cd-onb-hide-sm">Sign out</span></button>
      </div>
    </header>

    <div className="cd-onb-body">
      <aside className="cd-card cd-onb-rail" aria-label="Setup progress">
        <span className="cd-tile"><Glyph name="badge" /></span>
        <p className="cd-eyebrow">Workspace setup</p>
        <h2>Welcome, {firstName}.<span>Let’s set up your company.</span></h2>
        <p className="cd-onb-rail-lede">Five quick questions. Everything is required and takes about a minute.</p>
        <ol className="cd-onb-steps">
          {QUESTIONS.map((item, index) => {
            const done = !errors[item.field] && (index < step || step >= REVIEW)
            const active = index === step
            return <li key={item.field} className={`${done ? 'is-done' : ''} ${active ? 'is-active' : ''}`} aria-current={active ? 'step' : undefined}>
              <span className="cd-onb-dot" aria-hidden="true">{done ? <Icon name="check" size={14} /> : index + 1}</span>
              <span className="cd-onb-step-copy"><strong>{item.label}</strong><small>{done ? displayValue(item.field, draft[item.field]).replace(/\n/g, ', ') : active ? 'In progress' : 'Pending'}</small></span>
              <span className="sr-only">{done ? ', complete' : active ? ', current' : ', not started'}</span>
            </li>
          })}
          <li className={`${step === DONE ? 'is-done' : ''} ${step === REVIEW ? 'is-active' : ''}`} aria-current={step === REVIEW ? 'step' : undefined}>
            <span className="cd-onb-dot" aria-hidden="true">{step === DONE ? <Icon name="check" size={14} /> : <Icon name="checkCircle" size={14} />}</span>
            <span className="cd-onb-step-copy"><strong>Review &amp; confirm</strong><small>{step === DONE ? 'Saved' : step === REVIEW ? 'In progress' : 'Pending'}</small></span>
          </li>
        </ol>
        <p className="cd-onb-note"><Icon name="lock" size={14} />Prototype: saved in this browser only, not a production company record.</p>
      </aside>

      <main className="cd-card cd-onb-stage" aria-labelledby={current ? 'onb-question' : undefined}>
        <div className="cd-onb-progress" role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={step === DONE ? 100 : progress}><span style={{ width: `${step === DONE ? 100 : progress}%` }} /></div>
        <p className="cd-onb-mobile-count" aria-hidden="true">{step < REVIEW ? `${answered} of ${QUESTIONS.length} answered` : step === REVIEW ? 'Review' : 'Complete'}</p>
        <div className={`cd-onb-slide is-${direction}`} key={step}>{stage}</div>
      </main>
    </div>
  </div>
}

