import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * Chart tooltip drawn above the page (not inside the card), so a short card never cuts it off, and kept inside the screen.
 * (x, y) are measured from the top-left of the chart box; placement 'above' sits over the point, 'below' starts at it.
 */
function FloatingTip({ chartRef, x, y, placement = 'below', className = '', children }) {
  const tip = useRef(null)
  const [pos, setPos] = useState(null)
  useLayoutEffect(() => {
    const box = chartRef.current?.getBoundingClientRect()
    const element = tip.current
    if (!box || !element) return
    const w = element.offsetWidth
    const h = element.offsetHeight
    const left = Math.max(8, Math.min(box.left + x - w / 2, window.innerWidth - w - 8))
    const wanted = placement === 'above' ? box.top + y - h - 14 : box.top + y
    const top = Math.max(8, Math.min(wanted, window.innerHeight - h - 8))
    setPos((previous) => (previous && Math.abs(previous.left - left) < 0.5 && Math.abs(previous.top - top) < 0.5 ? previous : { left, top }))
  })
  const host = chartRef.current?.closest('.cd-app') || document.body
  return createPortal(<div ref={tip} className={`cd-tooltip cd-tooltip-fixed ${className}`} style={{ left: pos ? pos.left : -9999, top: pos ? pos.top : -9999 }} role="status">{children}</div>, host)
}

/**
 * Measures the chart box. The box gets its size from CSS (fixed height when the page
 * scrolls, flex height in the one-screen layout) and the SVG is absolutely positioned
 * inside it, so measuring never feeds back into layout. Font size drives chart padding.
 */
