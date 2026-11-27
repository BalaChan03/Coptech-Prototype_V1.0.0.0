// Company (workspace) details: one record for the Coptech workspace, shared by every
// user. Every field is mandatory; administrators and approvers must complete it
// before they can open the dashboard.
//
// The prototype keeps the record in this browser. Replace loadCompany/saveCompany
// with an API client that returns and accepts the same shape; keep validateCompany
// on both client and server.

export const COMPANY_STORAGE_KEY = 'coptech.prototype.company.v1'

export const COMPANY_FIELDS = ['name', 'email', 'phone', 'address', 'gstin']

export const LIMITS = {
  name: { min: 2, max: 120 },
  email: { max: 254 },
  address: { min: 10, max: 300 },
}

export const EMPTY_COMPANY = Object.freeze({ name: '', email: '', phone: '', address: '', gstin: '' })

// GST state / UT codes (CBIC). 97 = Other Territory, 99 = Centre Jurisdiction.
export const GST_STATES = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand',
  '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
  '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya',
  '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh',
  '24': 'Gujarat', '25': 'Daman & Diu', '26': 'Dadra & Nagar Haveli and Daman & Diu', '27': 'Maharashtra',
  '28': 'Andhra Pradesh (old)', '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu',
  '34': 'Puducherry', '35': 'Andaman & Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
  '97': 'Other Territory', '99': 'Centre Jurisdiction',
}

const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
const GSTIN_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[A-Za-z]{2,}$/

/** Collapses runs of spaces; keeps line breaks in the address. */
const tidy = (value) => String(value ?? '').replace(/[ \t]+/g, ' ').trim()
const tidyAddress = (value) => String(value ?? '').split(/\r?\n/).map((line) => line.replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join(', ')

/** GSTIN: uppercase, no spaces. */
export const normalizeGstin = (value) => String(value ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15)

/**
 * Indian phone number to its 10-digit national number. Accepts pasted forms such as
 * "+91 98765 43210", "091-98765-43210", "044 2345 6789" (STD code + number).
 */
export function nationalPhone(value) {
  let digits = String(value ?? '').replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  else if (digits.length === 13 && digits.startsWith('091')) digits = digits.slice(3)
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  return digits
}

/** "9876543210" -> "98765 43210" for display inside the +91 field. */
export function formatPhone(national) {
  const digits = String(national ?? '').replace(/\D/g, '').slice(0, 10)
  return digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits
}

/** Mod-36 check character used by the GST network. */
export function gstinCheckChar(first14) {
  let sum = 0
  for (let index = 0; index < 14; index += 1) {
    const value = GSTIN_ALPHABET.indexOf(first14[index])
    if (value < 0) return ''
    const product = value * (index % 2 === 0 ? 1 : 2)
    sum += Math.floor(product / 36) + (product % 36)
  }
  return GSTIN_ALPHABET[(36 - (sum % 36)) % 36]
}

/** Returns '' when the GSTIN is valid, otherwise a message. */
export function gstinError(raw) {
  const gstin = normalizeGstin(raw)
  if (!gstin) return 'Enter the company GSTIN.'
  if (gstin.length !== 15) return `GSTIN has 15 characters; ${gstin.length} entered.`
  if (!GSTIN_PATTERN.test(gstin)) return 'Check the GSTIN format: 2-digit state code, 10-character PAN, entity number, Z, check character.'
  if (!GST_STATES[gstin.slice(0, 2)]) return `${gstin.slice(0, 2)} is not a valid GST state code.`
  if (gstinCheckChar(gstin.slice(0, 14)) !== gstin[14]) return 'This GSTIN fails the check-character test. Re-check each character.'
  return ''
}

/** Derived, read-only facts shown under the GSTIN field. */
export function describeGstin(raw) {
  const gstin = normalizeGstin(raw)
  if (gstinError(gstin)) return null
  return { stateCode: gstin.slice(0, 2), state: GST_STATES[gstin.slice(0, 2)], pan: gstin.slice(2, 12) }
}

/** Trims and normalises user input into the stored shape. */
export function normalizeCompany(input) {
  return {
    name: tidy(input?.name),
    email: tidy(input?.email).toLowerCase(),
    phone: nationalPhone(input?.phone),
    address: tidyAddress(input?.address),
    gstin: normalizeGstin(input?.gstin),
  }
}

/** Field -> message for every invalid field; an empty object means valid. */
export function validateCompany(input) {
  const company = normalizeCompany(input)
  const errors = {}

  if (!company.name) errors.name = 'Enter the company name.'
  else if (company.name.length < LIMITS.name.min) errors.name = `Use at least ${LIMITS.name.min} characters.`
  else if (company.name.length > LIMITS.name.max) errors.name = `Keep the company name under ${LIMITS.name.max} characters.`

  if (!company.email) errors.email = 'Enter the company email address.'
  else if (company.email.length > LIMITS.email.max || !EMAIL_PATTERN.test(company.email)) errors.email = 'Enter a valid email address, e.g. accounts@company.com.'

  if (!company.phone) errors.phone = 'Enter the company phone number.'
  else if (!/^[2-9]\d{9}$/.test(company.phone)) errors.phone = 'Enter a 10-digit Indian number (mobile, or STD code + landline).'

  if (!company.address) errors.address = 'Enter the registered company address.'
  else if (company.address.length < LIMITS.address.min) errors.address = 'Enter the full address, including city and PIN code.'
  else if (company.address.length > LIMITS.address.max) errors.address = `Keep the address under ${LIMITS.address.max} characters.`

  const gst = gstinError(company.gstin)
  if (gst) errors.gstin = gst

  return errors
}

export const isCompanyComplete = (company) => Boolean(company) && Object.keys(validateCompany(company)).length === 0

export function loadCompany() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(COMPANY_STORAGE_KEY) || 'null')
    if (saved && typeof saved === 'object') {
      return { ...normalizeCompany(saved), updatedAt: typeof saved.updatedAt === 'string' ? saved.updatedAt : '', updatedBy: typeof saved.updatedBy === 'string' ? saved.updatedBy : '' }
    }
  } catch {
    // Unreadable storage: treat as not yet set up.
  }
  return null
}

export function storeCompany(company) {
  try {
    window.localStorage.setItem(COMPANY_STORAGE_KEY, JSON.stringify(company))
    return true
  } catch {
    return false
  }
}
