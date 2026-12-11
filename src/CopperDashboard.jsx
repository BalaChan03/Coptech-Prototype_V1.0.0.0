import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { ToastViewport, useToast } from './toast.jsx'
import Glyph, { BrandMark, GlyphDefs } from './dashboard/glyphs.jsx'
import { GroupedBarChart, LineChart, Sparkline } from './dashboard/charts.jsx'
import { CardMenu, FilterSelect, PopoverMenu, ProgressBar, Segmented, useDismiss } from './dashboard/controls.jsx'
import {
  CHARGE_LABELS, DIVISION_SERIES, PRODUCTS, REFERENCE_PERIOD, SUPPLIERS,
  fiscalYearLabel, fiscalYearOf, fiscalYearOptions, getDashboardData, latestPeriod,
  parsePeriodKey, periodInFiscalYear, periodKey, periodLabel, periodOptions,
} from './dashboard/data.js'
import * as fmt from './dashboard/format.js'
import { useMarket } from './market.js'
import { markAllRead, markRead, timeAgo, useNotificationList } from './notifications.js'
import darkCoil from './assets/dashboard/dark-coil.webp'
import lightCoil from './assets/dashboard/light-coil.webp'
import './dashboard/dashboard.css'

const THEME_STORAGE_KEY = 'coptech.dashboard.theme'
const SIDEBAR_STORAGE_KEY = 'coptech.dashboard.sidebar-collapsed'

function useStoredFlag(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const saved = window.localStorage.getItem(key)
      if (saved === 'true' || saved === 'false') return saved === 'true'
    } catch {
      // Storage can be unavailable; use the default.
    }
    return initial
  })
  useEffect(() => {
    try { window.localStorage.setItem(key, String(value)) } catch { /* non-critical */ }
  }, [key, value])
  return [value, setValue]
}

export function useTheme() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
      if (saved === 'dark' || saved === 'light') return saved
    } catch {
      // Storage can be unavailable (private mode); fall back to the default theme.
    }
    return 'dark'
  })
  useEffect(() => {
    try { window.localStorage.setItem(THEME_STORAGE_KEY, theme) } catch { /* non-critical */ }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0a1a36' : '#f3f1ee')
  }, [theme])
  return [theme, setTheme]
}

function useNow(intervalMs) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs])
  return now
}

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** Scrolls the card that owns `headingId` into view and moves focus to its heading. */
function scrollToSection(headingId) {
  const heading = document.getElementById(headingId)
  if (!heading) return
  const card = heading.closest('section') || heading
  card.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' })
  heading.focus({ preventScroll: true })
  card.classList.remove('cd-flash')
  void card.offsetWidth
  card.classList.add('cd-flash')
  window.setTimeout(() => card.classList.remove('cd-flash'), 1400)
}

function downloadCsv(filename, rows) {
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

// ---------------------------------------------------------------------------
// Building blocks

function SectionHead({ id, glyph, eyebrow, title, subtitle, actions, badge }) {
  return <div className="cd-section-head">
    <span className="cd-tile"><Glyph name={glyph} /></span>
    <div className="cd-section-titles">
      <p className="cd-eyebrow">{eyebrow}</p>
      <h2 id={id} tabIndex={-1}>{title}</h2>
      {subtitle && <p className="cd-subtitle">{subtitle}</p>}
    </div>
    {actions && <div className="cd-section-actions">{actions}</div>}
    {badge}
  </div>
}

function KpiCard({ id, glyph, title, menu, className = '', children }) {
  return <section className={`cd-card cd-kpi ${className}`} aria-labelledby={`${id}-title`}>
    <div className="cd-kpi-head">
      <span className="cd-tile"><Glyph name={glyph} /></span>
      <h2 id={`${id}-title`} className="cd-kpi-title">{title}</h2>
      <CardMenu title={title} items={menu} />
    </div>
    {children}
  </section>
}

/** Values on one row with their labels directly beneath: "41.57 MT / 70 MT". */
function Ratio({ items }) {
  return <dl className="cd-ratio" style={{ gridTemplateColumns: items.map(() => 'auto').join(' auto ') }}>
    {items.map((item, index) => <div className="cd-ratio-item" key={item.label} style={{ gridColumn: index * 2 + 1 }}>
      <dt className={item.accent ? 'is-accent' : ''}>{item.label}</dt>
      <dd>{item.value}</dd>
    </div>)}
    {items.slice(1).map((item, index) => <span key={item.label} className="cd-ratio-sep" aria-hidden="true" style={{ gridColumn: index * 2 + 2 }}>/</span>)}
  </dl>
}

function Delta({ value, previousLabel }) {
  const direction = value < 0 ? 'down' : 'up'
  return <span className={`cd-delta is-${direction}`} title={`Change vs ${previousLabel}`}>
    <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d={direction === 'down' ? 'M1 2.5h10L6 10z' : 'M1 9.5h10L6 2z'} fill="currentColor" /></svg>
    <span className="sr-only">{direction === 'down' ? 'Down' : 'Up'} by </span>{fmt.rupeesSmart(value)}
    <span className="sr-only"> vs {previousLabel}</span>
  </span>
}

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  'user-management': 'User & role management',
  profile: 'Profile',
  'supplier-master': 'Supplier master',
  'division-master': 'Division master',
  'booking-strategy': 'Booking strategy',
  'market-prices': 'LME price & SBI TT',
  'payment-tracking': 'Payment tracking',
  ledger: 'Ledger',
  'requirement-gathering': 'Requirement gathering',
  booking: 'Booking (PNDL & DNPL)',
  'settings-password': 'Password expiry',
  'settings-email': 'Email configuration',
  'settings-templates': 'Mail templates',
  reports: 'Reports',
  'reports-pending': 'Reports · Pending quantities',
  'reports-purchase': 'Reports · Purchase & pricing',
  'reports-pl': 'Reports · Credit, debit & P&L',
  'reports-planning': 'Reports · Requirement & contract',
  'reports-market': 'Reports · Market trends',
  'reports-charges': 'Reports · Charges & blockage',
  'reports-alerts': 'Reports · Alerts & sales',
}

