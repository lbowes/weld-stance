import { localWeldingPosition, positionEase, recommendAngles } from './angles.ts'
import { buildAdvice } from './advice.ts'
import { buildWorld } from './joints.ts'
import { buildStance, forearmCandidates, inFrontForearm } from './stance.ts'
import type {
  PathSample,
  Posture,
  SectorPlan,
  SetupInput,
  Stance,
  WeldPlan,
  WeldPosition,
} from './types.ts'
import { axisMisalignmentDeg, mul } from './vec.ts'

const POSITIONS: WeldPosition[] = ['flat', 'horizontal', 'vertical', 'overhead']
const EASE_TIE = { flat: 4, horizontal: 3, vertical: 2, overhead: 1 } as const

type RawSector = {
  index: number
  sampleIndices: number[]
  midIndex: number
  driftDeg: number
  sample: PathSample
  local: ReturnType<typeof localWeldingPosition>
}

function anchorIndex(samples: PathSample[], prefer: WeldPosition | null): number {
  let best = 0
  let bestScore = -Infinity
  for (let i = 0; i < samples.length; i++) {
    const local = localWeldingPosition(samples[i])
    const match = prefer && local === prefer ? 100 : 0
    const score = match + positionEase(local) + samples[i].bisector.y
    if (score > bestScore) {
      bestScore = score
      best = i
    }
  }
  return best
}

function sliceSectors(samples: PathSample[], closed: boolean, anchor: number): RawSector[] {
  if (!closed) {
    const mid = Math.floor((samples.length - 1) / 2)
    return [
      {
        index: 0,
        sampleIndices: samples.map((_, i) => i),
        midIndex: mid,
        driftDeg: Math.max(
          axisMisalignmentDeg(samples[mid].travel, samples[0].travel),
          axisMisalignmentDeg(samples[mid].travel, samples[samples.length - 1].travel),
        ),
        sample: samples[mid],
        local: localWeldingPosition(samples[mid]),
      },
    ]
  }
  const count = samples.length
  const sectors = 4
  const size = Math.floor(count / sectors)
  const half = Math.floor(size / 2)
  const start0 = (((anchor - half) % count) + count) % count
  const out: RawSector[] = []
  for (let s = 0; s < sectors; s++) {
    const indices: number[] = []
    for (let k = 0; k < size; k++) indices.push((start0 + s * size + k) % count)
    const midIndex = indices[half]
    const start = samples[indices[0]]
    const end = samples[indices[indices.length - 1]]
    const mid = samples[midIndex]
    out.push({
      index: s,
      sampleIndices: indices,
      midIndex,
      driftDeg: Math.max(
        axisMisalignmentDeg(mid.travel, start.travel),
        axisMisalignmentDeg(mid.travel, end.travel),
      ),
      sample: mid,
      local: localWeldingPosition(mid),
    })
  }
  return out
}

function posturesFor(input: SetupInput): Posture[] {
  if (input.posture === 'auto') return ['seated', 'standing']
  return [input.posture]
}

function searchRecommended(input: SetupInput, sector: RawSector): Stance {
  const angles = recommendAngles(input.process, input.joint, sector.local, input.technique)
  let best: Stance | null = null
  for (const sign of [1, -1] as const) {
    const travel = mul(sector.sample.travel, sign)
    for (const forearmAxis of forearmCandidates(travel, sector.sample.bisector)) {
      for (const posture of posturesFor(input)) {
        const stance = buildStance({
          sample: sector.sample,
          angles,
          travelSign: sign,
          forearmAxis,
          posture,
          hand: input.hand,
          process: input.process,
          local: sector.local,
          id: 'behind',
          label: 'Behind the weld',
        })
        if (!best || stance.score > best.score) best = stance
      }
    }
  }
  if (!best) throw new Error('No stance candidates')
  return best
}

function buildAlternative(input: SetupInput, sector: RawSector, recommended: Stance): Stance {
  const angles = recommendAngles(input.process, input.joint, sector.local, input.technique)
  return buildStance({
    sample: sector.sample,
    angles,
    travelSign: recommended.travelSign,
    forearmAxis: inFrontForearm(sector.sample),
    posture: recommended.posture,
    hand: input.hand,
    process: input.process,
    local: sector.local,
    id: 'front',
    label: 'In front',
  })
}

