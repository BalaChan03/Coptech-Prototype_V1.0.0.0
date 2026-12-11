import { useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import './dashboard/forecast.css'
import './dashboard/fc-loading.css'

const W = 380
const H = 270
const CX = W / 2
const CY = H / 2 + 4
const R = 92

/** "AI is forecasting" screen: an AI core with a radar sweep, linked to one node per strategy. Pulses travel to each node as it is analysed. */
export default function ForecastLoader({ title = 'Forecasting your best strategy', subtitle, steps, nodes = [], duration = 4800, onDone }) {
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const total = reduced ? 1200 : duration
  const [progress, setProgress] = useState(0)
  const finished = useRef(false)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    const started = performance.now()
    const timer = setInterval(() => {
      const raw = Math.min(1, (performance.now() - started) / total)
      setProgress(raw < 0.5 ? 2 * raw * raw : 1 - ((-2 * raw + 2) ** 2) / 2)
      if (raw >= 1 && !finished.current) { finished.current = true; clearInterval(timer); setTimeout(() => done.current?.(), 400) }
    }, 40)
    return () => clearInterval(timer)
  }, [total])

  const activeStep = Math.min(steps.length - 1, Math.floor(progress * steps.length))
  const activeNode = Math.min(nodes.length - 1, Math.floor(progress * nodes.length))
  const percent = Math.round(progress * 100)
  const points = nodes.map((label, index) => {
    const angle = (-90 + (360 / nodes.length) * index) * (Math.PI / 180)
    return { label, x: CX + Math.cos(angle) * R * 1.45, y: CY + Math.sin(angle) * R, cos: Math.cos(angle), sin: Math.sin(angle) }
  })

  return <div className="cd-fc" role="region" aria-label="AI forecast in progress">
    <div className="cd-fc-net" style={{ width: W, height: H }} aria-hidden="true">
      <span className="cd-fc-radar" style={{ left: CX - 105, top: CY - 105 }} />
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <ellipse cx={CX} cy={CY} rx={R * 1.45} ry={R} className="cd-fc-orbitline" />
        <ellipse cx={CX} cy={CY} rx={R * 0.82} ry={R * 0.56} className="cd-fc-orbitline is-inner" />
        {points.map((p, index) => {
          const reached = progress >= (index + 1) / nodes.length
          const live = index === activeNode && !reached
          return <g key={p.label} className={`cd-fc-node ${reached ? 'is-done' : live ? 'is-live' : ''}`}>
            <line x1={CX} y1={CY} x2={p.x} y2={p.y} className="cd-fc-link" />
            {(live || reached) && !reduced && <circle r="3.4" className="cd-fc-pulse-dot"><animateMotion dur="1.1s" repeatCount="indefinite" path={`M${CX} ${CY} L${p.x} ${p.y}`} /></circle>}
            <circle cx={p.x} cy={p.y} r="17" className="cd-fc-ring" />
            <circle cx={p.x} cy={p.y} r="11" className="cd-fc-dot" />
            {reached && <path d={`M${p.x - 4.5} ${p.y} l3.3 3.4 l6-6.6`} className="cd-fc-tick" />}
            <text x={p.x + p.cos * 0} y={p.y + (p.sin < -0.5 ? -26 : 34)} textAnchor="middle" className="cd-fc-label">{p.label}</text>
          </g>
        })}
      </svg>
      <span className="cd-fc-core" style={{ left: CX - 32, top: CY - 32 }}><svg className="cd-fc-star" width="30" height="32" viewBox="5 3 17 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" /></svg></span>
    </div>

    <p className="cd-onb-count cd-fc-tag"><span className="cd-fc-live" aria-hidden="true" />AI forecast</p>
    <h1 className="cd-fc-title">{title}</h1>
    {subtitle && <p className="cd-onb-help cd-fc-sub">{subtitle}</p>}
    <p className="cd-fc-status" key={activeStep} aria-live="polite">{steps[activeStep]}</p>

    <div className="cd-fc-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Forecast progress">
      <span style={{ width: `${percent}%` }} />
      <b>{percent}%</b>
    </div>
    <p className="cd-fc-disclaimer"><Icon name="warning" size={13} />AI can make mistakes. Please verify the forecast.</p>
  </div>
}
