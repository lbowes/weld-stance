import { positionEase, torchFrame } from './angles.ts'
import type { AngleAdvice, Hand, PathSample, Posture, Process, Stance, WeldPosition } from './types.ts'
import {
  add,
  angleBetween,
  axisMisalignmentDeg,
  clamp,
  cross,
  dot,
  elevationDeg,
  horizontalize,
  len,
  mul,
  norm,
  rotateAround,
  sub,
  UP,
  v,
  type Vec3,
} from './vec.ts'

const FOREARM = 0.27
const UPPER_ARM = 0.3
const SHOULDER_HALF = 0.17
const NECK = 0.055
const GRIP_BACK = 0.028

const WEIGHTS: Record<Process, { a: number; r: number; v: number; f: number; p: number }> = {
  // Wrist-to-weave alignment is the objective. Reach, sightline, filler, and
  // puddle position only break ties and reject poses you cannot hold.
  tig: { a: 0.62, r: 0.1, v: 0.1, f: 0.13, p: 0.05 },
  mig: { a: 0.7, r: 0.13, v: 0.12, f: 0, p: 0.05 },
  stick: { a: 0.7, r: 0.13, v: 0.12, f: 0, p: 0.05 },
}

function safeHorizontal(preferred: Vec3, fallback: Vec3): Vec3 {
  const h = horizontalize(preferred)
  if (len(h) > 0.15) return norm(h)
  const f = horizontalize(fallback)
  if (len(f) > 0.15) return norm(f)
  return v(1, 0, 0)
}

export function forearmCandidates(travel: Vec3, outward: Vec3): Vec3[] {
  const T = norm(travel)
  const hinge = safeHorizontal(T, outward)
  const list: Vec3[] = [T]
  for (const elev of [18, 34]) {
    const up = Math.sin((elev * Math.PI) / 180)
    const hz = Math.cos((elev * Math.PI) / 180)
    list.push(norm(v(hinge.x * hz, up, hinge.z * hz)))
    list.push(norm(v(-hinge.x * hz, up, -hinge.z * hz)))
  }
  // A few degrees off the weld, in case the pure line clips the joint.
  for (const yaw of [14, -14]) list.push(norm(rotateAround(UP, T, yaw)))
  return list
}

function placeShoulder(elbow: Vec3, forearmAxis: Vec3, posture: Posture): Vec3 {
  const foreH = safeHorizontal(forearmAxis, v(0, 0, 1))
  const backDir = mul(foreH, -1)
  const targetY = posture === 'seated' ? 1.1 : 1.4
  let rise = targetY - elbow.y
  const maxRise = UPPER_ARM - 0.01
  if (rise > maxRise) rise = maxRise
  if (rise < 0.04) rise = 0.04
  const back = Math.sqrt(Math.max(0.004, UPPER_ARM * UPPER_ARM - rise * rise))
  return add(elbow, add(v(0, rise, 0), mul(backDir, back)))
}

function heightScore(shoulderY: number, posture: Posture): number {
  const [lo, hi] = posture === 'seated' ? [0.98, 1.24] : [1.28, 1.58]
  if (shoulderY >= lo && shoulderY <= hi) return 100
  const d = shoulderY < lo ? lo - shoulderY : shoulderY - hi
  return clamp(100 - d * 260, 0, 100)
}

export type StanceQuery = {
  sample: PathSample
  angles: AngleAdvice
  travelSign: 1 | -1
  forearmAxis: Vec3
  posture: Posture
  hand: Hand
  process: Process
  local: WeldPosition
  id: Stance['id']
  label: string
}

