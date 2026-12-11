import { useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import CopperDashboard from './CopperDashboard.jsx'
import UserManagement from './UserManagement.jsx'
import CompanyProfile from './CompanyProfile.jsx'
import CompanyOnboarding from './CompanyOnboarding.jsx'
import SupplierMaster from './SupplierMaster.jsx'
import DivisionMaster from './DivisionMaster.jsx'
import SettingsPage from './SettingsPage.jsx'
import BookingStrategy from './BookingStrategy.jsx'
import RequirementGathering from './RequirementGathering.jsx'
import BookingPage from './BookingPage.jsx'
import MarketPrices from './MarketPrices.jsx'
import PaymentTracking from './PaymentTracking.jsx'
import LedgerPage from './LedgerPage.jsx'
import ReportsPage from './ReportsPage.jsx'
import { ToastProvider } from './toast.jsx'
import { SUPPLIER_STORAGE_KEY, loadSuppliers, storeSuppliers, validateSupplier } from './supplier.js'
import { COMPANY_STORAGE_KEY, isCompanyComplete, loadCompany, storeCompany, validateCompany } from './company.js'
import { ASSIGNABLE_ROLE_IDS, SYSTEM_ROLES, normalizePrivileges } from './access.js'

const DEMO_PASSWORD = 'welcome@123'
const USER_STORAGE_KEY = 'coptech.prototype.users.v1'
const ROLE_STORAGE_KEY = 'coptech.prototype.roles.v1'
const INITIAL_USERS = [
  { id: 'coptech-approver', email: 'approver@coptech', role: 'approver', name: 'MD', initials: 'MD', password: DEMO_PASSWORD, active: true },
  { id: 'coptech-admin', email: 'admin@coptech', role: 'admin', name: 'Kumar Joseph', initials: 'KJ', password: DEMO_PASSWORD, active: true },
]

function loadUsers() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(USER_STORAGE_KEY) || 'null')
    if (!Array.isArray(saved)) return INITIAL_USERS
    const valid = saved.filter((user) => user && typeof user.id === 'string' && typeof user.email === 'string' && ['approver', 'admin'].includes(user.role) && typeof user.name === 'string' && typeof user.password === 'string')
      .map((user) => ({ ...user, email: user.email.trim().toLowerCase(), active: user.active !== false }))
    if (valid.length && valid.some((user) => user.role === 'admin' && user.active)) return valid
  } catch {
    // Fall back to the documented demo users when local prototype data is unavailable.
  }
  return INITIAL_USERS
}

/** Stored roles, always including the two system roles that sign-in depends on. */
function loadRoles() {
  let saved = []
  try {
    const parsed = JSON.parse(window.localStorage.getItem(ROLE_STORAGE_KEY) || 'null')
    if (Array.isArray(parsed)) saved = parsed.filter((role) => role && typeof role.id === 'string' && typeof role.name === 'string' && role.name.trim())
  } catch {
    // Fall back to the default roles when stored data is unavailable.
  }
  const byId = new Map(saved.map((role) => [role.id, role]))
  const system = SYSTEM_ROLES.map((role) => {
    const stored = byId.get(role.id)
    if (!stored) return role
    // Approver and Administrator now start with every privilege. An older stored view-only set is upgraded once.
    const storedPrivileges = normalizePrivileges(stored.privileges)
    const stillViewOnly = Object.values(storedPrivileges).every((row) => !row.create && !row.edit && !row.delete)
    return { ...role, name: stored.name, description: stored.description ?? role.description, active: stored.active !== false, privileges: stillViewOnly ? role.privileges : storedPrivileges }
  })
  const custom = saved.filter((role) => !SYSTEM_ROLES.some((item) => item.id === role.id))
    .map((role) => ({ id: role.id, name: role.name.trim(), description: typeof role.description === 'string' ? role.description : '', system: false, active: role.active !== false, privileges: normalizePrivileges(role.privileges), createdAt: role.createdAt }))
  return [...system, ...custom]
}

function initialsFor(name, role) {
  if (name === 'MD') return 'MD'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length > 1) return `${parts[0][0]}${parts.at(-1)[0]}`.toUpperCase()
  return role === 'admin' ? 'AD' : (parts[0] || 'US').slice(0, 2).toUpperCase()
}

function Brand({ light = false }) {
  return <div className={`brand ${light ? 'brand-light' : ''}`}>
    <img className="brand-mark brand-logo-img" src="/coptech_logo.png" alt="" width="42" height="42" decoding="async" />
    <span className="brand-word">coptech</span>
  </div>
}

