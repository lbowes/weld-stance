import { describe, expect, it } from 'vitest'
import { displayWorkAngle, recommendAngles, resolveTechnique, torchFrame } from './angles.ts'
import { buildWorld } from './joints.ts'
import { localWeldingPosition } from './angles.ts'
import { optimizeSetup } from './optimize.ts'
import { DEFAULT_INPUT, type SetupInput } from './types.ts'
import { axisMisalignmentDeg, dot, sub, v } from './vec.ts'

function setup(over: Partial<SetupInput> = {}): SetupInput {
  return { ...DEFAULT_INPUT, ...over }
}

function active(input: SetupInput = setup()) {
  const plan = optimizeSetup(input)
  return { plan, sector: plan.sectors[plan.activeSector] }
}

describe('axis misalignment', () => {
  it('treats a reversed axis as the same line', () => {
    expect(axisMisalignmentDeg(v(1, 0, 0), v(1, 0, 0))).toBeCloseTo(0, 5)
    expect(axisMisalignmentDeg(v(1, 0, 0), v(-1, 0, 0))).toBeCloseTo(0, 5)
    expect(axisMisalignmentDeg(v(1, 0, 0), v(0, 0, 1))).toBeCloseTo(90, 5)
  })
})

describe('torch angles', () => {
  it('locks TIG to push and stick to drag', () => {
    expect(resolveTechnique('tig', 'drag')).toBe('push')
    expect(resolveTechnique('stick', 'push')).toBe('drag')
    expect(resolveTechnique('mig', 'drag')).toBe('drag')
    expect(resolveTechnique('mig', 'push')).toBe('push')
  })

  it('holds a flat butt square, pushed 15° for TIG', () => {
    const world = buildWorld(setup({ joint: 'butt', position: 'flat' }), 'flat')
    const sample = world.samples[8]
    expect(localWeldingPosition(sample)).toBe('flat')
    const angles = recommendAngles('tig', 'butt', 'flat', 'drag')
    expect(angles.technique).toBe('push')
    expect(angles.workAngleDeg).toBe(90)
    expect(angles.travelAngleDeg).toBe(15)
    const torch = torchFrame(sample, angles, 1)
    const lean = Math.acos(
      Math.min(1, Math.max(-1, dot(torch.handleDir, torch.bisector))),
    )
    expect((lean * 180) / Math.PI).toBeCloseTo(15, 0)
    expect(dot(torch.handleDir, torch.weaveAxis)).toBeLessThan(0)
  })

  it('biases a horizontal fillet up the wall and leaves a flat fillet alone', () => {
    const flat = recommendAngles('tig', 'tee', 'flat', 'push')
    const horizontal = recommendAngles('tig', 'tee', 'horizontal', 'push')
    expect(flat.upperBiasDeg).toBe(0)
    expect(horizontal.workAngleDeg).toBe(45)
    expect(horizontal.upperBiasDeg).toBe(8)
    expect(displayWorkAngle(horizontal)).toBe(53)
  })

  it('aims a lap joint 65° off the lower sheet', () => {
    const lap = recommendAngles('mig', 'lap', 'flat', 'push')
    expect(lap.workAngleDeg).toBe(65)
    expect(lap.upperBiasDeg).toBe(0)
    expect(lap.travelAngleDeg).toBe(10)
  })
})

