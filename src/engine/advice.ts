import type { Advice, SectorPlan, Stance, WeldPlan, WeldPosition } from './types.ts'

const POSITION_WORD: Record<WeldPosition, string> = {
  flat: 'flat',
  horizontal: 'horizontal',
  vertical: 'vertical',
  overhead: 'overhead',
}

export function buildAdvice(
  plan: Pick<WeldPlan, 'position' | 'requestedPosition' | 'reoriented' | 'free' | 'closed' | 'input'> & {
    sector: SectorPlan
  },
): Advice {
  const stance = plan.sector.recommended
  const alt = plan.sector.alternative
  const sit = stance.posture === 'seated' ? 'Sit' : 'Stand'
  const mis = Math.round(stance.misalignmentDeg)
  const altMis = Math.round(alt.misalignmentDeg)
  const aligned = mis <= 25

  const headline = aligned ? `${sit} behind the weld.` : `${sit} as close as this joint allows.`
  const sub = aligned
    ? 'Roll your wrist so the weave runs side to side.'
    : 'A neutral wrist roll cannot line up with this weld.'

  const travel = travelPhrase(stance)
  let detail =
    `${sit} on the trailing side, facing along the joint, so your forearm lines up with the weave. ` +
    `That side-to-side wrist roll is the weave — ${mis}° off the line. ` +
    `Standing in front points the forearm at the joint, so the same roll runs front to back (${altMis}° off). ` +
    `${travel}`

  if (plan.input.process === 'tig') {
    const filler = plan.input.hand === 'right' ? 'left' : 'right'
    detail += ` Feed the rod with your ${filler} hand into the front of the puddle, about 15° up.`
  }

  let sectorNote: string | null = null
  if (plan.closed) {
    const drift = Math.round(plan.sector.driftDeg)
    sectorNote = plan.free
      ? `Weld a quarter, then stop. Your wrist is lined up in the middle and drifts about ${drift}° by the end. Roll the work 90° and stay seated.`
      : `Weld a quarter, then stop. Your wrist is lined up in the middle and drifts about ${drift}° by the end. The joint is fixed, so walk around and sit behind the next quarter.`
  }

  const reorient = plan.reoriented
    ? `Both pieces can move, so turn this from ${POSITION_WORD[plan.requestedPosition]} to ${POSITION_WORD[plan.position]} before you strike an arc. Flat and horizontal keep the weave axis level with your forearm.`
    : null

  const tips = tipsFor(plan.input.process, plan.input.joint, plan.sector, aligned)

  return { headline, sub, detail, tips, reorient, sectorNote }
}

function travelPhrase(stance: Stance): string {
  const across = stance.weaveAxis.x * stance.right.x + stance.weaveAxis.z * stance.right.z
  const along = stance.weaveAxis.x * stance.facing.x + stance.weaveAxis.z * stance.facing.z
  let way = 'along the joint'
  if (across > 0.45) way = 'to your right'
  else if (across < -0.45) way = 'to your left'
  else if (along > 0.45) way = 'away from you'
  else if (along < -0.45) way = 'toward you'
  return `Travel runs ${way}.`
}

function tipsFor(
  process: WeldPlan['input']['process'],
  joint: WeldPlan['input']['joint'],
  sector: SectorPlan,
  aligned: boolean,
): string[] {
  const tips: string[] = []
  const angles = sector.angles
  if (process === 'tig') {
    tips.push('TIG is pushed. A 10–15° lean keeps the cup over the puddle and lets you see the leading edge.')
    tips.push('Brace the torch hand. The weave should be a small forearm roll, not a shoulder swing.')
  } else if (process === 'stick') {
    tips.push('Stick is dragged so the slag stays behind the arc. Work angle still sets how heat splits across the joint.')
  } else if (angles.technique === 'push') {
    tips.push('Pushing the MIG gun flattens the bead and shows you the joint ahead. Use drag on thicker steel if you need more penetration.')
  } else {
    tips.push('Dragging the MIG gun narrows the bead and digs in. Keep the travel angle inside 5–15° or the arc gets harsh.')
  }

  if (angles.upperBiasDeg > 0) {
    tips.push('On a horizontal fillet, aim a little up the vertical wall so the puddle does not sag onto the bottom toe.')
  } else if (joint === 'lap') {
    tips.push('On a lap, point about 65° off the lower sheet so the root and the top edge both take heat.')
  }

  if (!aligned) {
    tips.push('If you can unclamp either piece, lay the weld flat. Your forearm can then sit along the joint instead of reaching up.')
  } else if (sector.localPosition === 'overhead') {
    tips.push('Overhead, keep the puddle small and the arc short so it stays in the joint.')
  }

  return tips.slice(0, 3)
}
