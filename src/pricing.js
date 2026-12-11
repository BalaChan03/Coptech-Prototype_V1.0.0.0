// Copper price engine for the Booking page: INR/KG prices per booking strategy, the previous-fortnight selling
// price, and a simple forecast that tells which strategies are expected to beat a selling price.
//
// Price per KG  = ((LME + premium + strategy adder) × multiplication factor × SBI TT + conversion cost) / 1000
// (the same shape as the rule book: (((LME + 190) × 1.0475) × TT + 6200) / 1000), less the supplier discounts.

import { scheduleEntryOn } from './supplier.js'

// Adders from the rule book example: MASP uses 180, the fortnights 190 (+25 on the 1st), Spot and CSP 190 + 25.
export const STRATEGY_ADDERS = { MASP: -10, '1st Fortnight': 25, '2nd Fortnight': 0, Spot: 25, 'LME CSP': 25 }
export const FORECAST_STRATEGIES = ['MASP', '1st Fortnight', '2nd Fortnight', 'Spot', 'LME CSP']

const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const parse = (value) => new Date(`${value}T00:00:00`)
const monthEnd = (month) => { const [y, m] = month.split('-').map(Number); return new Date(y, m, 0).getDate() }

/** Working days (Mon-Fri) from..to inclusive, as ISO dates. */
export function weekdays(from, to) {
  const days = []
  for (const cursor = parse(from); cursor <= parse(to); cursor.setDate(cursor.getDate() + 1)) {
    if (cursor.getDay() !== 0 && cursor.getDay() !== 6) days.push(iso(cursor))
  }
  return days
}

/** The supplier's commercial terms on a date, with the rule book values as fallbacks. */
export function termsFor(supplier, date) {
  const premium = scheduleEntryOn(supplier?.premium, date)
  const factor = scheduleEntryOn(supplier?.multiplicationFactor, date)
  const conversion = scheduleEntryOn(supplier?.conversionCost, date)
  // A supplier term that is wildly outside any real range (a typo such as a factor of 250) would make every price
  // meaningless, so those fall back to the rule book value instead.
  const within = (value, low, high, fallback) => (Number.isFinite(Number(value)) && Number(value) >= low && Number(value) <= high ? Number(value) : fallback)
  const premiumUnit = supplier?.premium?.unit || 'USD/MT'
  const transaction = supplier?.transactionCost
  const hasTransaction = transaction !== undefined && transaction !== null && transaction !== '' && Number.isFinite(Number(transaction))
  const conversionUnit = hasTransaction ? 'USD/MT' : supplier?.conversionCost?.unit || 'INR/MT'
  return {
    premium: within(premium?.value, 0, premiumUnit.startsWith('INR') ? 100000 : 1000, premiumUnit.startsWith('INR') ? 17860 : 190), premiumUnit,
    factor: within(factor?.value, 0.5, 2, 1.0475),
    conversion: within(hasTransaction ? transaction : conversion?.value, 0, conversionUnit.startsWith('USD') ? 500 : 50000, conversionUnit.startsWith('USD') ? 66 : 6200), conversionUnit,
    discount: within(Number(supplier?.annualDiscount || 0) + Number(supplier?.monthlyDiscount || 0), 0, 1000, 0), // USD per MT
  }
}

function drift(values) {
  const last = values.slice(-11)
  if (last.length < 2) return 0
  return (last.at(-1) - last[0]) / (last.length - 1)
}

/** LME close and SBI TT by date: known values up to the last record, a simple trend projection after it. */
export function makeContext(market) {
  const dailyMap = (rows, pick) => { const byDate = new Map(); [...rows].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)).forEach((row) => byDate.set(row.date, pick(row))); return byDate }
  const lme = dailyMap(market.lme, (row) => row.close)
  const tt = dailyMap(market.sbi, (row) => row.rate)
  const lmeDates = [...lme.keys()].sort()
  const ttDates = [...tt.keys()].sort()
  const lastDate = lmeDates.at(-1) || iso(new Date())
  const lmeDrift = drift(lmeDates.map((date) => lme.get(date)))
  const ttDrift = drift(ttDates.map((date) => tt.get(date)))

  const at = (map, dates, date, perDay) => {
    if (!dates.length) return 0
    if (date <= dates.at(-1)) { const known = dates.filter((item) => item <= date).at(-1) || dates[0]; return map.get(known) }
    const ahead = weekdays(dates.at(-1), date).length - 1
    return map.get(dates.at(-1)) + perDay * Math.max(ahead, 0)
  }
  return { lastDate, value: (date) => ({ lme: at(lme, lmeDates, date, lmeDrift), tt: at(tt, ttDates, date, ttDrift), projected: date > lastDate }) }
}

