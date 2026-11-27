import { useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { useToast } from './toast.jsx'
import { PLACEHOLDERS, DEFAULT_TEMPLATES, fillSample, loadSettings, storeSettings, validateEmailConfig } from './settings.js'
import './dashboard/settings.css'

const SECTIONS = {
  'settings-password': { eyebrow: 'Settings', title: 'Password expiry', icon: 'lock', sub: 'How long a login password stays valid before the user must change it.' },
  'settings-email': { eyebrow: 'Settings', title: 'Email configuration', icon: 'mail', sub: 'The one mailbox the system uses to send every email.' },
  'settings-templates': { eyebrow: 'Settings', title: 'Mail templates', icon: 'file', sub: 'The subject and message of each automatic email.' },
}

const SECURITY = [
  { value: 'starttls', label: 'STARTTLS', hint: 'Port 587' },
  { value: 'ssl', label: 'SSL / TLS', hint: 'Port 465' },
  { value: 'none', label: 'None', hint: 'Port 25' },
]
const PORT_FOR = { starttls: '587', ssl: '465', none: '25' }

function Switch({ checked, onChange, label }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`cd-st-switch ${checked ? 'is-on' : ''}`} onClick={() => onChange(!checked)}><i aria-hidden="true" /></button>
}

function Field({ id, label, hint, error, children }) {
  return <div className="cd-st-field">
    <label htmlFor={id}>{label}{hint && <small>{hint}</small>}</label>
    {children}
    {error && <p className="cd-st-error" role="alert"><Icon name="warning" size={14} />{error}</p>}
  </div>
}

function SaveBar({ dirty, onSave, onReset, saveLabel = 'Save changes' }) {
  return <div className="cd-st-savebar">
    <span className={dirty ? 'is-dirty' : ''}>{dirty ? 'You have unsaved changes' : 'All changes saved'}</span>
    <button type="button" className="cd-button" onClick={onReset} disabled={!dirty}>Discard</button>
    <button type="button" className="cd-button is-primary" onClick={onSave} disabled={!dirty}>{saveLabel}</button>
  </div>
}

// --- Password expiry ------------------------------------------------------------------

function PasswordSection({ settings, update }) {
  const toast = useToast()
  const saved = settings.password
  const [draft, setDraft] = useState(saved)
  const [error, setError] = useState('')
  const dirty = draft.expiryDays !== saved.expiryDays || draft.reminderDays !== saved.reminderDays
  const never = draft.expiryDays === 0

  const setDays = (value) => { setDraft((current) => ({ ...current, expiryDays: value })); setError('') }
  const number = (raw) => (raw === '' ? '' : Math.min(3650, Number(raw.replace(/\D/g, '')) || 0))

  function save() {
    const days = Number(draft.expiryDays)
    const reminder = Number(draft.reminderDays)
    if (!Number.isInteger(days) || days < 0 || days > 3650) { setError('Enter 0 for never, or 1 to 3650 days.'); return }
    if (days > 0 && (reminder < 0 || reminder >= days)) { setError('The reminder must be fewer days than the expiry period.'); return }
    update({ password: { expiryDays: days, reminderDays: reminder || 0 } })
    toast.show({ tone: 'success', title: 'Password policy saved', message: days ? `Passwords now expire every ${days} days.` : 'Passwords no longer expire.' })
  }

  return <div className="cd-st-stack">
    <section className="cd-card cd-section cd-st-card">
      <h2>Expiry period</h2>
      <p className="cd-st-lead">Users are asked to set a new password once this many days have passed since they last changed it.</p>
      <div className="cd-st-presets" role="group" aria-label="Common periods">
        {[{ v: 30, l: '30 days' }, { v: 60, l: '60 days' }, { v: 90, l: '90 days' }, { v: 180, l: '180 days' }, { v: 0, l: 'Never' }].map((preset) => <button key={preset.v} type="button" className={draft.expiryDays === preset.v ? 'is-selected' : ''} aria-pressed={draft.expiryDays === preset.v} onClick={() => setDays(preset.v)}>{preset.l}</button>)}
      </div>
      <div className="cd-st-row">
        <Field id="st-expiry" label="Expire after" hint="0 = never" error={error}>
          <div className="cd-st-money" data-invalid={Boolean(error)}>
            <input id="st-expiry" type="text" inputMode="numeric" autoComplete="off" value={draft.expiryDays} onChange={(event) => setDays(number(event.target.value))} />
            <em>days</em>
          </div>
        </Field>
        <Field id="st-reminder" label="Remind users" hint="days before expiry">
          <div className="cd-st-money">
            <input id="st-reminder" type="text" inputMode="numeric" autoComplete="off" disabled={never} value={never ? '' : draft.reminderDays} placeholder={never ? '—' : '7'} onChange={(event) => setDraft((current) => ({ ...current, reminderDays: number(event.target.value) }))} />
            <em>days</em>
          </div>
        </Field>
      </div>
      <p className="cd-st-summary"><Icon name="clock" size={16} />{never ? 'Passwords never expire.' : <>Passwords expire every <b>{draft.expiryDays || 0} days</b>{draft.reminderDays ? <>, with a reminder email <b>{draft.reminderDays} days</b> before.</> : '.'}</>}</p>
    </section>
    <SaveBar dirty={dirty} onSave={save} onReset={() => { setDraft(saved); setError('') }} />
  </div>
}

