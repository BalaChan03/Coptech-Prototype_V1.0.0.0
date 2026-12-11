// Supplier master: question definitions, validation, formatting and storage.
//
// Every question drives both the guided "add supplier" flow and the review / detail
// views, so a new field is added here once. The prototype stores suppliers in this
// browser; replace loadSuppliers / storeSuppliers with an API client that returns the
// same record shape, and run validateSupplier on the server as well.

export const SUPPLIER_STORAGE_KEY = 'coptech.prototype.suppliers.v1'
// v2: draft shape changed (structured address, rate schedules). Older drafts are ignored.
export const SUPPLIER_DRAFT_KEY = 'coptech.prototype.supplier-draft.v2'

export const SECTIONS = [
  { id: 'supplier', label: 'Supplier', icon: 'building', summary: 'Who the supplier is' },
  { id: 'contact', label: 'Contact', icon: 'userCircle', summary: 'How to reach them' },
  { id: 'contract', label: 'Contract', icon: 'file', summary: 'Period, currency and quantities' },
  { id: 'terms', label: 'Booking & lifting', icon: 'receipt', summary: 'Deposit, arrangement and penalties' },
  { id: 'charges', label: 'Charges & pricing', icon: 'trend', summary: 'Tax, freight, godown, transaction, premium' },
]

export const SUPPLIER_TYPES = [
  { value: 'domestic', label: 'Domestic', hint: 'Based in India' },
  { value: 'international', label: 'International', hint: 'Based outside India' },
]

export const STATUSES = [
  { value: 'active', label: 'Active', hint: 'Available for new bookings' },
  { value: 'on-hold', label: 'On hold', hint: 'Visible, but no new bookings' },
  { value: 'inactive', label: 'Inactive', hint: 'Hidden from new bookings' },
]

export const CURRENCIES = [
  { value: 'USD', label: 'USD', hint: 'US dollar' },
  { value: 'INR', label: 'INR', hint: 'Indian rupee' },
  { value: 'EUR', label: 'EUR', hint: 'Euro' },
  { value: 'GBP', label: 'GBP', hint: 'Pound sterling' },
]

export const UNITS = [
  { value: 'MT', label: 'MT', hint: 'Metric tonne' },
  { value: 'KG', label: 'KG', hint: 'Kilogram' },
  { value: 'LB', label: 'LB', hint: 'Pound' },
]

export const LME_CALENDARS = [
  { value: 'lme', label: 'LME (London)', hint: 'LME trading days; UK bank holidays excluded' },
  { value: 'lme-india', label: 'LME + India', hint: 'Also skips Indian bank holidays' },
]

/** Price units offered on freight, godown, conversion cost, premium and multiplication factor. */
export const PRICE_UNITS = ['USD/MT', 'INR/MT']

const money = (draft) => draft.currency || 'currency'
const perMt = (draft) => `${money(draft)}/MT`

/**
 * Question types:
 *   text, code, email, phone, choice, date
 *   address  – line1, line2, city, state, postalCode, country, all on one screen
 *   number   – { unit, decimals, min, max, allowNegative, optional }
 *   amount   – value + unit (USD/MT | INR/MT)
 *   schedule – unit + date-wise rows [{ from, value }]; a row applies from its date until the next row
 *   rolling  – optional charge per MT over a rolling window (today → today + 3 months).
 *              The window is never stored; it is recalculated from the current date wherever shown.
 *   formula  – fixed calculation, shown for confirmation (nothing to enter)
 */
