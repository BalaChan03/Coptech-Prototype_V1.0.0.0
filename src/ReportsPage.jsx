import { useEffect, useMemo, useRef, useState } from 'react'
import DatePicker from './DatePicker.jsx'
import Dropdown from './Dropdown.jsx'
import Icon from './Icon.jsx'
import { useLedger } from './ledger.js'
import { useMarket } from './market.js'
import { PRICING_TYPES, useProcurement } from './procurement.js'
import { CATEGORIES, REPORTS, VIEW_LABEL, buildBase, defaultFilters, filterSummary, runReport } from './reports.js'
import { exportReport, formatCell } from './reportExport.js'
import { useToast } from './toast.jsx'
import './dashboard/reports.css'

const PREVIEW_ROWS = 200
const stamp = () => new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const slug = (text) => text.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')
const ymd = () => new Date().toISOString().slice(0, 10).replace(/-/g, '')
const isText = (type) => ['text', 'date', 'month'].includes(type)
const categoryOf = (report) => CATEGORIES.find((item) => item.id === report.category)

function Field({ label, children }) {
  return <div className="cd-rp-field"><span>{label}</span>{children}</div>
}

// --- One report: filters, key figures, preview and export ---------------------------------------------------------

function Workspace({ report, base, onBack, backLabel }) {
  const toast = useToast()
  const [filters, setFilters] = useState(() => defaultFilters(report))
  const [open, setOpen] = useState(true)
  const [busy, setBusy] = useState(false)
  const set = (patch) => setFilters((current) => ({ ...current, ...patch }))
  const result = useMemo(() => runReport(report, base, filters), [report, base, filters])
  const has = (name) => report.filters.includes(name)
  const hasFilters = report.filters.length > 0
  const dirty = JSON.stringify({ ...filters, view: '' }) !== JSON.stringify({ ...defaultFilters(report), view: '' })
  const shown = result.rows.slice(0, PREVIEW_ROWS)
  const group = categoryOf(report)
  const resetFilters = () => setFilters((current) => ({ ...defaultFilters(report), view: current.view }))

  const supplierOptions = [{ value: '', label: 'All suppliers' }, ...base.supplierNames.map((name) => ({ value: name, label: name }))]
  const divisionOptions = [{ value: '', label: 'All divisions' }, ...base.divisions.map((name) => ({ value: name, label: name }))]
  const strategyOptions = [{ value: '', label: 'All strategies' }, ...PRICING_TYPES.map((name) => ({ value: name, label: name === 'MASP' ? 'Month Average (MASP)' : name }))]

  async function download() {
    setBusy(true)
    try {
      const fileName = `Coptech_${slug(report.title)}_${slug(VIEW_LABEL[filters.view] || filters.view)}_${ymd()}.xlsx`
      await exportReport(result, { title: report.title, summary: filterSummary(report, filters), note: report.note, generated: stamp(), fileName })
      toast.show({ tone: 'success', title: 'Excel exported', message: fileName })
    } catch (error) {
      toast.show({ tone: 'danger', title: 'Could not export', message: error?.message || 'Something went wrong while building the Excel file.' })
    } finally { setBusy(false) }
  }

  return <div className="cd-rp-detail">
    <div className="cd-rp-bar">
      <button type="button" className="cd-rp-back" onClick={onBack}><Icon name="arrow" size={16} />{backLabel}</button>
      <nav className="cd-rp-crumbs" aria-label="Breadcrumb"><span>Reports</span><Icon name="chevron" size={13} /><span>{group?.label}</span><Icon name="chevron" size={13} /><b>Report {report.id}</b></nav>
    </div>

    <section className="cd-card cd-rp-title">
      <span className="cd-rp-titleicon"><Icon name={group?.icon || 'file'} size={26} /></span>
      <div>
        <p className="cd-eyebrow">{group?.label}</p>
        <h1 id="rp-title">{report.title}</h1>
        <p>{report.short}</p>
      </div>
      <button type="button" className="cd-button is-primary cd-rp-export is-in-card" onClick={download} disabled={busy || !result.rows.length}>
        <Icon name="download" size={17} />{busy ? 'Preparing…' : 'Export to Excel'}
      </button>
    </section>

    {hasFilters && <section className="cd-card cd-rp-filterpanel" aria-label="Filters">
      <div className="cd-rp-filterhead">
        <span className="cd-rp-filtertitle"><Icon name="search" size={16} />Filters{dirty && <i className="cd-rp-dot" aria-label="Filters applied" />}</span>
        {!open && <span className="cd-rp-filtersummary">{filterSummary(report, filters)}</span>}
        <button type="button" className="cd-rp-reset" onClick={resetFilters} disabled={!dirty}><Icon name="close" size={13} />Reset</button>
        <button type="button" role="switch" aria-checked={open} aria-controls="rp-filters" className="cd-rp-toggle" onClick={() => setOpen((value) => !value)} aria-label="Show filters">
          <span>{open ? 'Open' : 'Closed'}</span><span className="cd-rp-switch" aria-hidden="true"><i /></span>
        </button>
      </div>
      <div id="rp-filters" className={`cd-rp-collapse ${open ? 'is-open' : ''}`} aria-hidden={!open}>
        <div className="cd-rp-collapse-inner">
          <div className="cd-rp-fgrid" role="group" aria-label="Report filters">
            {has('period') && <>
              <Field label="From"><DatePicker className="cd-pr-select" value={filters.from} max={filters.to || undefined} onChange={(event) => set({ from: event.target.value })} aria-label="From date" /></Field>
              <Field label="To"><DatePicker className="cd-pr-select" value={filters.to} min={filters.from || undefined} onChange={(event) => set({ to: event.target.value })} aria-label="To date" /></Field>
            </>}
            {has('asOn') && <Field label="As on"><DatePicker className="cd-pr-select" value={filters.asOn} onChange={(event) => set({ asOn: event.target.value })} placeholder="Today" aria-label="As on date" /></Field>}
            {has('supplier') && <Field label="Supplier"><Dropdown label="Supplier" value={filters.supplier} options={supplierOptions} onChange={(value) => set({ supplier: value })} /></Field>}
            {has('division') && <Field label="Division"><Dropdown label="Division" value={filters.division} options={divisionOptions} onChange={(value) => set({ division: value })} /></Field>}
            {has('strategy') && <Field label="Price strategy"><Dropdown label="Price strategy" value={filters.strategy} options={strategyOptions} onChange={(value) => set({ strategy: value })} /></Field>}
            {has('invoice') && <Field label="Invoice / coil no"><span className="cd-rp-search"><Icon name="search" size={16} /><input type="text" autoComplete="off" placeholder="Search" value={filters.invoice} onChange={(event) => set({ invoice: event.target.value })} aria-label="Invoice or coil number" /></span></Field>}
          </div>
        </div>
      </div>
    </section>}

    <section className="cd-card cd-rp-tablecard" aria-label={`${report.title} preview`}>
      <header className="cd-rp-tablehead">
        <div><h2>Preview</h2><p>{result.rows.length ? `${result.rows.length.toLocaleString('en-IN')} row${result.rows.length === 1 ? '' : 's'} · the Excel file has everything shown here` : 'Nothing to show yet'}</p></div>
        {report.views.length > 1 && <div className="cd-rp-seg" role="radiogroup" aria-label="View by">
          {report.views.map((view) => <button key={view} type="button" role="radio" aria-checked={filters.view === view} className={filters.view === view ? 'is-on' : ''} onClick={() => set({ view })}>{VIEW_LABEL[view]}</button>)}
        </div>}
      </header>

      {result.rows.length ? <div className="cd-rp-tablewrap" tabIndex={0} role="region" aria-label="Report table">
        <table className="cd-rp-table">
          <thead><tr>{result.columns.map((column) => <th key={column.key} scope="col" className={isText(column.type) ? 'is-left' : ''}>{column.label}</th>)}</tr></thead>
          <tbody>{shown.map((row, index) => <tr key={index}>{result.columns.map((column) => <td key={column.key} className={isText(column.type) ? 'is-left' : ''}>{formatCell(column.type, row[column.key])}</td>)}</tr>)}</tbody>
          {result.totals && <tfoot><tr>{result.columns.map((column) => <td key={column.key} className={isText(column.type) ? 'is-left' : ''}>{formatCell(column.type, result.totals[column.key])}</td>)}</tr></tfoot>}
        </table>
      </div> : <div className="cd-rp-empty">
        <span className="cd-tile"><Icon name="file" size={22} /></span>
        <h3>No data for these filters</h3>
        <p>{dirty ? 'Try a wider period or clear a filter.' : 'There is nothing to report yet. It fills in as coils, bookings and prices are recorded.'}</p>
        {dirty && <button type="button" className="cd-button" onClick={resetFilters}>Reset filters</button>}
      </div>}

      {result.rows.length > PREVIEW_ROWS && <p className="cd-rp-more">Showing the first {PREVIEW_ROWS} of {result.rows.length.toLocaleString('en-IN')} rows. The Excel file has all of them.</p>}
    </section>
  </div>
}

