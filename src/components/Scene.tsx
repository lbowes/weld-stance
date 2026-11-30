import { Grid, Line, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import * as THREE from 'three'
import type { OrbitControls as ControlsImpl } from 'three-stdlib'
import type { PathSample, Stance, WeldPlan } from '../engine/types.ts'
import {
  add,
  axisMisalignmentDeg,
  horizontalize,
  len,
  lerp,
  mul,
  norm,
  quatFromTo,
  rotateAround,
  sub,
  v,
  type Quat,
  type Vec3,
} from '../engine/vec.ts'

export type StanceView = 'behind' | 'front' | 'both'

export function Scene({
  plan,
  sectorIndex,
  view,
  angleMode,
  liveRef,
}: {
  plan: WeldPlan
  sectorIndex: number
  view: StanceView
  angleMode: boolean
  liveRef: RefObject<HTMLSpanElement | null>
}) {
  const sector = plan.sectors[Math.min(sectorIndex, plan.sectors.length - 1)]
  const shown = view === 'front' ? sector.alternative : sector.recommended
  const sample = plan.samples[sector.midIndex]
  const cam = useMemo(
    () => (angleMode ? frameAngle(sample, shown) : frameCamera(shown, sample, view === 'both')),
    [angleMode, shown, sample, view],
  )

  return (
    <Canvas
      camera={{ fov: 40, near: 0.02, far: 30, position: [cam.eye.x, cam.eye.y, cam.eye.z] }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={['#14120f']} />
      <hemisphereLight args={['#f4ead8', '#2a241c', 0.85]} />
      <directionalLight position={[1.6, 2.6, 1.4]} intensity={1.7} />
      <directionalLight position={[-1.4, 1.1, -1]} intensity={0.4} />
      <Grid
        args={[4, 4]}
        cellSize={0.1}
        cellThickness={0.7}
        cellColor="#3a342c"
        sectionSize={0.5}
        sectionThickness={1.15}
        sectionColor="#5c5146"
        fadeDistance={2.4}
        fadeStrength={1.5}
        infiniteGrid
      />
      {!plan.overhead && (
        <mesh position={[0, plan.benchM - 0.012, 0]} receiveShadow>
          <boxGeometry args={[0.62, 0.02, 0.46]} />
          <meshStandardMaterial color="#3d342c" roughness={0.86} metalness={0.04} />
        </mesh>
      )}
      <Parts plan={plan} />
      <WeldPath plan={plan} sectorIndex={sector.index} />
      {!angleMode && (view === 'front' || view === 'both') && (
        <Figure stance={sector.alternative} ghost />
      )}
      {!angleMode && view !== 'front' && <Figure stance={sector.recommended} />}
      {!angleMode && view !== 'front' && <WristAxis stance={sector.recommended} color="#d6ee55" />}
      {!angleMode && view !== 'behind' && <WristAxis stance={sector.alternative} color="#ff5d4a" />}
      <HeldTorch stance={shown} />
      {!angleMode && <WeaveAxis origin={shown.bendPoint} dir={shown.weaveAxis} />}
      <Bead
        samples={sector.sampleIndices.map((i) => plan.samples[i])}
        forearm={sector.recommended.forearmAxis}
        liveRef={liveRef}
      />
      {angleMode && <AngleGuides sample={sample} stance={shown} />}
      <FrameEye eye={cam.eye} target={cam.target} />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.12}
        rotateSpeed={0.85}
        zoomSpeed={0.9}
        touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
        minPolarAngle={0.15}
        maxPolarAngle={Math.PI / 2 + 0.4}
        minDistance={0.12}
        maxDistance={2.4}
      />
    </Canvas>
  )
}

function frameAngle(sample: PathSample, stance: Stance): { eye: Vec3; target: Vec3 } {
  const target = stance.point
  let out = horizontalize(sample.bisector)
  if (len(out) < 0.2) out = horizontalize(sample.across)
  if (len(out) < 0.2) out = v(0, 0, 1)
  out = norm(out)
  const along = horizontalize(sample.travel)
  const side = len(along) > 0.2 ? norm(along) : v(1, 0, 0)
  const eye = add(target, add(mul(out, 0.22), add(mul(side, 0.1), v(0, 0.16, 0))))
  return { eye, target }
}

function frameCamera(stance: Stance, sample: PathSample, wider: boolean): { eye: Vec3; target: Vec3 } {
  // Look from in front of the welder, off the open side of the joint, so the
  // helmet, the arm along the weld, and the torch are all in frame.
  const target = lerp(stance.bendPoint, stance.shoulder, 0.4)
  let out = horizontalize(sample.bisector)
  if (len(out) < 0.2) out = horizontalize(sample.across)
  if (len(out) < 0.2) out = v(0, 0, 1)
  out = norm(out)
  let facing = horizontalize(stance.facing)
  facing = len(facing) > 0.2 ? norm(facing) : v(0, 0, 1)
  let eye = add(target, add(mul(out, 0.95), add(mul(facing, 0.62), v(0, 0.46, 0))))
  if (wider) eye = lerp(target, eye, 1.15)
  return { eye, target }
}

function FrameEye({ eye, target }: { eye: Vec3; target: Vec3 }) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as ControlsImpl | null
  const sig = `${eye.x.toFixed(3)}|${eye.y.toFixed(3)}|${eye.z.toFixed(3)}|${target.x.toFixed(3)}|${target.z.toFixed(3)}`
  useEffect(() => {
    const apply = () => {
      camera.position.set(eye.x, eye.y, eye.z)
      camera.lookAt(target.x, target.y, target.z)
      if (controls) {
        controls.target.set(target.x, target.y, target.z)
        controls.update()
      }
    }
    apply()
    const id = requestAnimationFrame(apply)
    return () => cancelAnimationFrame(id)
  }, [sig, camera, controls, eye, target])
  return null
}