export const QUESTIONS = [
  { key: 'code', section: 'supplier', label: 'Supplier code', type: 'code', question: 'What is the supplier code?', help: 'A unique code used on bookings and reports. Letters, numbers and hyphens.', placeholder: 'e.g. SUP-0004' },
  { key: 'name', section: 'supplier', label: 'Supplier name', type: 'text', min: 2, max: 120, question: 'What is the supplier’s registered name?', help: 'Use the legal name as it appears on contracts and invoices.', placeholder: 'e.g. Konkan Metals Pvt Ltd', autoComplete: 'organization' },
  { key: 'type', section: 'supplier', label: 'Supplier type', type: 'choice', options: SUPPLIER_TYPES, question: 'Is this a domestic or an international supplier?', help: 'Domestic suppliers are based in India; international suppliers are based outside India.' },
  { key: 'status', section: 'supplier', label: 'Status', type: 'choice', options: STATUSES, question: 'What is the supplier’s status?', help: 'Only active suppliers can be used for new bookings.' },

  { key: 'contactPerson', section: 'contact', label: 'Contact person', type: 'text', min: 2, max: 80, question: 'Who is the main contact person?', help: 'The person who handles bookings and contract queries.', placeholder: 'Full name', autoComplete: 'name' },
  { key: 'contactNumber', section: 'contact', label: 'Contact number', type: 'phone', question: 'What is their contact number?', help: 'Include the country code for overseas numbers, e.g. +65 6123 4567. Indian numbers can be entered as 10 digits.', placeholder: '+91 98765 43210' },
  { key: 'email', section: 'contact', label: 'Email address', type: 'email', question: 'What is their email address?', help: 'Booking confirmations and statements are sent here.', placeholder: 'name@supplier.com' },
  { key: 'address', section: 'contact', label: 'Address', type: 'address', question: 'What is the supplier’s address?', help: 'Fill in each part of the registered address. Press Enter to continue when done.' },

  { key: 'contractStart', section: 'contract', label: 'Contract start date', type: 'date', question: 'When does the contract start?', help: 'The first day bookings can be made against this contract.' },
  { key: 'contractEnd', section: 'contract', label: 'Contract end date', type: 'date', question: 'When does the contract end?', help: 'Must be after the start date.' },
  { key: 'currency', section: 'contract', label: 'Currency', type: 'choice', options: CURRENCIES, question: 'Which currency is the contract in?', help: 'Used for the security deposit and discounts. Charges and pricing each have their own USD/MT or INR/MT unit.' },
  { key: 'uom', section: 'contract', label: 'Unit of measurement', type: 'choice', options: UNITS, question: 'Which unit of measurement does the supplier use?', help: 'The supplier’s trading unit. Contract quantities are always in MT.' },
  { key: 'lmeCalendar', section: 'contract', label: 'LME holiday calendar', type: 'choice', options: LME_CALENDARS, question: 'Which LME holiday calendar applies?', help: 'Pricing and quotation periods skip the holidays in this calendar.' },
  { key: 'annualQty', section: 'contract', label: 'Annual contract quantity', type: 'number', unit: () => 'MT', decimals: 3, min: 0.001, max: 10_000_000, question: 'What is the annual contract quantity?', help: 'Total MT committed for the contract year.', placeholder: 'e.g. 2400' },
  { key: 'annualDiscount', section: 'contract', label: 'Annual contract quantity discount', type: 'number', unit: perMt, decimals: 2, min: 0, max: 1_000_000, question: 'What discount applies on the annual contract quantity?', help: 'Discount per MT. Enter 0 if there is no annual discount.', placeholder: '0.00' },
  { key: 'monthlyDiscount', section: 'contract', label: 'Monthly contract quantity discount', type: 'number', unit: perMt, decimals: 2, min: 0, max: 1_000_000, question: 'What discount applies on the monthly contract quantity?', help: 'Discount per MT. Enter 0 if there is no monthly discount.', placeholder: '0.00' },
  { key: 'multiplicationFactor', section: 'contract', label: 'Multiplication factor', type: 'schedule', decimals: 4, min: 0.0001, max: 1_000_000, question: 'What multiplication factor applies, and from which dates?', help: 'Add a row for each date the factor changes. Each value applies from its date until the next one.' },

  { key: 'securityDeposit', section: 'terms', label: 'Security deposit per booking', type: 'number', unit: () => 'INR / booking', decimals: 2, min: 0, max: 1_000_000_000, question: 'What security deposit is paid for each booking?', help: 'The SD amount collected every time a booking is made.', placeholder: '0.00' },
  { key: 'financialArrangement', section: 'terms', label: 'FA charges per lifting', type: 'number', unit: () => 'INR / lifting', decimals: 2, min: 0, max: 1_000_000_000, question: 'How much are the FA charges?', help: 'The FA charge in INR for each lifting, e.g. 40000.', placeholder: 'e.g. 40000' },
  { key: 'carryForwardPenalty', section: 'terms', label: 'Carry forward penalty', type: 'number', prefix: '$', unit: () => 'per MT', decimals: 2, min: 0, max: 100_000_000, question: 'What is the penalty for carrying quantity forward?', help: 'The CF penalty in US dollars per MT when quantity not lifted in its period is carried forward, e.g. $25 per MT.', placeholder: '25.00' },
  { key: 'backwardation', section: 'terms', label: 'Backwardation charge', type: 'rolling', optional: true, unit: perMt, decimals: 2, max: 1_000_000, question: 'Is there a backwardation charge?', help: 'Optional. Leave blank if none. It always applies from today to 3 months ahead, and the dates move forward every day.' },
  { key: 'interest', section: 'terms', label: 'Interest rate', type: 'number', unit: () => '% p.a.', decimals: 2, min: 0, max: 100, question: 'What interest rate applies?', help: 'Annual interest rate. Enter 0 if no interest is charged.', placeholder: 'e.g. 9.5' },

  { key: 'taxPercent', section: 'charges', label: 'Tax', type: 'number', unit: () => '%', decimals: 2, min: 0, max: 100, question: 'What tax percentage applies?', help: 'For example 18 for 18% GST.', placeholder: 'e.g. 18' },
  { key: 'freight', section: 'charges', label: 'Freight charges', type: 'amount', decimals: 2, min: 0, max: 10_000_000, question: 'What are the freight charges?', help: 'Charged per MT, in USD.', placeholder: '0.00' },
  { key: 'godown', section: 'charges', label: 'Godown charges', type: 'amount', decimals: 2, min: 0, max: 10_000_000, question: 'What are the godown (warehouse) charges?', help: 'Charged per MT, in USD.', placeholder: '0.00' },
  { key: 'transactionCost', section: 'charges', label: 'Transaction cost', type: 'number', unit: () => 'USD/MT', decimals: 2, min: 0, max: 10_000_000, question: 'What is the transaction cost?', help: 'Charged per MT, in USD.', placeholder: '0.00' },
  { key: 'premium', section: 'charges', label: 'Premium', type: 'schedule', decimals: 2, min: -10_000_000, max: 10_000_000, allowNegative: true, question: 'What premium does the supplier charge, and from which dates?', help: 'Premium over the LME price. Use a negative value for a discount. Each value applies from its date until the next one.' },
]

