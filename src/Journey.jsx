import { useState } from 'react'
import Icon from './Icon.jsx'
import './dashboard/journey.css'

/** The procurement journey, shared by Requirement gathering and Booking. */
export const JOURNEY_STAGES = [
  { id: 'requirement', title: 'Requirement', icon: 'file' },
  { id: 'approved', title: 'Approval', icon: 'shield' },
  { id: 'pndl', title: 'Book PNDL', icon: 'receipt' },
  { id: 'dnpl', title: 'DNPL - Lift', icon: 'trend' },
  { id: 'lift', title: 'Lift by strategy', icon: 'truck' },
]

const STATE_LABEL = { done: 'Done', progress: 'In progress', todo: 'Not started', locked: 'Locked', attention: 'Needs you' }

export function Ring({ value, total, label, size = 92 }) {
  const stroke = 8
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const pct = total > 0 ? Math.min(1, value / total) : 0
  return <div className="cd-jy-ring" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${value} of ${total}`}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <defs><linearGradient id="cd-jy-ring-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--cd-accent)" /><stop offset="1" stopColor="var(--cd-jy-done)" /></linearGradient></defs>
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--cd-track)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="url(#cd-jy-ring-grad)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - pct)} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dashoffset .5s var(--cd-ease)' }} />
    </svg>
    <span><b>{value}<small>/{total}</small></b><i>{label}</i></span>
  </div>
}

/** Horizontal stepper. Each step: { id, title, icon, state, meta, onClick?, active?, alert? } */
export function JourneyRail({ steps, label = 'Procurement journey', compact = false }) {
  return <ol className={`cd-jy-rail ${compact ? 'is-compact' : ''}`} aria-label={label}>
    {steps.map((step, index) => {
      const body = <>
        <span className="cd-jy-node" aria-hidden="true">{step.state === 'done' ? <Icon name="check" size={16} /> : <Icon name={step.icon} size={16} />}</span>
        <span className="cd-jy-text">
          <em>Step {index + 1}</em>
          <strong>{step.title}</strong>
          <small>{step.meta}</small>
          <span className={`cd-jy-chip is-${step.state}`}>{STATE_LABEL[step.state]}{step.alert ? <b>{step.alert}</b> : null}</span>
        </span>
      </>
      const previousDone = index > 0 && steps[index - 1].state === 'done'
      return <li key={step.id} className={`cd-jy-step is-${step.state} ${step.active ? 'is-active' : ''} ${previousDone ? 'is-after-done' : ''}`}>
        {step.onClick
          ? <button type="button" onClick={step.onClick} aria-current={step.active ? 'step' : undefined}>{body}</button>
          : <div className="cd-jy-static" aria-current={step.active ? 'step' : undefined}>{body}</div>}
      </li>
    })}
  </ol>
}

/** Page hero: title block, controls, journey ring and the rail. */
export function JourneyHero({ icon, eyebrow, title, subtitle, controls, badges, filters, action, ring, steps }) {
  // On a phone the card starts collapsed to a slim row of steps; the switch opens the full list.
  const [open, setOpen] = useState(() => !(typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches))
  return <section className={`cd-card cd-jy-hero ${open ? 'is-open' : 'is-closed'}`}>
    <div className="cd-jy-top">
      <span className="cd-tile"><Icon name={icon} size={22} /></span>
      <div className="cd-jy-title">
        <p className="cd-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {open && <p className="cd-subtitle">{subtitle}</p>}
      </div>
      {filters && <div className="cd-jy-filterslot">{filters}</div>}
      {ring && open && <Ring {...ring} />}
      <button type="button" role="switch" className="cd-jy-toggle" onClick={() => setOpen(o => !o)} aria-checked={open} aria-controls="cd-jy-collapse" aria-label="Show journey details">
        <span className="cd-jy-switch-label">Details</span>
        <span className="cd-jy-switch" aria-hidden="true"><i /></span>
      </button>
      {action && <div className="cd-jy-action">{action}</div>}
    </div>
    <div id="cd-jy-collapse" className="cd-jy-collapse" aria-hidden={!open}>
      <div className="cd-jy-collapse-inner">
        {(controls || badges) && <div className="cd-jy-controls">{controls}{badges && <div className="cd-jy-badges">{badges}</div>}</div>}
      </div>
    </div>
    <JourneyRail steps={steps} compact={!open} />
  </section>
}

/** Heading of the step being worked on, with its actions and the next step. */
export function StageHead({ number, icon, title, description, actions, next }) {
  return <div className="cd-jy-stage">
    <span className="cd-jy-stagenum" aria-hidden="true"><Icon name={icon} size={20} /></span>
    <div className="cd-jy-stagetext">
      <p className="cd-eyebrow">Step {number}</p>
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
    <div className="cd-jy-stageactions">
      {actions}
      {next && <button type="button" className="cd-button cd-jy-next" onClick={next.onClick}>{next.label}<Icon name="arrow" size={16} /></button>}
    </div>
  </div>
}