function Parts({ plan }: { plan: WeldPlan }) {
  return (
    <>
      {plan.parts.map((part) => {
        const color = part.id === 'tube' || part.id === 'a' || part.id === 'stem' || part.id === 'upper' ? '#d5dbe2' : '#9aa3ad'
        return (
          <mesh
            key={part.id}
            position={[part.position.x, part.position.y, part.position.z]}
            quaternion={[part.quaternion.x, part.quaternion.y, part.quaternion.z, part.quaternion.w]}
          >
            {part.shape === 'box' ? (
              <boxGeometry args={[part.size.x, part.size.y, part.size.z]} />
            ) : (
              <cylinderGeometry args={[part.size.x, part.size.z, part.size.y, 40]} />
            )}
            <meshStandardMaterial color={color} metalness={0.74} roughness={0.34} />
          </mesh>
        )
      })}
    </>
  )
}

function WeldPath({ plan, sectorIndex }: { plan: WeldPlan; sectorIndex: number }) {
  const fullPts = useMemo(() => plan.samples.map((s) => s.point), [plan])
  const sectorPts = useMemo(() => {
    const sector = plan.sectors[sectorIndex]
    return sector.sampleIndices.map((i) => plan.samples[i].point)
  }, [plan, sectorIndex])
  return (
    <>
      <PathLine points={fullPts} closed={plan.closed} radius={0.0032} color="#8a3d16" />
      <PathLine points={sectorPts} closed={false} radius={0.0058} color="#ff7a32" />
      {plan.closed &&
        plan.sectors.map((item) => {
          const p = plan.samples[item.sampleIndices[0]].point
          return (
            <mesh key={item.index} position={[p.x, p.y, p.z]}>
              <sphereGeometry args={[0.0075, 12, 10]} />
              <meshBasicMaterial color="#ffe08a" />
            </mesh>
          )
        })}
    </>
  )
}

function PathLine({ points, closed, radius, color }: { points: Vec3[]; closed: boolean; radius: number; color: string }) {
  const segs: { a: Vec3; b: Vec3 }[] = []
  for (let i = 1; i < points.length; i++) segs.push({ a: points[i - 1], b: points[i] })
  if (closed && points.length > 2) segs.push({ a: points[points.length - 1], b: points[0] })
  return (
    <>
      {segs.map((seg, i) => (
        <Rod key={i} a={seg.a} b={seg.b} radius={radius} color={color} basic />
      ))}
    </>
  )
}