function planSectors(
  input: SetupInput,
  samples: PathSample[],
  closed: boolean,
  free: boolean,
): SectorPlan[] {
  const anchor = anchorIndex(samples, free ? null : input.position)
  return sliceSectors(samples, closed, anchor).map((sector) => {
    const recommended = searchRecommended(input, sector)
    const alternative = buildAlternative(input, sector, recommended)
    return {
      index: sector.index,
      sampleIndices: sector.sampleIndices,
      midIndex: sector.midIndex,
      driftDeg: sector.driftDeg,
      localPosition: sector.local,
      angles: recommendAngles(input.process, input.joint, sector.local, input.technique),
      recommended,
      alternative,
    }
  })
}

/** The quarter you would actually weld: easiest puddle, then best wrist score. */
function preferredSector(sectors: SectorPlan[]): SectorPlan {
  return sectors.reduce((best, sector) => {
    const easeGap = sector.recommended.positionScore - best.recommended.positionScore
    if (easeGap > 0.1) return sector
    if (easeGap < -0.1) return best
    return sector.recommended.score > best.recommended.score ? sector : best
  })
}

function orientationValue(sectors: SectorPlan[], free: boolean, closed: boolean): number {
  // A free joint, or a straight weld, is turned so one comfortable quarter is repeated.
  // A fixed closed joint has to be walked all the way around.
  if (free || !closed) {
    const chosen = preferredSector(sectors)
    return chosen.recommended.score + chosen.recommended.positionScore * 0.2
  }
  const avgScore = sectors.reduce((a, s) => a + s.recommended.score, 0) / sectors.length
  const avgEase = sectors.reduce((a, s) => a + s.recommended.positionScore, 0) / sectors.length
  return avgScore + avgEase * 0.2
}

function pickActive(sectors: SectorPlan[], requested: WeldPosition, free: boolean): number {
  if (free) return preferredSector(sectors).index
  const matching = sectors.filter((s) => s.localPosition === requested)
  const list = matching.length > 0 ? matching : sectors
  let best = list[0]
  for (const sector of list) {
    const scoreGap = sector.recommended.score - best.recommended.score
    if (scoreGap > 0.75) best = sector
    else if (scoreGap >= -0.75 && sector.recommended.point.z > best.recommended.point.z + 0.005) best = sector
  }
  return best.index
}

function assemblyIsFree(input: SetupInput): boolean {
  return input.pieceA === 'movable' && input.pieceB === 'movable'
}

export function optimizeSetup(input: SetupInput): WeldPlan {
  const free = assemblyIsFree(input)
  const candidates = free ? POSITIONS : [input.position]

  let winner: {
    position: WeldPosition
    world: ReturnType<typeof buildWorld>
    sectors: SectorPlan[]
    value: number
  } | null = null

  for (const position of candidates) {
    const world = buildWorld(input, position)
    const sectors = planSectors(input, world.samples, world.closed, free)
    const value = orientationValue(sectors, free, world.closed) + EASE_TIE[position] * 0.15
    if (
      !winner ||
      value > winner.value + 0.4 ||
      (Math.abs(value - winner.value) <= 0.4 && EASE_TIE[position] > EASE_TIE[winner.position])
    ) {
      winner = { position, world, sectors, value }
    }
  }
  if (!winner) throw new Error('No orientation')

  const activeSector = pickActive(winner.sectors, input.position, free)
  const plan: WeldPlan = {
    input,
    position: winner.position,
    requestedPosition: input.position,
    reoriented: free && winner.position !== input.position,
    free,
    closed: winner.world.closed,
    parts: winner.world.parts,
    samples: winner.world.samples,
    sectors: winner.sectors,
    activeSector,
    benchM: input.benchM,
    overhead: winner.position === 'overhead',
    advice: {
      headline: '',
      sub: '',
      detail: '',
      tips: [],
      reorient: null,
      sectorNote: null,
    },
  }
  plan.advice = buildAdvice({ ...plan, sector: plan.sectors[activeSector] })
  return plan
}
