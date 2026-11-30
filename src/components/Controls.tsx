import { JOINTS } from '../engine/types.ts'
import type { JointType, PieceConstraint, PostureChoice, Process, SetupInput, Technique, WeldPlan, WeldPosition } from '../engine/types.ts'

const POSITIONS: { id: WeldPosition; label: string }[] = [
  { id: 'flat', label: 'Flat' },
  { id: 'horizontal', label: 'Horizontal' },
  { id: 'vertical', label: 'Vertical' },
  { id: 'overhead', label: 'Overhead' },
]

function Stepper({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (n: number) => string
  onChange: (n: number) => void
}) {
  const dec = () => onChange(round(Math.max(min, value - step)))
  const inc = () => onChange(round(Math.min(max, value + step)))
  return (
    <div className="stepper">
      <span>{label}</span>
      <div className="stepper-row">
        <button type="button" onClick={dec} aria-label={`Decrease ${label}`}>
          −
        </button>
        <b className="num">{format(value)}</b>
        <button type="button" onClick={inc} aria-label={`Increase ${label}`}>
          +
        </button>
      </div>
    </div>
  )
}

function round(n: number): number {
  return Math.round(n * 10000) / 10000
}

export function Controls({
  input,
  plan,
  onChange,
}: {
  input: SetupInput
  plan: WeldPlan
  onChange: (patch: Partial<SetupInput>) => void
}) {
  const meta = JOINTS.find((j) => j.id === input.joint) ?? JOINTS[0]
  const set = (patch: Partial<SetupInput>) => onChange(patch)
  const closed = input.joint === 'tube-plate' || input.joint === 'tube-tube'

  return (
    <div className="controls">
      <p className="detail">{plan.advice.detail}</p>
      {plan.advice.reorient && <p className="note">{plan.advice.reorient}</p>}
      {plan.advice.sectorNote && <p className="note">{plan.advice.sectorNote}</p>}
      <ul className="tips">
        {plan.advice.tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>

      <p className="lbl">Joint</p>
      <div className="grid3" role="group" aria-label="Joint">
        {JOINTS.map((joint) => (
          <button
            key={joint.id}
            type="button"
            className="choice tall"
            aria-pressed={input.joint === joint.id}
            onClick={() => set({ joint: joint.id as JointType })}
          >
            <JointIcon id={joint.id} />
            <span>{joint.label}</span>
          </button>
        ))}
      </div>

      <p className="lbl">Weld position</p>
      <div className="grid2" role="group" aria-label="Weld position">
        {POSITIONS.map((pos) => (
          <button
            key={pos.id}
            type="button"
            className="choice"
            aria-pressed={input.position === pos.id}
            onClick={() => set({ position: pos.id })}
          >
            {pos.label}
          </button>
        ))}
      </div>

      <p className="lbl">Process</p>
      <div className="grid3" role="group" aria-label="Process">
        {(
          [
            ['tig', 'TIG'],
            ['mig', 'MIG'],
            ['stick', 'Stick'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="choice"
            aria-pressed={input.process === id}
            onClick={() => set({ process: id satisfies Process })}
          >
            {label}
          </button>
        ))}
      </div>

      {input.process === 'mig' ? (
        <>
          <p className="lbl">MIG travel</p>
          <div className="grid2" role="group" aria-label="Push or drag">
            {(['push', 'drag'] as Technique[]).map((tech) => (
              <button
                key={tech}
                type="button"
                className="choice"
                aria-pressed={input.technique === tech}
                onClick={() => set({ technique: tech })}
              >
                {tech === 'push' ? 'Push' : 'Drag'}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="hint">
          {input.process === 'tig'
            ? 'TIG stays a push. Dragging pulls the cup off the puddle.'
            : 'Stick stays a drag, so the slag trails the puddle.'}
        </p>
      )}

      <p className="lbl">Torch hand</p>
      <div className="grid2" role="group" aria-label="Dominant hand">
        {(['right', 'left'] as const).map((hand) => (
          <button
            key={hand}
            type="button"
            className="choice"
            aria-pressed={input.hand === hand}
            onClick={() => set({ hand })}
          >
            {hand === 'right' ? 'Right hand' : 'Left hand'}
          </button>
        ))}
      </div>

      <p className="lbl">Posture</p>
      <div className="grid3" role="group" aria-label="Posture">
        {(
          [
            ['auto', 'Auto'],
            ['seated', 'Sit'],
            ['standing', 'Stand'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="choice"
            aria-pressed={input.posture === id}
            onClick={() => set({ posture: id satisfies PostureChoice })}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="lbl">Can you move it?</p>
      <Constraint
        name={meta.pieceA}
        value={input.pieceA}
        onChange={(pieceA) => set({ pieceA })}
      />
      <Constraint
        name={meta.pieceB}
        value={input.pieceB}
        onChange={(pieceB) => set({ pieceB })}
      />
      <p className="hint">The joint can be turned only when both pieces are free to move.</p>

      <p className="lbl">Size</p>
      <div className="size-grid">
        <Stepper
          label="Thickness"
          value={input.thicknessM}
          min={0.002}
          max={0.012}
          step={0.001}
          format={(n) => `${Math.round(n * 1000)} mm`}
          onChange={(thicknessM) => set({ thicknessM })}
        />
        {closed ? (
          <Stepper
            label="Diameter"
            value={input.diameterM}
            min={0.025}
            max={0.12}
            step={0.005}
            format={(n) => `${Math.round(n * 1000)} mm`}
            onChange={(diameterM) => set({ diameterM })}
          />
        ) : (
          <Stepper
            label="Length"
            value={input.lengthM}
            min={0.06}
            max={0.22}
            step={0.01}
            format={(n) => `${Math.round(n * 1000)} mm`}
            onChange={(lengthM) => set({ lengthM })}
          />
        )}
        <Stepper
          label="Bench"
          value={input.benchM}
          min={0.65}
          max={1.05}
          step={0.02}
          format={(n) => `${Math.round(n * 100)} cm`}
          onChange={(benchM) => set({ benchM })}
        />
      </div>

      <p className="lbl">Spin on the bench</p>
      <div className="yaw">
        <button type="button" onClick={() => set({ yawDeg: clampYaw(input.yawDeg - 45) })} aria-label="Rotate left 45 degrees">
          −45°
        </button>
        <input
          type="range"
          min={-180}
          max={180}
          step={5}
          value={input.yawDeg}
          aria-label="Rotate the work on the bench"
          onChange={(e) => set({ yawDeg: Number(e.target.value) })}
        />
        <button type="button" onClick={() => set({ yawDeg: clampYaw(input.yawDeg + 45) })} aria-label="Rotate right 45 degrees">
          +45°
        </button>
      </div>
      <p className="hint num">{input.yawDeg}°</p>
    </div>
  )
}

function Constraint({
  name,
  value,
  onChange,
}: {
  name: string
  value: PieceConstraint
  onChange: (value: PieceConstraint) => void
}) {
  return (
    <div className="constraint">
      <span>{name}</span>
      <div role="group" aria-label={`${name} constraint`}>
        <button type="button" aria-pressed={value === 'movable'} onClick={() => onChange('movable')}>
          Movable
        </button>
        <button type="button" aria-pressed={value === 'fixed'} onClick={() => onChange('fixed')}>
          Fixed
        </button>
      </div>
    </div>
  )
}

function clampYaw(n: number): number {
  if (n > 180) return 180
  if (n < -180) return -180
  return n
}

function JointIcon({ id }: { id: JointType }) {
  return (
    <svg viewBox="0 0 48 28" aria-hidden="true">
      {id === 'butt' && (
        <>
          <path d="M4 18 H20 L24 10 H44" />
          <path d="M4 22 H20 L24 14 H44" />
        </>
      )}
      {id === 'tee' && (
        <>
          <path d="M4 22 H44" />
          <path d="M24 22 V6" />
          <path d="M20 22 V8" />
        </>
      )}
      {id === 'lap' && (
        <>
          <path d="M4 20 H40" />
          <path d="M8 14 H36" />
          <path d="M36 14 V20" />
        </>
      )}
      {id === 'corner' && (
        <>
          <path d="M8 24 L24 8 L40 24" />
          <path d="M12 24 L24 12 L36 24" />
        </>
      )}
      {id === 'tube-plate' && (
        <>
          <path d="M6 22 H42" />
          <rect x="18" y="6" width="12" height="16" rx="6" />
        </>
      )}
      {id === 'tube-tube' && (
        <>
          <path d="M4 10 H20" />
          <path d="M4 18 H20" />
          <path d="M28 10 H44" />
          <path d="M28 18 H44" />
          <path d="M20 8 V20" />
          <path d="M28 8 V20" />
        </>
      )}
    </svg>
  )
}