export function buildStance(q: StanceQuery): Stance {
  const pose = torchFrame(q.sample, q.angles, q.travelSign)
  const bendPoint = add(q.sample.point, mul(pose.handleDir, NECK))
  const forearmAxis = norm(q.forearmAxis)
  const hand = add(bendPoint, mul(forearmAxis, -GRIP_BACK))
  const elbow = sub(hand, mul(forearmAxis, FOREARM))
  const shoulder = placeShoulder(elbow, forearmAxis, q.posture)
  let facing = horizontalize(sub(q.sample.point, shoulder))
  facing = len(facing) > 0.12 ? norm(facing) : safeHorizontal(forearmAxis, v(0, 0, 1))
  let right = cross(UP, facing)
  right = len(right) > 0.1 ? norm(right) : v(1, 0, 0)
  const side = q.hand === 'right' ? 1 : -1
  const torso = sub(shoulder, mul(right, side * SHOULDER_HALF))
  const otherShoulder = sub(shoulder, mul(right, side * SHOULDER_HALF * 2))
  const eye = add(add(v(torso.x, shoulder.y + 0.18, torso.z), mul(facing, 0.05)), v(0, 0, 0))
  const head = add(v(torso.x, shoulder.y + 0.16, torso.z), mul(facing, 0.03))
  const hipY = q.posture === 'seated' ? 0.62 : 0.98
  const hip = v(torso.x, hipY, torso.z)
  const footShift = q.posture === 'seated' ? 0.16 : 0.02
  const footCenter = add(v(torso.x, 0, torso.z), mul(facing, footShift))
  const footA = add(footCenter, mul(right, 0.09))
  const footB = add(footCenter, mul(right, -0.09))
  const knee =
    q.posture === 'seated'
      ? add(v(hip.x, 0.52, hip.z), mul(facing, 0.2))
      : add(v(hip.x, 0.5, hip.z), mul(facing, 0.03))

  const fillerGrip =
    q.process === 'tig'
      ? add(
          q.sample.point,
          add(add(mul(right, q.hand === 'right' ? -0.16 : 0.16), mul(pose.weaveAxis, 0.11)), v(0, 0.045, 0)),
        )
      : null

  const neckDir = norm(sub(q.sample.point, hand))
  const neckBendDeg = angleBetween(forearmAxis, neckDir)
  const misalignmentDeg = axisMisalignmentDeg(forearmAxis, pose.weaveAxis)

  const alignmentScore = 100 * (1 - misalignmentDeg / 90)
  const reachScore = scoreReach(shoulder, elbow, hand, torso, q.sample.point, forearmAxis, q.posture)
  const visibilityScore = scoreVisibility(eye, q.sample.point, hand, facing, pose.weaveAxis)
  const fillerScore = fillerGrip
    ? scoreFiller(fillerGrip, otherShoulder, hand, q.sample.point, pose.weaveAxis)
    : 100
  const positionScore = positionEase(q.local)

  const w = WEIGHTS[q.process]
  let score =
    w.a * alignmentScore +
    w.r * reachScore +
    w.v * visibilityScore +
    w.f * fillerScore +
    w.p * positionScore

  // Same axis either way. Prefer the end that keeps the torch hand trailing a
  // push (or leading a drag) so you can see the puddle. This is a tie-break,
  // not the objective — a 90° miss still loses by a wide margin.
  const along = dot(forearmAxis, pose.weaveAxis)
  if (q.angles.technique === 'push' && along > 0.45) score += 3
  if (q.angles.technique === 'drag' && along < -0.45) score += 3
  if (q.local === 'vertical' && pose.weaveAxis.y < -0.25) score -= 6
  if (q.posture === 'seated') score += 0.35
  // A low bench cannot put a standing shoulder in its band. That candidate is
  // a crouch, so it should lose to an actual seated stance.
  const [bandLo, bandHi] = q.posture === 'seated' ? [0.98, 1.24] : [1.28, 1.58]
  if (shoulder.y < bandLo - 0.04 || shoulder.y > bandHi + 0.04) score -= 18

  const elev = Math.abs(elevationDeg(forearmAxis))
  if (elev > 50) score *= 0.32

  return {
    id: q.id,
    label: q.label,
    posture: q.posture,
    misalignmentDeg,
    score,
    alignmentScore,
    reachScore,
    visibilityScore,
    fillerScore,
    positionScore,
    forearmAxis,
    weaveAxis: pose.weaveAxis,
    neckBendDeg,
    hand,
    elbow,
    shoulder,
    otherShoulder,
    eye,
    head,
    hip,
    knee,
    footA,
    footB,
    facing,
    right,
    fillerGrip,
    bendPoint,
    handleDir: pose.handleDir,
    point: q.sample.point,
    travelSign: q.travelSign,
  }
}

function scoreReach(
  shoulder: Vec3,
  elbow: Vec3,
  hand: Vec3,
  torso: Vec3,
  point: Vec3,
  forearmAxis: Vec3,
  posture: Posture,
): number {
  let score = 70
  score += heightScore(shoulder.y, posture) * 0.3
  const upperLen = len(sub(shoulder, elbow))
  score -= Math.min(35, Math.abs(upperLen - UPPER_ARM) * 180)
  const elev = elevationDeg(forearmAxis)
  if (elev > 42 || elev < -30) score -= 55
  else if (elev > 30) score -= (elev - 30) * 1.6
  const horiz = Math.hypot(hand.x - shoulder.x, hand.z - shoulder.z)
  if (horiz > 0.5) score -= (horiz - 0.5) * 140
  const torsoDist = Math.hypot(torso.x - point.x, torso.z - point.z)
  if (torsoDist < 0.18) score -= (0.18 - torsoDist) * 220
  return clamp(score, 0, 100)
}

function scoreVisibility(eye: Vec3, point: Vec3, hand: Vec3, facing: Vec3, travel: Vec3): number {
  const gaze = norm(sub(point, eye))
  const gazeH = horizontalize(gaze)
  let score = 55
  if (len(gazeH) > 0.05) score += dot(norm(gazeH), norm(horizontalize(facing))) * 18
  const lead = dot(sub(eye, point), norm(travel))
  score += lead < -0.02 ? 28 : -18
  const toHand = sub(hand, eye)
  const handDist = len(toHand)
  const pointDist = len(sub(point, eye))
  if (handDist > 0.02 && handDist < pointDist) {
    const ang = angleBetween(gaze, toHand)
    if (ang < 7) score -= 24
    else if (ang < 12) score -= 8
  }
  if (gaze.y < -0.1 && gaze.y > -0.8) score += 6
  if (gaze.y > 0.15) score += 4
  return clamp(score, 0, 100)
}

function scoreFiller(grip: Vec3, shoulder: Vec3, torchHand: Vec3, point: Vec3, travel: Vec3): number {
  let score = 78
  const reach = len(sub(grip, shoulder))
  if (reach < 0.2 || reach > 0.62) score -= Math.min(50, Math.abs(reach - 0.4) * 160)
  if (dot(sub(grip, point), travel) < 0.02) score -= 28
  if (len(sub(grip, torchHand)) < 0.08) score -= 20
  const rod = sub(grip, point)
  const flat = Math.hypot(rod.x, rod.z)
  const elev = Math.atan2(rod.y, flat) * (180 / Math.PI)
  score -= Math.min(24, Math.abs(elev - 15) * 1.2)
  return clamp(score, 0, 100)
}

export function inFrontForearm(sample: PathSample): Vec3 {
  return mul(safeHorizontal(sample.bisector, sample.across), -1)
}