export const QUESTION_BY_KEY = Object.fromEntries(QUESTIONS.map((question) => [question.key, question]))

export const emptyAddress = (country = 'India') => ({ line1: '', line2: '', city: '', state: '', postalCode: '', country })
/** The multiplication factor is a plain number: no currency, no unit. */
export const isUnitless = (question) => question?.key === 'multiplicationFactor'
const unitSuffix = (question, unit) => (isUnitless(question) ? '' : ` ${unit}`)
const emptySchedule = (from = '') => ({ unit: 'USD/MT', rows: [{ from, value: '' }] })

export function emptyDraft() {
  return {
    code: '', name: '', type: '', status: 'active',
    contactPerson: '', contactNumber: '', email: '', address: emptyAddress(),
    contractStart: '', contractEnd: '', currency: 'USD', uom: 'MT', lmeCalendar: 'lme',
    annualQty: '', annualDiscount: '', monthlyDiscount: '', multiplicationFactor: { unit: '', rows: [{ from: '', value: '1' }] },
    securityDeposit: '', financialArrangement: '', carryForwardPenalty: '', backwardation: '', interest: '',
    taxPercent: '', freight: { value: '', unit: 'USD/MT' }, godown: { value: '', unit: 'USD/MT' }, transactionCost: '', premium: emptySchedule(),
  }
}

/** FA is not a stored number: it is computed at lifting from this formula. */
export const FA_FORMULA = 'provisional-price-x-quantity'
export const FA_FORMULA_LABEL = 'Provisional price × Quantity lifted'
export const calculateFa = (provisionalPrice, quantity) => {
  const price = parseNumber(provisionalPrice)
  const qty = parseNumber(quantity)
  return Number.isFinite(price) && Number.isFinite(qty) ? price * qty : Number.NaN
}

// --- Parsing helpers ----------------------------------------------------------

const tidy = (value) => String(value ?? '').replace(/[ \t]+/g, ' ').trim()
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[A-Za-z]{2,}$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export const normalizeCode = (value) => String(value ?? '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20)

/** Phone to E.164 (+CC…). A bare 10-digit Indian mobile/landline gets +91. */
export function normalizePhone(value) {
  const raw = String(value ?? '').trim()
  let digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  if (raw.startsWith('+')) return `+${digits}`
  if (raw.startsWith('00')) return `+${digits.slice(2)}`
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length === 10) return `+91${digits}`
  return `+${digits}`
}

export function formatPhone(e164) {
  if (!e164) return ''
  if (e164.startsWith('+91') && e164.length === 13) return `+91 ${e164.slice(3, 8)} ${e164.slice(8)}`
  // Country-code lengths vary (1–3 digits), so other countries are shown unsplit.
  return e164
}

/** Number from user text: commas removed. Returns NaN for blanks. */
export function parseNumber(value) {
  const text = String(value ?? '').replace(/,/g, '').trim()
  if (text === '' || text === '-' || text === '.') return Number.NaN
  return /^-?\d*\.?\d*$/.test(text) ? Number(text) : Number.NaN
}

const decimalsOf = (value) => (String(value ?? '').replace(/,/g, '').split('.')[1] || '').length
const isBlank = (value) => String(value ?? '').trim() === ''