function useChartBox() {
  const ref = useRef(null)
  const [box, setBox] = useState({ width: 0, height: 0, font: 14 })
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return undefined
    const measure = () => {
      const rect = element.getBoundingClientRect()
      const font = parseFloat(window.getComputedStyle(element).fontSize) || 14
      setBox((current) => (Math.abs(current.width - rect.width) < 0.5 && Math.abs(current.height - rect.height) < 0.5 && current.font === font ? current : { width: rect.width, height: rect.height, font }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, box]
}

export function niceTicks(min, max, count = 4) {
  let low = min
  let high = max
  if (low === high) { low -= 1; high += 1 }
  const raw = (high - low) / Math.max(count - 1, 1)
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((multiple) => multiple * power).find((candidate) => candidate >= raw) || raw
  const start = Math.floor(low / step) * step
  const end = Math.ceil(high / step) * step
  const ticks = []
  for (let value = start; value <= end + step / 2; value += step) ticks.push(Number(value.toFixed(10)))
  return ticks
}

/** Monotone cubic interpolation (Fritsch–Carlson) so the line never overshoots the data. */
function monotonePath(points) {
  if (points.length === 0) return ''
  if (points.length < 3) return points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ')
  const count = points.length
  const dx = []
  const slope = []
  for (let index = 0; index < count - 1; index += 1) {
    dx[index] = points[index + 1].x - points[index].x
    slope[index] = (points[index + 1].y - points[index].y) / dx[index]
  }
  const tangent = [slope[0]]
  for (let index = 1; index < count - 1; index += 1) {
    if (slope[index - 1] * slope[index] <= 0) tangent[index] = 0
    else tangent[index] = (3 * (dx[index - 1] + dx[index])) / ((2 * dx[index] + dx[index - 1]) / slope[index - 1] + (dx[index] + 2 * dx[index - 1]) / slope[index])
  }
  tangent[count - 1] = slope[count - 2]
  let path = `M${points[0].x},${points[0].y}`
  for (let index = 0; index < count - 1; index += 1) {
    const third = dx[index] / 3
    path += ` C${points[index].x + third},${points[index].y + tangent[index] * third} ${points[index + 1].x - third},${points[index + 1].y - tangent[index + 1] * third} ${points[index + 1].x},${points[index + 1].y}`
  }
  return path
}

/** Closes the tooltip when a tap or click lands outside the chart. */
function useDismissOutside(ref, active, setActive) {
  useEffect(() => {
    if (active === null) return undefined
    const away = (event) => { if (!ref.current?.contains(event.target)) setActive(null) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [active, ref, setActive])
}

function useActiveIndex(length) {
  const [active, setActive] = useState(null)
  const onKeyDown = useCallback((event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(event.key)) return
    event.preventDefault()
    setActive((current) => {
      if (event.key === 'Escape') return null
      if (event.key === 'Home') return 0
      if (event.key === 'End') return length - 1
      if (current === null) return event.key === 'ArrowLeft' ? length - 1 : 0
      return Math.min(length - 1, Math.max(0, current + (event.key === 'ArrowRight' ? 1 : -1)))
    })
  }, [length])
  return [active, setActive, onKeyDown]
}

export function LineChart({ labels, values, format, axisFormat = format, label }) {
  const [ref, { width, height, font }] = useChartBox()
  const gradientId = useId().replace(/:/g, '')
  const [active, setActive, onKeyDown] = useActiveIndex(values.length)
  useDismissOutside(ref, active, setActive)
  const pad = { top: font * 1.1, right: font * 1.5, bottom: font * 2.4, left: font * 4.7 }
  const plotWidth = Math.max(width - pad.left - pad.right, 10)
  const plotHeight = Math.max(height - pad.top - pad.bottom, 10)
  const ticks = niceTicks(Math.min(...values), Math.max(...values), height < font * 12 ? 3 : 4)
  const domainMin = ticks[0]
  const domainMax = ticks[ticks.length - 1]
  const x = (index) => pad.left + (values.length === 1 ? plotWidth / 2 : (index / (values.length - 1)) * plotWidth)
  const y = (value) => pad.top + ((domainMax - value) / (domainMax - domainMin || 1)) * plotHeight
  const points = values.map((value, index) => ({ x: x(index), y: y(value) }))
  const line = monotonePath(points)
  const area = points.length ? `${line} L${points[points.length - 1].x},${pad.top + plotHeight} L${points[0].x},${pad.top + plotHeight} Z` : ''
  const showEvery = Math.max(1, Math.ceil(labels.length / Math.max(Math.floor(plotWidth / (font * 4.6)), 1)))
  const dot = font * 0.36

  function handlePointer(event) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const relative = event.clientX - bounds.left - pad.left
    const index = Math.round((relative / plotWidth) * (values.length - 1))
    setActive(Math.min(values.length - 1, Math.max(0, index)))
  }

  const summary = labels.map((item, index) => `${item}: ${format(values[index])}`).join(', ')
  return <div className="cd-chart cd-chart-line" ref={ref} tabIndex={0} role="group" aria-label={`${label}. Use left and right arrow keys to read values.`} onKeyDown={onKeyDown} onBlur={() => setActive(null)}>
    {width > 0 && height > 0 && <svg width={width} height={height} role="img" aria-label={`${label}: ${summary}`} onPointerMove={handlePointer} onPointerDown={handlePointer} onPointerLeave={(event) => { if (event.pointerType !== 'touch') setActive(null) }}>
      <defs>
        <linearGradient id={`${gradientId}-area`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="cd-line-area-top" />
          <stop offset="1" className="cd-line-area-bottom" />
        </linearGradient>
      </defs>
      {ticks.map((tick) => <g key={tick}>
        <line className="cd-gridline" x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} />
        <text className="cd-axis" x={pad.left - font * 0.9} y={y(tick)} dominantBaseline="middle" textAnchor="end">{axisFormat(tick)}</text>
      </g>)}
      {points.map((point, index) => <line key={labels[index]} className="cd-gridline cd-gridline-vertical" x1={point.x} x2={point.x} y1={pad.top} y2={pad.top + plotHeight} />)}
      <path d={area} fill={`url(#${gradientId}-area)`} />
      <path d={line} className="cd-line" />
      {active !== null && <line className="cd-guide" x1={points[active].x} x2={points[active].x} y1={pad.top} y2={pad.top + plotHeight} />}
      {points.map((point, index) => <circle key={labels[index]} className={`cd-dot ${active === index ? 'is-active' : ''}`} cx={point.x} cy={point.y} r={active === index ? dot * 1.3 : dot} />)}
      {labels.map((item, index) => (labels.length - 1 - index) % showEvery === 0 && <text key={item} className="cd-axis" x={x(index)} y={height - font * 0.55} textAnchor="middle">{item}</text>)}
    </svg>}
    {active !== null && width > 0 && height > 0 && <FloatingTip chartRef={ref} x={points[active].x} y={points[active].y} placement="above">
      <span>{labels[active]}</span><strong>{format(values[active])}</strong>
    </FloatingTip>}
  </div>
}

export function Sparkline({ points, format, label }) {
  const [ref, { width, height, font }] = useChartBox()
  const values = points.map((point) => point.value)
  const pad = { top: font * 0.6, right: font * 0.5, bottom: font * 0.6, left: font * 0.5 }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const plotWidth = Math.max(width - pad.left - pad.right, 10)
  const plotHeight = Math.max(height - pad.top - pad.bottom, 4)
  const coords = values.map((value, index) => ({
    x: pad.left + (index / Math.max(values.length - 1, 1)) * plotWidth,
    y: pad.top + ((max - value) / (max - min || 1)) * plotHeight,
  }))
  const summary = points.map((point) => `${point.label}: ${format(point.value)}`).join(', ')
  return <div className="cd-sparkline" ref={ref}>
    {width > 0 && height > 0 && <svg width={width} height={height} role="img" aria-label={`${label}: ${summary}`}>
      {[0, 1, 2, 3].map((row) => <line key={row} className="cd-gridline" x1={0} x2={width} y1={pad.top + (plotHeight * row) / 3} y2={pad.top + (plotHeight * row) / 3} />)}
      {[0.25, 0.5, 0.75].map((column) => <line key={column} className="cd-gridline cd-gridline-vertical" x1={width * column} x2={width * column} y1={0} y2={height} />)}
      <path d={coords.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ')} className="cd-line cd-line-thin" />
      {coords.map((point, index) => <circle key={points[index].label} className="cd-dot cd-dot-small" cx={point.x} cy={point.y} r={Math.max(2.4, font * 0.24)}><title>{`${points[index].label}: ${format(points[index].value)}`}</title></circle>)}
    </svg>}
  </div>
}

export function GroupedBarChart({ groups, series, format, label }) {
  const [ref, { width, height, font }] = useChartBox()
  const uid = useId().replace(/:/g, '')
  const [active, setActive, onKeyDown] = useActiveIndex(groups.length)
  useDismissOutside(ref, active, setActive)
  const pad = { top: font * 0.8, right: font * 0.5, bottom: font * 2.2, left: font * 2.8 }
  const plotWidth = Math.max(width - pad.left - pad.right, 10)
  const plotHeight = Math.max(height - pad.top - pad.bottom, 10)
  const max = Math.max(...groups.flatMap((group) => series.map(({ key }) => group[key])), 1)
  const ticks = niceTicks(0, max, plotHeight < font * 8 ? 4 : 6)
  const top = ticks[ticks.length - 1]
  const groupWidth = plotWidth / groups.length
  const barWidth = Math.max(5, Math.min(font * 1.9, (groupWidth * 0.62) / series.length))
  const barGap = Math.max(3, Math.min(10, barWidth * 0.45))
  const clusterWidth = series.length * barWidth + (series.length - 1) * barGap
  const y = (value) => pad.top + plotHeight - (value / top) * plotHeight

  const summary = groups.map((group) => `${group.name}: ${series.map(({ key, label: name }) => `${name} ${format(group[key])}`).join(', ')}`).join('; ')
  return <div className="cd-chart cd-chart-bars" ref={ref} tabIndex={0} role="group" aria-label={`${label}. Use left and right arrow keys to read each division.`} onKeyDown={onKeyDown} onBlur={() => setActive(null)}>
    {width > 0 && height > 0 && <svg width={width} height={height} role="img" aria-label={`${label}: ${summary}`} onPointerLeave={(event) => { if (event.pointerType !== 'touch') setActive(null) }}>
      <defs>
        {series.map(({ key }) => <linearGradient key={key} id={`${uid}-${key}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: `var(--cd-series-${key}-a)` }} />
          <stop offset="1" style={{ stopColor: `var(--cd-series-${key}-b)` }} />
        </linearGradient>)}
      </defs>
      {ticks.map((tick) => <g key={tick}>
        <line className={`cd-gridline ${tick === 0 ? 'cd-gridline-base' : ''}`} x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} />
        <text className="cd-axis" x={pad.left - font * 0.7} y={y(tick)} dominantBaseline="middle" textAnchor="end">{Number.isInteger(tick) ? tick : tick.toFixed(1)}</text>
      </g>)}
      {groups.map((group, groupIndex) => {
        const groupLeft = pad.left + groupIndex * groupWidth
        const start = groupLeft + (groupWidth - clusterWidth) / 2
        return <g key={group.name} className={`cd-bar-group ${active === groupIndex ? 'is-active' : ''}`} onPointerEnter={() => setActive(groupIndex)} onPointerDown={() => setActive(groupIndex)}>
          <rect className="cd-bar-hit" x={groupLeft} y={pad.top} width={groupWidth} height={plotHeight} />
          {groupIndex > 0 && <line className="cd-gridline cd-gridline-vertical" x1={groupLeft} x2={groupLeft} y1={pad.top} y2={pad.top + plotHeight} />}
          {series.map(({ key }, seriesIndex) => {
            const value = group[key]
            const barTop = y(value)
            return <rect key={key} className="cd-bar" x={start + seriesIndex * (barWidth + barGap)} y={barTop} width={barWidth} height={Math.max(pad.top + plotHeight - barTop, value > 0 ? 1.5 : 0)} rx={2} fill={`url(#${uid}-${key})`} />
          })}
          <text className="cd-axis cd-axis-strong" x={groupLeft + groupWidth / 2} y={height - font * 0.55} textAnchor="middle">{group.name}</text>
        </g>
      })}
    </svg>}
    {active !== null && width > 0 && height > 0 && <FloatingTip chartRef={ref} x={pad.left + active * groupWidth + groupWidth / 2} y={pad.top + 8} className="cd-tooltip-list">
      <span>{groups[active].name}</span>
      {series.map(({ key, label: name }) => <span key={key} className="cd-tooltip-row"><i className={`cd-swatch cd-swatch-${key}`} />{name}<strong>{format(groups[active][key])}</strong></span>)}
    </FloatingTip>}
  </div>
}
