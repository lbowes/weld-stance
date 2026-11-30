export type Vec3 = { x: number; y: number; z: number }
export type Quat = { x: number; y: number; z: number; w: number }

export const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z })

export const UP: Vec3 = v(0, 1, 0)

export function add(a: Vec3, b: Vec3): Vec3 {
  return v(a.x + b.x, a.y + b.y, a.z + b.z)
}

export function sub(a: Vec3, b: Vec3): Vec3 {
  return v(a.x - b.x, a.y - b.y, a.z - b.z)
}

export function mul(a: Vec3, s: number): Vec3 {
  return v(a.x * s, a.y * s, a.z * s)
}

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
}

export function len(a: Vec3): number {
  return Math.hypot(a.x, a.y, a.z)
}

export function norm(a: Vec3): Vec3 {
  const l = len(a)
  if (l < 1e-8) return v(0, 0, 0)
  return mul(a, 1 / l)
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n))
}

export function deg(rad: number): number {
  return (rad * 180) / Math.PI
}

export function rad(degrees: number): number {
  return (degrees * Math.PI) / 180
}

export function angleBetween(a: Vec3, b: Vec3): number {
  const d = clamp(dot(norm(a), norm(b)), -1, 1)
  return deg(Math.acos(d))
}

/** Undirected angle between two axes. 0 = parallel, 90 = perpendicular. */
export function axisMisalignmentDeg(a: Vec3, b: Vec3): number {
  const d = Math.abs(clamp(dot(norm(a), norm(b)), -1, 1))
  return deg(Math.acos(d))
}

export function horizontalize(a: Vec3): Vec3 {
  return v(a.x, 0, a.z)
}

export function elevationDeg(a: Vec3): number {
  const h = Math.hypot(a.x, a.z)
  return deg(Math.atan2(a.y, h))
}

export function rotateAround(axis: Vec3, point: Vec3, degrees: number): Vec3 {
  const k = norm(axis)
  if (len(k) < 1e-8) return point
  const th = rad(degrees)
  const c = Math.cos(th)
  const s = Math.sin(th)
  const t = 1 - c
  return v(
    (t * k.x * k.x + c) * point.x +
      (t * k.x * k.y - s * k.z) * point.y +
      (t * k.x * k.z + s * k.y) * point.z,
    (t * k.x * k.y + s * k.z) * point.x +
      (t * k.y * k.y + c) * point.y +
      (t * k.y * k.z - s * k.x) * point.z,
    (t * k.x * k.z - s * k.y) * point.x +
      (t * k.y * k.z + s * k.x) * point.y +
      (t * k.z * k.z + c) * point.z,
  )
}

export function lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return add(mul(a, 1 - t), mul(b, t))
}

export const quatId = (): Quat => ({ x: 0, y: 0, z: 0, w: 1 })

export function quatFromAxisAngle(axis: Vec3, degrees: number): Quat {
  const a = norm(axis)
  if (len(a) < 1e-8) return quatId()
  const h = rad(degrees) / 2
  const s = Math.sin(h)
  return { x: a.x * s, y: a.y * s, z: a.z * s, w: Math.cos(h) }
}

export function quatMul(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  }
}

export function quatRotate(q: Quat, p: Vec3): Vec3 {
  const { x, y, z, w } = q
  const tx = 2 * (y * p.z - z * p.y)
  const ty = 2 * (z * p.x - x * p.z)
  const tz = 2 * (x * p.y - y * p.x)
  return v(
    p.x + w * tx + (y * tz - z * ty),
    p.y + w * ty + (z * tx - x * tz),
    p.z + w * tz + (x * ty - y * tx),
  )
}

export function quatNormalize(q: Quat): Quat {
  const l = Math.hypot(q.x, q.y, q.z, q.w) || 1
  return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l }
}

/** Shortest rotation taking unit vector `from` onto `to`. */
export function quatFromTo(from: Vec3, to: Vec3): Quat {
  const a = norm(from)
  const b = norm(to)
  const d = clamp(dot(a, b), -1, 1)
  if (d > 0.9999) return quatId()
  if (d < -0.9999) {
    const axis = Math.abs(a.x) < 0.9 ? cross(a, v(1, 0, 0)) : cross(a, UP)
    return quatFromAxisAngle(axis, 180)
  }
  const c = cross(a, b)
  return quatNormalize({ x: c.x, y: c.y, z: c.z, w: 1 + d })
}