// --- The hub: every report as a card ------------------------------------------------------------------------------

function Hub({ initialCategory, onOpen }) {
  const [category, setCategory] = useState(initialCategory)
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const list = REPORTS.filter((report) => (category === 'all' || report.category === category) && (!needle || `${report.title} ${report.short} ${categoryOf(report)?.label}`.toLowerCase().includes(needle)))
  const countOf = (id) => (id === 'all' ? REPORTS.length : REPORTS.filter((report) => report.category === id).length)
  const info = CATEGORIES.find((item) => item.id === category) || CATEGORIES[0]

  return <div className="cd-rp-hub">
    <section className="cd-card cd-rp-hero">
      <span className="cd-rp-heroicon"><Icon name="download" size={22} /></span>
      <div className="cd-rp-herocopy">
        <p className="cd-eyebrow">Reports · {REPORTS.length} available</p>
        <h1>Reports &amp; Excel exports</h1>
        <p>{info.blurb}</p>
      </div>
      <span className="cd-rp-search is-wide"><Icon name="search" size={17} /><input type="search" autoComplete="off" placeholder="Search reports" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search reports" />{query && <button type="button" className="cd-rp-clear" onClick={() => setQuery('')} aria-label="Clear search"><Icon name="close" size={14} /></button>}</span>
    </section>

    {list.length ? <div className="cd-rp-grid">
      {list.map((report) => {
        const group = categoryOf(report)
        return <button key={report.id} type="button" className="cd-card cd-rp-card" onClick={() => onOpen(report.id)}>
          <span className="cd-rp-cardtop">
            <span className="cd-rp-cardicon"><Icon name={group?.icon || 'file'} size={22} /></span>
            <span className="cd-rp-cardno">#{report.id}</span>
          </span>
          <strong>{report.title}</strong>
          <small>{report.short}</small>
          <span className="cd-rp-tags">{report.views.slice(0, 4).map((view) => <i key={view}>{VIEW_LABEL[view]}</i>)}{report.views.length > 4 && <i>+{report.views.length - 4}</i>}</span>
          <span className="cd-rp-cardfoot"><em>{group?.label}</em><span className="cd-rp-open">Open<Icon name="arrow" size={15} /></span></span>
        </button>
      })}
    </div> : <div className="cd-card cd-rp-empty"><span className="cd-tile"><Icon name="search" size={22} /></span><h3>No reports match</h3><p>Try a different word or choose another group.</p><button type="button" className="cd-button" onClick={() => { setQuery(''); setCategory('all') }}>Show all reports</button></div>}
  </div>
}