describe('tube-to-plate stance', () => {
  const input = setup({
    joint: 'tube-plate',
    position: 'horizontal',
    process: 'tig',
    hand: 'right',
    posture: 'auto',
    pieceA: 'fixed',
    pieceB: 'fixed',
  })

  it('sits behind the weld so the wrist roll weaves side to side', () => {
    const { plan, sector } = active(input)
    const behind = sector.recommended
    const front = sector.alternative

    expect(plan.position).toBe('horizontal')
    expect(plan.reoriented).toBe(false)
    expect(plan.closed).toBe(true)
    expect(plan.sectors).toHaveLength(4)
    expect(behind.posture).toBe('seated')
    expect(behind.misalignmentDeg).toBeLessThan(20)
    expect(front.misalignmentDeg).toBeGreaterThan(60)
    expect(behind.score).toBeGreaterThan(front.score + 15)
    expect(front.label).toMatch(/front/i)
    expect(sector.driftDeg).toBeGreaterThan(30)
    expect(sector.angles.technique).toBe('push')
    expect(sector.angles.workAngleDeg).toBe(45)
    expect(sector.angles.upperBiasDeg).toBe(8)
    expect(sector.localPosition).toBe('horizontal')

    // Elbow trails the travel direction: you sit behind the weld, not ahead of it.
    expect(dot(sub(behind.elbow, behind.point), behind.weaveAxis)).toBeLessThan(0)
    expect(dot(sub(behind.eye, behind.point), behind.weaveAxis)).toBeLessThan(0)

    expect(behind.fillerGrip).not.toBeNull()
    expect(dot(sub(behind.fillerGrip!, behind.point), behind.right)).toBeLessThan(0)

    expect(plan.advice.headline).toMatch(/sit behind/i)
    expect(plan.advice.sub.toLowerCase()).toMatch(/side to side/)
    expect(plan.advice.detail.toLowerCase()).toMatch(/front to back/)
    expect(plan.advice.detail.toLowerCase()).toMatch(/wrist/)
    expect(plan.advice.sectorNote?.toLowerCase()).toMatch(/quarter/)
  })

  it('puts the filler rod on the other side for a left-handed welder', () => {
    const { sector } = active(setup({ ...input, hand: 'left' }))
    const grip = sector.recommended.fillerGrip
    expect(grip).not.toBeNull()
    expect(dot(sub(grip!, sector.recommended.point), sector.recommended.right)).toBeGreaterThan(0)
  })

  it('rolls a free tube-to-plate into the flat position', () => {
    const plan = optimizeSetup(setup({ ...input, pieceA: 'movable', pieceB: 'movable' }))
    expect(plan.reoriented).toBe(true)
    expect(plan.position).toBe('flat')
    expect(plan.advice.reorient).toMatch(/flat/i)
    const sector = plan.sectors[plan.activeSector]
    expect(sector.localPosition).toBe('flat')
    expect(sector.recommended.misalignmentDeg).toBeLessThan(25)
    expect(sector.recommended.score).toBeGreaterThan(sector.alternative.score)
  })
})

describe('orientation constraints', () => {
  it('turns a movable overhead butt flat', () => {
    const plan = optimizeSetup(
      setup({
        joint: 'butt',
        position: 'overhead',
        pieceA: 'movable',
        pieceB: 'movable',
      }),
    )
    expect(plan.reoriented).toBe(true)
    expect(plan.position).toBe('flat')
    expect(plan.sectors).toHaveLength(1)
  })

  it('leaves a fixed overhead butt overhead', () => {
    const plan = optimizeSetup(
      setup({
        joint: 'butt',
        position: 'overhead',
        pieceA: 'fixed',
        pieceB: 'movable',
      }),
    )
    expect(plan.reoriented).toBe(false)
    expect(plan.position).toBe('overhead')
  })

  it('cannot line the wrist up with a fixed vertical butt the way it can when flat', () => {
    const vertical = active(setup({ joint: 'butt', position: 'vertical', pieceA: 'fixed', pieceB: 'fixed' }))
    const flat = active(setup({ joint: 'butt', position: 'flat', pieceA: 'fixed', pieceB: 'fixed' }))
    expect(flat.sector.recommended.misalignmentDeg).toBeLessThan(20)
    expect(vertical.sector.recommended.misalignmentDeg).toBeGreaterThan(40)
    expect(flat.sector.recommended.score).toBeGreaterThan(vertical.sector.recommended.score)
  })
})

describe('MIG technique follows the welder', () => {
  it('drags when asked and pushes by default', () => {
    const pushed = active(setup({ joint: 'butt', position: 'flat', process: 'mig', technique: 'push' }))
    const dragged = active(setup({ joint: 'butt', position: 'flat', process: 'mig', technique: 'drag' }))
    expect(pushed.sector.angles.technique).toBe('push')
    expect(dragged.sector.angles.technique).toBe('drag')
    expect(pushed.sector.recommended.fillerGrip).toBeNull()
    expect(dot(pushed.sector.recommended.handleDir, pushed.sector.recommended.weaveAxis)).toBeLessThan(0)
    expect(dot(dragged.sector.recommended.handleDir, dragged.sector.recommended.weaveAxis)).toBeGreaterThan(0)
  })
})
