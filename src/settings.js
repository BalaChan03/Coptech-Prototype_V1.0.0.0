// System settings: login password expiry, the single sender mailbox, and mail templates.
// Stored in the browser for this prototype.

const STORAGE_KEY = 'coptech.settings.v1'

export const PLACEHOLDERS = [
  { key: 'user_name', label: 'User name', sample: 'Ravi Kumar' },
  { key: 'company_name', label: 'Company', sample: 'Coptech' },
  { key: 'login_url', label: 'Login link', sample: 'https://app.coptech.in/login' },
  { key: 'reset_link', label: 'Reset link', sample: 'https://app.coptech.in/reset/9f3a' },
  { key: 'expiry_days', label: 'Days left', sample: '7' },
  { key: 'supplier_name', label: 'Supplier', sample: 'Chile Copper Ltd' },
  { key: 'booking_no', label: 'Booking no.', sample: 'BK-2026-0142' },
  { key: 'contract_end', label: 'Contract end', sample: '31 Dec 2026' },
]

export const DEFAULT_TEMPLATES = [
  { id: 'welcome', name: 'Welcome / new account', description: 'Sent when an administrator creates a user.', enabled: true,
    subject: 'Welcome to {{company_name}}, {{user_name}}',
    body: 'Hi {{user_name}},\n\nYour {{company_name}} account is ready. Sign in here:\n{{login_url}}\n\nYou will be asked to set a new password on first sign-in.\n\nRegards,\n{{company_name}} team' },
  { id: 'reset', name: 'Password reset', description: 'Sent when a user asks to reset their password.', enabled: true,
    subject: 'Reset your {{company_name}} password',
    body: 'Hi {{user_name}},\n\nUse the link below to choose a new password:\n{{reset_link}}\n\nIf you did not ask for this, you can ignore this email.\n\nRegards,\n{{company_name}} team' },
  { id: 'expiry', name: 'Password expiry reminder', description: 'Sent before a login password expires.', enabled: true,
    subject: 'Your password expires in {{expiry_days}} days',
    body: 'Hi {{user_name}},\n\nYour {{company_name}} password will expire in {{expiry_days}} days. Sign in and change it to avoid being locked out:\n{{login_url}}\n\nRegards,\n{{company_name}} team' },
  { id: 'booking', name: 'Booking confirmation', description: 'Sent to the supplier when a booking is confirmed.', enabled: true,
    subject: 'Booking {{booking_no}} confirmed',
    body: 'Dear {{supplier_name}},\n\nWe confirm booking {{booking_no}}. Please acknowledge this email.\n\nRegards,\n{{company_name}}' },
  { id: 'contract', name: 'Contract expiry alert', description: 'Sent to the team before a supplier contract ends.', enabled: false,
    subject: 'Contract with {{supplier_name}} ends on {{contract_end}}',
    body: 'Hi {{user_name}},\n\nThe contract with {{supplier_name}} ends on {{contract_end}}. Please review and renew it.\n\nRegards,\n{{company_name}}' },
]

export const DEFAULT_SETTINGS = {
  password: { expiryDays: 90, reminderDays: 7 },
  email: { host: '', port: '587', security: 'starttls', username: '', password: '', senderName: 'Coptech', senderEmail: '', replyTo: '', verifiedAt: '' },
  templates: DEFAULT_TEMPLATES,
}

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (saved) {
      const savedTemplates = Array.isArray(saved.templates) ? saved.templates : []
      return {
        password: { ...DEFAULT_SETTINGS.password, ...saved.password },
        email: { ...DEFAULT_SETTINGS.email, ...saved.email },
        templates: DEFAULT_TEMPLATES.map((template) => ({ ...template, ...savedTemplates.find((item) => item.id === template.id) })),
      }
    }
  } catch { /* use defaults */ }
  return structuredClone(DEFAULT_SETTINGS)
}

export function storeSettings(settings) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)) } catch { /* storage unavailable */ }
}

/** Replaces {{placeholders}} with sample values (for the preview). */
export function fillSample(text) {
  return String(text ?? '').replace(/\{\{(\w+)\}\}/g, (match, key) => PLACEHOLDERS.find((item) => item.key === key)?.sample ?? match)
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function validateEmailConfig(email) {
  const errors = {}
  if (!email.host.trim()) errors.host = 'Enter the SMTP server, e.g. smtp.office365.com.'
  const port = Number(email.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) errors.port = 'Enter a port between 1 and 65535.'
  if (!email.username.trim()) errors.username = 'Enter the mailbox username.'
  if (!email.password) errors.password = 'Enter the mailbox password or app password.'
  if (!EMAIL_PATTERN.test(email.senderEmail.trim())) errors.senderEmail = 'Enter a valid sender email, e.g. noreply@company.com.'
  if (email.replyTo.trim() && !EMAIL_PATTERN.test(email.replyTo.trim())) errors.replyTo = 'Enter a valid reply-to email or leave it blank.'
  return errors
}