/** INR per KG for one day. */
export function priceKg(ctx, date, strategy, terms, withDiscount) {
  const { lme, tt } = ctx.value(date)
  const premium = terms.premiumUnit.startsWith('INR') ? terms.premium / tt : terms.premium
  const conversion = terms.conversionUnit.startsWith('USD') ? terms.conversion * tt : terms.conversion
  let price = ((lme + premium + (STRATEGY_ADDERS[strategy] || 0)) * terms.factor * tt + conversion) / 1000
  if (withDiscount) price -= (terms.discount * tt) / 1000
  return price
}

/** The price a strategy settles at for a pricing month (Spot and LME CSP use the reference date). */
export function strategyPrice(ctx, strategy, month, refDate, terms, withDiscount = true) {
  const last = monthEnd(month)
  const window = {
    MASP: [`${month}-01`, `${month}-${String(last).padStart(2, '0')}`],
    '1st Fortnight': [`${month}-01`, `${month}-15`],
    '2nd Fortnight': [`${month}-16`, `${month}-${String(last).padStart(2, '0')}`],
  }[strategy]
  const days = window ? weekdays(window[0], window[1]) : [refDate || `${month}-01`]
  const list = days.length ? days : [window?.[0] || `${month}-01`]
  const prices = list.map((day) => priceKg(ctx, day, strategy, terms, withDiscount))
  return { price: prices.reduce((sum, value) => sum + value, 0) / prices.length, provisional: list.some((day) => day > ctx.lastDate) }
}

/** The days a strategy averages over (Spot and LME CSP use the reference date). */
export function windowDays(strategy, refDate) {
  const { pricingMonth: month, pricingType: type, periodFrom, periodTo } = strategy
  const pad = (value) => String(value).padStart(2, '0')
  const last = monthEnd(month)
  const days = type === 'MASP' ? weekdays(`${month}-01`, `${month}-${pad(last)}`)
    : type === '1st Fortnight' ? weekdays(`${month}-01`, `${month}-15`)
      : type === '2nd Fortnight' ? weekdays(`${month}-16`, `${month}-${pad(last)}`)
        : type === 'Period Average' && periodFrom && periodTo ? weekdays(periodFrom, periodTo) : []
  return days.length ? days : [refDate || `${month}-01`]
}

/** INR per KG a strategy links at (before the supplier discounts unless asked), for a coil's strategy object. */
export function linkedPriceFor(ctx, strategy, terms, refDate, withDiscount = false) {
  const days = windowDays(strategy, refDate)
  return days.reduce((sum, day) => sum + priceKg(ctx, day, strategy.pricingType, terms, withDiscount), 0) / days.length
}

/** Average SBI TT over the strategy's window. */
export function strategyTT(ctx, strategy, refDate) {
  const days = windowDays(strategy, refDate)
  return days.reduce((sum, day) => sum + ctx.value(day).tt, 0) / days.length
}

/** Selling price default: the previous fortnight's average, relative to the selling date. */
export function previousFortnightPrice(ctx, sellingDate, terms) {
  const date = parse(sellingDate)
  if (date.getDate() <= 15) {
    const previous = new Date(date.getFullYear(), date.getMonth() - 1, 1)
    const month = iso(previous).slice(0, 7)
    return strategyPrice(ctx, '2nd Fortnight', month, sellingDate, terms, false).price
  }
  return strategyPrice(ctx, '1st Fortnight', iso(date).slice(0, 7), sellingDate, terms, false).price
}

/**
 * The best booking strategy for a selling price: the one forecast to settle at the lowest price, provided it is below
 * ('lower') or about equal to ('equal', within 0.25%) the selling price. Name only. Empty when none qualifies.
 */
export function forecastStrategies(ctx, sellingDate, sellingPrice, terms) {
  const month = sellingDate.slice(0, 7)
  const tolerance = sellingPrice * 0.0025
  const candidates = FORECAST_STRATEGIES
    .map((strategy) => ({ strategy, price: strategyPrice(ctx, strategy, month, sellingDate, terms, true).price }))
    .filter((item) => item.price <= sellingPrice + tolerance)
  if (!candidates.length) return []
  // Only the best one: the strategy forecast to cost the least, i.e. the biggest margin against the selling price.
  const best = candidates.reduce((winner, item) => (item.price < winner.price - 1e-9 ? item : winner))
  return [{ strategy: best.strategy, kind: best.price < sellingPrice - tolerance ? 'lower' : 'equal' }]
}
