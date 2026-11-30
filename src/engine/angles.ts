import type { AngleAdvice, JointType, PathSample, Process, Technique, TorchPose, WeldPosition } from './types.ts'
import { add, angleBetween, cross, dot, len, mul, norm, rad, rotateAround, sub, type Vec3 } from './vec.ts'

const TRAVEL: Record<Process, Record<WeldPosition, number>> = {
  tig: { flat: 15, horizontal: 15, vertical: 12, overhead: 10 },
  mig: { flat: 10, horizontal: 10, vertical: 10, overhead: 8 },
  stick: { flat: 12, horizontal: 12, vertical: 10, overhead: 8 },
}

export function resolveTechnique(process: Process, requested: Technique): Technique {
  if (process === 'tig') return 'push'
  if (process === 'stick') return 'drag'
  return requested
}

export function isClosedJoint(joint: JointType): boolean {
  return joint === 'tube-plate' || joint === 'tube-tube'
}

export function usesHorizontalBias(joint: JointType): boolean {
  return joint === 'tee' || joint === 'corner' || joint === 'tube-plate'
}

function baseWorkAngle(joint: JointType): number {
  switch (joint) {
    case 'butt':
    case 'tube-tube':
      return 90
    case 'lap':
      return 65
    default:
      return 45
  }
}

export function localWeldingPosition(sample: Pick<PathSample, 'travel' | 'bisector'>): WeldPosition {
  const travelUp = Math.abs(sample.travel.y)
  const faceUp = sample.bisector.y
  if (faceUp < -0.55) return 'overhead'
  if (travelUp > 0.65) return 'vertical'
  if (faceUp > 0.75 && travelUp < 0.45) return 'flat'
  return 'horizontal'
}

export function positionEase(position: WeldPosition): number {
  switch (position) {
    case 'flat':
      return 100
    case 'horizontal':
      return 74
    case 'vertical':
      return 46
    case 'overhead':
      return 24
  }
}

export function recommendAngles(
  process: Process,
  joint: JointType,
  local: WeldPosition,
  requested: Technique,
): AngleAdvice {
  const technique = resolveTechnique(process, requested)
  const workAngleDeg = baseWorkAngle(joint)
  const upperBiasDeg = local === 'horizontal' && usesHorizontalBias(joint) ? 8 : 0
  const travelAngleDeg = TRAVEL[process][local]
  const workNote = workNoteFor(joint, workAngleDeg, upperBiasDeg)
  const travelNote =
    technique === 'push'
      ? `${travelAngleDeg}° push — tip points along the weld`
      : `${travelAngleDeg}° drag — tip points back at the bead`
  return { workAngleDeg, travelAngleDeg, upperBiasDeg, technique, workNote, travelNote }
}

function workNoteFor(joint: JointType, work: number, bias: number): string {
  if (joint === 'lap') return '65° off the lower sheet, into the root'
  if (joint === 'butt' || joint === 'tube-tube') return '90°, square across the groove'
  if (bias > 0) return `${work}° fillet, plus ${bias}° up the wall`
  return `${work}° into the corner, split between the walls`
}

/** Shown as the angle to actually hold. Fillet bias is included. */
export function displayWorkAngle(angles: AngleAdvice): number {
  return angles.workAngleDeg + angles.upperBiasDeg
}

export function biasedBisector(sample: PathSample, biasDeg: number): Vec3 {
  if (biasDeg === 0 || len(sample.upper) < 0.05) return sample.bisector
  const axis = norm(sample.travel)
  const upper = norm(sample.upper)
  const projected = sub(upper, mul(axis, dot(upper, axis)))
  if (len(projected) < 0.05) return sample.bisector
  const target = norm(projected)
  const sign = Math.sign(dot(cross(sample.bisector, target), axis) || 1)
  const maxTurn = angleBetween(sample.bisector, target)
  const turn = Math.min(Math.abs(biasDeg), maxTurn) * sign
  return norm(rotateAround(axis, sample.bisector, turn))
}

export function torchFrame(sample: PathSample, angles: AngleAdvice, travelSign: number): TorchPose {
  const weaveAxis = mul(norm(sample.travel), travelSign >= 0 ? 1 : -1)
  const bisector = biasedBisector(sample, angles.upperBiasDeg)
  const alpha = rad(angles.travelAngleDeg)
  const push = angles.technique === 'push' ? 1 : -1
  const handleDir = norm(add(mul(bisector, Math.cos(alpha)), mul(weaveAxis, -push * Math.sin(alpha))))
  return {
    handleDir,
    tipDir: mul(handleDir, -1),
    weaveAxis,
    bisector,
  }
}
