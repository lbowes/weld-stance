import { Component, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Banner } from './components/Banner.tsx'
import { Controls } from './components/Controls.tsx'
import { Scene } from './components/Scene.tsx'
import type { StanceView } from './components/Scene.tsx'
import { optimizeSetup } from './engine/optimize.ts'
import { DEFAULT_INPUT, JOINTS } from './engine/types.ts'
import type { SetupInput, WeldPosition } from './engine/types.ts'

export default function App() {
  const [input, setInput] = useState<SetupInput>(DEFAULT_INPUT)
  const [mode, setMode] = useState<'setup' | 'angle'>('setup')
  const [view, setView] = useState<StanceView>('behind')
  const [open, setOpen] = useState(false)
  const [sectorPick, setSectorPick] = useState<number | null>(null)
  const liveRef = useRef<HTMLSpanElement>(null)
  const plan = useMemo(() => optimizeSetup(input), [input])

  useEffect(() => {
    setSectorPick(null)
  }, [input])

  const sectorIndex = Math.min(sectorPick ?? plan.activeSector, plan.sectors.length - 1)
  const sector = plan.sectors[sectorIndex]
  const meta = JOINTS.find((j) => j.id === input.joint) ?? JOINTS[0]
  const drift = Math.round(sector.driftDeg)

  return (
    <div className="app">
      <header className="top">
        <div>
          <p className="brand">Weld Stance</p>
          <p className="brand-sub">Wrist lined up with the weave</p>
        </div>
        <span className="pill">{processLabel(input.process)}</span>
      </header>
      <Banner plan={plan} sectorIndex={sectorIndex} mode={mode} view={view} onView={setView} />
      <div className="stage">
        <div className="webgl">
          <GlBoundary>
            <Scene
              plan={plan}
              sectorIndex={sectorIndex}
              view={view}
              angleMode={mode === 'angle'}
              liveRef={liveRef}
            />
          </GlBoundary>
        </div>
        <div className="hud">
          <p className="legend">
            <i className="swatch weave" /> Weave
            {view !== 'front' && (
              <>
                <i className="swatch wrist" /> Wrist
              </>
            )}
            {view !== 'behind' && (
              <>
                <i className="swatch bad" /> In front
              </>
            )}
            {plan.closed && (
              <span className="live">
                Along the quarter <span ref={liveRef}>0°</span>
                {drift > 20 ? ` · up to ${drift}°` : ''}
              </span>
            )}
          </p>
          {plan.closed && (
            <div className="quarters" role="group" aria-label="Weld quarters">
              {plan.sectors.map((item, i) => (
                <button
                  key={item.index}
                  type="button"
                  aria-pressed={i === sectorIndex}
                  onClick={() => setSectorPick(i)}
                >
                  Q{i + 1}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <section className={open ? 'sheet open' : 'sheet'} aria-label="Setup controls">
        <button type="button" className="handle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <i />
          <span className="sr">{open ? 'Hide' : 'Show'} setup controls</span>
        </button>
        <div className="sheet-summary">
          <p>
            {meta.label} · {positionLabel(plan.position)}
            {plan.reoriented ? ' · turned' : ''}
          </p>
          <div className="seg" role="group" aria-label="Display mode">
            <button type="button" aria-pressed={mode === 'setup'} onClick={() => setMode('setup')}>
              Setup
            </button>
            <button
              type="button"
              aria-pressed={mode === 'angle'}
              onClick={() => {
                setMode('angle')
                setView('behind')
                setOpen(false)
              }}
            >
              Torch angle
            </button>
          </div>
        </div>
        <div className="sheet-body">
          <Controls input={input} plan={plan} onChange={(patch) => setInput((prev) => ({ ...prev, ...patch }))} />
        </div>
      </section>
    </div>
  )
}

function processLabel(process: SetupInput['process']): string {
  if (process === 'mig') return 'MIG'
  if (process === 'stick') return 'Stick'
  return 'TIG'
}

function positionLabel(position: WeldPosition): string {
  if (position === 'horizontal') return 'Horizontal'
  if (position === 'vertical') return 'Vertical'
  if (position === 'overhead') return 'Overhead'
  return 'Flat'
}

class GlBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false }

  static getDerivedStateFromError(): { error: boolean } {
    return { error: true }
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="gl-fallback">
          <p>The 3D view didn’t start on this device.</p>
          <p>The stance and angles above still apply.</p>
        </div>
      )
    }
    return this.props.children
  }
}