function Figure({ stance, ghost = false }: { stance: Stance; ghost?: boolean }) {
  const opacity = ghost ? 0.38 : 1
  const arm = ghost ? '#ff8d7a' : '#e7c9a4'
  const body = ghost ? '#ffb0a4' : '#d9cbb8'
  const shoulderMid = mul(add(stance.shoulder, stance.otherShoulder), 0.5)
  const footMid = mul(add(stance.footA, stance.footB), 0.5)
  const kneeB = add(stance.knee, mul(stance.right, -0.12))
  return (
    <group>
      {stance.posture === 'seated' && (
        <mesh position={[stance.hip.x, 0.22, stance.hip.z]}>
          <cylinderGeometry args={[0.15, 0.16, 0.44, 18]} />
          <meshStandardMaterial color={ghost ? '#6a4038' : '#4a3428'} transparent={ghost} opacity={opacity} roughness={0.85} />
        </mesh>
      )}
      <Rod a={stance.hip} b={shoulderMid} radius={0.055} color={body} opacity={opacity} />
      <Rod a={shoulderMid} b={stance.head} radius={0.032} color={body} opacity={opacity} />
      <Rod a={stance.hip} b={stance.knee} radius={0.03} color={body} opacity={opacity} />
      <Rod a={stance.knee} b={add(stance.footA, v(0, 0.02, 0))} radius={0.022} color={body} opacity={opacity} />
      <Rod a={add(stance.hip, mul(stance.right, -0.06))} b={kneeB} radius={0.028} color={body} opacity={opacity} />
      <Rod a={kneeB} b={add(stance.footB, v(0, 0.02, 0))} radius={0.02} color={body} opacity={opacity} />
      <Rod a={stance.shoulder} b={stance.elbow} radius={0.028} color={arm} opacity={opacity} />
      <Rod a={stance.elbow} b={stance.hand} radius={0.024} color={arm} opacity={opacity} />
      {stance.fillerGrip && (
        <>
          <Rod a={stance.otherShoulder} b={lerp(stance.otherShoulder, stance.fillerGrip, 0.55)} radius={0.022} color={arm} opacity={opacity} />
          <Rod a={lerp(stance.otherShoulder, stance.fillerGrip, 0.55)} b={stance.fillerGrip} radius={0.018} color={arm} opacity={opacity} />
          <Rod a={stance.fillerGrip} b={lerp(stance.fillerGrip, stance.point, 0.86)} radius={0.0035} color="#e6c36a" opacity={ghost ? 0.4 : 1} />
        </>
      )}
      <mesh position={[stance.head.x, stance.head.y, stance.head.z]}>
        <sphereGeometry args={[0.082, 20, 16]} />
        <meshStandardMaterial color={ghost ? '#6a4038' : '#3a322c'} transparent={ghost} opacity={opacity} roughness={0.55} />
      </mesh>
      <mesh
        position={[
          stance.head.x + stance.facing.x * 0.07,
          stance.head.y - 0.01,
          stance.head.z + stance.facing.z * 0.07,
        ]}
        rotation={yawFrom(stance.facing)}
      >
        <boxGeometry args={[0.09, 0.045, 0.02]} />
        <meshStandardMaterial color={ghost ? '#ff8d7a' : '#1a120e'} transparent={ghost} opacity={opacity} />
      </mesh>
      <mesh position={[footMid.x, 0.004, footMid.z]} rotation={yawFrom(stance.facing)}>
        <boxGeometry args={[0.2, 0.008, 0.1]} />
        <meshBasicMaterial color={ghost ? '#ff5d4a' : '#d6ee55'} transparent opacity={ghost ? 0.35 : 0.85} />
      </mesh>
      <Foot x={stance.footA.x} z={stance.footA.z} facing={stance.facing} ghost={ghost} />
      <Foot x={stance.footB.x} z={stance.footB.z} facing={stance.facing} ghost={ghost} />
    </group>
  )
}

function Foot({ x, z, facing, ghost }: { x: number; z: number; facing: Vec3; ghost: boolean }) {
  return (
    <mesh position={[x, 0.008, z]} rotation={yawFrom(facing)}>
      <boxGeometry args={[0.07, 0.012, 0.14]} />
      <meshStandardMaterial color={ghost ? '#a85a50' : '#c4b29a'} transparent={ghost} opacity={ghost ? 0.45 : 1} roughness={0.8} />
    </mesh>
  )
}

function yawFrom(facing: Vec3): [number, number, number] {
  return [0, Math.atan2(facing.x, facing.z), 0]
}

function Rod({
  a,
  b,
  radius,
  color,
  opacity = 1,
  basic = false,
}: {
  a: Vec3
  b: Vec3
  radius: number
  color: string
  opacity?: number
  basic?: boolean
}) {
  const delta = sub(b, a)
  const length = Math.max(0.001, len(delta))
  const mid = mul(add(a, b), 0.5)
  const q = quatFromTo(v(0, 1, 0), delta)
  return (
    <mesh position={[mid.x, mid.y, mid.z]} quaternion={tuple(q)}>
      <cylinderGeometry args={[radius, radius, length, 8]} />
      {basic ? (
        <meshBasicMaterial color={color} transparent={opacity < 1} opacity={opacity} />
      ) : (
        <meshStandardMaterial
          color={color}
          transparent={opacity < 1}
          opacity={opacity}
          roughness={0.62}
          metalness={0.04}
          depthWrite={opacity > 0.9}
        />
      )}
    </mesh>
  )
}

