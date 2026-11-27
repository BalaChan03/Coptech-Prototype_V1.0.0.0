import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon.jsx'
import Glyph from './dashboard/glyphs.jsx'
import { ASSIGNABLE_ROLE_IDS, MODULES, PERMISSIONS, TOTAL_PERMISSIONS, countGranted, setColumn, setRow, togglePermission } from './access.js'
import './dashboard/user-management.css'

const PAGE_SIZE = 5
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/
const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
]
const TABS = [
  { id: 'roles', label: 'Roles & privileges', glyph: 'key' },
  { id: 'users', label: 'Users', glyph: 'people' },
]

function initialsFor(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts.at(-1)[0]}`.toUpperCase()
}

function roleGlyph(roleId) {
  if (roleId === 'admin') return 'shield'
  if (roleId === 'approver') return 'badge'
  return 'key'
}

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** Dialogs render into the dashboard's overlay layer so they keep the theme but cover the window. */
function Overlay({ children }) {
  return createPortal(children, document.getElementById('cd-overlay-root') || document.body)
}

function Banner({ message, onDismiss }) {
  if (!message) return null
  return <p className={`cd-um-message is-${message.tone}`} role={message.tone === 'bad' ? 'alert' : 'status'}>
    <Icon name={message.tone === 'good' ? 'checkCircle' : 'warning'} size={16} />
    <span>{message.text}</span>
    <button type="button" aria-label="Dismiss message" onClick={onDismiss}><Icon name="close" size={14} /></button>
  </p>
}

function Pagination({ total, page, pageCount, startIndex, onPage, label }) {
  const windowSize = Math.min(5, pageCount)
  const first = Math.max(1, Math.min(page - 2, pageCount - windowSize + 1))
  const pages = Array.from({ length: windowSize }, (_, index) => first + index)
  return <div className="cd-um-pagination">
    <span>Showing <b>{total ? startIndex + 1 : 0}–{Math.min(total, startIndex + PAGE_SIZE)}</b> of <b>{total}</b> {label}</span>
    <nav aria-label={`${label} pagination`}>
      <button className="cd-page-button" type="button" aria-label="Previous page" disabled={page === 1} onClick={() => onPage(page - 1)}><Icon className="is-flipped" name="chevron" size={16} /></button>
      {pages.map((number) => <button className={`cd-page-button ${number === page ? 'is-current' : ''}`} type="button" key={number} aria-label={`Go to page ${number}`} aria-current={number === page ? 'page' : undefined} onClick={() => onPage(number)}>{number}</button>)}
      <button className="cd-page-button" type="button" aria-label="Next page" disabled={page === pageCount} onClick={() => onPage(page + 1)}><Icon name="chevron" size={16} /></button>
    </nav>
  </div>
}

// ---------------------------------------------------------------------------
// Roles & privileges tab

function RoleDirectory({ roles, users, selectedRoleId, onSelectRole, onSaveRole, onSetRoleActive, onDeleteRole, nameRef }) {
  const [editingId, setEditingId] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState(null)
  const descriptionRef = useRef(null)
  const editing = roles.find((role) => role.id === editingId)

  function counts(roleId) {
    const assigned = users.filter((account) => account.role === roleId)
    return { total: assigned.length, active: assigned.filter((account) => account.active).length }
  }

  function resetForm() {
    setEditingId('')
    setName('')
    setDescription('')
    setError('')
  }

  function startEdit(role) {
    setEditingId(role.id)
    setName(role.name)
    setDescription(role.description || '')
    setError('')
    setMessage(null)
    nameRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })
    nameRef.current?.focus({ preventScroll: true })
  }

  function submit(event) {
    event.preventDefault()
    setMessage(null)
    const result = onSaveRole({ id: editingId || undefined, name, description })
    if (result) {
      setError(result)
      ;(/description/i.test(result) ? descriptionRef : nameRef).current?.focus()
      return
    }
    setMessage({ tone: 'good', text: editingId ? `${name.trim()} updated.` : `${name.trim()} role added. Set its module privileges below.` })
    resetForm()
  }

  function toggleActive(role) {
    const result = onSetRoleActive(role.id, !role.active)
    setMessage(result ? { tone: 'bad', text: result } : { tone: 'good', text: `${role.name} is now ${role.active ? 'inactive' : 'active'}.` })
  }

  function remove(role) {
    if (!window.confirm(`Delete the ${role.name} role and its privileges? This cannot be undone.`)) return
    const result = onDeleteRole(role.id)
    if (!result && editingId === role.id) resetForm()
    setMessage(result ? { tone: 'bad', text: result } : { tone: 'good', text: `${role.name} role deleted.` })
  }

  const activeRoles = roles.filter((role) => role.active).length

  return <section className="cd-card cd-section cd-um-roles-card" aria-labelledby="um-roles-title">
    <div className="cd-section-head">
      <span className="cd-tile"><Glyph name="key" /></span>
      <div className="cd-section-titles">
        <p className="cd-eyebrow">Roles</p>
        <h2 id="um-roles-title" tabIndex={-1}>Role directory</h2>
        <p className="cd-subtitle">{activeRoles} active of {roles.length} roles</p>
      </div>
    </div>

    <form className={`cd-um-form cd-um-role-form ${editing ? 'is-editing' : ''}`} onSubmit={submit} noValidate aria-label={editing ? `Edit ${editing.name} role` : 'Add a role'}>
      <p className="cd-um-form-title">{editing ? <><Icon name="pencil" size={16} />Editing <b>{editing.name}</b></> : <><Icon name="rolePlus" size={16} />New role</>}</p>
      <div className="cd-field">
        <label htmlFor="um-role-name">Role name</label>
        <input ref={nameRef} id="um-role-name" value={name} maxLength={60} aria-invalid={Boolean(error) && !/description/i.test(error)} onChange={(event) => { setName(event.target.value); setError('') }} placeholder="e.g. Procurement planner" />
      </div>
      <div className="cd-field">
        <label htmlFor="um-role-description">Description</label>
        <input ref={descriptionRef} id="um-role-description" value={description} maxLength={240} aria-invalid={/description/i.test(error) || undefined} onChange={(event) => { setDescription(event.target.value); setError('') }} placeholder="What this role is responsible for" />
      </div>
      <div className="cd-um-form-actions">
        {editing && <button className="cd-button" type="button" onClick={resetForm}>Cancel</button>}
        <button className="cd-button is-primary" type="submit"><Icon name={editing ? 'check' : 'rolePlus'} size={17} />{editing ? 'Save role' : 'Add role'}</button>
      </div>
    </form>

    {error && <p className="cd-form-error" role="alert"><Icon name="warning" size={16} />{error}</p>}
    <Banner message={message} onDismiss={() => setMessage(null)} />

    <div className="cd-um-table-wrap">
      <table className="cd-table cd-um-table cd-um-role-table">
        <thead><tr><th scope="col">Role</th><th scope="col">Description</th><th scope="col">Users</th><th scope="col">Status</th><th scope="col" className="cd-um-actions-head">Actions</th></tr></thead>
        <tbody>{roles.map((role) => {
          const { total, active } = counts(role.id)
          const lockReason = active ? `Deactivate, or move to another role, the ${active} active ${active === 1 ? 'user' : 'users'} first.` : ''
          const deleteReason = role.system ? 'System roles can be deactivated but not deleted.' : lockReason
          return <tr key={role.id} className={`${role.active ? '' : 'is-inactive'} ${selectedRoleId === role.id ? 'is-selected' : ''}`}>
            <th scope="row" data-label="Role">
              <div className="cd-um-role-name">
                <span className="cd-tile"><Glyph name={roleGlyph(role.id)} /></span>
                <span><strong>{role.name}</strong>{role.system && <small className="cd-um-system-tag">System</small>}</span>
              </div>
            </th>
            <td data-label="Description" className="cd-um-desc">{role.description || <span className="cd-um-muted">No description</span>}</td>
            <td data-label="Users" className="cd-um-count">{active} active · {total} total</td>
            <td data-label="Status"><span className={`cd-um-status ${role.active ? 'is-active' : 'is-inactive'}`}><i aria-hidden="true" />{role.active ? 'Active' : 'Inactive'}</span></td>
            <td data-label="Actions" className="cd-um-actions">
              <button className="cd-button is-small" type="button" title="Edit role" aria-label={`Edit ${role.name}`} onClick={() => startEdit(role)}><Icon name="pencil" size={15} /><span className="cd-btn-label">Edit</span></button>
              <button className="cd-button is-small" type="button" title="Privileges" aria-label={`Edit privileges for ${role.name}`} aria-pressed={selectedRoleId === role.id} onClick={() => onSelectRole(role.id, true)}><Icon name="lock" size={15} /><span className="cd-btn-label">Privileges</span></button>
              {role.active
                ? <button className="cd-button is-small" type="button" disabled={Boolean(lockReason)} title={lockReason || 'Deactivate role'} aria-label={lockReason ? `Cannot deactivate ${role.name}. ${lockReason}` : `Deactivate ${role.name}`} onClick={() => toggleActive(role)}><Icon name="power" size={15} /><span className="cd-btn-label">Deactivate</span></button>
                : <button className="cd-button is-small" type="button" title="Reactivate role" aria-label={`Reactivate ${role.name}`} onClick={() => toggleActive(role)}><Icon name="checkCircle" size={15} /><span className="cd-btn-label">Reactivate</span></button>}
              <button className="cd-button is-small is-danger" type="button" disabled={Boolean(deleteReason)} title={deleteReason || 'Delete role'} aria-label={deleteReason ? `Cannot delete ${role.name}. ${deleteReason}` : `Delete ${role.name}`} onClick={() => remove(role)}><Icon name="trash" size={15} /><span className="cd-btn-label">Delete</span></button>
            </td>
          </tr>
        })}</tbody>
      </table>
    </div>
    <p className="cd-um-footnote"><Icon name="warning" size={14} />A role can be deactivated or deleted only when none of its users are active — deactivate them or switch them to another role first. Approver and Administrator are system roles used by sign-in, so they can be deactivated but not deleted.</p>
  </section>
}

function PrivilegeMatrix({ roles, roleId, onRoleChange, onSavePrivileges, cardRef }) {
  const role = roles.find((item) => item.id === roleId) || roles[0]
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(role?.privileges)
  const [message, setMessage] = useState(null)
  const headerBoxes = useRef({})
  const privileges = editing ? draft : role?.privileges
  const dirty = editing && JSON.stringify(draft) !== JSON.stringify(role?.privileges)

  useEffect(() => {
    setEditing(false)
    setDraft(role?.privileges)
  }, [role?.id])

  useEffect(() => {
    PERMISSIONS.forEach((permission) => {
      const box = headerBoxes.current[permission.key]
      if (!box || !privileges) return
      const granted = MODULES.filter((module) => privileges[module.key][permission.key]).length
      box.indeterminate = granted > 0 && granted < MODULES.length
    })
  })

  if (!role) return null

  function changeRole(nextId) {
    if (dirty && !window.confirm('Discard unsaved privilege changes?')) return
    setMessage(null)
    onRoleChange(nextId)
  }

  function save() {
    const result = onSavePrivileges(role.id, draft)
    if (result) { setMessage({ tone: 'bad', text: result }); return }
    setEditing(false)
    setMessage({ tone: 'good', text: `Privileges saved for ${role.name}. Every user with this role gets the same access.` })
  }

  const granted = countGranted(privileges)
  const columnAll = (key) => MODULES.every((module) => privileges[module.key][key])

  return <section className="cd-card cd-section cd-um-privileges" aria-labelledby="um-privileges-title" ref={cardRef}>
    <div className="cd-section-head">
      <span className="cd-tile"><Glyph name="lock" /></span>
      <div className="cd-section-titles">
        <p className="cd-eyebrow">Privileges</p>
        <h2 id="um-privileges-title" tabIndex={-1}>Module access</h2>
        <p className="cd-subtitle">Same access for every user with the selected role.</p>
      </div>
      <div className="cd-section-actions">
        <label className="cd-chip has-chevron cd-um-role-chip-select"><span className="sr-only">Role</span>
          <select value={role.id} onChange={(event) => changeRole(event.target.value)}>
            {roles.map((item) => <option key={item.id} value={item.id}>{item.name}{item.active ? '' : ' (inactive)'}</option>)}
          </select>
          <Icon className="cd-chip-chevron" name="chevronDown" size={16} />
        </label>
        {editing
          ? <>
            <button className="cd-button" type="button" onClick={() => { if (!dirty || window.confirm('Discard unsaved privilege changes?')) { setEditing(false); setDraft(role.privileges) } }}>Cancel</button>
            <button className="cd-button is-primary" type="button" disabled={!dirty} onClick={save}><Icon name="check" size={16} />Save privileges</button>
          </>
          : <button className="cd-button is-primary" type="button" onClick={() => { setDraft(role.privileges); setEditing(true); setMessage(null) }}><Icon name="pencil" size={16} />Edit privileges</button>}
      </div>
    </div>

    <div className="cd-um-priv-summary">
      <span><span className={`cd-um-role-chip is-${role.id === 'admin' || role.id === 'approver' ? role.id : 'custom'}`}>{role.name}</span> <b>{granted}</b> of {TOTAL_PERMISSIONS} permissions across {MODULES.length} modules</span>
      <span className="cd-um-legend"><span><Icon name="check" size={14} />Allowed</span><span><i aria-hidden="true">—</i>Not allowed</span></span>
    </div>
    <div className="cd-progress cd-um-priv-bar" role="img" aria-label={`${granted} of ${TOTAL_PERMISSIONS} permissions granted`}><span style={{ width: `${(granted / TOTAL_PERMISSIONS) * 100}%` }} /></div>
    <Banner message={message} onDismiss={() => setMessage(null)} />

    <div className="cd-um-table-wrap">
      <table className={`cd-table cd-um-priv-table ${editing ? 'is-editing' : ''}`}>
        <caption className="sr-only">Module privileges for {role.name}</caption>
        <thead><tr>
          <th scope="col">Module</th>
          {PERMISSIONS.map((permission) => <th scope="col" key={permission.key}>
            {editing
              ? <label><input type="checkbox" ref={(element) => { headerBoxes.current[permission.key] = element }} checked={columnAll(permission.key)} onChange={(event) => setDraft((current) => setColumn(current, permission.key, event.target.checked))} />{permission.label}</label>
              : permission.label}
          </th>)}
          {editing && <th scope="col">All</th>}
        </tr></thead>
        <tbody>{MODULES.map((module) => {
          const row = privileges[module.key]
          const rowAll = PERMISSIONS.every((permission) => row[permission.key])
          return <tr key={module.key}>
            <th scope="row">{module.label}</th>
            {PERMISSIONS.map((permission) => <td key={permission.key} data-label={permission.label}>
              {editing
                ? <input type="checkbox" checked={row[permission.key]} aria-label={`${permission.label} — ${module.label}`} onChange={(event) => setDraft((current) => togglePermission(current, module.key, permission.key, event.target.checked))} />
                : row[permission.key]
                  ? <span className="cd-um-perm is-yes"><Icon name="check" size={17} /><span className="sr-only">{permission.label} allowed</span></span>
                  : <span className="cd-um-perm is-no" aria-label={`${permission.label} not allowed`}>—</span>}
            </td>)}
            {editing && <td data-label="All"><input type="checkbox" checked={rowAll} aria-label={`All permissions — ${module.label}`} onChange={(event) => setDraft((current) => setRow(current, module.key, event.target.checked))} /></td>}
          </tr>
        })}</tbody>
      </table>
    </div>
    <p className="cd-um-footnote"><Icon name="lock" size={14} />Create, edit and delete include view. Privileges are saved in this browser and will be enforced once these modules are connected; the prototype does not restrict access yet.</p>
  </section>
}

// ---------------------------------------------------------------------------
// Users tab

function UserEditor({ draft, roleOptions, onCancel, onSave }) {
  const [username, setUsername] = useState(draft.name || '')
  const [email, setEmail] = useState(draft.email || '')
  const [role, setRole] = useState(draft.role || 'approver')
  const [error, setError] = useState('')
  const dialogRef = useRef(null)
  const usernameRef = useRef(null)
  const emailRef = useRef(null)
  const closeIntentRef = useRef(onCancel)
  const roleGroupId = useId()
  const dirty = username !== (draft.name || '') || email !== (draft.email || '') || role !== (draft.role || 'approver')

  function requestClose() {
    if (dirty && !window.confirm('Discard these unsaved user changes?')) return
    onCancel()
  }
  closeIntentRef.current = requestClose

  useEffect(() => {
    const previousFocus = document.activeElement
    const dialog = dialogRef.current
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    usernameRef.current?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeIntentRef.current()
        return
      }
      if (event.key !== 'Tab' || !dialog) return
      const focusable = Array.from(dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'))
        .filter((element) => element.offsetParent !== null)
      if (focusable.length === 0) { event.preventDefault(); dialog.focus(); return }
      const first = focusable[0]
      const last = focusable.at(-1)
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first.focus() }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = originalOverflow
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus()
    }
  }, [])

  function submit(event) {
    event.preventDefault()
    setError('')
    const trimmedUsername = username.trim()
    const normalizedEmail = email.trim().toLowerCase()
    if (!trimmedUsername) { setError('Enter a username.'); usernameRef.current?.focus(); return }
    if (!EMAIL_PATTERN.test(normalizedEmail)) { setError('Enter a valid account email, for example name@coptech.'); emailRef.current?.focus(); return }
    const result = onSave({ id: draft.id, name: trimmedUsername, email: normalizedEmail, role })
    if (result) { setError(result); emailRef.current?.focus() }
  }

  return <Overlay>
    <div className="cd-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
      <section className="cd-card cd-dialog" role="dialog" aria-modal="true" aria-labelledby="um-editor-title" aria-describedby="um-editor-desc" ref={dialogRef} tabIndex={-1}>
        <form className="cd-dialog-form" onSubmit={submit} noValidate>
          <div className="cd-dialog-head">
            <span className="cd-tile"><Glyph name="personCheck" /></span>
            <div className="cd-section-titles">
              <p className="cd-eyebrow">Edit account</p>
              <h2 id="um-editor-title">Edit {draft.name}</h2>
              <p className="cd-subtitle" id="um-editor-desc">Update the username, email or role.</p>
            </div>
            <button className="cd-icon-button" type="button" onClick={requestClose} aria-label="Close user form"><Icon name="close" size={18} /></button>
          </div>

          <fieldset className="cd-role-picker">
            <legend id={roleGroupId}>Role</legend>
            <div className="cd-role-options">
              {roleOptions.map((option) => {
                const unavailable = !option.active && option.id !== draft.role
                return <label key={option.id} className={`cd-role-option ${role === option.id ? 'is-selected' : ''} ${unavailable ? 'is-disabled' : ''}`}>
                  <input type="radio" name="role" value={option.id} checked={role === option.id} disabled={unavailable} onChange={() => setRole(option.id)} />
                  <span className="cd-tile"><Glyph name={roleGlyph(option.id)} /></span>
                  <span className="cd-role-option-copy"><strong>{option.name}</strong><small>{unavailable ? 'Role is inactive' : option.description}</small></span>
                  <i className="cd-role-radio" aria-hidden="true" />
                </label>
              })}
            </div>
          </fieldset>

          <div className="cd-form-grid">
            <div className="cd-field"><label htmlFor="um-name">Username</label><input ref={usernameRef} id="um-name" name="username" autoComplete="name" value={username} onChange={(event) => { setUsername(event.target.value); setError('') }} /></div>
            <div className="cd-field"><label htmlFor="um-email">Email address</label><input ref={emailRef} id="um-email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck="false" value={email} onChange={(event) => { setEmail(event.target.value); setError('') }} /></div>
          </div>

          {error && <p className="cd-form-error" role="alert"><Icon name="warning" size={16} />{error}</p>}
          <div className="cd-dialog-actions">
            <button className="cd-button" type="button" onClick={requestClose}>Cancel</button>
            <button className="cd-button is-primary" type="submit"><Icon name="check" size={17} />Save changes</button>
          </div>
        </form>
      </section>
    </div>
  </Overlay>
}

function UserDirectory({ users, roles, currentUser, onSaveUser, onDeactivateUser, onReactivateUser, usernameRef }) {
  const roleOptions = ASSIGNABLE_ROLE_IDS.map((id) => roles.find((role) => role.id === id)).filter(Boolean)
  const firstActiveRole = roleOptions.find((role) => role.active)?.id || ''
  const [form, setForm] = useState({ name: '', email: '', role: firstActiveRole, password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState({ field: '', text: '' })
  const [draft, setDraft] = useState(null)
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [message, setMessage] = useState(null)
  const emailRef = useRef(null)
  const roleRef = useRef(null)
  const passwordRef = useRef(null)
  const activeAdminCount = users.filter((user) => user.role === 'admin' && user.active).length
  const roleName = (roleId) => roles.find((role) => role.id === roleId)?.name

  useEffect(() => {
    if (!roleOptions.some((role) => role.id === form.role && role.active)) setForm((current) => ({ ...current, role: firstActiveRole }))
  }, [firstActiveRole])

  const visibleUsers = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return users.filter((account) => (roleFilter === 'all' || account.role === roleFilter)
      && (statusFilter === 'all' || (statusFilter === 'active') === account.active)
      && (!needle || account.name.toLowerCase().includes(needle) || account.email.includes(needle)))
  }, [users, roleFilter, statusFilter, query])
  const pageCount = Math.max(1, Math.ceil(visibleUsers.length / PAGE_SIZE))
  const startIndex = (Math.min(page, pageCount) - 1) * PAGE_SIZE
  const pageUsers = visibleUsers.slice(startIndex, startIndex + PAGE_SIZE)
  const filtersActive = roleFilter !== 'all' || statusFilter !== 'all' || query.trim() !== ''

  useEffect(() => { setPage((current) => Math.min(current, pageCount)) }, [pageCount])

  function clearFilters() {
    setRoleFilter('all'); setStatusFilter('all'); setQuery(''); setPage(1)
  }

  function update(field) {
    return (value) => { setForm((current) => ({ ...current, [field]: value })); setFormError({ field: '', text: '' }) }
  }

  function fail(field, text, ref) {
    setFormError({ field, text })
    ref.current?.focus()
  }

  function createUser(event) {
    event.preventDefault()
    setMessage(null)
    const name = form.name.trim()
    const email = form.email.trim().toLowerCase()
    if (!name) return fail('name', 'Enter a username.', usernameRef)
    if (!EMAIL_PATTERN.test(email)) return fail('email', 'Enter a valid account email, for example name@coptech.', emailRef)
    if (!form.role) return fail('role', 'Choose a role. Reactivate Approver or Administrator under Roles & privileges if both are inactive.', roleRef)
    if (form.password.length < 8) return fail('password', 'Use at least 8 characters for the initial password.', passwordRef)
    const result = onSaveUser({ name, email, role: form.role, password: form.password })
    if (result) return fail(/email/i.test(result) ? 'email' : 'role', result, /email/i.test(result) ? emailRef : roleRef)
    setForm({ name: '', email: '', role: form.role, password: '' })
    setShowPassword(false)
    setMessage({ tone: 'good', text: `${name} added as ${roleName(form.role)}.` })
    clearFilters()
    setPage(Math.ceil((users.length + 1) / PAGE_SIZE))
    usernameRef.current?.focus()
  }

  function saveEdit(payload) {
    const result = onSaveUser(payload)
    if (result) return result
    setDraft(null)
    setMessage({ tone: 'good', text: `${payload.name} updated.` })
    return ''
  }

  function deactivate(account) {
    const error = onDeactivateUser(account.id)
    setMessage(error ? { tone: 'bad', text: error } : { tone: 'good', text: `${account.name} is now inactive. You can reactivate the account later.` })
  }

  function reactivate(account) {
    const error = onReactivateUser(account.id)
    setMessage(error ? { tone: 'bad', text: error } : { tone: 'good', text: `${account.name} has been reactivated.` })
  }

  const invalid = (field) => formError.field === field || undefined

  return <section className="cd-card cd-section cd-um-directory" aria-labelledby="um-users-title">
    <div className="cd-section-head">
      <span className="cd-tile"><Glyph name="people" /></span>
      <div className="cd-section-titles">
        <p className="cd-eyebrow">User directory</p>
        <h2 id="um-users-title" tabIndex={-1}>Users</h2>
        <p className="cd-subtitle">{users.filter((user) => user.active).length} active of {users.length} accounts</p>
      </div>
    </div>

    <form className="cd-um-form cd-um-user-form" onSubmit={createUser} noValidate aria-label="Create a user">
      <p className="cd-um-form-title"><Icon name="userPlus" size={16} />New user</p>
      <div className="cd-field"><label htmlFor="um-new-name">Username</label><input ref={usernameRef} id="um-new-name" autoComplete="off" value={form.name} aria-invalid={invalid('name')} onChange={(event) => update('name')(event.target.value)} placeholder="e.g. Kumar Joseph" /></div>
      <div className="cd-field"><label htmlFor="um-new-email">Email</label><input ref={emailRef} id="um-new-email" type="email" autoComplete="off" autoCapitalize="none" spellCheck="false" value={form.email} aria-invalid={invalid('email')} onChange={(event) => update('email')(event.target.value)} placeholder="name@coptech" /></div>
      <div className="cd-field"><label htmlFor="um-new-role">Role name</label>
        <div className="cd-select">
          <select ref={roleRef} id="um-new-role" value={form.role} aria-invalid={invalid('role')} onChange={(event) => update('role')(event.target.value)}>
            {!form.role && <option value="">No active role</option>}
            {roleOptions.map((role) => <option key={role.id} value={role.id} disabled={!role.active}>{role.name}{role.active ? '' : ' (inactive)'}</option>)}
          </select>
          <Icon name="chevronDown" size={16} />
        </div>
      </div>
      <div className="cd-field"><label htmlFor="um-new-password">Initial password</label>
        <div className="cd-input-group">
          <input ref={passwordRef} id="um-new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={form.password} aria-invalid={invalid('password')} onChange={(event) => update('password')(event.target.value)} placeholder="At least 8 characters" />
          <button type="button" aria-controls="um-new-password" aria-pressed={showPassword} aria-label={showPassword ? 'Hide initial password' : 'Show initial password'} onClick={() => setShowPassword((value) => !value)}><Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} /></button>
        </div>
      </div>
      <div className="cd-um-form-actions"><button className="cd-button is-primary" type="submit"><Icon name="userPlus" size={17} />Add user</button></div>
    </form>
    {formError.text && <p className="cd-form-error" role="alert"><Icon name="warning" size={16} />{formError.text}</p>}
    <Banner message={message} onDismiss={() => setMessage(null)} />

    <div className="cd-um-toolbar" role="search">
      <label className="cd-search">
        <Icon name="search" size={17} />
        <span className="sr-only">Search users by name or email</span>
        <input type="search" value={query} placeholder="Search name or email" onChange={(event) => { setQuery(event.target.value); setPage(1) }} />
      </label>
      <label className="cd-chip has-chevron"><span className="sr-only">Filter by role</span>
        <select value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value); setPage(1) }}>
          <option value="all">All roles</option>
          {roleOptions.map((role) => <option value={role.id} key={role.id}>{role.name}</option>)}
        </select>
        <Icon className="cd-chip-chevron" name="chevronDown" size={16} />
      </label>
      <label className="cd-chip has-chevron"><span className="sr-only">Filter by status</span>
        <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }}>
          {STATUS_OPTIONS.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
        </select>
        <Icon className="cd-chip-chevron" name="chevronDown" size={16} />
      </label>
      {filtersActive && <button className="cd-link-button" type="button" onClick={clearFilters}>Clear filters</button>}
    </div>

    {visibleUsers.length > 0 ? <>
      <div className="cd-um-table-wrap">
        <table className="cd-table cd-um-table">
          <thead><tr><th scope="col">Username</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col" className="cd-um-actions-head">Actions</th></tr></thead>
          <tbody>{pageUsers.map((account) => {
            const isCurrent = account.id === currentUser.id
            const isLastAdmin = account.role === 'admin' && account.active && activeAdminCount <= 1
            const lockReason = isCurrent ? 'You cannot deactivate the account currently signed in.' : isLastAdmin ? 'Keep at least one active administrator.' : ''
            const name = roleName(account.role)
            return <tr key={account.id} className={account.active ? '' : 'is-inactive'}>
              <th scope="row" data-label="Username">
                <div className="cd-um-user">
                  <span className={`cd-um-avatar is-${account.role === 'admin' ? 'admin' : 'approver'}`} aria-hidden="true">{account.initials || initialsFor(account.name)}</span>
                  <span><strong>{account.name}</strong>{isCurrent && <small>Signed in</small>}</span>
                </div>
              </th>
              <td data-label="Email" className="cd-um-email">{account.email}</td>
              <td data-label="Role"><span className={`cd-um-role-chip is-${name ? (account.role === 'admin' ? 'admin' : 'approver') : 'missing'}`}>{name || 'Deleted role'}</span></td>
              <td data-label="Status"><span className={`cd-um-status ${account.active ? 'is-active' : 'is-inactive'}`}><i aria-hidden="true" />{account.active ? 'Active' : 'Inactive'}</span></td>
              <td data-label="Actions" className="cd-um-actions">
                <button className="cd-button is-small" type="button" aria-label={`Edit ${account.name}`} onClick={() => { setMessage(null); setDraft({ ...account }) }}><Icon name="pencil" size={15} />Edit</button>
                {account.active
                  ? <button className="cd-button is-small is-danger" type="button" disabled={Boolean(lockReason)} title={lockReason || undefined} aria-label={lockReason ? `Cannot deactivate ${account.name}. ${lockReason}` : `Deactivate ${account.name}`} onClick={() => deactivate(account)}><Icon name="power" size={15} />Deactivate</button>
                  : <button className="cd-button is-small" type="button" aria-label={`Reactivate ${account.name}`} onClick={() => reactivate(account)}><Icon name="checkCircle" size={15} />Reactivate</button>}
              </td>
            </tr>
          })}</tbody>
        </table>
      </div>
      <Pagination total={visibleUsers.length} page={Math.min(page, pageCount)} pageCount={pageCount} startIndex={startIndex} onPage={(next) => setPage(Math.min(pageCount, Math.max(1, next)))} label="users" />
    </> : <div className="cd-um-empty">
      <span className="cd-tile"><Glyph name="people" /></span>
      <strong>No users match these filters</strong>
      <span>Change the search or filters, or add a user above.</span>
      {filtersActive && <button className="cd-button is-small" type="button" onClick={clearFilters}>Clear filters</button>}
    </div>}
    <p className="cd-um-footnote"><Icon name="warning" size={14} />Users can be given the Approver or Administrator role. Deactivation is reversible; the signed-in user and the last active administrator cannot be deactivated.</p>

    {draft && <UserEditor key={draft.id} draft={draft} roleOptions={roleOptions} onCancel={() => setDraft(null)} onSave={saveEdit} />}
  </section>
}

// ---------------------------------------------------------------------------
// Page

function StatCard({ glyph, label, value, caption, share }) {
  return <article className="cd-card cd-um-stat">
    <div className="cd-kpi-head"><span className="cd-tile"><Glyph name={glyph} /></span><h2 className="cd-kpi-title">{label}</h2></div>
    <p className="cd-um-stat-value">{value}</p>
    <p className="cd-um-stat-caption">{caption}</p>
    {share !== undefined && <div className="cd-progress cd-um-stat-bar" role="presentation"><span style={{ width: `${Math.min(100, Math.max(0, share))}%` }} /></div>}
  </article>
}

export default function UserManagement({ users, roles, currentUser, onSaveUser, onDeactivateUser, onReactivateUser, onSaveRole, onSetRoleActive, onDeleteRole, onSavePrivileges }) {
  const [tab, setTab] = useState('roles')
  const [privilegeRoleId, setPrivilegeRoleId] = useState(roles[0]?.id)
  const tabRefs = useRef({})
  const roleNameRef = useRef(null)
  const usernameRef = useRef(null)
  const privilegesRef = useRef(null)
  const tabsId = useId()
  const activeCount = users.filter((user) => user.active).length
  const roleOf = (id) => roles.find((role) => role.id === id)
  const countFor = (roleId) => users.filter((user) => user.role === roleId)

  useEffect(() => {
    if (!roles.some((role) => role.id === privilegeRoleId)) setPrivilegeRoleId(roles[0]?.id)
  }, [roles, privilegeRoleId])

  function selectTab(id, focus = false) {
    setTab(id)
    if (focus) tabRefs.current[id]?.focus()
  }

  function onTabKeyDown(event) {
    const index = TABS.findIndex((item) => item.id === tab)
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (step) { event.preventDefault(); selectTab(TABS[(index + step + TABS.length) % TABS.length].id, true) }
    if (event.key === 'Home') { event.preventDefault(); selectTab(TABS[0].id, true) }
    if (event.key === 'End') { event.preventDefault(); selectTab(TABS.at(-1).id, true) }
  }

  function showPrivileges(roleId, scroll) {
    setPrivilegeRoleId(roleId)
    if (!scroll) return
    window.requestAnimationFrame(() => {
      privilegesRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
      document.getElementById('um-privileges-title')?.focus({ preventScroll: true })
    })
  }

  const approverRole = roleOf('approver')
  const adminRole = roleOf('admin')

  return <div id="user-management-page" className="cd-um">
    <h1 className="sr-only">User &amp; role management</h1>

    <div className="cd-um-stats">
      <StatCard glyph="people" label="Total accounts" value={users.length} caption={`${users.length - activeCount} inactive`} />
      <StatCard glyph="personCheck" label="Active users" value={activeCount} caption={`${users.length ? Math.round((activeCount / users.length) * 100) : 0}% of accounts`} share={users.length ? (activeCount / users.length) * 100 : 0} />
      <StatCard glyph="badge" label={approverRole?.name || 'Approvers'} value={countFor('approver').length} caption={`${countFor('approver').filter((user) => user.active).length} active`} />
      <StatCard glyph="shield" label={adminRole?.name || 'Administrators'} value={countFor('admin').length} caption={`${countFor('admin').filter((user) => user.active).length} active · at least 1 required`} />
    </div>

    <div className="cd-um-tabs" role="tablist" aria-label="User and role management sections" onKeyDown={onTabKeyDown}>
      {TABS.map((item) => <button key={item.id} ref={(element) => { tabRefs.current[item.id] = element }} type="button" role="tab" id={`${tabsId}-${item.id}-tab`} aria-controls={`${tabsId}-${item.id}-panel`} aria-selected={tab === item.id} tabIndex={tab === item.id ? 0 : -1} className="cd-um-tab" onClick={() => selectTab(item.id)}>
        <Glyph name={item.glyph} size={20} />{item.label}<span className="cd-um-tab-count">{item.id === 'roles' ? roles.length : users.length}</span>
      </button>)}
    </div>

    <div className="cd-um-panel cd-um-panel-roles" role="tabpanel" id={`${tabsId}-roles-panel`} aria-labelledby={`${tabsId}-roles-tab`} hidden={tab !== 'roles'}>
      <RoleDirectory roles={roles} users={users} selectedRoleId={privilegeRoleId} onSelectRole={showPrivileges} onSaveRole={onSaveRole} onSetRoleActive={onSetRoleActive} onDeleteRole={onDeleteRole} nameRef={roleNameRef} />
      <PrivilegeMatrix roles={roles} roleId={privilegeRoleId} onRoleChange={(id) => showPrivileges(id, false)} onSavePrivileges={onSavePrivileges} cardRef={privilegesRef} />
    </div>
    <div className="cd-um-panel cd-um-panel-users" role="tabpanel" id={`${tabsId}-users-panel`} aria-labelledby={`${tabsId}-users-tab`} hidden={tab !== 'users'}>
      <UserDirectory users={users} roles={roles} currentUser={currentUser} onSaveUser={onSaveUser} onDeactivateUser={onDeactivateUser} onReactivateUser={onReactivateUser} usernameRef={usernameRef} />
    </div>
  </div>
}
