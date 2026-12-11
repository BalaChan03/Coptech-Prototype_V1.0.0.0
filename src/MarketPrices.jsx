import { useEffect, useMemo, useRef, useState } from 'react'
import { CrosshairMode, LineStyle, createChart } from 'lightweight-charts'
import Icon from './Icon.jsx'
import { Overlay, useModal } from './modal.jsx'
import { useToast } from './toast.jsx'
import { dateText, makeId, n2, setMarket, sortAsc, useMarket } from './market.js'
import './dashboard/market.css'

const RANGES = [{ days: 30, label: '1M' }, { days: 90, label: '3M' }, { days: 0, label: 'All' }]

// --- TradingView-style charts (lightweight-charts), coloured from the active theme -------------------

function palette(element) {
  const style = getComputedStyle(element)
  const read = (name, fallback) => style.getPropertyValue(name).trim() || fallback
  return { text: read('--cd-muted', '#9aa7bd'), strong: read('--cd-text-strong', '#ffffff'), grid: read('--cd-line', 'rgba(150,170,200,.2)'), up: read('--cd-good', '#26a69a'), down: read('--cd-bad', '#ef5350'), accent: read('--cd-accent', '#ff9b55'), panel: read('--cd-page', '#0b1730') }
}

function baseOptions(p) {
  return {
    autoSize: true,
    layout: { background: { type: 'solid', color: 'rgba(0,0,0,0)' }, textColor: p.text, fontFamily: 'Lato, system-ui, sans-serif', fontSize: 12 },
    grid: { vertLines: { color: p.grid, style: LineStyle.Dotted }, horzLines: { color: p.grid, style: LineStyle.Dotted } },
    rightPriceScale: { borderColor: p.grid, scaleMargins: { top: 0.1, bottom: 0.08 } },
    timeScale: { borderColor: p.grid, timeVisible: false, rightOffset: 4, barSpacing: 11 },
    crosshair: { mode: CrosshairMode.Normal, vertLine: { color: p.text, labelBackgroundColor: p.panel, style: LineStyle.Dashed, width: 1 }, horzLine: { color: p.text, labelBackgroundColor: p.panel, style: LineStyle.Dashed, width: 1 } },
    handleScale: { axisPressedMouseMove: true },
  }
}

/** One bar per day (the last record of the day wins), oldest first, as lightweight-charts needs. */
const daily = (rows) => { const byDate = new Map(); sortAsc(rows).forEach((row) => byDate.set(row.date, row)); return [...byDate.values()] }

function showRange(chart, length, days) {
  if (!length) return
  if (!days || days >= length) chart.timeScale().fitContent()
  else chart.timeScale().setVisibleLogicalRange({ from: length - days - 0.5, to: length + 3 })
}