function numberError(text, { min = 0, max = Number.MAX_SAFE_INTEGER, decimals = 2, allowNegative = false, unitLabel = '' } = {}) {
  const value = parseNumber(text)
  if (isBlank(text)) return 'Enter a value.'
  if (!Number.isFinite(value)) return 'Enter a number, e.g. 1250.50.'
  if (!allowNegative && value < 0) return 'Enter zero or a positive number.'
  if (decimalsOf(text) > decimals) return `Use up to ${decimals} decimal place${decimals === 1 ? '' : 's'}.`
  if (value < min) return min > 0 && min < 1 ? 'Enter a value greater than zero.' : `Enter at least ${min}${unitLabel ? ` ${unitLabel}` : ''}.`
  if (value > max) return `Enter at most ${max.toLocaleString('en-IN')}${unitLabel ? ` ${unitLabel}` : ''}.`
  return ''
}

const isDate = (value) => DATE_PATTERN.test(value || '') && !Number.isNaN(new Date(`${value}T00:00:00`).getTime())
const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1)

export const BW_WINDOW_MONTHS = 3
const isoDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export const todayIso = () => isoDate(new Date())

/**
 * Backwardation window: today → same day 3 months ahead (clamped to month end, e.g.
 * 30 Nov → 28 Feb). Computed from the clock every time, so it rolls forward daily.
 */
export function backwardationWindow(today = new Date()) {
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const target = new Date(from.getFullYear(), from.getMonth() + BW_WINDOW_MONTHS, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  const to = new Date(target.getFullYear(), target.getMonth(), Math.min(from.getDate(), lastDay))
  return { from: isoDate(from), to: isoDate(to) }
}

// --- Rate schedules ----------------------------------------------------------------

const sortRows = (rows) => [...rows].sort((a, b) => (a.from || '').localeCompare(b.from || ''))

/** The row in force on `date` (latest row starting on or before it); else the first upcoming row. */
export function scheduleEntryOn(schedule, date = todayIso()) {
  const rows = sortRows((schedule?.rows || []).filter((row) => isDate(row.from)))
  if (!rows.length) return null
  const current = rows.filter((row) => row.from <= date).at(-1)
  return current ? { ...current, upcoming: false } : { ...rows[0], upcoming: true }
}

// --- Validation -----------------------------------------------------------------

function addressError(address, draft) {
  const value = address && typeof address === 'object' ? address : {}
  const domestic = draft.type !== 'international'
  if (tidy(value.line1).length < 3) return 'Enter the building and street (address line 1).'
  if (tidy(value.line1).length > 120 || tidy(value.line2).length > 120) return 'Keep each address line under 120 characters.'
  if (tidy(value.city).length < 2) return 'Enter the city.'
  if (domestic && tidy(value.state).length < 2) return 'Enter the state.'
  const postal = tidy(value.postalCode)
  if (!postal) return domestic ? 'Enter the 6-digit PIN code.' : 'Enter the postal code.'
  if (domestic && !/^[1-9]\d{5}$/.test(postal)) return 'An Indian PIN code has 6 digits and does not start with 0.'
  if (!domestic && !/^[A-Za-z0-9][A-Za-z0-9 -]{1,9}$/.test(postal)) return 'Enter a valid postal code (2–10 letters or numbers).'
  if (tidy(value.country).length < 2) return 'Enter the country.'
  return ''
}

function scheduleError(question, schedule, draft) {
  if (!schedule || (!isUnitless(question) && !PRICE_UNITS.includes(schedule.unit))) return 'Choose USD/MT or INR/MT.'
  const rows = schedule.rows || []
  if (!rows.length) return 'Add at least one date and value.'
  const seen = new Set()
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]
    const label = rows.length > 1 ? `Row ${index + 1}: ` : ''
    if (!isDate(row.from)) return label ? `${label}choose the “from” date.` : 'Choose the “from” date.'
    if (seen.has(row.from)) return `${label}two rows start on ${formatDate(row.from)}. Use one row per date.`
    seen.add(row.from)
    if (isDate(draft.contractStart) && row.from < draft.contractStart) return `${label}the date must be on or after the contract start (${formatDate(draft.contractStart)}).`
    if (isDate(draft.contractEnd) && row.from > draft.contractEnd) return `${label}the date must be on or before the contract end (${formatDate(draft.contractEnd)}).`
    const amount = numberError(row.value, { min: question.min, max: question.max, decimals: question.decimals, allowNegative: question.allowNegative })
    if (amount) return `${label}${rows.length > 1 ? lowerFirst(amount) : amount}`
  }
  return ''
}

/**
 * Returns '' or the error for one question. `context.suppliers` / `context.editingId`
 * enable the uniqueness check on the code.
 */
