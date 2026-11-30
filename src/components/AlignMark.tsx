export function AlignMark({ degrees, tone }: { degrees: number; tone: 'good' | 'bad' }) {
  const a = (Math.min(88, Math.max(0, degrees)) * Math.PI) / 180
  const len = 46
  const x2 = 6 + len * Math.cos(-a)
  const y2 = 22 + len * Math.sin(-a)
  const wrist =
    degrees < 8
      ? { x1: 6, y1: 16, x2: 6 + len, y2: 16 }
      : { x1: 6, y1: 22, x2, y2 }
  return (
    <svg className="align-mark" viewBox="0 0 58 30" aria-hidden="true">
      <line x1="6" y1="22" x2="52" y2="22" stroke="#ff7a32" strokeWidth="3.5" strokeLinecap="round" />
      <line
        x1={wrist.x1}
        y1={wrist.y1}
        x2={wrist.x2}
        y2={wrist.y2}
        stroke={tone === 'good' ? '#d6ee55' : '#ff5d4a'}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </svg>
  )
}