const viewOf = (category) => (category === 'all' ? 'reports' : `reports-${category}`)

export default function ReportsPage({ category = 'all', suppliers = [], onNavigate }) {
  const [proc] = useProcurement()
  const [market] = useMarket()
  const [ledger] = useLedger()
  const base = useMemo(() => buildBase({ proc, market, suppliers, ledger }), [proc, market, suppliers, ledger])
  const [openId, setOpenId] = useState(null)
  const [origin, setOrigin] = useState('all')
  const ownMove = useRef(null)
  const report = REPORTS.find((item) => item.id === openId)

  // A sidebar click while a report is open shows that group's cards again.
  useEffect(() => {
    if (ownMove.current === category) { ownMove.current = null; return }
    setOpenId(null)
  }, [category])

  // Opening a report highlights its group in the sidebar; Back returns to where it was opened from.
  function open(id) {
    const next = REPORTS.find((item) => item.id === id)
    setOrigin(category)
    setOpenId(id)
    if (next && next.category !== category) { ownMove.current = next.category; onNavigate?.(viewOf(next.category)) }
  }
  function back() {
    setOpenId(null)
    if (origin !== category) { ownMove.current = origin; onNavigate?.(viewOf(origin)) }
  }
  const originLabel = (CATEGORIES.find((item) => item.id === origin) || CATEGORIES[0]).label

  return <div className="cd-rp">
    {report
      ? <Workspace key={report.id} report={report} base={base} onBack={back} backLabel={originLabel} />
      : <Hub key={category} initialCategory={category} onOpen={open} />}
  </div>
}