export function validateQuestion(question, draft, context = {}) {
  const value = draft[question.key]
  switch (question.type) {
    case 'code': {
      const code = normalizeCode(value)
      if (!code) return 'Enter a supplier code.'
      if (!/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(code)) return 'Use 2–20 letters, numbers or hyphens, starting with a letter or number.'
      const clash = (context.suppliers || []).find((supplier) => supplier.code === code && supplier.id !== context.editingId)
      if (clash) return `${code} is already used by ${clash.name}.`
      return ''
    }
    case 'text': {
      const text = tidy(value)
      if (!text) return `Enter the ${question.label.toLowerCase()}.`
      if (text.length < question.min) return `Use at least ${question.min} characters.`
      if (text.length > question.max) return `Keep it under ${question.max} characters.`
      return ''
    }
    case 'address':
      return addressError(value, draft)
    case 'email': {
      const email = tidy(value).toLowerCase()
      if (!email) return 'Enter an email address.'
      return EMAIL_PATTERN.test(email) && email.length <= 254 ? '' : 'Enter a valid email address, e.g. name@supplier.com.'
    }
    case 'phone': {
      const phone = normalizePhone(value)
      if (!phone) return 'Enter a contact number.'
      if (!/^\+[1-9]\d{6,14}$/.test(phone)) return 'Enter a valid number with country code, e.g. +91 98765 43210.'
      if (phone.startsWith('+91') && !/^\+91[2-9]\d{9}$/.test(phone)) return 'Indian numbers have 10 digits after +91.'
      return ''
    }
    case 'choice':
      return question.options.some((option) => option.value === value) ? '' : 'Choose one option.'
    case 'date': {
      if (!value) return `Choose the ${question.label.toLowerCase()}.`
      if (!isDate(value)) return 'Enter a valid date.'
      if (question.key === 'contractEnd' && isDate(draft.contractStart) && value <= draft.contractStart) return 'The end date must be after the start date.'
      return ''
    }
    case 'number':
      if (question.optional && isBlank(value)) return ''
      return numberError(value, { min: question.min, max: question.max, decimals: question.decimals, allowNegative: question.allowNegative, unitLabel: question.unit?.(draft) })
    case 'amount':
      if (!value) return 'Enter the amount in USD/MT.'
      return numberError(value.value, { min: question.min, max: question.max, decimals: question.decimals })
    case 'schedule':
      return scheduleError(question, value, draft)
    case 'rolling':
      return isBlank(value) ? '' : numberError(value, { min: 0, max: question.max, decimals: question.decimals })
    case 'formula':
      return value === FA_FORMULA ? '' : 'The FA formula is missing.'
    default:
      return ''
  }
}

export function validateSupplier(draft, context) {
  const errors = {}
  QUESTIONS.forEach((question) => {
    const error = validateQuestion(question, draft, context)
    if (error) errors[question.key] = error
  })
  return errors
}

/** Draft (strings) -> stored record (numbers, normalised text). */
export function normalizeSupplier(draft) {
  const num = (value) => Number(parseNumber(value))
  const address = draft.address || {}
  const schedule = (value) => ({ unit: value.unit, rows: sortRows(value.rows).map((row) => ({ from: row.from, value: num(row.value) })) })
  return {
    code: normalizeCode(draft.code),
    name: tidy(draft.name),
    type: draft.type,
    status: draft.status,
    contactPerson: tidy(draft.contactPerson),
    contactNumber: normalizePhone(draft.contactNumber),
    email: tidy(draft.email).toLowerCase(),
    address: {
      line1: tidy(address.line1), line2: tidy(address.line2), city: tidy(address.city), state: tidy(address.state),
      postalCode: tidy(address.postalCode).toUpperCase(), country: draft.type === 'domestic' ? 'India' : tidy(address.country),
    },
    contractStart: draft.contractStart,
    contractEnd: draft.contractEnd,
    currency: draft.currency,
    uom: draft.uom,
    lmeCalendar: draft.lmeCalendar,
    annualQty: num(draft.annualQty),
    annualDiscount: num(draft.annualDiscount),
    monthlyDiscount: num(draft.monthlyDiscount),
    multiplicationFactor: schedule(draft.multiplicationFactor),
    securityDeposit: num(draft.securityDeposit),
    financialArrangement: num(draft.financialArrangement),
    carryForwardPenalty: num(draft.carryForwardPenalty),
    backwardation: isBlank(draft.backwardation) ? null : num(draft.backwardation),
    interest: num(draft.interest),
    taxPercent: num(draft.taxPercent),
    freight: { value: num(draft.freight.value), unit: 'USD/MT' },
    godown: { value: num(draft.godown.value), unit: 'USD/MT' },
    transactionCost: num(draft.transactionCost),
    premium: schedule(draft.premium),
  }
}

