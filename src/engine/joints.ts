import type { JointType, Part, PathSample, SetupInput, WeldPosition } from './types.ts'
import {
  add,
  cross,
  len,
  norm,
  quatFromAxisAngle,
  quatId,
  quatMul,
  quatRotate,
  UP,
  v,
  type Quat,
  type Vec3,
} from './vec.ts'

type LocalPart = {
  id: string
  shape: 'box' | 'cylinder'
  size: Vec3
  position: Vec3
  quaternion: Quat
}

type Definition = {
  samples: PathSample[]
  parts: LocalPart[]
  closed: boolean
}

function frame(point: Vec3, travel: Vec3, bisector: Vec3, upper: Vec3): PathSample {
  const t = norm(travel)
  let b = norm(bisector)
  // Keep the bisector off the travel axis so the torch has a defined work angle.
  b = norm(subAlong(b, t))
  if (len(b) < 1e-6) b = v(0, 1, 0)
  const across = norm(cross(t, b))
  return { point, travel: t, bisector: b, across: len(across) > 1e-6 ? across : v(0, 0, 1), upper }
}

function subAlong(vec: Vec3, axis: Vec3): Vec3 {
  const a = norm(axis)
  return {
    x: vec.x - a.x * (vec.x * a.x + vec.y * a.y + vec.z * a.z),
    y: vec.y - a.y * (vec.x * a.x + vec.y * a.y + vec.z * a.z),
    z: vec.z - a.z * (vec.x * a.x + vec.y * a.y + vec.z * a.z),
  }
}

function box(id: string, position: Vec3, size: Vec3, quaternion: Quat = quatId()): LocalPart {
  return { id, shape: 'box', size, position, quaternion }
}

function cyl(id: string, position: Vec3, radius: number, height: number, quaternion: Quat = quatId()): LocalPart {
  return { id, shape: 'cylinder', size: v(radius, height, radius), position, quaternion }
}

export function buildDefinition(input: SetupInput): Definition {
  switch (input.joint) {
    case 'butt':
      return butt(input)
    case 'tee':
      return tee(input)
    case 'lap':
      return lap(input)
    case 'corner':
      return corner(input)
    case 'tube-plate':
      return tubePlate(input)
    case 'tube-tube':
      return tubeTube(input)
  }
}

function butt(input: SetupInput): Definition {
  const th = input.thicknessM
  const L = input.lengthM
  const W = Math.max(0.055, L * 0.42)
  const gap = 0.003
  const samples = straight(L, (x) => frame(v(x, 0, 0), v(1, 0, 0), v(0, 1, 0), v(0, 0, 0)))
  return {
    closed: false,
    samples,
    parts: [
      box('a', v(0, -th / 2, -(gap / 2 + W / 2)), v(L, th, W)),
      box('b', v(0, -th / 2, gap / 2 + W / 2), v(L, th, W)),
    ],
  }
}

function tee(input: SetupInput): Definition {
  const th = input.thicknessM
  const L = input.lengthM
  const stemH = Math.max(0.055, L * 0.55)
  const plateW = Math.max(0.1, L * 0.7)
  const samples = straight(L, (x) => frame(v(x, 0, 0), v(1, 0, 0), v(0, 1, 1), v(0, 1, 0)))
  return {
    closed: false,
    samples,
    parts: [
      box('base', v(0, -th / 2, 0), v(L, th, plateW)),
      box('stem', v(0, stemH / 2, -th / 2), v(L, stemH, th)),
    ],
  }
}

function lap(input: SetupInput): Definition {
  const th = input.thicknessM
  const L = input.lengthM
  const samples = straight(L, (x) => {
    const fromPlate = (65 * Math.PI) / 180
    return frame(v(x, 0, 0), v(1, 0, 0), v(0, Math.sin(fromPlate), Math.cos(fromPlate)), v(0, 0, 0))
  })
  return {
    closed: false,
    samples,
    parts: [
      box('lower', v(0, -th / 2, 0.02), v(L, th, 0.09)),
      box('upper', v(0, th / 2, -0.03), v(L, th, 0.07)),
    ],
  }
}

function corner(input: SetupInput): Definition {
  const th = input.thicknessM
  const L = input.lengthM
  const wing = 0.06
  const qA = quatFromAxisAngle(v(1, 0, 0), 45)
  const qB = quatFromAxisAngle(v(1, 0, 0), -45)
  const samples = straight(L, (x) => frame(v(x, 0, 0), v(1, 0, 0), v(0, 1, 0), v(0, 1, 0)))
  return {
    closed: false,
    samples,
    parts: [
      box('a', quatRotate(qA, v(0, -th / 2, -wing / 2)), v(L, th, wing), qA),
      box('b', quatRotate(qB, v(0, -th / 2, wing / 2)), v(L, th, wing), qB),
    ],
  }
}

function tubePlate(input: SetupInput): Definition {
  const th = input.thicknessM
  const r = input.diameterM / 2
  const span = Math.max(0.12, r * 3.4)
  const tubeH = Math.max(0.07, r * 2.4)
  const n = 48
  const samples: PathSample[] = []
  for (let i = 0; i < n; i++) {
    const theta = (i / n) * Math.PI * 2
    const c = Math.cos(theta)
    const s = Math.sin(theta)
    const point = v(r * c, 0, r * s)
    const travel = v(-s, 0, c)
    const bisector = v(c, 1, s)
    samples.push(frame(point, travel, bisector, v(0, 1, 0)))
  }
  return {
    closed: true,
    samples,
    parts: [
      box('plate', v(0, -th / 2, 0), v(span, th, span)),
      cyl('tube', v(0, tubeH / 2, 0), r, tubeH),
    ],
  }
}