function Sidebar({ user, activeView, onNavigate, collapsed, open, onClose, canViewMasters, canViewProcurement, canViewMarket, canViewPayment, canViewReports }) {
  // Administrators and approvers both manage users, roles and settings.
  const canManage = ['admin', 'approver'].includes(user.role)
  // A group has children; the parent only expands/collapses (or, when the rail is collapsed, opens the first child).
  const items = [
    { id: 'dashboard', label: 'Dashboard', icon: 'grid' },
    ...(canViewMasters ? [{ id: 'master-management', label: 'Master management', icon: 'cube', children: [{ id: 'supplier-master', label: 'Supplier master', icon: 'truck' }, { id: 'division-master', label: 'Division master', icon: 'grid' }, { id: 'booking-strategy', label: 'Booking strategy', icon: 'trend' }] }] : []),
    ...(canViewMarket ? [{ id: 'market-prices', label: 'LME & SBI TT', icon: 'trend' }] : []),
    ...(canViewProcurement ? [{ id: 'procurement-planning', label: 'Procurement planning', icon: 'bars', children: [{ id: 'requirement-gathering', label: 'Requirement gathering', icon: 'file' }, { id: 'booking', label: 'Booking', icon: 'receipt' }, ...(canViewPayment ? [{ id: 'payment-tracking', label: 'Payment tracking', icon: 'coins' }, { id: 'ledger', label: 'Ledger', icon: 'inbox' }] : [])] }] : []),
    ...(canViewReports ? [{ id: 'reports-group', label: 'Reports', icon: 'download', children: [
      { id: 'reports', label: 'All reports', icon: 'file' }, { id: 'reports-pending', label: 'Pending quantities', icon: 'package' }, { id: 'reports-purchase', label: 'Purchase & pricing', icon: 'coins' },
      { id: 'reports-pl', label: 'Credit, debit & P&L', icon: 'trend' }, { id: 'reports-planning', label: 'Requirement & contract', icon: 'bars' }, { id: 'reports-market', label: 'Market trends', icon: 'trend' },
      { id: 'reports-charges', label: 'Charges & blockage', icon: 'shield' }, { id: 'reports-alerts', label: 'Alerts & sales', icon: 'bell' }] }] : []),
    ...(canManage ? [{ id: 'user-management', label: 'User & role management', icon: 'users' }] : []),
    ...(canManage ? [{ id: 'settings', label: 'Settings', icon: 'settings', children: [{ id: 'settings-password', label: 'Password expiry', icon: 'lock' }, { id: 'settings-email', label: 'Email configuration', icon: 'mail' }, { id: 'settings-templates', label: 'Mail templates', icon: 'file' }] }] : []),
  ]
  const [expanded, setExpanded] = useState(() => new Set(items.filter((item) => item.children?.some((child) => child.id === activeView)).map((item) => item.id)))
  // Keep the group holding the current page open.
  useEffect(() => {
    const parent = items.find((item) => item.children?.some((child) => child.id === activeView))
    if (parent) setExpanded((current) => current.has(parent.id) ? current : new Set(current).add(parent.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView])
  const toggleGroup = (id) => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const navButton = (item, extraClass = '') => <button key={item.id} type="button" className={`cd-nav-item ${extraClass} ${activeView === item.id ? 'is-active' : ''}`} aria-current={activeView === item.id ? 'page' : undefined} title={collapsed ? item.label : undefined} onClick={() => { onNavigate(item.id); onClose() }}>
    <Icon name={item.icon} size={extraClass ? 18 : 20} /><span>{item.label}</span>
  </button>
  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  return <>
    {open && <button className="cd-sidebar-backdrop" type="button" aria-label="Close navigation" onClick={onClose} />}
    <aside className={`cd-sidebar ${open ? 'is-open' : ''}`} id="cd-sidebar" aria-label="Primary">
      <div className="cd-sidebar-brand">
        <BrandMark />
        <span className="cd-wordmark" aria-hidden="true"><span>COP</span><span>TECH</span></span>
        <span className="sr-only">Coptech</span>
      </div>
      <p className="cd-nav-label">Workspace</p>
      <nav className="cd-nav" aria-label="Workspace">
        {items.map((item) => {
          if (!item.children) return navButton(item)
          const isOpen = expanded.has(item.id)
          const hasActive = item.children.some((child) => child.id === activeView)
          return <div key={item.id} className="cd-nav-group">
            <button type="button" className={`cd-nav-item cd-nav-parent ${hasActive ? 'has-active-child' : ''} ${collapsed && hasActive ? 'is-active' : ''}`} aria-expanded={collapsed ? undefined : isOpen} aria-controls={collapsed ? undefined : `cd-nav-${item.id}`} title={collapsed ? item.label : undefined}
              onClick={() => { if (collapsed) { onNavigate(item.children[0].id); onClose() } else toggleGroup(item.id) }}>
              <Icon name={item.icon} size={20} /><span>{item.label}</span><Icon className="cd-nav-caret" name="chevronDown" size={16} />
            </button>
            {isOpen && !collapsed && <div className="cd-nav-sub" id={`cd-nav-${item.id}`} role="group" aria-label={item.label}>
              {item.children.map((child) => navButton(child, 'cd-nav-child'))}
            </div>}
          </div>
        })}
      </nav>
    </aside>
  </>
}

export function ThemeSwitch({ theme, onToggle }) {
  const light = theme === 'light'
  return <button type="button" role="switch" aria-checked={light} aria-label="Light theme" title={light ? 'Switch to dark theme' : 'Switch to light theme'} className={`cd-theme-toggle ${light ? 'is-light' : ''}`} onClick={onToggle}>
    <span className="cd-theme-thumb" aria-hidden="true" />
    <Icon className="cd-theme-icon is-moon" name="moon" size={16} />
    <Icon className="cd-theme-icon is-sun" name="sun" size={16} />
  </button>
}

function NotificationButton({ alerts, role, onOpen, onViewAll }) {
  const everything = useNotificationList()
  const items = useMemo(() => everything.filter((item) => item.to === role), [everything, role])
  const unread = items.filter((item) => !item.read).length
  const [open, setOpen] = useState(false)
  const anchorRef = useDismiss(open, setOpen)
  const attention = alerts.filter((alert) => alert.status.tone === 'warn')
  const total = unread + attention.length
  return <div className="cd-menu-anchor" ref={anchorRef}>
    <button className="cd-top-button cd-icon-only" type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`Notifications, ${unread} unread, ${attention.length} alerts need attention`} onClick={() => setOpen((value) => !value)}>
      <Icon name="bell" size={22} />
      {total > 0 && <span className="cd-badge-dot" aria-hidden="true">{total}</span>}
    </button>
    {open && <div className="cd-popover cd-alert-popover cd-notif-popover" role="dialog" aria-label="Notifications and alerts">
      <div className="cd-notif-head">
        <p className="cd-popover-title">Approvals &amp; updates{unread > 0 && <b>{unread} new</b>}</p>
        {unread > 0 && <button type="button" className="cd-link-button" onClick={() => markAllRead(role)}>Mark all read</button>}
      </div>
      {items.length === 0
        ? <p className="cd-notif-empty">Nothing waiting. Approval requests and decisions appear here.</p>
        : <ul className="cd-notif-list">{items.slice(0, 8).map((item) => <li key={item.id}>
          <button type="button" className={`cd-notif-item is-${item.tone} ${item.read ? '' : 'is-unread'}`} onClick={() => { markRead(item.id); setOpen(false); onOpen(item.view) }}>
            <i aria-hidden="true" />
            <span><strong>{item.title}</strong><small>{item.message}</small><em>{timeAgo(item.at)}</em></span>
          </button>
        </li>)}</ul>}
      <p className="cd-popover-title cd-notif-sub">Benefit &amp; loss alerts</p>
      <ul>{alerts.map((alert) => <li key={alert.key} className={`is-${alert.status.tone}`}><i aria-hidden="true" /><span>{alert.label}</span><strong>{alertValue(alert)}</strong></li>)}</ul>
      <button type="button" className="cd-popover-action" onClick={() => { setOpen(false); onViewAll() }}>View all alerts <Icon name="arrow" size={15} /></button>
    </div>}
  </div>
}

function alertValue(alert) {
  if (alert.key === 'exposure') return `${fmt.quantity(alert.value)} MT pending`
  return `${fmt.inr(alert.value)}${alert.unit} - ${alert.status.label}`
}

// ---------------------------------------------------------------------------
// Dashboard

export default function CopperDashboard({ user, onSignOut, activeView = 'dashboard', onNavigate, canViewMasters = false, canViewProcurement = false, canViewMarket = false, canViewPayment = false, canViewReports = false, children }) {
  const [theme, setTheme] = useTheme()
  const [collapsed, setCollapsed] = useStoredFlag(SIDEBAR_STORAGE_KEY, false)
  const [navOpen, setNavOpen] = useState(false)
  const closeNav = useCallback(() => setNavOpen(false), [])
  const latest = useMemo(() => latestPeriod(), [])
  const [supplier, setSupplier] = useState(SUPPLIERS[0])
  const [period, setPeriod] = useState(REFERENCE_PERIOD)
  const [product, setProduct] = useState('all')
  const [granularity, setGranularity] = useState('day')
  const [priceSeries, setPriceSeries] = useState('landing')
  const toast = useToast()
  const data = useMemo(() => getDashboardData({ supplier, period }), [supplier, period])
  // The SBI TT alert follows the latest rate saved on the LME & SBI TT page, so it updates as soon as a new rate is added there.
  const [marketStore] = useMarket()
  const alerts = useMemo(() => {
    const rows = [...marketStore.sbi].sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
    const latestRate = rows[rows.length - 1]
    if (!latestRate) return data.alerts
    const before = rows[rows.length - 2]?.rate ?? latestRate.rate
    const change = before ? ((latestRate.rate - before) / before) * 100 : 0
    const status = Math.abs(change) < 0.75 ? { label: 'Stable', tone: 'good', change } : change > 0 ? { label: 'Rising', tone: 'warn', change } : { label: 'Easing', tone: 'good', change }
    return data.alerts.map((alert) => (alert.key === 'tt' ? { key: 'tt', label: 'SBI TT', value: Number(latestRate.rate), unit: '/USD', status } : alert))
  }, [data.alerts, marketStore.sbi])
  const [snapshotAt, setSnapshotAt] = useState(() => new Date())
  const now = useNow(30000)

  useEffect(() => { setSnapshotAt(new Date()) }, [data])
  const { show } = toast
  const notify = useCallback((message) => { show({ tone: 'info', title: message, duration: 3000 }) }, [show])

  const label = periodLabel(period)
  const monthName = new Date(period.year, period.month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  const previousLabel = periodLabel(data.purchase.previousPeriod)
  const periodChoices = useMemo(() => periodOptions(latest).map((item) => ({ value: periodKey(item), label: periodLabel(item) })), [latest])
  const fyChoices = useMemo(() => fiscalYearOptions(latest).map((fy) => ({ value: String(fy), label: fiscalYearLabel(fy) })), [latest])
  const supplierChoices = SUPPLIERS.map((name) => ({ value: name, label: name }))

  // The same shared filter appears in the top bar (one-screen layout) and on each
  // section (scrolling layout, as in the mock); every copy edits the same state.
  const periodChip = <FilterSelect className="cd-shared-chip" label="Period" icon="calendar" value={periodKey(period)} options={periodChoices} onChange={(key) => setPeriod(parsePeriodKey(key))} />
  const supplierChip = <FilterSelect className="cd-shared-chip" label="Supplier" value={supplier} options={supplierChoices} onChange={setSupplier} />

  async function copyFigures(title, lines) {
    const text = [`${title} · ${supplier} · ${label}`, ...lines].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      notify(`${title} figures copied`)
    } catch {
      notify('Copy is not available in this browser')
    }
  }

  function exportCsv() {
    const { pndl, dnpl, purchase, blocked, ledger, contract, market } = data
    const rows = [
      ['Coptech copper operations export'], ['Supplier', supplier], ['Period', label], ['Generated', new Date().toLocaleString('en-IN')], [],
      ['Market', 'Value', 'Unit'],
      ['LME copper price', market.close.toFixed(2), 'USD/MT'], ['Previous closing price', market.previous.toFixed(2), 'USD/MT'], ['3-month average price', market.average3m.toFixed(2), 'USD/MT'],
      ['SBI TT rate', market.tt.toFixed(2), 'INR/USD'], ['TT cost', market.ttCost.toFixed(2), 'INR/KG'], ['Landing cost', market.landing.toFixed(2), 'INR/KG'], [],
      ['Position', 'Value', 'Unit'],
      ['Required quantity', pndl.required.toFixed(3), 'MT'], ['Booked', pndl.booked.toFixed(3), 'MT'], ['Lifted', pndl.lifted.toFixed(3), 'MT'], ['Pending lifting (PNDL)', pndl.pending.toFixed(3), 'MT'],
      ['Price linked', dnpl.priced.toFixed(3), 'MT'], ['Pending price linking (DNPL)', dnpl.pending.toFixed(3), 'MT'],
      ['Purchase value', purchase.total.toFixed(2), 'INR lakh'], ['Blocked amount', blocked.total.toFixed(2), 'INR lakh'], ['Blocked - security deposit', blocked.securityDeposit.toFixed(2), 'INR lakh'], ['Blocked - FA charges remaining', blocked.faRemaining.toFixed(2), 'INR lakh'],
      ['Ledger available', ledger.available.toFixed(2), 'INR lakh'], ['Opening balance', ledger.opening.toFixed(2), 'INR lakh'], ['Utilization', ledger.utilization.toFixed(1), '%'], [],
      ['Product', 'Booked (MT)', 'Lifted (MT)', 'Linked (MT)', 'Blocked (INR lakh)', 'Status'],
      ...data.products.map((item) => [item.name, item.booked.toFixed(3), item.lifted.toFixed(3), item.linked.toFixed(3), item.blocked.toFixed(2), item.linkedShare >= 99 ? 'Completed' : 'In progress']), [],
      ['Division', ...DIVISION_SERIES.map((series) => `${series.label} (MT)`)],
      ...data.divisions.map((item) => [item.name, ...DIVISION_SERIES.map((series) => item[series.key].toFixed(3))]), [],
      ['Contract', fiscalYearLabel(contract.fiscalYear)], ['Contract quantity (MT)', contract.quantity.toFixed(3)], ['Lifted quantity (MT)', contract.lifted.toFixed(3)], ['Priced quantity (MT)', contract.priced.toFixed(3)], ['Pending balance (MT)', contract.pending.toFixed(3)], [],
      ['Charge', 'Amount (INR)'], ...Object.entries(data.charges).map(([key, value]) => [CHARGE_LABELS[key], Math.round(value)]),
    ]
    downloadCsv(`coptech-${supplier.toLowerCase()}-${periodKey(period)}.csv`, rows)
    notify('Dashboard exported as CSV')
  }

  const toggleTheme = () => setTheme(theme === 'light' ? 'dark' : 'light')
  const profileItems = [
    { label: 'Profile', icon: 'userCircle', current: activeView === 'profile', onSelect: () => onNavigate('profile') },
    { separator: true },
    { label: 'Sign out', icon: 'logout', onSelect: onSignOut },
  ]
  const isBoard = activeView === 'dashboard'
  const mainClass = isBoard ? 'cd-board' : activeView === 'user-management' ? 'cd-page-fit' : activeView === 'supplier-master' ? 'cd-page-master' : activeView === 'market-prices' ? 'cd-page-market' : activeView === 'payment-tracking' ? 'cd-page-payment' : activeView === 'ledger' ? 'cd-page-ledger' : activeView.startsWith('reports') ? 'cd-page-reports' : (activeView.startsWith('settings-') || ['booking-strategy', 'requirement-gathering', 'booking'].includes(activeView)) ? 'cd-page-settings' : 'cd-page-form'
  const firstName = user.name.trim().split(/\s+/)[0]

  return <div className={`cd-app ${collapsed ? 'is-collapsed' : ''} ${activeView === 'dashboard' ? 'is-dashboard' : 'is-page'}`} data-theme={theme}>
    <GlyphDefs />
    <a className="cd-skip-link" href="#cd-main">Skip to content</a>
    <Sidebar user={user} activeView={activeView} onNavigate={onNavigate} collapsed={collapsed} open={navOpen} onClose={closeNav} canViewMasters={canViewMasters} canViewProcurement={canViewProcurement} canViewMarket={canViewMarket} canViewPayment={canViewPayment} canViewReports={canViewReports} />
    <div className="cd-workspace">
    <header className="cd-topbar">
      <button className="cd-top-button cd-icon-only cd-menu-toggle" type="button" aria-label="Open navigation" aria-controls="cd-sidebar" aria-expanded={navOpen} onClick={() => setNavOpen(true)}><Icon name="menu" size={22} /></button>
      <button className="cd-top-button cd-icon-only cd-collapse" type="button" aria-controls="cd-sidebar" aria-expanded={!collapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed((value) => !value)}><Icon name={collapsed ? 'panelOpen' : 'panelClose'} size={21} /></button>
      <div className="cd-page-heading">
        <p className="cd-page-name">{PAGE_TITLES[activeView] || 'Dashboard'}</p>
        {activeView === 'dashboard' && <p className="cd-page-context">Copper operations · {supplier} · {label}</p>}
      </div>
      {activeView === 'dashboard' && <div className="cd-topbar-filters" aria-label="Dashboard filters">
        <FilterSelect label="Period" icon="calendar" value={periodKey(period)} options={periodChoices} onChange={(key) => setPeriod(parsePeriodKey(key))} />
        <FilterSelect label="Supplier" value={supplier} options={supplierChoices} onChange={setSupplier} />
      </div>}
      <div className="cd-topbar-actions">
        {activeView === 'dashboard' && <button className="cd-top-button cd-export" type="button" onClick={exportCsv}><Icon name="download" size={20} /><span>Export</span></button>}
        <NotificationButton alerts={alerts} role={user.role} onOpen={(view) => { if (view && view !== activeView) onNavigate(view) }} onViewAll={() => { if (activeView !== 'dashboard') onNavigate('dashboard'); window.requestAnimationFrame(() => window.requestAnimationFrame(() => scrollToSection('cd-alerts-title'))) }} />
        <ThemeSwitch theme={theme} onToggle={toggleTheme} />
        <PopoverMenu label="Account" items={profileItems} className="cd-profile-menu"
          header={<div className="cd-menu-header"><strong>{user.name}</strong><small>{user.email}</small></div>}
          renderTrigger={(props) => <button className="cd-profile" type="button" {...props}>
            <span className="cd-avatar" aria-hidden="true">{user.initials}</span>
            <span className="cd-profile-copy"><strong>{firstName}</strong><small>{user.role === 'admin' ? 'Administrator' : 'Approver'}</small></span>
            <Icon className="cd-profile-chevron" name="chevronDown" size={18} />
            <span className="sr-only">Account menu</span>
          </button>} />
      </div>
    </header>

    <main className={`cd-main ${mainClass}`} id="cd-main" tabIndex={-1}>
      {!isBoard ? children : <>
        <section className="cd-card cd-hero cd-area-hero" aria-labelledby="cd-hero-title">
          <img className="cd-hero-coil" src={theme === 'dark' ? darkCoil : lightCoil} alt="" width="1100" height="1100" decoding="async" fetchPriority="high" />
          <div className="cd-hero-copy">
            <p className="cd-eyebrow">Copper operations - {label}</p>
            <h1 id="cd-hero-title">Plan the copper move.<span>Book with visibility.</span></h1>
            <p className="cd-hero-lede">Track landing cost, booking, lifting, price linking and purchase value in one view.</p>
            <ul className="cd-hero-points">
              <li><Glyph name="bars" size={26} /><span>Plan<br />smarter</span></li>
              <li><Glyph name="bolt" size={26} /><span>Execute<br />faster</span></li>
              <li><Glyph name="shield" size={26} /><span>Higher<br />confidence</span></li>
            </ul>
          </div>
          <aside className="cd-lme" aria-labelledby="cd-lme-title">
            <h2 id="cd-lme-title">LME copper price</h2>
            <p className="cd-lme-price">{fmt.usd(data.market.close)}</p>
            <div className="cd-lme-meta">
              <p className="cd-lme-unit">per MT - USD</p>
              <p className="cd-lme-tt" title={`SBI TT ${fmt.inr(data.market.tt)}/USD`}>TT cost: {fmt.inr(data.market.ttCost)}/KG</p>
            </div>
            <dl className="cd-lme-rows">
              <div><dt>Previous closing price</dt><dd>{fmt.usd(data.market.previous)}</dd></div>
              <div><dt>3-month average price</dt><dd>{fmt.usd(data.market.average3m)}</dd></div>
            </dl>
            <Sparkline points={data.market.sparkline} format={(value) => fmt.usd(value)} label="LME copper monthly closing price, last eight months" />
            <p className="cd-live"><i aria-hidden="true" />{fmt.relativeTime(snapshotAt, now)}</p>
          </aside>
        </section>

        <div className="cd-grid cd-kpis">
          <KpiCard id="cd-pndl" className="cd-area-pndl" glyph="star" title="PNDL - Priced not dispatched" menu={[
            { label: 'View product split', icon: 'cube', onSelect: () => scrollToSection('cd-products-title') },
            { label: 'Copy figures', icon: 'copy', onSelect: () => copyFigures('PNDL', [`Pending lifting: ${fmt.mt(data.pndl.pending)}`, `Booked: ${fmt.mt(data.pndl.booked)}`, `Lifted: ${fmt.mt(data.pndl.lifted)}`, `Required quantity: ${fmt.mt(data.pndl.required)}`]) },
          ]}>
            <Ratio items={[{ value: fmt.mt(data.pndl.pending), label: 'Pending lifting', accent: true }, { value: fmt.mt(data.pndl.booked), label: 'Booked' }]} />
            <div className="cd-progress-block">
              <p className="cd-progress-value" title="Lifted against booked quantity">{fmt.percent(data.pndl.progress)}</p>
              <ProgressBar value={data.pndl.progress} label={`Lifted ${fmt.percent(data.pndl.progress)} of booked quantity`} />
            </div>
            <p className="cd-kpi-foot"><span>Pending <b>{fmt.quantity(data.pndl.pending)}</b></span><span>Lifted <b>{fmt.quantity(data.pndl.lifted)}</b></span><span>Required quantity <b>{fmt.quantity(data.pndl.required)}MT</b></span></p>
          </KpiCard>

          <KpiCard id="cd-dnpl" className="cd-area-dnpl" glyph="target" title="DNPL - Dispatched not priced" menu={[
            { label: 'View product split', icon: 'cube', onSelect: () => scrollToSection('cd-products-title') },
            { label: 'Copy figures', icon: 'copy', onSelect: () => copyFigures('DNPL', [`Pending price linking: ${fmt.mt(data.dnpl.pending)}`, `Lifted: ${fmt.mt(data.dnpl.lifted)}`, `Booked: ${fmt.mt(data.dnpl.booked)}`, `Price linked: ${fmt.mt(data.dnpl.priced)}`]) },
          ]}>
            <Ratio items={[{ value: fmt.mt(data.dnpl.pending), label: 'Pending price linking', accent: true }, { value: fmt.mt(data.dnpl.lifted), label: 'Lifted' }, { value: fmt.mt(data.dnpl.booked), label: 'Booked' }]} />
            <div className="cd-progress-block">
              <p className="cd-progress-value" title="Price linked against lifted quantity">{fmt.percent(data.dnpl.progress)}</p>
              <ProgressBar value={data.dnpl.progress} label={`Price linked ${fmt.percent(data.dnpl.progress)} of lifted quantity`} />
            </div>
            <p className="cd-kpi-foot"><span>Pending <b>{fmt.quantity(data.dnpl.pending)}</b></span><span>Lifted <b>{fmt.quantity(data.dnpl.lifted)}</b></span><span>Required quantity <b>{fmt.quantity(data.dnpl.required)}MT</b></span></p>
          </KpiCard>

          <KpiCard id="cd-purchase" className="cd-area-purchase" glyph="rupee" title="Purchase value" menu={[
            { label: 'View charges breakdown', icon: 'coins', onSelect: () => scrollToSection('cd-charges-title') },
            { label: 'Copy figures', icon: 'copy', onSelect: () => copyFigures('Purchase value', [`Purchase value: ${fmt.lakhs(data.purchase.total)}`, ...data.purchase.rows.map((row) => `${row.label}: ${fmt.rupeesSmart(row.value)} (${fmt.rupeesSmart(row.delta, { signed: true })} vs ${previousLabel})`)]) },
          ]}>
            <p className="cd-kpi-value">{fmt.lakhs(data.purchase.total)}</p>
            <ul className="cd-rows cd-delta-rows">
              {data.purchase.rows.map((row) => <li key={row.key} className={row.key === 'provisional' ? 'is-compact' : ''}>
                <span>{row.key === 'provisional' ? row.label : <b className="cd-row-tag">{row.label}</b>} {fmt.rupeesSmart(row.value)}</span>
                <Delta value={row.delta} previousLabel={previousLabel} />
              </li>)}
            </ul>
          </KpiCard>

          <KpiCard id="cd-blocked" className="cd-area-blocked" glyph="lock" title="Blocked amount" menu={[
            { label: 'View product split', icon: 'cube', onSelect: () => scrollToSection('cd-products-title') },
            { label: 'Copy figures', icon: 'copy', onSelect: () => copyFigures('Blocked amount', [`Blocked amount: ${fmt.lakhs(data.blocked.total)}`, `Security deposit: ${fmt.lakhs(data.blocked.securityDeposit)}`, `FA charges remaining: ${fmt.lakhs(data.blocked.faRemaining)}`]) },
          ]}>
            <p className="cd-kpi-value">{fmt.lakhs(data.blocked.total)}</p>
            <p className="cd-kpi-caption">Related monthly figures</p>
            <dl className="cd-rows">
              <div><dt>Security deposit</dt><dd>{fmt.lakhs(data.blocked.securityDeposit)}</dd></div>
              <div><dt>FA charges remaining</dt><dd>{fmt.lakhs(data.blocked.faRemaining)}</dd></div>
            </dl>
          </KpiCard>

          <KpiCard id="cd-ledger" className="cd-area-ledger" glyph="ledger" title="Ledger balance" menu={[
            { label: 'View operating model', icon: 'activity', onSelect: () => scrollToSection('cd-operating-title') },
            { label: 'Copy figures', icon: 'copy', onSelect: () => copyFigures('Ledger balance', [`Available balance: ${fmt.lakhs(data.ledger.available)}`, `Opening balance: ${fmt.lakhs(data.ledger.opening)}`, `Nett payment: ${fmt.lakhs(data.ledger.netPayment)}`, `Utilization: ${fmt.percent(data.ledger.utilization)}`]) },
          ]}>
            <p className="cd-kpi-value">{fmt.lakhs(data.ledger.available)}</p>
            <p className="cd-split cd-kpi-caption"><span>Available balance</span><span>{fmt.lakhs(data.ledger.available)}</span></p>
            <ProgressBar value={data.ledger.utilization} label={`Utilization ${fmt.percent(data.ledger.utilization)}`} />
            <p className="cd-split cd-ledger-foot"><span>Nett payment {fmt.lakhs(data.ledger.netPayment)}</span><span>Utilization {fmt.percent(data.ledger.utilization)}</span></p>
          </KpiCard>
        </div>

        <section className="cd-card cd-section cd-operating cd-area-operating" aria-labelledby="cd-operating-title">
          <SectionHead id="cd-operating-title" glyph="flow" eyebrow="Live operating model" title="From booking to purchase value" subtitle={`${label} workbook status across the operating cycle.`} actions={<>{periodChip}{supplierChip}</>} />
          <ul className="cd-tiles">
            {[
              { tone: 'booking', label: 'Booking', value: fmt.mt(data.operating.booking), note: 'Current booking' },
              { tone: 'lifting', label: 'Lifting', value: fmt.mt(data.operating.lifting), note: 'Lifted against booking' },
              { tone: 'linking', label: 'Price linking', value: fmt.mt(data.operating.linking), note: 'Current linked' },
              { tone: 'purchase', label: 'Purchase value', value: fmt.lakhs(data.operating.purchase), note: 'Current month' },
              { tone: 'ledger', label: 'Ledger available', value: fmt.lakhs(data.operating.ledger), note: 'Available credits' },
            ].map((tile) => <li key={tile.tone} className={`cd-stage is-${tile.tone}`}><span>{tile.label}</span><strong>{tile.value}</strong><small>{tile.note}</small></li>)}
          </ul>
        </section>

        <div className="cd-grid cd-grid-2 cd-grid-charts">
          <section className="cd-card cd-section cd-price-card cd-area-prices" aria-labelledby="cd-prices-title">
            <SectionHead id="cd-prices-title" glyph="chartFrame" eyebrow="Price reference" title={priceSeries === 'landing' ? 'Landing cost' : 'TT cost'}
              actions={<Segmented label="Price granularity" value={granularity} onChange={setGranularity} options={[{ value: 'day', label: 'Day-wise' }, { value: 'month', label: 'Monthly' }, { value: 'year', label: 'Yearly' }]} />} />
            <LineChart key={`${granularity}-${priceSeries}`} labels={data.prices[granularity].labels} values={data.prices[granularity][priceSeries === 'landing' ? 'landing' : 'ttCost']}
              format={(value) => `${fmt.inr(value)}/KG`} axisFormat={(value) => fmt.inr(value, 0)}
              label={`${priceSeries === 'landing' ? 'Landing cost' : 'TT cost'} in rupees per KG, ${granularity === 'day' ? `day-wise for ${label}` : granularity === 'month' ? 'monthly, trailing twelve months' : 'yearly fiscal averages'}`} />
            <Segmented className="cd-series-toggle" label="Price series" value={priceSeries} onChange={setPriceSeries} options={[{ value: 'landing', label: <><i className="cd-series-line" aria-hidden="true" />Landing cost</> }, { value: 'tt', label: <><i className="cd-series-line" aria-hidden="true" />TT cost</> }]} />
          </section>

          <section className="cd-card cd-section cd-division-card cd-area-divisions" aria-labelledby="cd-divisions-title">
            <SectionHead id="cd-divisions-title" glyph="nodes" eyebrow="Division-wise operations" title="Requirement, booking, lifting & price linking" subtitle="Monthly quantities split by division." actions={<>{periodChip}{supplierChip}</>} />
            <GroupedBarChart groups={data.divisions} series={DIVISION_SERIES} format={(value) => fmt.mt(value)} label={`Division-wise quantities in MT for ${supplier}, ${label}`} />
            <ul className="cd-legend">
              {DIVISION_SERIES.map((series) => <li key={series.key}><i className={`cd-swatch cd-swatch-${series.key}`} aria-hidden="true" />{series.label} {fmt.mt(data.divisionTotals[series.key])}</li>)}
            </ul>
          </section>
        </div>

        <section className="cd-card cd-section cd-product-card cd-area-products" aria-labelledby="cd-products-title">
          <SectionHead id="cd-products-title" glyph="bars" eyebrow="Product performance" title="Booked, lifted, linked & purchase value by month" subtitle={`${product === 'all' ? 'All products' : product} - current fiscal cycle.`}
            actions={<><FilterSelect label="Product" value={product} onChange={setProduct} options={[{ value: 'all', label: 'All products' }, ...PRODUCTS.map((name) => ({ value: name, label: name }))]} />{supplierChip}{periodChip}</>} />
          <div className="cd-table-scroll">
            <table className="cd-table">
              <thead><tr><th scope="col">Product</th><th scope="col">Booked (MT)</th><th scope="col">Lifted (MT)</th><th scope="col">Linked (MT)</th><th scope="col">Purchase value</th><th scope="col">Blocked amount</th><th scope="col" className="cd-col-status">Status</th></tr></thead>
              <tbody>{data.products.filter((item) => product === 'all' || item.name === product).map((item) => <tr key={item.name}>
                <th scope="row">{item.name}</th>
                <td>{fmt.plain3(item.booked)}</td>
                <td>{fmt.plain3(item.lifted)}</td>
                <td>{fmt.plain3(item.linked)}</td>
                <td>Included in {fmt.lakhs(data.purchase.total)}</td>
                <td>{fmt.lakhs(item.blocked)}</td>
                <td className="cd-col-status"><span className={`cd-status ${item.linkedShare >= 99 ? 'is-done' : ''}`} title={`${fmt.percent(item.linkedShare)} of booked quantity price-linked`}>{item.linkedShare >= 99 ? 'Completed' : 'In progress'}</span></td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="cd-card cd-section cd-contract-card cd-area-contract" aria-labelledby="cd-contract-title">
          <SectionHead id="cd-contract-title" glyph="document" eyebrow="Contract execution" title="Actual contract view" subtitle="Contract quantity versus lifting, priced quantity and pending balance."
            actions={<><FilterSelect label="Fiscal year" icon="calendarCycle" chevron={false} value={String(fiscalYearOf(period))} options={fyChoices} onChange={(fy) => setPeriod(periodInFiscalYear(period, Number(fy), latest))} />{supplierChip}</>} />
          <dl className="cd-contract-stats">
            <div><dt>Contract quantity</dt><dd>{fmt.mt3(data.contract.quantity)}</dd><dd className="cd-stat-note">Actual annual contract</dd></div>
            <div><dt>Lifted quantity</dt><dd>{fmt.mt3(data.contract.lifted)}</dd><dd className="cd-stat-note">Executed quantity</dd></div>
            <div><dt>Priced quantity</dt><dd>{fmt.mt3(data.contract.priced)}</dd><dd className="cd-stat-note">Price linked quantity</dd></div>
            <div><dt>Pending balance</dt><dd>{fmt.mt3(data.contract.pending)}</dd><dd className="cd-stat-note">Balance to lift</dd></div>
          </dl>
          <ProgressBar className="cd-progress-wide" value={data.contract.progress} label={`${fmt.percent(data.contract.progress)} of annual contract lifted`} />
          <p className="cd-split cd-contract-foot"><span><b className="cd-highlight">{fmt.mt3(data.contract.lifted)} lifted</b> - {fmt.percent(data.contract.progress)}</span><span>Pending <b>{fmt.mt3(data.contract.pending)}</b> - Total <b>{fmt.mt3(data.contract.quantity)}</b></span></p>
        </section>

        <div className="cd-grid cd-grid-2">
          <section className="cd-card cd-section cd-charges-card cd-area-charges" aria-labelledby="cd-charges-title">
            <SectionHead id="cd-charges-title" glyph="coins" eyebrow="Purchase value adjustments" title="Charges breakdown" subtitle={`Current month - ${monthName} - ${supplier}`}
              badge={<span className="cd-count" aria-label={`Month ${monthName}`}>{label}</span>} />
            <dl className="cd-rows cd-rows-loose">
              {Object.entries(data.charges).map(([key, value]) => <div key={key}><dt>{CHARGE_LABELS[key]}</dt><dd>{fmt.rupees(value)}</dd></div>)}
            </dl>
          </section>

          <section className="cd-card cd-section cd-alerts-card cd-area-alerts" aria-labelledby="cd-alerts-title">
            <SectionHead id="cd-alerts-title" glyph="bell" eyebrow="Alert" title="Benefit & loss alerts" subtitle={`Auto-refresh - latest available ${label} pricing snapshot - ${fmt.clockTime(snapshotAt)}`}
              badge={<span className="cd-count" aria-label={`${alerts.length} alerts`}>{String(alerts.length).padStart(2, '0')}</span>} />
            <dl className="cd-rows cd-rows-loose cd-alert-rows">
              {alerts.map((alert) => <div key={alert.key}><dt>{alert.label}</dt><dd className={`is-${alert.status.tone}`} title={alert.key === 'exposure' ? 'Annual contract balance still to lift' : `${alert.status.change >= 0 ? '+' : ''}${alert.status.change.toFixed(2)}% vs previous snapshot`}>{alertValue(alert)}</dd></div>)}
            </dl>
          </section>
        </div>
      </>}
    </main>
    </div>
    <ToastViewport />
    <div id="cd-overlay-root" className="cd-overlays" />
  </div>
}