/** Stored record -> editable draft (strings). Records are migrated on load, so shapes are current. */
export function toDraft(record) {
  const base = emptyDraft()
  if (!record) return base
  const str = (value) => (value === null || value === undefined || Number.isNaN(value) ? '' : String(value))
  const schedule = (value, fallback) => value && Array.isArray(value.rows) ? { unit: PRICE_UNITS.includes(value.unit) ? value.unit : 'USD/MT', rows: value.rows.length ? value.rows.map((row) => ({ from: row.from || '', value: str(row.value) })) : fallback.rows } : fallback
  const amount = (value) => ({ value: str(value?.value), unit: 'USD/MT' })
  return {
    ...base,
    ...Object.fromEntries(['code', 'name', 'type', 'status', 'contactPerson', 'email', 'contractStart', 'contractEnd', 'currency', 'uom', 'lmeCalendar'].map((key) => [key, record[key] ?? base[key]])),
    contactNumber: formatPhone(record.contactNumber),
    address: { ...emptyAddress(record.type === 'international' ? '' : 'India'), ...(record.address && typeof record.address === 'object' ? record.address : {}) },
    annualQty: str(record.annualQty),
    annualDiscount: str(record.annualDiscount),
    monthlyDiscount: str(record.monthlyDiscount),
    multiplicationFactor: schedule(record.multiplicationFactor, base.multiplicationFactor),
    securityDeposit: str(record.securityDeposit),
    financialArrangement: Number.isFinite(Number(record.financialArrangement)) ? str(record.financialArrangement) : '',
    carryForwardPenalty: str(record.carryForwardPenalty),
    backwardation: str(record.backwardation),
    interest: str(record.interest),
    taxPercent: str(record.taxPercent),
    freight: amount(record.freight),
    godown: amount(record.godown),
    // Older records kept a dated conversion cost; a USD one carries over as the transaction cost.
    transactionCost: record.transactionCost !== undefined && record.transactionCost !== null ? str(record.transactionCost) : record.conversionCost?.unit === 'USD/MT' ? str(scheduleEntryOn(record.conversionCost)?.value) : '',
    premium: schedule(record.premium, base.premium),
  }
}

// --- Display ----------------------------------------------------------------------

const optionLabel = (options, value) => options.find((option) => option.value === value)?.label || ''