function WristAxis({ stance, color }: { stance: Stance; color: string }) {
  const origin = add(stance.hand, v(0, 0.012, 0))
  return <AxisArrow origin={origin} dir={stance.forearmAxis} color={color} length={0.2} />
}

function WeaveAxis({ origin, dir }: { origin: Vec3; dir: Vec3 }) {
  return <AxisArrow origin={origin} dir={dir} color="#ff7a32" length={0.2} />
}

function AxisArrow({ origin, dir, color, length }: { origin: Vec3; dir: Vec3; color: string; length: number }) {
  const n = norm(dir)
  const q = quatFromTo(v(0, 1, 0), n)
  const mid = add(origin, mul(n, (length - 0.03) / 2))
  const tip = add(origin, mul(n, length - 0.012))
  return (
    <group>
      <mesh position={[mid.x, mid.y, mid.z]} quaternion={tuple(q)}>
        <cylinderGeometry args={[0.0045, 0.0045, Math.max(0.02, length - 0.03), 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={[tip.x, tip.y, tip.z]} quaternion={tuple(q)}>
        <coneGeometry args={[0.012, 0.028, 10]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  )
}

function HeldTorch({ stance }: { stance: Stance }) {
  const neck = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const group = neck.current
    if (!group) return
    const wobble = Math.sin(clock.elapsedTime * 3.1) * 12
    const dir = rotateAround(stance.weaveAxis, stance.handleDir, wobble)
    const q = quatFromTo(v(0, -1, 0), mul(dir, -1))
    group.position.set(stance.bendPoint.x, stance.bendPoint.y, stance.bendPoint.z)
    group.quaternion.set(q.x, q.y, q.z, q.w)
  })
  const handleEnd = sub(stance.bendPoint, mul(norm(stance.forearmAxis), 0.11))
  return (
    <group>
      <Rod a={stance.bendPoint} b={handleEnd} radius={0.013} color="#2a2e33" />
      <group ref={neck}>
        <mesh position={[0, -0.028, 0]}>
          <cylinderGeometry args={[0.006, 0.007, 0.04, 10]} />
          <meshStandardMaterial color="#d9d3cb" metalness={0.4} roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.052, 0]}>
          <cylinderGeometry args={[0.016, 0.013, 0.02, 16]} />
          <meshStandardMaterial color="#f4f0e8" roughness={0.45} />
        </mesh>
        <mesh position={[0, -0.062, 0]}>
          <cylinderGeometry args={[0.0011, 0.0011, 0.014, 6]} />
          <meshBasicMaterial color="#1c1c1c" />
        </mesh>
      </group>
    </group>
  )
}

function Bead({
  samples,
  forearm,
  liveRef,
}: {
  samples: PathSample[]
  forearm: Vec3
  liveRef: RefObject<HTMLSpanElement | null>
}) {
  const mesh = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (samples.length < 2) return
    const t = (clock.elapsedTime * 0.15) % 1
    const x = t * (samples.length - 1)
    const i = Math.min(samples.length - 2, Math.floor(x))
    const f = x - i
    const point = lerp(samples[i].point, samples[i + 1].point, f)
    const travel = norm(lerp(samples[i].travel, samples[i + 1].travel, f))
    if (mesh.current) mesh.current.position.set(point.x, point.y + 0.008, point.z)
    if (liveRef.current) {
      liveRef.current.textContent = `${Math.round(axisMisalignmentDeg(forearm, travel))}°`
    }
  })
  return (
    <mesh ref={mesh}>
      <sphereGeometry args={[0.009, 14, 12]} />
      <meshBasicMaterial color="#ffd2b0" />
    </mesh>
  )
}

function AngleGuides({ sample, stance }: { sample: PathSample; stance: Stance }) {
  const arc = arcPoints(sample.point, sample.bisector, stance.handleDir, 0.04)
  const square = add(sample.point, mul(norm(sample.bisector), 0.055))
  return (
    <>
      <Rod a={sample.point} b={square} radius={0.0016} color="#d6ee55" basic />
      <Line points={arc.map((p) => new THREE.Vector3(p.x, p.y, p.z))} color="#ffb088" lineWidth={3} />
    </>
  )
}

function arcPoints(origin: Vec3, from: Vec3, to: Vec3, radius: number): Vec3[] {
  const pts: Vec3[] = []
  for (let i = 0; i <= 10; i++) {
    const dir = norm(lerp(from, to, i / 10))
    pts.push(add(origin, mul(dir, radius)))
  }
  return pts
}

function tuple(q: Quat): [number, number, number, number] {
  return [q.x, q.y, q.z, q.w]
}