// --- Email configuration ----------------------------------------------------------------

function EmailSection({ settings, update }) {
  const toast = useToast()
  const saved = settings.email
  const [draft, setDraft] = useState(saved)
  const [errors, setErrors] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [testing, setTesting] = useState(false)
  const dirty = JSON.stringify({ ...draft, verifiedAt: '' }) !== JSON.stringify({ ...saved, verifiedAt: '' })
  const set = (key, value) => { setDraft((current) => ({ ...current, [key]: value, verifiedAt: '' })); setErrors((current) => ({ ...current, [key]: '' })) }
  const configured = Object.keys(validateEmailConfig(saved)).length === 0

  function validate() {
    const found = validateEmailConfig(draft)
    setErrors(found)
    return Object.keys(found).length === 0
  }

  function save() {
    if (!validate()) return
    update({ email: { ...draft, host: draft.host.trim(), username: draft.username.trim(), senderEmail: draft.senderEmail.trim(), replyTo: draft.replyTo.trim() } })
    toast.show({ tone: 'success', title: 'Email configuration saved', message: `All system emails will be sent from ${draft.senderEmail.trim()}.` })
  }

  function sendTest() {
    if (!validate()) return
    setTesting(true)
    // Prototype: there is no mail server behind this, so the connection test is simulated.
    window.setTimeout(() => {
      setTesting(false)
      const verifiedAt = new Date().toISOString()
      setDraft((current) => ({ ...current, verifiedAt }))
      toast.show({ tone: 'success', title: 'Test email sent', message: `A test message was sent from ${draft.senderEmail.trim()}.` })
    }, 900)
  }

  return <div className="cd-st-stack">
    <p className={`cd-st-notice ${configured ? 'is-good' : ''}`} role="status">
      <Icon name={configured ? 'checkCircle' : 'warning'} size={18} />
      <span>{configured ? <>All emails are sent only from <b>{saved.senderEmail}</b>. No other address is used.</> : 'No sender is configured yet. Until you save one, the system cannot send any email.'}</span>
    </p>

    <div className="cd-st-cols">
    <section className="cd-card cd-section cd-st-card">
      <h2>Mail server (SMTP)</h2>
      <div className="cd-st-security" role="radiogroup" aria-label="Connection security">
        {SECURITY.map((option) => <label key={option.value} className={draft.security === option.value ? 'is-selected' : ''}>
          <input type="radio" name="st-security" checked={draft.security === option.value} onChange={() => { set('security', option.value); set('port', PORT_FOR[option.value]) }} />
          <strong>{option.label}</strong><small>{option.hint}</small>
        </label>)}
      </div>
      <div className="cd-st-row is-server">
        <Field id="st-host" label="SMTP server" error={errors.host}><input id="st-host" className="cd-st-input" type="text" autoComplete="off" spellCheck="false" placeholder="smtp.office365.com" value={draft.host} onChange={(event) => set('host', event.target.value)} aria-invalid={Boolean(errors.host)} /></Field>
        <Field id="st-port" label="Port" error={errors.port}><input id="st-port" className="cd-st-input" type="text" inputMode="numeric" autoComplete="off" value={draft.port} onChange={(event) => set('port', event.target.value.replace(/\D/g, '').slice(0, 5))} aria-invalid={Boolean(errors.port)} /></Field>
      </div>
      <div className="cd-st-row">
        <Field id="st-user" label="Username" error={errors.username}><input id="st-user" className="cd-st-input" type="text" autoComplete="off" spellCheck="false" placeholder="noreply@company.com" value={draft.username} onChange={(event) => set('username', event.target.value)} aria-invalid={Boolean(errors.username)} /></Field>
        <Field id="st-pass" label="Password" hint="app password" error={errors.password}>
          <div className="cd-st-money" data-invalid={Boolean(errors.password)}>
            <input id="st-pass" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={draft.password} onChange={(event) => set('password', event.target.value)} aria-invalid={Boolean(errors.password)} />
            <button type="button" className="cd-st-eye" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}><Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} /></button>
          </div>
        </Field>
      </div>
    </section>

    <section className="cd-card cd-section cd-st-card">
      <h2>Sender</h2>
      <p className="cd-st-lead">Every email — password resets, booking confirmations, alerts — is sent from this address only.</p>
      <div className="cd-st-row">
        <Field id="st-from-name" label="Sender name"><input id="st-from-name" className="cd-st-input" type="text" autoComplete="off" maxLength={60} value={draft.senderName} onChange={(event) => set('senderName', event.target.value)} /></Field>
        <Field id="st-from" label="Sender email" error={errors.senderEmail}><input id="st-from" className="cd-st-input" type="email" autoComplete="off" spellCheck="false" placeholder="noreply@company.com" value={draft.senderEmail} onChange={(event) => set('senderEmail', event.target.value)} aria-invalid={Boolean(errors.senderEmail)} /></Field>
      </div>
      <Field id="st-reply" label="Reply-to" hint="optional" error={errors.replyTo}><input id="st-reply" className="cd-st-input" type="email" autoComplete="off" spellCheck="false" placeholder="support@company.com" value={draft.replyTo} onChange={(event) => set('replyTo', event.target.value)} aria-invalid={Boolean(errors.replyTo)} /></Field>
      <div className="cd-st-test">
        <button type="button" className="cd-button" onClick={sendTest} disabled={testing}><Icon name="mail" size={16} />{testing ? 'Sending…' : 'Send test email'}</button>
        {draft.verifiedAt && <span className="cd-st-ok"><Icon name="checkCircle" size={16} />Test sent {new Date(draft.verifiedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>}
      </div>
    </section>
    </div>
    <SaveBar dirty={dirty} onSave={save} onReset={() => { setDraft(saved); setErrors({}) }} />
  </div>
}

// --- Mail templates ---------------------------------------------------------------------

function TemplatesSection({ settings, update }) {
  const toast = useToast()
  const [activeId, setActiveId] = useState(settings.templates[0].id)
  const saved = settings.templates.find((template) => template.id === activeId)
  const [draft, setDraft] = useState(saved)
  const [error, setError] = useState('')
  const bodyRef = useRef(null)
  const original = DEFAULT_TEMPLATES.find((template) => template.id === activeId)
  const dirty = draft.subject !== saved.subject || draft.body !== saved.body || draft.enabled !== saved.enabled
  const isDefault = draft.subject === original.subject && draft.body === original.body

  function pick(id) {
    if (id === activeId) return
    if (dirty && !window.confirm('Discard your unsaved changes to this template?')) return
    setActiveId(id)
    setDraft(settings.templates.find((template) => template.id === id))
    setError('')
  }

  function insert(key) {
    const field = bodyRef.current
    const token = `{{${key}}}`
    const start = field?.selectionStart ?? draft.body.length
    const end = field?.selectionEnd ?? draft.body.length
    const body = draft.body.slice(0, start) + token + draft.body.slice(end)
    setDraft((current) => ({ ...current, body }))
    window.requestAnimationFrame(() => { field?.focus(); field?.setSelectionRange(start + token.length, start + token.length) })
  }

  function save() {
    if (!draft.subject.trim()) { setError('Enter a subject line.'); return }
    if (!draft.body.trim()) { setError('Enter the message body.'); return }
    update({ templates: settings.templates.map((template) => (template.id === activeId ? { ...template, subject: draft.subject.trim(), body: draft.body.trim(), enabled: draft.enabled } : template)) })
    setDraft((current) => ({ ...current, subject: current.subject.trim(), body: current.body.trim() }))
    toast.show({ tone: 'success', title: 'Template saved', message: `${draft.name} was updated.` })
  }

  return <div className="cd-st-templates">
    <nav className="cd-card cd-section cd-st-tlist" aria-label="Mail templates">
      {settings.templates.map((template) => <button key={template.id} type="button" className={template.id === activeId ? 'is-selected' : ''} aria-current={template.id === activeId ? 'true' : undefined} onClick={() => pick(template.id)}>
        <span><strong>{template.name}</strong><small>{template.description}</small></span>
        <i className={template.enabled ? 'is-on' : ''} title={template.enabled ? 'On' : 'Off'} aria-label={template.enabled ? 'On' : 'Off'} />
      </button>)}
    </nav>

    <div className="cd-st-stack cd-st-tright">
      <div className="cd-st-cols">
      <section className="cd-card cd-section cd-st-card cd-st-editor">
        <div className="cd-st-thead">
          <div><h2>{draft.name}</h2><p className="cd-st-lead">{draft.description}</p></div>
          <label className="cd-st-toggle"><span>{draft.enabled ? 'Enabled' : 'Disabled'}</span><Switch checked={draft.enabled} onChange={(enabled) => setDraft((current) => ({ ...current, enabled }))} label={`${draft.name} enabled`} /></label>
        </div>
        <Field id="st-subject" label="Subject" error={error && !draft.subject.trim() ? error : ''}><input id="st-subject" className="cd-st-input" type="text" autoComplete="off" maxLength={150} value={draft.subject} onChange={(event) => { setDraft((current) => ({ ...current, subject: event.target.value })); setError('') }} /></Field>
        <Field id="st-body" label="Message" error={error && draft.subject.trim() ? error : ''}>
          <textarea id="st-body" ref={bodyRef} className="cd-st-input cd-st-textarea" rows={8} value={draft.body} onChange={(event) => { setDraft((current) => ({ ...current, body: event.target.value })); setError('') }} />
        </Field>
        <div className="cd-st-chips" role="group" aria-label="Insert a placeholder">
          <span>Insert</span>
          {PLACEHOLDERS.map((item) => <button key={item.key} type="button" onClick={() => insert(item.key)} title={`{{${item.key}}}`}>{item.label}</button>)}
        </div>
      </section>

      <section className="cd-card cd-section cd-st-card cd-st-preview" aria-label="Preview">
        <p className="cd-eyebrow">Preview</p>
        <div className="cd-st-mail">
          <p className="cd-st-mail-meta">From <b>{settings.email.senderName || 'Coptech'}</b> &lt;{settings.email.senderEmail || 'not configured'}&gt;</p>
          <p className="cd-st-mail-subject">{fillSample(draft.subject) || '—'}</p>
          <pre>{fillSample(draft.body) || '—'}</pre>
        </div>
      </section>
      </div>

      <div className="cd-st-savebar">
        <button type="button" className="cd-button" onClick={() => { setDraft((current) => ({ ...current, subject: original.subject, body: original.body })); setError('') }} disabled={isDefault}>Reset to default</button>
        <span className={dirty ? 'is-dirty' : ''}>{dirty ? 'You have unsaved changes' : 'All changes saved'}</span>
        <button type="button" className="cd-button" onClick={() => { setDraft(saved); setError('') }} disabled={!dirty}>Discard</button>
        <button type="button" className="cd-button is-primary" onClick={save} disabled={!dirty}>Save template</button>
      </div>
    </div>
  </div>
}

/** Settings pages: password expiry, email configuration and mail templates. */
export default function SettingsPage({ section }) {
  const [settings, setSettings] = useState(loadSettings)
  const meta = SECTIONS[section]
  function update(patch) {
    setSettings((current) => {
      const next = { ...current, ...patch }
      storeSettings(next)
      return next
    })
  }
  return <div className="cd-st">
    <header className="cd-st-head">
      <span className="cd-tile"><Icon name={meta.icon} size={22} /></span>
      <div>
        <p className="cd-eyebrow">{meta.eyebrow}</p>
        <h1>{meta.title}</h1>
        <p className="cd-subtitle">{meta.sub}</p>
      </div>
    </header>
    {section === 'settings-password' && <PasswordSection settings={settings} update={update} />}
    {section === 'settings-email' && <EmailSection settings={settings} update={update} />}
    {section === 'settings-templates' && <TemplatesSection settings={settings} update={update} />}
  </div>
}
