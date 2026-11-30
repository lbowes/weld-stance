# Weld Stance

A phone-first welding setup tool. Pick the joint, the position, and whether the work can move. It recommends a torch angle and, more importantly, where to sit or stand so the weave is a neutral wrist roll instead of a front-to-back twist.

TIG is the default. MIG and stick are there too. The page is a static PWA: it works on a phone at the bench and can be added to the home screen.

## Run

```bash
npm install
npm run dev
```

The dev server listens on port **4731** and accepts forwarded hosts. Production build:

```bash
npm test
npm run build
npm run preview
```

## What you can set

- Joints: butt, tee fillet, lap, outside corner, tube-to-plate, pipe butt
- Position: flat, horizontal, vertical, overhead, plus spin on the bench
- Each piece movable or fixed. The joint is reoriented only when **both** pieces are free
- Process: TIG (push), MIG (push or drag), stick (drag)
- Torch hand, sit / stand / auto, bench height, thickness, length or diameter

The result stays on screen: stance, wrist-to-weave misalignment against the “standing in front” alternative, and the work and travel angles. Drag the 3D view with one finger. Pinch to zoom.

## Tests

The scoring lives in `src/engine` and does not import React or three.js.

```bash
npm test
```

The tube-to-plate case checks the original problem: for a fixed horizontal tube on a plate, sitting behind the weld (forearm along the travel) lines the wrist up, and standing in front (forearm aimed at the tube) leaves the weave about 90° off.

## Assumptions

These are shop starting points, not a welding procedure. Follow the filler maker, the machine manual, and the WPS when you have one.

**Torch angles**

- Work angle is across the joint. Travel angle is the lean along the weld, measured from a square torch. 0° travel means no push or drag.
- TIG is always pushed, about 15° in flat and horizontal, 12° vertical, 10° overhead. A push keeps the cup over the puddle and the leading edge in view.
- MIG starts at about 10° and can push or drag. Push is the default (flatter bead, you can see the joint). Drag is there for thicker steel.
- Stick is always dragged, about 12° flat and horizontal, so the slag stays behind the arc.
- Butt and pipe-butt work angle is 90° (square on the groove). Tee, corner, and tube-to-plate start at 45°. A lap starts at 65° off the lower sheet.
- A horizontal fillet gets an extra 8° toward the vertical wall so the puddle does not sag onto the bottom toe.
- On a curve the angles are local: measured from the metal under the arc, not from the floor.

**Weave and the wrist**

- A side-to-side weave is a rotation of the torch about the travel direction. That rotation changes the work angle and leaves the travel angle alone.
- The natural axis for that roll is forearm pronation and supination: the long axis of the forearm, near a neutral wrist (little flexion, little radial or ulnar deviation).
- The score therefore minimises the angle between the forearm and the travel direction. 0° means the wrist roll weaves across the joint. 90° means the same roll runs front to back, which is the “standing in front of the tube” mistake.
- Reach, being able to see the puddle, the filler hand, and flat-versus-overhead are tie-breaks. They do not override a large wrist miss.
- A forearm steeper than about 50° is treated as not a neutral pose, so a vertical weld cannot score as a perfect alignment. If both pieces can move, the tool turns the joint flat or horizontal instead.
- The handle is assumed to lie along the forearm. The neck is bent (a flex-neck torch, or a grip that keeps the wrist neutral) so the cup can still point into the joint. Straightening the wrist by twisting the handle is the thing this tool is trying to avoid.
- For a push, you sit on the trailing side: the weld travels away from the torch hand, and you look along it. Drag is the mirror image.
- TIG filler comes from the other hand, into the front of the puddle, low, about 15° up. The rod hand is checked for reach and for not landing on top of the torch hand.

**Body**

- Forearm about 27 cm, upper arm about 30 cm. Seated shoulder height wants to land near 1.10 m, standing near 1.40 m. The default bench is 74 cm, so auto picks sitting. If a standing shoulder cannot reach about 1.28 m, that pose is treated as a crouch and auto sits instead.
- Comfortable reach is roughly a bent elbow in front of the shoulder, hand within about half a metre horizontally.
- Eyes should sit behind the torch on a push so the leading edge is visible.

**Closed joints**

- A tube-to-plate or pipe butt is split into four quarters. The stance is solved for the middle of the quarter. By the ends, the tangent has swung far enough that the wrist drifts (about 45° on a 90° quarter). Stop, then either roll the work 90° or walk around and sit behind the next quarter.
- “Flat” for a tube-to-plate means the assembly is tilted so one sector’s fillet faces up. You weld that sector and roll. A tube standing on a plate is a horizontal fillet the whole way around.

## Sources

Starting angles and posture notes came from:

- [YesWelder, Welding Torch Angle Explained](https://yeswelder.com/blogs/welding-101/welding-torch-angle-explained)
- [Miller, MIG basics for automotive repair](https://www.millerwelds.com/en-US/resources/knowledge-hub/mig-welding/how-to/mig-basics-for-automotive-welding-repair)
- [ESAB, stick electrode angle](https://esab.com/ae/mea_en/esab-university/articles/the-art-and-science-of-stick-electrode-angle-control/)
- [Hobart, basic stick electrode technique](https://www.hobartbrothers.com/resources/technical-guides/helpful-hints-basic-welding/basic-stick-welding-electrode-technique/)
- [Unimig, TIG travel angle and filler](https://unimig.com.au/blog/the-ultimate-guide-to-tig-welding/)
- [Pacific Arc TIG, filler feed and grip](https://www.pacificarctigwelding.com/blog/how-to-tig-weld-filler-rod-and-torch-control)
- [Walking the cup](https://garagewelding.com/tig-walking-the-cup/)
- [CCOHS, welding ergonomics](https://www.ccohs.ca/oshanswers/safety_haz/welding/ergonomics.html)
- [NIOSH, bent-tip welding handle](https://archive.cdc.gov/www_cdc_gov/niosh/topics/ergonomics/ergship/bentweld.html)