function useTheme(containerRef, apply) {
  useEffect(() => {
    const root = containerRef.current?.closest('.cd-app')
    if (!root) return undefined
    const observer = new MutationObserver(() => apply())
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}

function LmeChart({ rows, range, showFuture, onHover }) {
  const box = useRef(null)
  const api = useRef({})
  const bars = useMemo(() => daily(rows), [rows])

  useEffect(() => {
    const p = palette(box.current)
    const chart = createChart(box.current, baseOptions(p))
    const candles = chart.addCandlestickSeries({ upColor: p.up, downColor: p.down, borderUpColor: p.up, borderDownColor: p.down, wickUpColor: p.up, wickDownColor: p.down, priceFormat: { type: 'price', precision: 1, minMove: 0.5 } })
    const future = chart.addLineSeries({ color: p.accent, lineWidth: 2, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: true, crosshairMarkerRadius: 4, priceFormat: { type: 'price', precision: 1, minMove: 0.5 } })
    api.current = { chart, candles, future, priceLine: null }
    chart.subscribeCrosshairMove((param) => onHover(param.time && param.seriesData.get(candles) ? String(param.time) : null))
    return () => { chart.remove(); api.current = {} }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useTheme(box, () => {
    const { chart, candles, future } = api.current
    if (!chart) return
    const p = palette(box.current)
    chart.applyOptions(baseOptions(p))
    candles.applyOptions({ upColor: p.up, downColor: p.down, borderUpColor: p.up, borderDownColor: p.down, wickUpColor: p.up, wickDownColor: p.down })
    future.applyOptions({ color: p.accent })
  })

  useEffect(() => {
    const { chart, candles, future } = api.current
    if (!chart) return
    candles.setData(bars.map((row) => ({ time: row.date, open: row.open, high: row.high, low: row.low, close: row.close })))
    future.setData(bars.map((row) => ({ time: row.date, value: row.future3m })))
    if (api.current.priceLine) { candles.removePriceLine(api.current.priceLine); api.current.priceLine = null }
    const previous = bars.at(-2)
    if (previous) api.current.priceLine = candles.createPriceLine({ price: previous.close, color: palette(box.current).text, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'Prev close' })
  }, [bars])

  useEffect(() => { api.current.future?.applyOptions({ visible: showFuture }) }, [showFuture])
  useEffect(() => { if (api.current.chart) showRange(api.current.chart, bars.length, range) }, [range, bars.length])

  return <div className="cd-mk-canvas" ref={box} role="img" aria-label="LME copper candlestick chart" />
}

function RateChart({ rows, range, onHover }) {
  const box = useRef(null)
  const api = useRef({})
  const bars = useMemo(() => daily(rows), [rows])

  useEffect(() => {
    const p = palette(box.current)
    const chart = createChart(box.current, baseOptions(p))
    const area = chart.addAreaSeries({ lineColor: p.accent, topColor: 'rgba(255,155,85,.35)', bottomColor: 'rgba(255,155,85,0)', lineWidth: 2, crosshairMarkerRadius: 5, priceFormat: { type: 'price', precision: 2, minMove: 0.01 } })
    api.current = { chart, area }
    chart.subscribeCrosshairMove((param) => onHover(param.time && param.seriesData.get(area) ? String(param.time) : null))
    return () => { chart.remove(); api.current = {} }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useTheme(box, () => {
    const { chart, area } = api.current
    if (!chart) return
    const p = palette(box.current)
    chart.applyOptions(baseOptions(p))
    area.applyOptions({ lineColor: p.accent })
  })

  useEffect(() => { api.current.area?.setData(bars.map((row) => ({ time: row.date, value: row.rate }))) }, [bars])
  useEffect(() => { if (api.current.chart) showRange(api.current.chart, bars.length, range) }, [range, bars.length])

  return <div className="cd-mk-canvas is-short" ref={box} role="img" aria-label="SBI TT rate chart" />
}

function Spark({ values }) {
  if (values.length < 2) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${28 - ((value - min) / (max - min || 1)) * 24 - 2}`).join(' ')
  const up = values.at(-1) >= values[0]
  return <svg className={`cd-mk-spark ${up ? 'is-up' : 'is-down'}`} viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline points={points} fill="none" vectorEffect="non-scaling-stroke" /></svg>
}

function Change({ value, digits = 2, suffix = '', percent = null }) {
  if (value === null) return <span className="cd-mk-change">—</span>
  const tone = value > 0 ? 'is-up' : value < 0 ? 'is-down' : ''
  return <span className={`cd-mk-change ${tone}`}>{value > 0 ? '▲' : value < 0 ? '▼' : ''} {value > 0 ? '+' : ''}{n2(value, digits)}{suffix}{percent !== null ? ` (${percent > 0 ? '+' : ''}${n2(percent)}%)` : ''}</span>
}

// --- Add / edit dialog ------------------------------------------------------------------------

const nowParts = () => { const d = new Date(); return { date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` } }
const decimal = (raw) => { const text = String(raw).replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1'); const [whole, frac] = text.split('.'); return frac === undefined ? whole : `${whole}.${frac.slice(0, 4)}` }

function EntryDialog({ kind, entry, onSave, onClose }) {
  const ref = useRef(null)
  const isLme = kind === 'lme'
  const [form, setForm] = useState(() => ({ ...nowParts(), open: '', high: '', low: '', close: '', future3m: '', rate: '', ...Object.fromEntries(Object.entries(entry || {}).map(([key, value]) => [key, typeof value === 'number' ? String(value) : value])) }))
  const [errors, setErrors] = useState({})
  useModal(ref, onClose)
  const set = (key, value) => { setForm((current) => ({ ...current, [key]: value })); setErrors((current) => ({ ...current, [key]: '' })) }

  function submit(event) {
    event.preventDefault()
    const found = {}
    const v = (key) => Number(form[key])
    if (!form.date) found.date = 'Choose the date.'
    if (!form.time) found.time = 'Choose the time.'
    if (isLme) {
      ;['open', 'high', 'low', 'close', 'future3m'].forEach((key) => { if (!(v(key) > 0)) found[key] = 'Enter a price.' })
      if (!found.high && !found.open && !found.close && v('high') < Math.max(v('open'), v('close'))) found.high = 'High must be at least the open and close.'
      if (!found.low && !found.open && !found.close && v('low') > Math.min(v('open'), v('close'))) found.low = 'Low must be at most the open and close.'
    } else if (!(v('rate') > 0)) found.rate = 'Enter the SBI TT rate.'
    setErrors(found)
    if (Object.keys(found).length) return
    onSave(isLme
      ? { date: form.date, time: form.time, open: v('open'), high: v('high'), low: v('low'), close: v('close'), future3m: v('future3m') }
      : { date: form.date, time: form.time, rate: v('rate') })
  }

  const field = (id, label, key, props = {}) => <div className="cd-dv-field"><label htmlFor={id}>{label}</label>
    <input id={id} className="cd-pr-select" {...props} value={form[key]} aria-invalid={Boolean(errors[key])} onChange={(event) => set(key, props.type === 'date' || props.type === 'time' ? event.target.value : decimal(event.target.value))} />
    {errors[key] && <p className="cd-dv-error" role="alert"><Icon name="warning" size={14} />{errors[key]}</p>}</div>

  return <Overlay>
    <div className="cd-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="cd-card cd-dialog cd-pr-dialog" role="dialog" aria-modal="true" aria-labelledby="mk-title" ref={ref} tabIndex={-1}>
        <form onSubmit={submit} noValidate>
          <div className="cd-dialog-head">
            <span className="cd-tile"><Icon name={entry ? 'pencil' : 'plus'} size={22} /></span>
            <div className="cd-section-titles">
              <p className="cd-eyebrow">{isLme ? 'LME copper · USD per MT' : 'SBI TT · INR per USD'}</p>
              <h2 id="mk-title">{entry ? 'Edit entry' : isLme ? 'Add LME price' : 'Add SBI TT rate'}</h2>
            </div>
            <button className="cd-icon-button" type="button" onClick={onClose} aria-label="Close"><Icon name="close" size={18} /></button>
          </div>
          <div className="cd-pr-formgrid">
            {field('mk-date', 'Date', 'date', { type: 'date' })}
            {field('mk-time', 'Time', 'time', { type: 'time' })}
            {isLme ? <>
              {field('mk-open', 'Open', 'open', { type: 'text', inputMode: 'decimal', autoComplete: 'off', placeholder: '0.0' })}
              {field('mk-high', 'High', 'high', { type: 'text', inputMode: 'decimal', autoComplete: 'off', placeholder: '0.0' })}
              {field('mk-low', 'Low', 'low', { type: 'text', inputMode: 'decimal', autoComplete: 'off', placeholder: '0.0' })}
              {field('mk-close', 'Close', 'close', { type: 'text', inputMode: 'decimal', autoComplete: 'off', placeholder: '0.0' })}
              {field('mk-future', '3-month future closing price', 'future3m', { type: 'text', inputMode: 'decimal', autoComplete: 'off', placeholder: '0.0' })}
            </> : field('mk-rate', 'SBI TT rate (INR)', 'rate', { type: 'text', inputMode: 'decimal', autoComplete: 'off', placeholder: '0.00' })}
          </div>
          <div className="cd-dialog-actions">
            <button className="cd-button" type="button" onClick={onClose}>Cancel</button>
            <button className="cd-button is-primary" type="submit">{entry ? 'Save changes' : 'Add entry'}</button>
          </div>
        </form>
      </section>
    </div>
  </Overlay>
}

function DeleteDialog({ label, onConfirm, onClose }) {
  const ref = useRef(null)
  useModal(ref, onClose)
  return <Overlay>
    <div className="cd-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="cd-card cd-dialog cd-dv-dialog" role="alertdialog" aria-modal="true" aria-labelledby="mk-del" ref={ref} tabIndex={-1}>
        <div className="cd-dialog-head">
          <span className="cd-tile is-danger"><Icon name="trash" size={22} /></span>
          <div className="cd-section-titles"><p className="cd-eyebrow">Delete entry</p><h2 id="mk-del">Delete {label}?</h2><p className="cd-subtitle">It will be removed from the charts and the grid.</p></div>
        </div>
        <div className="cd-dialog-actions">
          <button className="cd-button" type="button" onClick={onClose}>Cancel</button>
          <button className="cd-button is-danger" type="button" onClick={onConfirm}><Icon name="trash" size={16} />Delete</button>
        </div>
      </section>
    </div>
  </Overlay>
}


/** LME price (OHLC + 3-month future close) and SBI TT: ticker strip, two trading-style charts and a date-and-time grid. */
export default function MarketPrices({ permissions }) {
  const toast = useToast()
  const [data] = useMarket()
  const [range, setRange] = useState(90)
  const [showFuture, setShowFuture] = useState(true)
  const [tab, setTab] = useState('lme')
  const [dialog, setDialog] = useState(null) // { entry? }
  const [deleting, setDeleting] = useState(null)
  const [lmeHover, setLmeHover] = useState(null) // date under the crosshair
  const [sbiHover, setSbiHover] = useState(null)

  const lme = useMemo(() => sortAsc(data.lme), [data.lme])
  const sbi = useMemo(() => sortAsc(data.sbi), [data.sbi])
  const lmeDaily = useMemo(() => daily(data.lme), [data.lme])
  const sbiDaily = useMemo(() => daily(data.sbi), [data.sbi])

  const latest = lme.at(-1)
  const previous = lme.at(-2)
  const sbiLatest = sbi.at(-1)
  const sbiPrevious = sbi.at(-2)
  const change = latest && previous ? latest.close - previous.close : null
  const sbiChange = sbiLatest && sbiPrevious ? sbiLatest.rate - sbiPrevious.rate : null

  // Legend rows follow the crosshair, and fall back to the latest bar.
  const lmeIndex = lmeHover ? lmeDaily.findIndex((row) => row.date === lmeHover) : lmeDaily.length - 1
  const lmeRow = lmeDaily[lmeIndex] || lmeDaily.at(-1)
  const lmePrev = lmeDaily[lmeIndex - 1]
  const sbiIndex = sbiHover ? sbiDaily.findIndex((row) => row.date === sbiHover) : sbiDaily.length - 1
  const sbiRow = sbiDaily[sbiIndex] || sbiDaily.at(-1)
  const sbiPrev = sbiDaily[sbiIndex - 1]

  const gridRows = useMemo(() => {
    const source = tab === 'lme' ? lme : sbi
    return source.map((row, index) => ({ ...row, change: index ? (tab === 'lme' ? row.close - source[index - 1].close : row.rate - source[index - 1].rate) : null })).reverse()
  }, [tab, lme, sbi])

  function save(values) {
    const key = tab === 'lme' ? 'lme' : 'sbi'
    const editing = dialog.entry
    setMarket((state) => ({ ...state, [key]: editing ? state[key].map((row) => (row.id === editing.id ? { ...row, ...values } : row)) : [...state[key], { id: makeId(), ...values }] }))
    setDialog(null)
    toast.show({ tone: 'success', title: editing ? 'Entry updated' : 'Entry added', message: `${tab === 'lme' ? 'LME' : 'SBI TT'} · ${dateText(values.date)} ${values.time}` })
  }

  function remove(row) {
    const key = tab === 'lme' ? 'lme' : 'sbi'
    setMarket((state) => ({ ...state, [key]: state[key].filter((item) => item.id !== row.id) }))
    setDeleting(null)
    toast.show({ tone: 'danger', title: 'Entry deleted', message: `${dateText(row.date)} ${row.time} was removed.` })
  }

  // --- Export: the records inside the selected range (1M / 3M / All), as a CSV that opens in Excel ---
  const [exportOpen, setExportOpen] = useState(false)
  const exportRef = useRef(null)
  useEffect(() => {
    if (!exportOpen) return undefined
    const close = (event) => { if (!exportRef.current?.contains(event.target)) setExportOpen(false) }
    const onKey = (event) => { if (event.key === 'Escape') setExportOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey) }
  }, [exportOpen])

  const rangeLabel = RANGES.find((item) => item.days === range)?.label || 'All'
  const startOf = (bars) => (range && bars.length > range ? bars[bars.length - range].date : bars[0]?.date || '')
  const inRange = (source, bars, changeOf) => {
    const start = startOf(bars)
    return source.map((row, index) => ({ ...row, change: index ? changeOf(row, source[index - 1]) : null })).filter((row) => !start || row.date >= start).reverse()
  }
  const csvCell = (value) => { const text = value === null || value === undefined ? '' : String(value); return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text }
  const csvLine = (cells) => cells.map(csvCell).join(',')

  function exportData(which) {
    const lines = [csvLine(['LME & SBI TT export']), csvLine(['Range', rangeLabel]), csvLine(['Generated', new Date().toLocaleString('en-IN')])]
    const lmeRows = inRange(lme, lmeDaily, (row, before) => row.close - before.close)
    const sbiRows = inRange(sbi, sbiDaily, (row, before) => row.rate - before.rate)
    if (which !== 'sbi') {
      lines.push('', csvLine(['LME copper (USD per MT)']), csvLine(['Date', 'Time', 'Open', 'High', 'Low', 'Close', 'Change', '3M future close']))
      lmeRows.forEach((row) => lines.push(csvLine([row.date, row.time, row.open, row.high, row.low, row.close, row.change === null ? '' : Math.round(row.change * 100) / 100, row.future3m])))
    }
    if (which !== 'lme') {
      lines.push('', csvLine(['SBI TT (INR per USD)']), csvLine(['Date', 'Time', 'SBI TT', 'Change']))
      sbiRows.forEach((row) => lines.push(csvLine([row.date, row.time, row.rate, row.change === null ? '' : Math.round(row.change * 100) / 100])))
    }
    const blob = new Blob([`﻿${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    const name = which === 'lme' ? 'lme' : which === 'sbi' ? 'sbi-tt' : 'lme-sbi-tt'
    link.href = URL.createObjectURL(blob)
    link.download = `${name}_${rangeLabel}_${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    setExportOpen(false)
    const count = (which === 'sbi' ? 0 : lmeRows.length) + (which === 'lme' ? 0 : sbiRows.length)
    toast.show({ tone: 'success', title: 'Export ready', message: `${count} records · range ${rangeLabel}.` })
  }

  const rangeButtons = <div className="cd-mk-range" role="group" aria-label="Chart range">
    {RANGES.map((item) => <button key={item.label} type="button" className={range === item.days ? 'is-selected' : ''} aria-pressed={range === item.days} onClick={() => setRange(item.days)}>{item.label}</button>)}
  </div>

  return <div className="cd-mk">
    <header className="cd-st-head">
      <span className="cd-tile"><Icon name="trend" size={22} /></span>
      <div>
        <p className="cd-eyebrow">Market data</p>
        <h1>LME price &amp; SBI TT</h1>
        <p className="cd-subtitle">Copper OHLC, the 3-month future close and the SBI TT rate.</p>
      </div>
      {latest && <div className="cd-mk-export" ref={exportRef}>
        <button type="button" className="cd-button is-primary" aria-haspopup="menu" aria-expanded={exportOpen} onClick={() => setExportOpen((value) => !value)}><Icon name="download" size={16} />Export<Icon name="chevronDown" size={14} /></button>
        {exportOpen && <div className="cd-mk-menu" role="menu" aria-label="Export">
          <p>Range: <b>{rangeLabel}</b></p>
          <button type="button" role="menuitem" onClick={() => exportData('both')}><strong>LME + SBI TT</strong><small>One file, both tables</small></button>
          <button type="button" role="menuitem" onClick={() => exportData('lme')}><strong>LME only</strong><small>OHLC and 3M future close</small></button>
          <button type="button" role="menuitem" onClick={() => exportData('sbi')}><strong>SBI TT only</strong><small>Rate, date and time</small></button>
        </div>}
      </div>}
    </header>

    {!latest ? <div className="cd-card cd-pr-blank"><span className="cd-tile"><Icon name="trend" size={22} /></span><h2>No market data yet</h2><p>{permissions.create ? 'Add the first LME price to see the charts.' : 'Prices added by the team will appear here.'}</p></div> : <>
      <div className="cd-mk-tickers">
        <article className="cd-mk-ticker">
          <header><b>LME CU</b><span>Cash · close</span></header>
          <strong>{n2(latest.close, 1)}</strong><Change value={change} digits={1} percent={change !== null ? (change / previous.close) * 100 : null} />
          <Spark values={lmeDaily.slice(-30).map((row) => row.close)} /><i>{dateText(latest.date)} · {latest.time}</i>
        </article>
        <article className="cd-mk-ticker">
          <header><b>PREV</b><span>Yesterday's closing</span></header>
          <strong>{previous ? n2(previous.close, 1) : '—'}</strong><span className="cd-mk-change">USD/MT</span>
          <i>{previous ? `${dateText(previous.date)} · ${previous.time}` : 'No earlier session'}</i>
        </article>
        <article className="cd-mk-ticker">
          <header><b>CU 3M</b><span>3-month future close</span></header>
          <strong>{n2(latest.future3m, 1)}</strong><Change value={latest.future3m - latest.close} digits={1} suffix=" vs cash" />
          <Spark values={lmeDaily.slice(-30).map((row) => row.future3m)} /><i>{dateText(latest.date)} · {latest.time}</i>
        </article>
        <article className="cd-mk-ticker">
          <header><b>USD/INR</b><span>SBI TT</span></header>
          <strong>{sbiLatest ? n2(sbiLatest.rate) : '—'}</strong><Change value={sbiChange} percent={sbiChange !== null ? (sbiChange / sbiPrevious.rate) * 100 : null} />
          <Spark values={sbiDaily.slice(-30).map((row) => row.rate)} /><i>{sbiLatest ? `${dateText(sbiLatest.date)} · ${sbiLatest.time}` : ''}</i>
        </article>
      </div>

      <section className="cd-card cd-mk-panel" aria-labelledby="mk-lme-title">
        <div className="cd-mk-toolbar">
          <div className="cd-mk-symbol"><span className="cd-mk-badge">CU</span><div><h2 id="mk-lme-title">LME Copper</h2><p>USD / MT · 1D · OHLC</p></div></div>
          <div className="cd-mk-last"><strong>{n2(latest.close, 1)}</strong><Change value={change} digits={1} percent={change !== null ? (change / previous.close) * 100 : null} /></div>
          <div className="cd-mk-tools">
            <button type="button" className={`cd-mk-toggle ${showFuture ? 'is-on' : ''}`} aria-pressed={showFuture} onClick={() => setShowFuture((value) => !value)}><i aria-hidden="true" />3M future close</button>
            {rangeButtons}
          </div>
        </div>
        <div className="cd-mk-legend" aria-live="polite">
          <b>{dateText(lmeRow.date)} · {lmeRow.time}</b>
          <span>O <em className={lmeRow.close >= lmeRow.open ? 'is-up' : 'is-down'}>{n2(lmeRow.open, 1)}</em></span>
          <span>H <em className={lmeRow.close >= lmeRow.open ? 'is-up' : 'is-down'}>{n2(lmeRow.high, 1)}</em></span>
          <span>L <em className={lmeRow.close >= lmeRow.open ? 'is-up' : 'is-down'}>{n2(lmeRow.low, 1)}</em></span>
          <span>C <em className={lmeRow.close >= lmeRow.open ? 'is-up' : 'is-down'}>{n2(lmeRow.close, 1)}</em></span>
          {lmePrev && <Change value={lmeRow.close - lmePrev.close} digits={1} percent={((lmeRow.close - lmePrev.close) / lmePrev.close) * 100} />}
          {showFuture && <span className="is-future">3M <em>{n2(lmeRow.future3m, 1)}</em></span>}
        </div>
        <LmeChart rows={data.lme} range={range} showFuture={showFuture} onHover={setLmeHover} />
      </section>

      <section className="cd-card cd-mk-panel" aria-labelledby="mk-sbi-title">
        <div className="cd-mk-toolbar">
          <div className="cd-mk-symbol"><span className="cd-mk-badge is-fx">INR</span><div><h2 id="mk-sbi-title">SBI TT</h2><p>INR per USD · 1D</p></div></div>
          <div className="cd-mk-last"><strong>{n2(sbiLatest.rate)}</strong><Change value={sbiChange} percent={sbiChange !== null ? (sbiChange / sbiPrevious.rate) * 100 : null} /></div>
          <div className="cd-mk-tools">{rangeButtons}</div>
        </div>
        <div className="cd-mk-legend" aria-live="polite">
          <b>{dateText(sbiRow.date)} · {sbiRow.time}</b>
          <span>TT <em className={sbiPrev && sbiRow.rate < sbiPrev.rate ? 'is-down' : 'is-up'}>INR {n2(sbiRow.rate)}</em></span>
          {sbiPrev && <Change value={sbiRow.rate - sbiPrev.rate} percent={((sbiRow.rate - sbiPrev.rate) / sbiPrev.rate) * 100} />}
        </div>
        <RateChart rows={data.sbi} range={range} onHover={setSbiHover} />
      </section>

      <section className="cd-card cd-pr-sheetcard cd-mk-grid-card" aria-label="Price history">
        <div className="cd-pr-tabbar">
          <div className="cd-pr-ptabs" role="tablist" aria-label="Price history">
            <button type="button" role="tab" id="mk-tab-lme" aria-selected={tab === 'lme'} aria-controls="mk-panel" className={tab === 'lme' ? 'is-selected' : ''} onClick={() => setTab('lme')}>LME<b>{lme.length}</b></button>
            <button type="button" role="tab" id="mk-tab-sbi" aria-selected={tab === 'sbi'} aria-controls="mk-panel" className={tab === 'sbi' ? 'is-selected' : ''} onClick={() => setTab('sbi')}>SBI TT<b>{sbi.length}</b></button>
          </div>
          {permissions.create && <button type="button" className="cd-button is-primary" onClick={() => setDialog({})}><Icon name="plus" size={16} />{tab === 'lme' ? 'Add LME price' : 'Add SBI TT rate'}</button>}
        </div>
        <div className="cd-pr-scroll cd-mk-scroll" role="tabpanel" id="mk-panel" aria-labelledby={`mk-tab-${tab}`}>
          <table className="cd-pr-table is-list">
            {tab === 'lme'
              ? <thead><tr><th className="is-left">Date</th><th className="is-left">Time</th><th>Open</th><th>High</th><th>Low</th><th>Close</th><th>Change</th><th>3M future close</th><th><span className="sr-only">Actions</span></th></tr></thead>
              : <thead><tr><th className="is-left">Date</th><th className="is-left">Time</th><th>SBI TT (INR)</th><th>Change</th><th><span className="sr-only">Actions</span></th></tr></thead>}
            <tbody>
              {gridRows.map((row) => <tr key={row.id}>
                <th scope="row" className="is-left">{dateText(row.date)}</th>
                <td className="is-left is-time">{row.time}</td>
                {tab === 'lme' ? <>
                  <td className="is-num">{n2(row.open, 1)}</td><td className="is-num">{n2(row.high, 1)}</td><td className="is-num">{n2(row.low, 1)}</td>
                  <td className="is-num is-strong">{n2(row.close, 1)}</td>
                  <td className="is-num"><Change value={row.change} digits={1} /></td>
                  <td className="is-num">{n2(row.future3m, 1)}</td>
                </> : <>
                  <td className="is-num is-strong">{n2(row.rate)}</td>
                  <td className="is-num"><Change value={row.change} /></td>
                </>}
                <td className="is-action">
                  {permissions.edit && <button type="button" className="cd-icon-button" onClick={() => setDialog({ entry: row })} aria-label={`Edit ${dateText(row.date)} ${row.time}`} title="Edit"><Icon name="pencil" size={15} /></button>}
                  {permissions.delete && <button type="button" className="cd-icon-button is-danger" onClick={() => setDeleting(row)} aria-label={`Delete ${dateText(row.date)} ${row.time}`} title="Delete"><Icon name="trash" size={15} /></button>}
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </section>
    </>}

    {dialog && <EntryDialog kind={tab} entry={dialog.entry} onSave={save} onClose={() => setDialog(null)} />}
    {deleting && <DeleteDialog label={`${dateText(deleting.date)} ${deleting.time}`} onConfirm={() => remove(deleting)} onClose={() => setDeleting(null)} />}
  </div>
}