export function formatAmount(value, decimals = 2) {
  const number = parseNumber(value)
  if (!Number.isFinite(number)) return ''
  return number.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

export function formatDate(value) {
  if (!isDate(value)) return ''
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function formatAddress(address, separator = ', ') {
  if (!address || typeof address !== 'object') return ''
  const cityLine = [address.city, [address.state, address.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return [address.line1, address.line2, cityLine, address.country].map((part) => tidy(part)).filter(Boolean).join(separator)
}

/** "95.00 USD/MT from 01 Apr 2026" for the rate in force today. */
export function formatScheduleCurrent(question, schedule) {
  const entry = scheduleEntryOn(schedule)
  if (!entry) return ''
  const amount = formatAmount(entry.value, question.decimals)
  return amount ? `${amount}${unitSuffix(question, schedule.unit)}` : ''
}

/**
 * Human-readable answer for a question, from a draft or a stored record.
 * `full` lists every schedule row (detail view); otherwise the current rate and a count.
 */
export function displayAnswer(question, source, { full = false } = {}) {
  const value = source[question.key]
  switch (question.type) {
    case 'choice': return optionLabel(question.options, value)
    case 'phone': return formatPhone(normalizePhone(value))
    case 'date': return formatDate(value)
    case 'code': return normalizeCode(value)
    case 'address': return formatAddress(value, ', ')
    case 'formula': return FA_FORMULA_LABEL
    case 'number': {
      const amount = formatAmount(value, question.decimals)
      if (!amount) return question.optional ? 'Not set' : ''
      const unit = question.unit(source)
      if (question.prefix) return `${question.prefix}${amount} ${unit}`
      return unit.startsWith('%') ? `${amount}${unit}` : `${amount} ${unit}`
    }
    case 'amount': {
      const amount = formatAmount(value?.value, question.decimals)
      return amount ? `${amount} USD/MT` : ''
    }
    case 'schedule': {
      const rows = sortRows((value?.rows || []).filter((row) => isDate(row.from) && !isBlank(row.value)))
      if (!rows.length) return ''
      if (full) return rows.map((row) => `From ${formatDate(row.from)}: ${formatAmount(row.value, question.decimals)}${unitSuffix(question, value.unit)}`).join('\n')
      const entry = scheduleEntryOn({ rows })
      const head = `${formatAmount(entry.value, question.decimals)}${unitSuffix(question, value.unit)}${entry.upcoming ? ` from ${formatDate(entry.from)}` : ''}`
      return rows.length > 1 ? `${head} · ${rows.length} dates` : head
    }
    case 'rolling': {
      if (isBlank(value) || value === null) return 'None'
      const amount = formatAmount(value, question.decimals)
      if (!amount) return ''
      const window = backwardationWindow()
      return `${amount} ${question.unit(source)} · ${formatDate(window.from)} – ${formatDate(window.to)}`
    }
    default: return tidy(value)
  }
}

export const supplierTypeLabel = (value) => optionLabel(SUPPLIER_TYPES, value)
export const statusLabel = (value) => optionLabel(STATUSES, value)

/** Days from today until the contract ends (negative once it has ended). */
export function daysUntil(dateText, today = new Date()) {
  if (!isDate(dateText)) return null
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((new Date(`${dateText}T00:00:00`) - start) / 86_400_000)
}

export function nextSupplierCode(suppliers) {
  const highest = suppliers.reduce((max, supplier) => {
    const match = /^SUP-(\d+)$/.exec(supplier.code)
    return match ? Math.max(max, Number(match[1])) : max
  }, 0)
  return `SUP-${String(highest + 1).padStart(4, '0')}`
}

// --- Storage & migration ---------------------------------------------------------

/** Best-effort split of an old one-box address; city/state may need filling in on edit. */
function migrateAddress(text) {
  const lines = String(text || '').split('\n').map((line) => line.trim().replace(/,+$/, '')).filter(Boolean)
  const all = lines.join(', ')
  const pin = /\b([1-9]\d{5})\b/.exec(all)?.[1] || ''
  return { line1: lines[0] || '', line2: lines.slice(1).join(', '), city: '', state: '', postalCode: pin, country: /india/i.test(all) || pin ? 'India' : '' }
}

/**
 * Upgrades records saved by earlier prototype versions:
 *  - supplier type → domestic / international (importer → international)
 *  - one-box address → structured address
 *  - { value, basis } terms → plain numbers; interest { value, from, to } → rate
 *  - FA number → formula; backwardation { applicable, value } → optional number
 *  - freight / godown numbers → { value, unit: 'USD/MT' }
 *  - premium / multiplication factor numbers → one-row schedules from the contract start
 */
function migrateRecord(record) {
  const amount = (value) => (value && typeof value === 'object' ? Number(value.value) || 0 : value)
  const next = { ...record }
  if (!['domestic', 'international'].includes(record.type)) next.type = record.type === 'importer' ? 'international' : 'domestic'
  if (typeof record.address === 'string') next.address = migrateAddress(record.address)
  ;['annualDiscount', 'monthlyDiscount', 'carryForwardPenalty'].forEach((key) => { next[key] = amount(record[key]) })
  if (record.interest && typeof record.interest === 'object') next.interest = record.interest.applicable === false ? 0 : amount(record.interest)
  if (record.backwardation && typeof record.backwardation === 'object') next.backwardation = record.backwardation.applicable === false ? null : Number(record.backwardation.value) || 0
  next.financialArrangement = Number.isFinite(Number(record.financialArrangement)) && record.financialArrangement !== '' && record.financialArrangement !== null ? Number(record.financialArrangement) : 40000
  ;['freight', 'godown'].forEach((key) => { if (typeof record[key] === 'number') next[key] = { value: record[key], unit: 'USD/MT' } })
  const premiumUnit = record.currency === 'INR' ? 'INR/MT' : 'USD/MT'
  if (typeof record.premium === 'number') next.premium = { unit: premiumUnit, rows: [{ from: record.contractStart, value: record.premium }] }
  if (typeof record.multiplicationFactor === 'number') next.multiplicationFactor = { unit: 'USD/MT', rows: [{ from: record.contractStart, value: record.multiplicationFactor }] }
  return next
}

const SEED_AUTHOR = 'System (sample data)'
const SEED_SUPPLIERS = [
  { id: 'sup-1', code: 'SUP-0001', name: 'Konkan Metals Pvt Ltd', type: 'domestic', status: 'active', contactPerson: 'Rahul Deshmukh', contactNumber: '+919822012345', email: 'rahul.d@konkanmetals.example', address: { line1: 'Plot 14, MIDC Industrial Area', line2: 'Taloja', city: 'Navi Mumbai', state: 'Maharashtra', postalCode: '410208', country: 'India' }, contractStart: '2026-04-01', contractEnd: '2027-03-31', currency: 'USD', uom: 'MT', lmeCalendar: 'lme-india', annualQty: 2400, annualDiscount: 15, monthlyDiscount: 4, multiplicationFactor: { unit: 'USD/MT', rows: [{ from: '2026-04-01', value: 1 }] }, securityDeposit: 25000, financialArrangement: 40000, carryForwardPenalty: 1200, backwardation: 18, interest: 9.5, taxPercent: 18, freight: { value: 42, unit: 'USD/MT' }, godown: { value: 6.5, unit: 'USD/MT' }, conversionCost: { unit: 'USD/MT', rows: [{ from: '2026-04-01', value: 145 }, { from: '2026-10-01', value: 152 }] }, premium: { unit: 'USD/MT', rows: [{ from: '2026-04-01', value: 95 }, { from: '2026-10-01', value: 98.5 }] } },
  { id: 'sup-2', code: 'SUP-0002', name: 'Andes Cathode Exports S.A.', type: 'international', status: 'active', contactPerson: 'Lucía Fernández', contactNumber: '+56223456789', email: 'l.fernandez@andescathode.example', address: { line1: 'Av. Apoquindo 4501', line2: 'Las Condes', city: 'Santiago', state: 'Región Metropolitana', postalCode: '7550000', country: 'Chile' }, contractStart: '2026-01-01', contractEnd: '2026-12-31', currency: 'USD', uom: 'MT', lmeCalendar: 'lme', annualQty: 6000, annualDiscount: 20, monthlyDiscount: 0, multiplicationFactor: { unit: 'USD/MT', rows: [{ from: '2026-01-01', value: 1 }] }, securityDeposit: 50000, financialArrangement: 40000, carryForwardPenalty: 5000, backwardation: null, interest: 7.25, taxPercent: 18, freight: { value: 68, unit: 'USD/MT' }, godown: { value: 5, unit: 'USD/MT' }, conversionCost: { unit: 'USD/MT', rows: [{ from: '2026-01-01', value: 0 }] }, premium: { unit: 'USD/MT', rows: [{ from: '2026-01-01', value: 110 }] } },
  { id: 'sup-3', code: 'SUP-0003', name: 'Eastern Copper Traders', type: 'domestic', status: 'on-hold', contactPerson: 'Priya Raman', contactNumber: '+914422345678', email: 'priya@easterncopper.example', address: { line1: 'No. 7, Second Line Beach Road', line2: 'Parrys', city: 'Chennai', state: 'Tamil Nadu', postalCode: '600001', country: 'India' }, contractStart: '2026-07-01', contractEnd: '2027-06-30', currency: 'INR', uom: 'KG', lmeCalendar: 'lme-india', annualQty: 900, annualDiscount: 0, monthlyDiscount: 600, multiplicationFactor: { unit: 'INR/MT', rows: [{ from: '2026-07-01', value: 1.02 }] }, securityDeposit: 500000, financialArrangement: 40000, carryForwardPenalty: 800, backwardation: 1200, interest: 0, taxPercent: 18, freight: { value: 2900, unit: 'INR/MT' }, godown: { value: 550, unit: 'INR/MT' }, conversionCost: { unit: 'INR/MT', rows: [{ from: '2026-07-01', value: 11500 }] }, premium: { unit: 'INR/MT', rows: [{ from: '2026-07-01', value: 12500 }] } },
].map((supplier) => ({ ...supplier, createdAt: '2026-11-01T09:00:00.000Z', createdBy: SEED_AUTHOR, updatedAt: '2026-11-01T09:00:00.000Z', updatedBy: SEED_AUTHOR }))

export function loadSuppliers() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SUPPLIER_STORAGE_KEY) || 'null')
    if (Array.isArray(saved)) return saved.filter((item) => item && typeof item === 'object' && typeof item.id === 'string' && typeof item.code === 'string').map(migrateRecord)
  } catch {
    // Unreadable storage: fall back to the sample suppliers.
  }
  return SEED_SUPPLIERS
}

export function storeSuppliers(suppliers) {
  try { window.localStorage.setItem(SUPPLIER_STORAGE_KEY, JSON.stringify(suppliers)); return true } catch { return false }
}

export function loadSupplierDraft() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SUPPLIER_DRAFT_KEY) || 'null')
    if (saved?.draft && typeof saved.draft === 'object') return { draft: { ...emptyDraft(), ...saved.draft }, step: Number.isInteger(saved.step) ? saved.step : 0, savedAt: saved.savedAt || '' }
  } catch {
    // No draft.
  }
  return null
}

export function storeSupplierDraft(value) {
  try {
    if (value) window.localStorage.setItem(SUPPLIER_DRAFT_KEY, JSON.stringify(value))
    else window.localStorage.removeItem(SUPPLIER_DRAFT_KEY)
  } catch {
    // The draft just won't survive a reload.
  }
}
