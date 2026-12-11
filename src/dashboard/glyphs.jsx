// Copper-gradient glyphs for the dashboard tiles. The gradient is defined once in
// <GlyphDefs/> and its stops follow the active theme through CSS custom properties.

const FILL = 'url(#cd-copper-fill)'
const STROKE = 'url(#cd-copper-fill)'

const glyphs = {
  star: <path fill={FILL} d="M12 2.6l2.84 5.76 6.36.92-4.6 4.49 1.09 6.33L12 17.1l-5.69 2.99 1.09-6.33-4.6-4.49 6.36-.92L12 2.6z" />,
  target: <g fill="none" stroke={STROKE} strokeWidth="1.9"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5.6" /><circle cx="12" cy="12" r="2.2" fill={FILL} stroke="none" /></g>,
  rupee: <path fill="none" stroke={STROKE} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" d="M6.5 4.5h11M6.5 9h11M9 4.5c5.2 0 5.2 9-1 9H7.5l8 6.5" />,
  lock: <g><path fill="none" stroke={STROKE} strokeWidth="2.1" d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" /><rect x="4.8" y="10.2" width="14.4" height="10.6" rx="2.4" fill={FILL} /><path d="M12 14.2v2.8" stroke="var(--cd-glyph-cut)" strokeWidth="2" strokeLinecap="round" /></g>,
  ledger: <g><rect x="3.8" y="3.8" width="16.4" height="16.4" rx="2.6" fill={FILL} /><path d="M12 6.8v10.4M6.8 12h10.4" stroke="var(--cd-glyph-cut)" strokeWidth="2" strokeLinecap="round" /></g>,
  flow: <g><path d="M7.2 15.6 11.6 7.4M12.4 7.6l4.6 8M8.4 17.4h7.4" fill="none" stroke={STROKE} strokeWidth="2" strokeLinecap="round" /><circle cx="12" cy="6.4" r="3" fill={FILL} /><circle cx="6.4" cy="17.4" r="3" fill={FILL} /><circle cx="17.6" cy="17.4" r="3" fill={FILL} /></g>,
  chartFrame: <g fill="none" stroke={STROKE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3.6" y="3.6" width="16.8" height="16.8" rx="3" /><path d="M7.4 16.2V8.2h3.4a2.3 2.3 0 0 1 0 4.6H7.4l3.6 3.4M12.8 15.8l3.8-5.2M14.2 10.4h2.6V13" /></g>,
  nodes: <g><path d="M7.4 8.2 10.2 11M13.8 13l2.8 2.8M13.6 10.6l3-2.6M7.6 16l2.8-2.6" fill="none" stroke={STROKE} strokeWidth="2" strokeLinecap="round" /><circle cx="6" cy="6.8" r="2.8" fill={FILL} /><circle cx="18" cy="6.8" r="2.6" fill={FILL} /><circle cx="12" cy="12" r="2.4" fill={FILL} /><circle cx="6.2" cy="17.4" r="2.6" fill={FILL} /><circle cx="18" cy="17.4" r="2.8" fill={FILL} /></g>,
  bars: <g fill={FILL}><rect x="4" y="12" width="4" height="8" rx="1" /><rect x="10" y="7.5" width="4" height="12.5" rx="1" /><rect x="16" y="3.5" width="4" height="16.5" rx="1" /><rect x="2.8" y="20.2" width="18.4" height="1.6" rx=".8" /></g>,
  document: <g><path fill={FILL} d="M6.8 2.8h7.4l4.8 4.8v12a1.8 1.8 0 0 1-1.8 1.8H6.8A1.8 1.8 0 0 1 5 19.6V4.6a1.8 1.8 0 0 1 1.8-1.8Z" /><path d="M8.4 10.6h7.2M8.4 14h7.2M8.4 17.4h4.6" stroke="var(--cd-glyph-cut)" strokeWidth="1.8" strokeLinecap="round" /></g>,
  coins: <g fill={FILL}><ellipse cx="12" cy="5.6" rx="7.4" ry="2.8" /><path d="M4.6 7.6c1.2 1.5 4.1 2.4 7.4 2.4s6.2-.9 7.4-2.4v2.6c0 1.6-3.3 2.9-7.4 2.9S4.6 11.8 4.6 10.2z" /><path d="M4.6 12.2c1.2 1.5 4.1 2.4 7.4 2.4s6.2-.9 7.4-2.4v2.6c0 1.6-3.3 2.9-7.4 2.9s-7.4-1.3-7.4-2.9z" /><path d="M4.6 16.8c1.2 1.5 4.1 2.4 7.4 2.4s6.2-.9 7.4-2.4v2c0 1.6-3.3 2.9-7.4 2.9s-7.4-1.3-7.4-2.9z" /></g>,
  bell: <g fill={FILL}><path d="M12 2.8a1.4 1.4 0 0 1 1.4 1.4v.6a6.2 6.2 0 0 1 4.8 6.1v3.6l1.9 2.6a.9.9 0 0 1-.7 1.4H4.6a.9.9 0 0 1-.7-1.4l1.9-2.6v-3.6a6.2 6.2 0 0 1 4.8-6.1v-.6A1.4 1.4 0 0 1 12 2.8Z" /><path d="M9.4 19.6h5.2a2.6 2.6 0 0 1-5.2 0Z" /></g>,
  bolt: <path fill={FILL} d="M13.6 2.4 5.2 13.4h5.4l-1.4 8.2 8.6-11.2h-5.6l1.4-8Z" />,
  people: <g fill={FILL}><circle cx="9" cy="7.6" r="3.7" /><path d="M2.4 19.6c0-3.7 2.9-6.4 6.6-6.4s6.6 2.7 6.6 6.4v.6H2.4z" /><circle cx="16.9" cy="8.6" r="2.9" opacity=".72" /><path d="M16.4 13.2c3.1 0 5.4 2.3 5.4 5.5v.9h-4.4c0-2.5-.9-4.7-2.7-6.2.5-.1 1.1-.2 1.7-.2z" opacity=".72" /></g>,
  personCheck: <g><circle cx="9.4" cy="7.4" r="3.7" fill={FILL} /><path fill={FILL} d="M2.6 19.6c0-3.7 3-6.4 6.8-6.4 1.5 0 2.9.4 4 1.2a5.7 5.7 0 0 0-.8 5.8H2.6z" /><circle cx="17.5" cy="17.2" r="4.6" fill={FILL} /><path d="m15.4 17.2 1.5 1.5 2.7-2.9" fill="none" stroke="var(--cd-glyph-cut)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></g>,
  badge: <g><path fill={FILL} d="M8.4 15.6 6.8 21.8l5.2-2.5 5.2 2.5-1.6-6.2z" /><circle cx="12" cy="10" r="7.4" fill={FILL} /><path d="m8.8 10.2 2.3 2.3 4.2-4.5" fill="none" stroke="var(--cd-glyph-cut)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></g>,
  key: <g><circle cx="8" cy="12" r="4.6" fill="none" stroke={STROKE} strokeWidth="2.2" /><path d="M12.4 12h9M18.4 12v3.4M21 12v2.4" fill="none" stroke={STROKE} strokeWidth="2.2" strokeLinecap="round" /></g>,
  shield: <g><path fill="none" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" d="M12 2.8 19.4 5.6v5.6c0 4.6-3 7.9-7.4 10.2-4.4-2.3-7.4-5.6-7.4-10.2V5.6L12 2.8Z" /><path fill={FILL} d="m12 7.6 1.3 2.7 3 .4-2.2 2.1.5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.2-2.1 3-.4L12 7.6Z" /></g>,
}

export function GlyphDefs() {
  return <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
    <defs>
      <linearGradient id="cd-copper-fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={{ stopColor: 'var(--cd-glyph-a)' }} />
        <stop offset="1" style={{ stopColor: 'var(--cd-glyph-b)' }} />
      </linearGradient>
    </defs>
  </svg>
}

export default function Glyph({ name, size = 22, className = '' }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{glyphs[name]}</svg>
}

export function BrandMark({ size = 46 }) {
  return <img className="cd-brand-mark cd-brand-logo" src="/coptech_logo.png" width={size} height={size} alt="" decoding="async" />
}

export function BrandMarkOld({ size = 46 }) {
  return <svg className="cd-brand-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="cd-brand-ring" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffd2ad" />
        <stop offset=".45" stopColor="#e88a4d" />
        <stop offset="1" stopColor="#a8481e" />
      </linearGradient>
    </defs>
    <path fill="url(#cd-brand-ring)" d="M21.2 2.6h5.6l1 4.6a17.6 17.6 0 0 1 4.4 1.8l4-2.6 4 4-2.6 4c.8 1.4 1.4 2.8 1.8 4.4l4.6 1v5.6l-4.6 1a17.6 17.6 0 0 1-1.8 4.4l2.6 4-4 4-4-2.6c-1.4.8-2.8 1.4-4.4 1.8l-1 4.6h-5.6l-1-4.6a17.6 17.6 0 0 1-4.4-1.8l-4 2.6-4-4 2.6-4a17.6 17.6 0 0 1-1.8-4.4l-4.6-1v-5.6l4.6-1c.4-1.6 1-3 1.8-4.4l-2.6-4 4-4 4 2.6c1.4-.8 2.8-1.4 4.4-1.8l1-4.6Zm2.8 9.4a12 12 0 1 0 0 24 12 12 0 0 0 0-24Z" />
    <g className="cd-brand-chart">
      <rect x="16.4" y="25.6" width="3.4" height="5.4" rx=".8" />
      <rect x="21.6" y="22.2" width="3.4" height="8.8" rx=".8" />
      <rect x="26.8" y="19.4" width="3.4" height="11.6" rx=".8" />
      <path d="M15.6 22.4l5.4-4.6 3.6 2.4 6.2-5.6" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M28 14.4h3.4v3.4" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  </svg>
}
