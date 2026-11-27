// Roles and module privileges for the Coptech workspace.
// Privileges belong to a role, so every user with that role gets the same access.
// The prototype stores them in the browser; modules are not connected yet, so
// nothing is enforced until a backend reads these definitions.

export const MODULES = [
  { key: 'master-management', label: 'Master Management' },
  { key: 'procurement-planning', label: 'Copper Procurement Planning' },
  { key: 'lifting', label: 'Lifting' },
  { key: 'copper-pricing', label: 'Copper Pricing' },
  { key: 'ai', label: 'AI' },
  { key: 'price-linking', label: 'Price Linking' },
  { key: 'payment', label: 'Payment' },
  { key: 'sales', label: 'Sales' },
  { key: 'settlement', label: 'Settlement' },
  { key: 'notifications', label: 'Notifications & Alerts' },
  { key: 'reports', label: 'Reports' },
]

export const PERMISSIONS = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
]

/** Roles a user account can be given (sign-in depends on these two). */
export const ASSIGNABLE_ROLE_IDS = ['approver', 'admin']

function matrix(grant) {
  return Object.fromEntries(MODULES.map((module) => [module.key, Object.fromEntries(PERMISSIONS.map((permission) => [permission.key, grant(module, permission)]))]))
}

export const emptyPrivileges = () => matrix(() => false)
export const fullPrivileges = () => matrix(() => true)
export const viewOnlyPrivileges = () => matrix((module, permission) => permission.key === 'view')

export const SYSTEM_ROLES = [
  { id: 'approver', name: 'Approver', description: 'Reviews and approves procurement, pricing and payment decisions.', system: true, active: true, privileges: fullPrivileges() },
  { id: 'admin', name: 'Administrator', description: 'Manages workspace users, roles and configuration.', system: true, active: true, privileges: fullPrivileges() },
]

/** Fills in any module or permission missing from stored data, dropping unknown keys. */
export function normalizePrivileges(value) {
  return matrix((module, permission) => Boolean(value?.[module.key]?.[permission.key]))
}

export function countGranted(privileges) {
  return MODULES.reduce((total, module) => total + PERMISSIONS.filter((permission) => privileges?.[module.key]?.[permission.key]).length, 0)
}

export const TOTAL_PERMISSIONS = MODULES.length * PERMISSIONS.length

/**
 * Applies one checkbox change and keeps the matrix consistent:
 * create/edit/delete need view, and removing view removes the rest.
 */
export function togglePermission(privileges, moduleKey, permissionKey, checked) {
  const row = { ...privileges[moduleKey], [permissionKey]: checked }
  if (permissionKey === 'view' && !checked) PERMISSIONS.forEach((permission) => { row[permission.key] = false })
  if (permissionKey !== 'view' && checked) row.view = true
  return { ...privileges, [moduleKey]: row }
}

export function setRow(privileges, moduleKey, checked) {
  return { ...privileges, [moduleKey]: Object.fromEntries(PERMISSIONS.map((permission) => [permission.key, checked])) }
}

export function setColumn(privileges, permissionKey, checked) {
  return Object.fromEntries(MODULES.map((module) => {
    let row = { ...privileges[module.key] }
    if (permissionKey === 'view' && !checked) row = Object.fromEntries(PERMISSIONS.map((permission) => [permission.key, false]))
    else {
      row[permissionKey] = checked
      if (permissionKey !== 'view' && checked) row.view = true
    }
    return [module.key, row]
  }))
}
