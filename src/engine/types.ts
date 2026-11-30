import type { Quat, Vec3 } from './vec.ts'

export type JointType = 'butt' | 'tee' | 'lap' | 'corner' | 'tube-plate' | 'tube-tube'

export type WeldPosition = 'flat' | 'horizontal' | 'vertical' | 'overhead'

export type Process = 'tig' | 'mig' | 'stick'

export type Technique = 'push' | 'drag'

export type Hand = 'right' | 'left'

export type Posture = 'seated' | 'standing'

export type PostureChoice = Posture | 'auto'

export type PieceConstraint = 'movable' | 'fixed'

export type SetupInput = {
  joint: JointType
  position: WeldPosition
  yawDeg: number
  /** Plate or wall thickness, metres. */
  thicknessM: number
  /** Straight weld length, metres. Ignored for closed joints. */
  lengthM: number
  /** Tube or pipe outside diameter, metres. */
  diameterM: number
  process: Process
  /** Honoured for MIG. TIG is always push, stick is always drag. */
  technique: Technique
  hand: Hand
  posture: PostureChoice
  /** Height of the bench the work sits on, metres. */
  benchM: number
  pieceA: PieceConstraint
  pieceB: PieceConstraint
}

export type PathSample = {
  point: Vec3
  /** Unit tangent in the direction of increasing path parameter. */
  travel: Vec3
  /** Unit direction from the puddle toward the handle at zero travel angle. */
  bisector: Vec3
  /** Unit direction across the joint, perpendicular to travel. */
  across: Vec3
  /** Direction toward the vertical member, used for horizontal-fillet bias. */
  upper: Vec3
}

export type Part = {
  id: string
  shape: 'box' | 'cylinder'
  /** Box: full size x,y,z. Cylinder: radius, height, radius (axis is local Y). */
  size: Vec3
  position: Vec3
  quaternion: Quat
}

export type AngleAdvice = {
  workAngleDeg: number
  travelAngleDeg: number
  /** Extra degrees toward the vertical member on a horizontal fillet. */
  upperBiasDeg: number
  technique: Technique
  workNote: string
  travelNote: string
}

export type TorchPose = {
  /** Puddle → handle at the bend, unit. */
  handleDir: Vec3
  /** Handle → puddle, unit. */
  tipDir: Vec3
  /** Signed travel direction. The weave is a rotation about this axis. */
  weaveAxis: Vec3
  bisector: Vec3
}

export type StanceId = 'behind' | 'front'

export type Stance = {
  id: StanceId
  label: string
  posture: Posture
  misalignmentDeg: number
  score: number
  alignmentScore: number
  reachScore: number
  visibilityScore: number
  fillerScore: number
  positionScore: number
  forearmAxis: Vec3
  weaveAxis: Vec3
  /** Bend angle between the forearm (handle) and the neck that points at the puddle. */
  neckBendDeg: number
  hand: Vec3
  elbow: Vec3
  shoulder: Vec3
  otherShoulder: Vec3
  eye: Vec3
  head: Vec3
  hip: Vec3
  knee: Vec3
  footA: Vec3
  footB: Vec3
  facing: Vec3
  /** Welder's right, horizontal. */
  right: Vec3
  fillerGrip: Vec3 | null
  bendPoint: Vec3
  handleDir: Vec3
  point: Vec3
  travelSign: 1 | -1
}

export type SectorPlan = {
  index: number
  sampleIndices: number[]
  midIndex: number
  driftDeg: number
  localPosition: WeldPosition
  angles: AngleAdvice
  recommended: Stance
  alternative: Stance
}

export type Advice = {
  headline: string
  sub: string
  detail: string
  tips: string[]
  reorient: string | null
  sectorNote: string | null
}

export type WeldPlan = {
  input: SetupInput
  position: WeldPosition
  requestedPosition: WeldPosition
  reoriented: boolean
  free: boolean
  closed: boolean
  parts: Part[]
  samples: PathSample[]
  sectors: SectorPlan[]
  activeSector: number
  benchM: number
  overhead: boolean
  advice: Advice
}

export const JOINTS: { id: JointType; label: string; hint: string; pieceA: string; pieceB: string }[] = [
  { id: 'butt', label: 'Butt', hint: 'Two plates, edge to edge', pieceA: 'Plate A', pieceB: 'Plate B' },
  { id: 'tee', label: 'Tee', hint: 'Fillet, one plate standing', pieceA: 'Base', pieceB: 'Stem' },
  { id: 'lap', label: 'Lap', hint: 'One sheet over another', pieceA: 'Lower', pieceB: 'Upper' },
  { id: 'corner', label: 'Corner', hint: 'Outside corner', pieceA: 'Plate A', pieceB: 'Plate B' },
  { id: 'tube-plate', label: 'Tube–plate', hint: 'Tube standing on a plate', pieceA: 'Plate', pieceB: 'Tube' },
  { id: 'tube-tube', label: 'Pipe butt', hint: 'Two pipes, end to end', pieceA: 'Pipe A', pieceB: 'Pipe B' },
]

export const DEFAULT_INPUT: SetupInput = {
  joint: 'tube-plate',
  position: 'horizontal',
  yawDeg: 0,
  thicknessM: 0.006,
  lengthM: 0.12,
  diameterM: 0.05,
  process: 'tig',
  technique: 'push',
  hand: 'right',
  posture: 'auto',
  benchM: 0.74,
  pieceA: 'fixed',
  pieceB: 'fixed',
}