function BookingFlow() {
  const features = [
    { icon: 'trend', title: 'Track', detail: 'Market trends' },
    { icon: 'file', title: 'Manage', detail: 'Procurement' },
    { icon: 'coins', title: 'Optimize', detail: 'Pricing' },
    { icon: 'truck', title: 'Monitor', detail: 'Lifting & dispatch' },
  ]
  return <div className="login-feature-strip" aria-label="Copper operations capabilities">
    {features.map((feature) => <div className="login-feature" key={feature.title}>
      <Icon name={feature.icon} size={22} />
      <span><strong>{feature.title}</strong><small>{feature.detail}</small></span>
    </div>)}
  </div>
}

function LoginScreen({ users, onLogin, onPasswordReset }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [error, setError] = useState('')
  const [errorField, setErrorField] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [showReset, setShowReset] = useState(false)
  const [resetStep, setResetStep] = useState('email')
  const [resetEmail, setResetEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const loginEmailRef = useRef(null)
  const loginPasswordRef = useRef(null)
  const resetEmailRef = useRef(null)
  const resetNewPasswordRef = useRef(null)
  const resetConfirmPasswordRef = useRef(null)
  const demoApprover = users.find((account) => account.id === 'coptech-approver')
  const demoAdmin = users.find((account) => account.id === 'coptech-admin')

  useEffect(() => {
    if (!showReset) return
    const field = resetStep === 'email' ? resetEmailRef.current : resetNewPasswordRef.current
    if (window.matchMedia('(pointer: fine)').matches) field?.focus()
  }, [showReset, resetStep])

  function reportFieldError(field, message, ref) {
    setErrorField(field)
    setError(message)
    setNotice('')
    ref?.current?.focus()
  }

  function fillDemo(address) {
    const account = users.find((user) => user.email === address)
    setEmail(address)
    setPassword(account?.active ? account.password : '')
    setError(account?.active ? '' : 'This sample account is inactive. Ask an administrator to reactivate it.')
    setErrorField(account?.active ? '' : 'email')
    setNotice('')
  }

  function submit(event) {
    event.preventDefault()
    if (busy) return
    const normalizedEmail = email.trim().toLowerCase()
    const account = users.find((user) => user.email === normalizedEmail)
    if (!account) {
      reportFieldError('email', 'No user account matches that email address.', loginEmailRef)
      return
    }
    if (!account.active) {
      reportFieldError('email', 'This account is inactive. Ask an administrator to reactivate it.', loginEmailRef)
      return
    }
    if (password !== account.password) {
      reportFieldError('password', 'That password does not match this account. Use Forgot password to set a new one.', loginPasswordRef)
      return
    }
    setError('')
    setErrorField('')
    setBusy(true)
    window.setTimeout(() => onLogin({ id: account.id, role: account.role, name: account.name, initials: account.initials || initialsFor(account.name, account.role), email: account.email }), 180)
  }

  function sendResetPassword(event) {
    event.preventDefault()
    setError('')
    setErrorField('')
    setNotice('')
    const normalizedEmail = resetEmail.trim().toLowerCase()
    if (!normalizedEmail) {
      reportFieldError('reset-email', 'Enter the email address for your account.', resetEmailRef)
      return
    }
    const account = users.find((user) => user.email === normalizedEmail)
    if (!account) {
      reportFieldError('reset-email', 'No user account matches that email address.', resetEmailRef)
      return
    }
    if (!account.active) {
      reportFieldError('reset-email', 'This account is inactive. Ask an administrator to reactivate it.', resetEmailRef)
      return
    }
    setResetEmail(normalizedEmail)
    setResetStep('password')
  }

  function submitReset(event) {
    event.preventDefault()
    setError('')
    setErrorField('')
    setNotice('')
    const normalizedEmail = resetEmail.trim().toLowerCase()
    if (!normalizedEmail) return setError('Enter the email address for your account.')
    if (newPassword.length < 8) {
      reportFieldError('new-password', 'Use at least 8 characters for the new password.', resetNewPasswordRef)
      return
    }
    if (newPassword !== confirmPassword) {
      reportFieldError('confirm-password', 'The new password and confirmation do not match.', resetConfirmPasswordRef)
      return
    }
    const result = onPasswordReset(normalizedEmail, newPassword)
    if (result) return setError(result)
    setEmail(normalizedEmail)
    setPassword('')
    setShowReset(false)
    setResetStep('email')
    setResetEmail('')
    setNewPassword('')
    setConfirmPassword('')
    setShowNewPassword(false)
    setShowConfirmPassword(false)
    setErrorField('')
    setNotice('Password updated in this browser. Sign in with your new password.')
  }

  function openReset() {
    setShowReset(true)
    setResetStep('email')
    setResetEmail(email)
    setShowNewPassword(false)
    setShowConfirmPassword(false)
    setPassword('')
    setError('')
    setErrorField('')
    setNotice('')
  }

  function closeReset() {
    setShowReset(false)
    setResetStep('email')
    setResetEmail('')
    setError('')
    setErrorField('')
    setNotice('')
    setNewPassword('')
    setConfirmPassword('')
    setShowNewPassword(false)
    setShowConfirmPassword(false)
  }

  return <main className="login-screen">
    <div className="login-top-tagline" aria-hidden="true"><span>METALS INTELLIGENCE</span><strong>for a smarter tomorrow</strong></div>
    <section className="login-story" aria-labelledby="login-story-heading">
      <div className="login-story-inner">
        <div className="story-topline"><Brand light /><span> COPPER OPERATIONS</span></div>
        <div className="story-copy">
          <h1 id="login-story-heading">Metals intelligence<br /><span>for a smarter tomorrow.</span></h1>
          <p>Insight today. Stronger decisions tomorrow.</p>
        </div>
        <BookingFlow />
        <div className="story-foot"><span>Coptech · Copper intelligence</span><span>Secure workspace access <Icon name="lock" size={14} /></span></div>
      </div>
    </section>
    <section className={`login-panel ${showReset ? 'is-reset-panel' : ''}`} aria-labelledby={showReset ? 'reset-title' : 'login-title'}>
      <div className="login-panel-inner">
        <div className="login-card-brand"><Brand /><span className="login-brand-caption">COPPER INTELLIGENCE</span><p>Insight today. Stronger decisions tomorrow.</p></div>
        {!showReset ? <>
          <div className="login-heading"><h2 id="login-title">Sign in to Coptech</h2><p>Use your workspace account to continue to copper operations.</p></div>
          <form className="login-form" onSubmit={submit} noValidate>
            <div className="field-group">
              <label htmlFor="email">Username</label>
              <div className={`input-wrap ${errorField === 'email' && error ? 'has-error' : ''}`}><span className="input-icon"><Icon name="users" size={18} /></span><input ref={loginEmailRef} id="email" name="username" type="email" autoComplete="username" autoCapitalize="none" spellCheck="false" required aria-invalid={errorField === 'email' && Boolean(error)} aria-describedby={errorField === 'email' && error ? 'email-helper login-error' : 'email-helper'} placeholder="name@coptech…" value={email} onChange={(event) => { setEmail(event.target.value); setError(''); setErrorField(''); setNotice('') }} /></div>
              <span id="email-helper" className="field-helper">Use the email address assigned to your account.</span>
            </div>
            <div className="field-group">
              <label htmlFor="password">Password</label>
              <div className={`input-wrap ${errorField === 'password' && error ? 'has-error' : ''}`}><span className="input-icon"><Icon name="lock" size={18} /></span><input ref={loginPasswordRef} id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required aria-invalid={errorField === 'password' && Boolean(error)} aria-describedby={errorField === 'password' && error ? 'password-helper login-error' : 'password-helper'} placeholder="Enter your password…" value={password} onChange={(event) => { setPassword(event.target.value); setError(''); setErrorField(''); setNotice('') }} /><button className="password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)}><Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} /><span>{showPassword ? 'Hide' : 'Show'}</span></button></div>
              <span id="password-helper" className="field-helper">Initial demo password: welcome@123. Use your new value if changed.</span>
            </div>
            <div className="login-form-meta"><label className="remember-me"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} /><span className="remember-box"><Icon name="check" size={13} /></span><span>Remember me</span></label><button className="auth-reset-link" type="button" onClick={openReset}>Forgot password?</button></div>
            {error && <div id="login-error" className="login-error" role="alert"><span className="error-mark">!</span><span>{error}</span></div>}
            {notice && <div className="auth-success" role="status"><Icon name="checkCircle" size={16} /><span>{notice}</span></div>}
            <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? <><span className="button-spinner" /> Signing you in…</> : <>Sign in <Icon name="arrow" size={18} /></>}</button>
          </form>
          <div className="login-divider"><span>OR QUICK-FILL A DEMO ROLE</span></div>
          <div className="demo-heading-row"><div><h2>Explore the dashboard</h2><p>Quick-fill a sample account.</p></div><span className="demo-shared-password">Initial password <code>welcome@123</code></span></div>
          <div className="demo-accounts">
            <button className="demo-account" type="button" disabled={!demoApprover?.active} onClick={() => fillDemo(demoApprover?.email || 'approver@coptech')}><span className="demo-avatar approver-avatar">{demoApprover?.initials || 'MD'}</span><span className="demo-account-copy"><strong>{demoApprover?.role === 'admin' ? 'Administrator' : 'Approver'} · {demoApprover?.name || 'MD'}</strong><small>{demoApprover?.email || 'approver@coptech'}</small></span><span className="demo-fill">Fill in <Icon name="arrow" size={15} /></span></button>
            <button className="demo-account" type="button" disabled={!demoAdmin?.active} onClick={() => fillDemo(demoAdmin?.email || 'admin@coptech')}><span className="demo-avatar admin-avatar">{demoAdmin?.initials || 'KJ'}</span><span className="demo-account-copy"><strong>{demoAdmin?.role === 'approver' ? 'Approver' : 'Administrator'} · {demoAdmin?.name || 'Kumar Joseph'}</strong><small>{demoAdmin?.email || 'admin@coptech'}</small></span><span className="demo-fill">Fill in <Icon name="arrow" size={15} /></span></button>
          </div>
          <div className="prototype-note"><Icon name="lock" size={16} /><p>Demo passwords and account changes stay in this browser; this is not production authentication.</p></div>
          <p className="no-signup-note">Sign-in only · No sign-up available</p>
        </> : <>
          <div className="login-heading"><h2 id="reset-title">{resetStep === 'email' ? 'Reset your password' : 'Choose a new password'}</h2><p>{resetStep === 'email' ? 'Enter your Coptech account email to continue.' : 'Create a new password for your active account.'}</p></div>
          <ol className="reset-stepper" aria-label="Password reset progress">
            <li className={resetStep === 'email' ? 'is-current' : 'is-complete'} aria-current={resetStep === 'email' ? 'step' : undefined}><span><b>1</b> Account email</span><i aria-hidden="true" /></li>
            <li className={resetStep === 'password' ? 'is-current' : ''} aria-current={resetStep === 'password' ? 'step' : undefined}><span><b>2</b> New password</span></li>
          </ol>
          {resetStep === 'email' ? <form className="login-form reset-form" onSubmit={sendResetPassword} noValidate>
            <div className="field-group"><label htmlFor="reset-email">Account email</label><div className={`input-wrap ${errorField === 'reset-email' && error ? 'has-error' : ''}`}><span className="input-icon"><Icon name="users" size={18} /></span><input ref={resetEmailRef} id="reset-email" name="username" type="email" autoComplete="username" autoCapitalize="none" spellCheck="false" required aria-invalid={errorField === 'reset-email' && Boolean(error)} aria-describedby={errorField === 'reset-email' && error ? 'reset-email-helper reset-error' : 'reset-email-helper'} value={resetEmail} onChange={(event) => { setResetEmail(event.target.value); setError(''); setErrorField('') }} placeholder="name@coptech…" /></div><span id="reset-email-helper" className="field-helper">Use the email address assigned to your account.</span></div>
            {error && <div id="reset-error" className="login-error" role="alert"><span className="error-mark">!</span><span>{error}</span></div>}
            <button className="primary-button login-submit" type="submit">Send reset password <Icon name="arrow" size={18} /></button>
            <button className="auth-back-link" type="button" onClick={closeReset}><Icon name="arrow" size={15} /> Back to sign in</button>
          </form> : <form className="login-form reset-form" onSubmit={submitReset} noValidate>
            <div className="reset-account-row"><span>Resetting password for</span><strong>{resetEmail}</strong><button type="button" onClick={() => { setError(''); setErrorField(''); setResetStep('email') }}>Change</button></div>
            <div className="field-group"><label htmlFor="new-password">New password</label><div className={`input-wrap ${errorField === 'new-password' && error ? 'has-error' : ''}`}><span className="input-icon"><Icon name="lock" size={18} /></span><input ref={resetNewPasswordRef} id="new-password" name="new-password" type={showNewPassword ? 'text' : 'password'} autoComplete="new-password" required aria-invalid={errorField === 'new-password' && Boolean(error)} aria-describedby={errorField === 'new-password' && error ? 'new-password-helper reset-error' : 'new-password-helper'} value={newPassword} onChange={(event) => { setNewPassword(event.target.value); setError(''); setErrorField('') }} placeholder="At least 8 characters…" /><button className="password-toggle icon-only" type="button" aria-controls="new-password" aria-pressed={showNewPassword} aria-label={showNewPassword ? 'Hide new password' : 'Show new password'} onClick={() => setShowNewPassword((value) => !value)}><Icon name={showNewPassword ? 'eyeOff' : 'eye'} size={18} /></button></div><span id="new-password-helper" className="field-helper">Use at least 8 characters.</span></div>
            <div className="field-group"><label htmlFor="confirm-password">Confirm new password</label><div className={`input-wrap ${errorField === 'confirm-password' && error ? 'has-error' : ''}`}><span className="input-icon"><Icon name="lock" size={18} /></span><input ref={resetConfirmPasswordRef} id="confirm-password" name="confirm-password" type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" required aria-invalid={errorField === 'confirm-password' && Boolean(error)} aria-describedby={errorField === 'confirm-password' && error ? 'confirm-password-helper reset-error' : 'confirm-password-helper'} value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setError(''); setErrorField('') }} placeholder="Re-enter your new password…" /><button className="password-toggle icon-only" type="button" aria-controls="confirm-password" aria-pressed={showConfirmPassword} aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'} onClick={() => setShowConfirmPassword((value) => !value)}><Icon name={showConfirmPassword ? 'eyeOff' : 'eye'} size={18} /></button></div><span id="confirm-password-helper" className="field-helper">Enter the same password again.</span></div>
            {error && <div id="reset-error" className="login-error" role="alert"><span className="error-mark">!</span><span>{error}</span></div>}
            <button className="primary-button login-submit" type="submit">Save password <Icon name="arrow" size={18} /></button>
            <button className="auth-back-link" type="button" onClick={closeReset}><Icon name="arrow" size={15} /> Back to sign in</button>
          </form>}
        </>}
      </div>
    </section>
  </main>
}