function tubeTube(input: SetupInput): Definition {
  const r = input.diameterM / 2
  const pipeL = Math.max(0.07, r * 2.2)
  const gap = 0.003
  const lay = quatFromAxisAngle(v(0, 0, 1), -90)
  const n = 48
  const samples: PathSample[] = []
  for (let i = 0; i < n; i++) {
    const theta = (i / n) * Math.PI * 2
    const c = Math.cos(theta)
    const s = Math.sin(theta)
    // θ = 0 is the top of the pipe.
    const point = v(0, r * c, r * s)
    const travel = v(0, -s, c)
    const bisector = v(0, c, s)
    samples.push(frame(point, travel, bisector, v(0, 0, 0)))
  }
  return {
    closed: true,
    samples,
    parts: [
      cyl('a', v(-(gap / 2 + pipeL / 2), 0, 0), r, pipeL, lay),
      cyl('b', v(gap / 2 + pipeL / 2, 0, 0), r, pipeL, lay),
    ],
  }
}

function straight(length: number, at: (x: number) => PathSample): PathSample[] {
  const n = 16
  const samples: PathSample[] = []
  for (let i = 0; i < n; i++) {
    const x = -length / 2 + (length * i) / (n - 1)
    samples.push(at(x))
  }
  return samples
}

/** Rotation from the joint's canonical pose into a welding position. */
export function positionQuaternion(joint: JointType, position: WeldPosition): Quat {
  const rx = (d: number) => quatFromAxisAngle(v(1, 0, 0), d)
  const rz = (d: number) => quatFromAxisAngle(v(0, 0, 1), d)
  if (joint === 'tee') {
    if (position === 'flat') return rx(-45)
    if (position === 'vertical') return rz(90)
    if (position === 'overhead') return rx(180)
    return quatId()
  }
  if (joint === 'tube-plate') {
    if (position === 'flat') return rx(-45)
    if (position === 'vertical') return rx(90)
    if (position === 'overhead') return rx(180)
    return quatId()
  }
  if (joint === 'tube-tube') {
    if (position === 'horizontal') return rz(90)
    return quatId()
  }
  // Butt, lap, and corner are canonical-flat.
  if (position === 'horizontal') return rx(90)
  if (position === 'vertical') return quatMul(rz(90), rx(90))
  if (position === 'overhead') return rx(180)
  return quatId()
}

function partCorners(part: LocalPart, rotation: Quat, position: Vec3): Vec3[] {
  const q = quatMul(rotation, part.quaternion)
  const origin = add(quatRotate(rotation, part.position), position)
  if (part.shape === 'box') {
    const hx = part.size.x / 2
    const hy = part.size.y / 2
    const hz = part.size.z / 2
    const pts: Vec3[] = []
    for (const x of [-hx, hx]) {
      for (const y of [-hy, hy]) {
        for (const z of [-hz, hz]) pts.push(add(origin, quatRotate(q, v(x, y, z))))
      }
    }
    return pts
  }
  const radius = part.size.x
  const height = part.size.y
  const pts: Vec3[] = []
  for (const y of [-height / 2, height / 2]) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      pts.push(add(origin, quatRotate(q, v(Math.cos(a) * radius, y, Math.sin(a) * radius))))
    }
  }
  return pts
}

export type WorldJoint = {
  samples: PathSample[]
  parts: Part[]
  closed: boolean
  position: WeldPosition
}

export function buildWorld(input: SetupInput, position: WeldPosition): WorldJoint {
  const def = buildDefinition(input)
  const pose = positionQuaternion(input.joint, position)
  const yaw = quatFromAxisAngle(UP, input.yawDeg)
  const rotation = quatMul(yaw, pose)

  const spunSamples = def.samples.map((s) => ({
    point: quatRotate(rotation, s.point),
    travel: norm(quatRotate(rotation, s.travel)),
    bisector: norm(quatRotate(rotation, s.bisector)),
    across: norm(quatRotate(rotation, s.across)),
    upper: quatRotate(rotation, s.upper),
  }))

  const corners = def.parts.flatMap((p) => partCorners(p, rotation, v(0, 0, 0)))
  const ys = [...corners.map((c) => c.y), ...spunSamples.map((s) => s.point.y)]
  let cx = 0
  let cz = 0
  for (const s of spunSamples) {
    cx += s.point.x
    cz += s.point.z
  }
  cx /= spunSamples.length
  cz /= spunSamples.length

  const translate =
    position === 'overhead'
      ? v(-cx, 1.55 - average(spunSamples.map((s) => s.point.y)), -cz)
      : v(-cx, input.benchM - Math.min(...ys), -cz)

  const samples = spunSamples.map((s) => ({
    ...s,
    point: add(s.point, translate),
  }))
  const parts: Part[] = def.parts.map((p) => ({
    id: p.id,
    shape: p.shape,
    size: p.size,
    position: add(quatRotate(rotation, p.position), translate),
    quaternion: quatMul(rotation, p.quaternion),
  }))
  return { samples, parts, closed: def.closed, position }
}

function average(nums: number[]): number {
  return nums.reduce((a, b) => a + b, 0) / nums.length
}
