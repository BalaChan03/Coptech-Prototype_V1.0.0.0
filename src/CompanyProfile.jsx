import { useEffect, useId, useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import Glyph from './dashboard/glyphs.jsx'
import { COMPANY_FIELDS, EMPTY_COMPANY, LIMITS, describeGstin, formatPhone, nationalPhone, normalizeCompany, normalizeGstin, validateCompany } from './company.js'
import './dashboard/company-profile.css'

// Matches the on-screen order, so the first invalid field focused is the topmost one.
const VISUAL_ORDER = ['name', 'gstin', 'email', 'phone', 'address']

const LABELS = { name: 'Company name', email: 'Email', phone: 'Phone number', address: 'Address', gstin: 'GST number (GSTIN)' }

function toDraft(company) {
  const source = company || EMPTY_COMPANY
  return { name: source.name, email: source.email, phone: formatPhone(source.phone), address: source.address, gstin: source.gstin }
}

function sameCompany(a, b) {
  const left = normalizeCompany(a)
  const right = normalizeCompany(b)
  return COMPANY_FIELDS.every((field) => left[field] === right[field])
}

function formatUpdated(iso) {
  const date = iso ? new Date(iso) : null
  if (!date || Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/**
 * Profile page: the signed-in account plus the editable workspace company record.
 * (First-time setup is the guided flow in CompanyOnboarding.jsx.)
 * onSave(values) returns '' on success or an error message.
 */
export default function CompanyProfile({ company, user, onSave }) {
  const formId = useId()
  const [draft, setDraft] = useState(() => toDraft(company))
  const [touched, setTouched] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [status, setStatus] = useState('')
  const refs = { name: useRef(null), email: useRef(null), phone: useRef(null), address: useRef(null), gstin: useRef(null) }
  const statusTimer = useRef(0)

  // Another tab or user may have saved; refresh the form when the stored record changes and nothing is being edited.
  const savedKey = company ? `${company.updatedAt}|${company.gstin}` : ''
  const dirty = !sameCompany(draft, company || EMPTY_COMPANY)
  useEffect(() => {
    if (!dirty) setDraft(toDraft(company))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey])

  useEffect(() => () => window.clearTimeout(statusTimer.current), [])

  // Warn before closing the tab with unsaved edits.
  useEffect(() => {
    if (!dirty) return undefined
    const onBeforeUnload = (event) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  const errors = useMemo(() => validateCompany(draft), [draft])
  const visibleError = (field) => (submitted || touched[field]) ? errors[field] : ''
  const gstInfo = describeGstin(draft.gstin)

  function update(field, value) {
    setDraft((current) => ({ ...current, [field]: value }))
    setFormError('')
    setStatus('')
  }

  function onPhoneChange(value) {
    // Keep what the user is typing readable; strip a pasted +91 / 0 prefix.
    const digits = value.replace(/\D/g, '')
    update('phone', formatPhone(digits.length > 10 ? nationalPhone(digits) : digits))
  }

  function blur(field) {
    setTouched((current) => ({ ...current, [field]: true }))
    if (field === 'name' || field === 'email') setDraft((current) => ({ ...current, [field]: current[field].trim() }))
  }

  function submit(event) {
    event.preventDefault()
    if (saving) return
    setSubmitted(true)
    const firstInvalid = VISUAL_ORDER.find((field) => errors[field])
    if (firstInvalid) {
      setFormError(`Complete ${Object.keys(errors).length === 1 ? 'the highlighted field' : `the ${Object.keys(errors).length} highlighted fields`} to continue.`)
      refs[firstInvalid].current?.focus()
      return
    }
    setSaving(true)
    const result = onSave(normalizeCompany(draft))
    setSaving(false)
    if (result) { setFormError(result); return }
    setTouched({})
    setSubmitted(false)
    setStatus('Company details saved.')
    window.clearTimeout(statusTimer.current)
    statusTimer.current = window.setTimeout(() => setStatus(''), 3200)
  }

  function discard() {
    setDraft(toDraft(company))
    setTouched({})
    setSubmitted(false)
    setFormError('')
  }

  const describedBy = (field, ...extra) => [visibleError(field) ? `${formId}-${field}-error` : '', ...extra.map((item) => `${formId}-${item}`)].filter(Boolean).join(' ') || undefined
  const fieldError = (field) => visibleError(field) ? <p className="cd-cp-error" id={`${formId}-${field}-error`}><Icon name="warning" size={14} />{visibleError(field)}</p> : null
  const required = <span className="cd-cp-required" aria-hidden="true">*</span>

  const form = <form className="cd-cp-form" onSubmit={submit} noValidate aria-labelledby={`${formId}-title`}>
    <div className="cd-cp-grid">
      <div className="cd-field">
        <label htmlFor={`${formId}-name`}>{LABELS.name}{required}</label>
        <div className="cd-cp-input"><Icon name="building" size={18} /><input ref={refs.name} id={`${formId}-name`} name="organization" autoComplete="organization" required maxLength={LIMITS.name.max} aria-required="true" aria-invalid={Boolean(visibleError('name'))} aria-describedby={describedBy('name')} value={draft.name} onChange={(event) => update('name', event.target.value)} onBlur={() => blur('name')} placeholder="Registered company name" /></div>
        {fieldError('name')}
      </div>

      <div className="cd-field">
        <label htmlFor={`${formId}-gstin`}>{LABELS.gstin}{required}</label>
        <div className="cd-cp-input"><Icon name="receipt" size={18} /><input ref={refs.gstin} id={`${formId}-gstin`} name="gstin" autoComplete="off" autoCapitalize="characters" spellCheck="false" required maxLength={15} aria-required="true" aria-invalid={Boolean(visibleError('gstin'))} aria-describedby={describedBy('gstin', 'gstin-hint')} className="cd-cp-mono" value={draft.gstin} onChange={(event) => update('gstin', normalizeGstin(event.target.value))} onBlur={() => blur('gstin')} placeholder="e.g. 33AAACH7409R1Z8" />
          {gstInfo && <span className="cd-cp-valid" title="GSTIN format and check character are valid"><Icon name="checkCircle" size={18} /><span className="sr-only">Valid GSTIN</span></span>}
        </div>
        {fieldError('gstin') || <small id={`${formId}-gstin-hint`}>{gstInfo ? <>State <b>{gstInfo.state} ({gstInfo.stateCode})</b> · PAN <b className="cd-cp-mono">{gstInfo.pan}</b></> : `${draft.gstin.length}/15 · format and check character verified as you type`}</small>}
      </div>

      <div className="cd-field">
        <label htmlFor={`${formId}-email`}>{LABELS.email}{required}</label>
        <div className="cd-cp-input"><Icon name="mail" size={18} /><input ref={refs.email} id={`${formId}-email`} name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck="false" required maxLength={LIMITS.email.max} aria-required="true" aria-invalid={Boolean(visibleError('email'))} aria-describedby={describedBy('email')} value={draft.email} onChange={(event) => update('email', event.target.value)} onBlur={() => blur('email')} placeholder="accounts@company.com" /></div>
        {fieldError('email')}
      </div>

      <div className="cd-field">
        <label htmlFor={`${formId}-phone`}>{LABELS.phone}{required}</label>
        <div className="cd-cp-input has-prefix"><span className="cd-cp-prefix" aria-hidden="true">+91</span><input ref={refs.phone} id={`${formId}-phone`} name="tel-national" type="tel" inputMode="tel" autoComplete="tel-national" required aria-required="true" aria-invalid={Boolean(visibleError('phone'))} aria-describedby={describedBy('phone', 'phone-hint')} value={draft.phone} onChange={(event) => onPhoneChange(event.target.value)} onBlur={() => blur('phone')} placeholder="98765 43210" /></div>
        {fieldError('phone') || <small id={`${formId}-phone-hint`}>India (+91). Mobile, or STD code + landline.</small>}
      </div>

      <div className="cd-field cd-field-wide">
        <label htmlFor={`${formId}-address`}>{LABELS.address}{required}</label>
        <div className="cd-cp-input"><Icon name="mapPin" size={18} /><input type="text" ref={refs.address} id={`${formId}-address`} name="street-address" autoComplete="street-address" required maxLength={LIMITS.address.max} aria-required="true" aria-invalid={Boolean(visibleError('address'))} aria-describedby={describedBy('address', 'address-count')} value={draft.address} onChange={(event) => update('address', event.target.value)} onBlur={() => blur('address')} placeholder="Building, street, area, city, state, PIN code" /></div>
        <div className="cd-cp-field-foot">{fieldError('address') || <small>As on the GST certificate, with city and PIN code.</small>}<small id={`${formId}-address-count`} className="cd-cp-count" aria-live="polite">{draft.address.length}/{LIMITS.address.max}</small></div>
      </div>
    </div>

    {formError && <p className="cd-form-error" role="alert"><Icon name="warning" size={16} />{formError}</p>}

    <div className="cd-cp-actions">
      {status ? <p className="cd-cp-saved" role="status"><Icon name="checkCircle" size={16} />{status}</p>
        : <p className="cd-cp-meta">{company?.updatedAt ? <>Last updated {formatUpdated(company.updatedAt)}{company.updatedBy ? <> by <b>{company.updatedBy}</b></> : null}</> : 'Not saved yet'}</p>}
      <div className="cd-cp-buttons">
        <button className="cd-button" type="button" disabled={!dirty || saving} onClick={discard}>Discard changes</button>
        <button className="cd-button is-primary" type="submit" disabled={saving || !dirty}><Icon name="check" size={17} />Save changes</button>
      </div>
    </div>
  </form>

  return <div className="cd-cp cd-cp-profile">
    <h1 className="sr-only">Profile</h1>
    <section className="cd-card cd-section cd-cp-account" aria-labelledby={`${formId}-account`}>
      <div className="cd-cp-identity">
        <span className="cd-avatar cd-cp-avatar" aria-hidden="true">{user.initials}</span>
        <div>
          <p className="cd-eyebrow">Signed in as</p>
          <h2 id={`${formId}-account`}>{user.name}</h2>
          <p className="cd-cp-email">{user.email}</p>
        </div>
      </div>
      <dl className="cd-rows cd-cp-account-rows">
        <div><dt>Role</dt><dd><span className={`cd-um-role-chip is-${user.role}`}>{user.role === 'admin' ? 'Administrator' : 'Approver'}</span></dd></div>
        <div><dt>Company</dt><dd>{company?.name || '—'}</dd></div>
        <div><dt>GST state</dt><dd>{describeGstin(company?.gstin)?.state || '—'}</dd></div>
      </dl>
      <p className="cd-um-footnote cd-cp-footnote"><Icon name="lock" size={14} />Prototype: company details are saved in this browser only, not as a production record.</p>
    </section>

    <section className="cd-card cd-section cd-cp-card" aria-labelledby={`${formId}-title`}>
      <div className="cd-section-head">
        <span className="cd-tile"><Glyph name="document" /></span>
        <div className="cd-section-titles">
          <p className="cd-eyebrow">Workspace</p>
          <h2 id={`${formId}-title`}>Company details</h2>
          <p className="cd-subtitle">Shared by every user in this workspace. All fields are required.</p>
        </div>
        {dirty && <div className="cd-section-actions"><span className="cd-cp-dirty">Unsaved changes</span></div>}
      </div>
      {form}
    </section>
  </div>
}