function App() {
  const [users, setUsers] = useState(loadUsers)
  const [roles, setRoles] = useState(loadRoles)
  const [user, setUser] = useState(null)
  const [activeView, setActiveView] = useState('dashboard')
  const [company, setCompany] = useState(loadCompany)
  const [suppliers, setSuppliers] = useState(loadSuppliers)
  // Latest list for callbacks that outlive a render (e.g. a toast's Undo).
  const suppliersRef = useRef(suppliers)
  suppliersRef.current = suppliers
  const companyReady = isCompanyComplete(company)
  // True from a sign-in without company details until the user leaves the welcome screen.
  const [setupOpen, setSetupOpen] = useState(false)

  // Keep the company record in step with other tabs of this browser.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === COMPANY_STORAGE_KEY) setCompany(loadCompany())
      if (event.key === SUPPLIER_STORAGE_KEY) setSuppliers(loadSuppliers())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(users))
    } catch {
      // Keep this prototype usable if browser storage is disabled or full.
    }
  }, [users])

  useEffect(() => {
    try {
      window.localStorage.setItem(ROLE_STORAGE_KEY, JSON.stringify(roles))
    } catch {
      // Non-critical for the prototype.
    }
  }, [roles])

  const roleById = (roleId) => roles.find((role) => role.id === roleId)

  function signIn(account) {
    setUser(account)
    setActiveView('dashboard')
    setSetupOpen(!companyReady)
  }

  function signOut() {
    setSetupOpen(false)
    setUser(null)
    setActiveView('dashboard')
  }

  // Master Management rights come from the signed-in user's role (Roles & privileges tab).
  const masterPermissions = (() => {
    const role = roles.find((item) => item.id === user?.role)
    const row = role?.active === false ? null : role?.privileges?.['master-management']
    return { view: Boolean(row?.view), create: Boolean(row?.create), edit: Boolean(row?.edit), delete: Boolean(row?.delete) }
  })()

  // Procurement planning rights (requirement gathering and booking) come from the same role matrix.
  const procurementPermissions = (() => {
    const role = roles.find((item) => item.id === user?.role)
    const row = role?.active === false ? null : role?.privileges?.['procurement-planning']
    return { view: Boolean(row?.view), create: Boolean(row?.create), edit: Boolean(row?.edit), delete: Boolean(row?.delete) }
  })()
  const PROCUREMENT_VIEWS = ['requirement-gathering', 'booking']
  // Payment tracking follows the Payment module's privileges.
  const paymentPermissions = (() => {
    const role = roles.find((item) => item.id === user?.role)
    const row = role?.active === false ? null : role?.privileges?.payment
    return { view: Boolean(row?.view), create: Boolean(row?.create), edit: Boolean(row?.edit), delete: Boolean(row?.delete) }
  })()
  // Reports follow the Reports module's privileges.
  const reportPermissions = (() => {
    const role = roles.find((item) => item.id === user?.role)
    const row = role?.active === false ? null : role?.privileges?.reports
    return { view: Boolean(row?.view), create: Boolean(row?.create), edit: Boolean(row?.edit), delete: Boolean(row?.delete) }
  })()
  // LME price and SBI TT sit under the Copper Pricing module's privileges.
  const marketPermissions = (() => {
    const role = roles.find((item) => item.id === user?.role)
    const row = role?.active === false ? null : role?.privileges?.['copper-pricing']
    return { view: Boolean(row?.view), create: Boolean(row?.create), edit: Boolean(row?.edit), delete: Boolean(row?.delete) }
  })()

  function navigateTo(view) {
    if (!companyReady || setupOpen) return
    if ((view === 'user-management' || view.startsWith('settings-')) && !['admin', 'approver'].includes(user?.role)) return
    if ((view === 'supplier-master' || view === 'division-master' || view === 'booking-strategy') && !masterPermissions.view) return
    if (PROCUREMENT_VIEWS.includes(view) && !procurementPermissions.view) return
    if (view === 'market-prices' && !marketPermissions.view) return
    if (view.startsWith('reports') && !reportPermissions.view) return
    if ((view === 'payment-tracking' || view === 'ledger') && !paymentPermissions.view) return
    setActiveView(view)
    window.scrollTo({ top: 0 })
  }

  function saveUser(payload) {
    if (!ASSIGNABLE_ROLE_IDS.includes(payload.role)) return 'Choose the Approver or Administrator role.'
    const targetRole = roleById(payload.role)
    const currentRoleOf = users.find((account) => account.id === payload.id)?.role
    if (!targetRole || (!targetRole.active && currentRoleOf !== payload.role)) return `The ${targetRole?.name || 'selected'} role is inactive. Reactivate it under Roles & privileges first.`
    const normalizedEmail = payload.email.trim().toLowerCase()
    if (users.some((account) => account.id !== payload.id && account.email === normalizedEmail)) return 'A user with this email address already exists.'
    if (payload.id && !users.some((account) => account.id === payload.id)) return 'This user could not be found. Close the form and try again.'
    const existing = users.find((account) => account.id === payload.id)
    const activeAdminCount = users.filter((account) => account.role === 'admin' && account.active).length
    if (existing?.active && existing.role === 'admin' && payload.role !== 'admin' && activeAdminCount <= 1) return 'The last active administrator must keep the Administrator role.'
    let nextUsers
    if (payload.id && users.some((account) => account.id === payload.id)) {
      nextUsers = users.map((account) => account.id === payload.id ? { ...account, name: payload.name, email: normalizedEmail, role: payload.role, initials: initialsFor(payload.name, payload.role) } : account)
      const updated = nextUsers.find((account) => account.id === payload.id)
      if (user?.id === updated.id) {
        setUser({ id: updated.id, role: updated.role, name: updated.name, initials: updated.initials, email: updated.email })
        if (!['admin', 'approver'].includes(updated.role)) setActiveView('dashboard')
      }
    } else {
      if (typeof payload.password !== 'string' || payload.password.length < 8) return 'Use at least 8 characters for the initial password.'
      const newId = payload.id || globalThis.crypto?.randomUUID?.() || `coptech-user-${Date.now()}`
      nextUsers = [...users, { id: newId, name: payload.name, email: normalizedEmail, role: payload.role, initials: initialsFor(payload.name, payload.role), password: payload.password, active: true }]
    }
    setUsers(nextUsers)
    return ''
  }

  function deactivateUser(userId) {
    const account = users.find((item) => item.id === userId)
    if (!account) return 'This user could not be found.'
    if (account.id === user?.id) return 'You cannot deactivate the account currently signed in.'
    if (account.active && account.role === 'admin' && users.filter((item) => item.role === 'admin' && item.active).length <= 1) return 'At least one active administrator must remain.'
    setUsers(users.map((item) => item.id === userId ? { ...item, active: false } : item))
    return ''
  }

  function reactivateUser(userId) {
    const account = users.find((item) => item.id === userId)
    if (!account) return 'This user could not be found.'
    const role = roleById(account.role)
    if (!role) return `${account.name}'s role was deleted. Edit the user and choose a role first.`
    if (!role.active) return `The ${role.name} role is inactive. Reactivate the role or move ${account.name} to another role first.`
    setUsers(users.map((item) => item.id === userId ? { ...item, active: true } : item))
    return ''
  }

  // --- Roles -----------------------------------------------------------------

  const activeUsersIn = (roleId) => users.filter((account) => account.role === roleId && account.active)

  function saveRole(payload) {
    const name = payload.name.trim().replace(/\s+/g, ' ')
    const description = payload.description.trim()
    if (!name) return 'Enter a role name.'
    if (name.length > 60) return 'Keep the role name under 60 characters.'
    if (description.length > 240) return 'Keep the description under 240 characters.'
    if (roles.some((role) => role.id !== payload.id && role.name.toLowerCase() === name.toLowerCase())) return 'A role with this name already exists.'
    if (payload.id) {
      if (!roleById(payload.id)) return 'This role could not be found.'
      setRoles(roles.map((role) => role.id === payload.id ? { ...role, name, description } : role))
      return ''
    }
    const id = `role-${globalThis.crypto?.randomUUID?.() || Date.now()}`
    setRoles([...roles, { id, name, description, system: false, active: true, privileges: normalizePrivileges({}), createdAt: new Date().toISOString() }])
    return ''
  }

  function blockedByUsers(role, action) {
    const count = activeUsersIn(role.id).length
    if (!count) return ''
    return `${role.name} still has ${count} active ${count === 1 ? 'user' : 'users'}. Deactivate, or move to another role, ${count === 1 ? 'that user' : 'those users'} before you ${action} this role.`
  }

  function setRoleActive(roleId, active) {
    const role = roleById(roleId)
    if (!role) return 'This role could not be found.'
    if (!active) {
      const blocked = blockedByUsers(role, 'deactivate')
      if (blocked) return blocked
    }
    setRoles(roles.map((item) => item.id === roleId ? { ...item, active } : item))
    return ''
  }

  function deleteRole(roleId) {
    const role = roleById(roleId)
    if (!role) return 'This role could not be found.'
    if (role.system) return `${role.name} is a system role used by sign-in. It can be deactivated but not deleted.`
    const blocked = blockedByUsers(role, 'delete')
    if (blocked) return blocked
    setRoles(roles.filter((item) => item.id !== roleId))
    return ''
  }

  function savePrivileges(roleId, privileges) {
    if (!roleById(roleId)) return 'This role could not be found.'
    setRoles(roles.map((role) => role.id === roleId ? { ...role, privileges: normalizePrivileges(privileges) } : role))
    return ''
  }

  // --- Supplier master -----------------------------------------------------------

  function persistSuppliers(next) {
    setSuppliers(next)
    storeSuppliers(next) // Best effort: blocked storage keeps the list for this session.
  }

  function saveSupplier(values, id) {
    const allowed = id ? masterPermissions.edit : masterPermissions.create
    if (!allowed) return { error: `Your role cannot ${id ? 'edit' : 'add'} suppliers.` }
    const errors = validateSupplier(values, { suppliers, editingId: id })
    if (Object.keys(errors).length) return { error: 'Some answers are missing or invalid. Check the highlighted rows.' }
    const now = new Date().toISOString()
    if (id) {
      const existing = suppliers.find((supplier) => supplier.id === id)
      if (!existing) return { error: 'This supplier no longer exists. It may have been deleted in another tab.' }
      const record = { ...existing, ...values, updatedAt: now, updatedBy: user.name }
      persistSuppliers(suppliers.map((supplier) => supplier.id === id ? record : supplier))
      return { record }
    }
    const record = { id: `sup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, ...values, createdAt: now, createdBy: user.name, updatedAt: now, updatedBy: user.name }
    persistSuppliers([...suppliers, record])
    return { record }
  }

  /** Undo for a delete: puts the record back where it was, unless its code has been reused meanwhile. */
  function restoreSupplier(record, index) {
    if (!masterPermissions.delete) return 'Your role cannot restore suppliers.'
    const current = suppliersRef.current
    if (current.some((supplier) => supplier.id === record.id)) return ''
    if (current.some((supplier) => supplier.code === record.code)) return `${record.code} is now used by another supplier, so it can’t be restored.`
    const next = [...current]
    next.splice(Math.min(index, next.length), 0, record)
    suppliersRef.current = next
    persistSuppliers(next)
    return ''
  }

  function deleteSupplier(id) {
    if (!masterPermissions.delete) return 'Your role cannot delete suppliers.'
    if (!suppliers.some((supplier) => supplier.id === id)) return 'This supplier was already deleted.'
    persistSuppliers(suppliers.filter((supplier) => supplier.id !== id))
    return ''
  }

  // --- Company details ---------------------------------------------------------

  function saveCompany(values) {
    if (!user || !['admin', 'approver'].includes(user.role)) return 'Only administrators and approvers can update company details.'
    const errors = validateCompany(values)
    if (Object.keys(errors).length) return 'Some details are missing or invalid. Check the highlighted fields.'
    const record = { ...values, updatedAt: new Date().toISOString(), updatedBy: user.name }
    // Storage can be blocked (private mode, embedded previews). Keep the record for this
    // session so the user is never locked out; it will be asked again next visit.
    storeCompany(record)
    setCompany(record)
    return ''
  }

  function resetPassword(email, password) {
    const normalizedEmail = email.trim().toLowerCase()
    const account = users.find((item) => item.email === normalizedEmail)
    if (!account) return 'No user account matches that email address.'
    if (!account.active) return 'This account is inactive. Ask an administrator to reactivate it.'
    setUsers(users.map((item) => item.id === account.id ? { ...item, password } : item))
    return ''
  }

  if (!user) return <LoginScreen users={users} onLogin={signIn} onPasswordReset={resetPassword} />

  // First sign-in: the guided company setup replaces the whole workspace until it is complete.
  if (!companyReady || setupOpen) return <CompanyOnboarding user={user} company={company} onSave={saveCompany} onFinish={() => setSetupOpen(false)} onSignOut={signOut} />

  const view = ((activeView === 'user-management' || activeView.startsWith('settings-')) && !['admin', 'approver'].includes(user.role)) || ((activeView === 'supplier-master' || activeView === 'division-master' || activeView === 'booking-strategy') && !masterPermissions.view) || (PROCUREMENT_VIEWS.includes(activeView) && !procurementPermissions.view) || (activeView === 'market-prices' && !marketPermissions.view) || (activeView.startsWith('reports') && !reportPermissions.view) || ((activeView === 'payment-tracking' || activeView === 'ledger') && !paymentPermissions.view) ? 'dashboard' : activeView
  return <ToastProvider><CopperDashboard user={user} onSignOut={signOut} activeView={view} onNavigate={navigateTo} canViewMasters={masterPermissions.view} canViewProcurement={procurementPermissions.view} canViewMarket={marketPermissions.view} canViewPayment={paymentPermissions.view} canViewReports={reportPermissions.view}>
    {view === 'supplier-master' && <SupplierMaster suppliers={suppliers} permissions={masterPermissions} onSave={saveSupplier} onDelete={deleteSupplier} onRestore={restoreSupplier} />}
    {view === 'division-master' && <DivisionMaster permissions={masterPermissions} />}
    {view === 'booking-strategy' && <BookingStrategy permissions={masterPermissions} />}
    {view === 'payment-tracking' && <PaymentTracking permissions={paymentPermissions} suppliers={suppliers} />}
    {view === 'ledger' && <LedgerPage permissions={paymentPermissions} suppliers={suppliers} />}
    {view.startsWith('reports') && <ReportsPage category={view === 'reports' ? 'all' : view.replace('reports-', '')} suppliers={suppliers} onNavigate={navigateTo} />}
    {view === 'market-prices' &&<MarketPrices permissions={marketPermissions} />}
    {view === 'requirement-gathering' &&<RequirementGathering user={user} permissions={procurementPermissions} onNavigate={navigateTo} />}
    {view === 'booking' && <BookingPage permissions={procurementPermissions} onNavigate={navigateTo} user={user} suppliers={suppliers.filter((supplier) => supplier.status !== 'inactive')} />}
    {view.startsWith('settings-') && <SettingsPage key={view} section={view} />}
    {view === 'profile' &&<CompanyProfile company={company} user={user} onSave={saveCompany} />}
    {view === 'user-management' && <UserManagement users={users} roles={roles} currentUser={user} onSaveUser={saveUser} onDeactivateUser={deactivateUser} onReactivateUser={reactivateUser} onSaveRole={saveRole} onSetRoleActive={setRoleActive} onDeleteRole={deleteRole} onSavePrivileges={savePrivileges} />}
  </CopperDashboard></ToastProvider>
}

export default App
