# Animating Param

Read this whole file before you draw anything. It is the rulebook for the Param
Kisan studio: how the engine works, how to write a shot, and what makes the
difference between "a stick figure moved" and "someone animated this."

The person prompting you decides **what** the video is about. This guide decides
**how** it is made. If they ask for something the rules below forbid, do what they
ask — but tell them what you traded away.

---

## The three goals

Every rule below serves one of these.

- **Handmade.** It should look drawn by a person, not generated. Ink lines that
  boil, flat colour, no gradients, no drop shadows, no 3D.
- **Alive.** Something is always happening. Nobody stands still waiting for the
  next beat. A breath, a blink, a head tilt, a prop settling.
- **Readable.** Every frame is understood in one glance, at thumbnail size, with
  the sound off. If a stranger cannot tell what is happening in 0.2 seconds, the
  frame is wrong.

---

## The iron rule: a frame is a pure function of `t`

`__renderFrame(7.2)` must draw exactly the same pixels whether it runs first,
last, or in parallel with 400 other frames.

That means, inside a scene:

```js
// NEVER
let x = 0;
E.figure(++x, ...);                    // state across frames
Math.random()                          // non-deterministic
performance.now()                      // wall clock

// ALWAYS
const x = E.lerp(200, 800, E.seg(t, 1, 3));
E.figure(x, y, u, { ... });
```

Use `E.jit(seed, i)` when you want a random-looking wobble. It is seeded from the
12 fps boil clock (`E.BOIL_FPS`), so it flickers like hand-drawn line work and is
identical on every render.

This rule is what makes rendering parallel, resumable, and instant to re-preview.

---

## Coordinate system

- Stage is **1080 × 1920**, origin top-left, **y grows downward**.
- A scene may override the stage with `E.scene.size = { w: 1080, h: 1080 }`
  (cooking clips are square). Everything below — ground line, captions, figure
  scale — applies to the vertical skits only.
- `E.GROUND = 1400`. Every scene is composed around this floor line. Captions live
  below it, in the bottom ~25% of the frame — the safe zone above Instagram's UI.
- A figure is exactly **8u tall**, where `u` is the size unit in pixels. Pass
  `u = 96` for a mid-ground character and `u = 110` for a character closer to
  camera.
- A figure is placed by its **feet**: `E.figure(x, y, u, ...)` puts the ground
  point between the feet at `(x, y)`.

Angles for limbs are **degrees from straight down**, positive rotating toward +x.
So `aR: 90` is the right arm straight out sideways, `aR: 180` is straight up,
`aR: 0` is hanging down.

---

## The cast

**One `E.figure()` draws everybody.** Only the head shape and the body colour
change. That is what keeps the cast feeling like one show.

| Who | Head | Body | Notes |
|---|---|---|---|
| **Param** | `head: 'triangle'` — an **inverted rounded wedge**, gold `#C9A24A` | forest `#2F5D46` shirt, cream collar, gold badge | The hero. Runs the logo triangle upside down. |
| **Nani** | `head: 'round'`, cream | chilli `#B93A2B` shirt, cream sash, chilli dupatta | Warm, unimpressed, usually right. |
| **Guddu** | a jaggery cube with a face | — | Drawn with `E.propCube()`. Never speaks. |
| Anyone else | `head: 'round'` | any palette colour, with a shirt block | **Only Param has a triangle head.** |

That last line is not decoration. It is the brand. A round head on the hero, or a
triangle on a supporting character, breaks the whole visual signature in one frame.
Check it every time you finish a shot.

### Making a character read

- Two dot eyes, one mouth, no nose. That is the whole face.
- On round heads, eyes sit slightly **below** the head centre (`EYE_Y = -6.62`
  against a centre of `-6.9`). Eyes on the centre line look alien.
- On Param, the face sits in the middle of the wedge (`P_EYE_Y = -6.98`,
  `P_MOUTH_Y = -6.34`), leaving the rounded point as a chin.
- Everyone wears a **shirt block**, not a bare torso line: `shirtCol`, plus a
  `collar` V or a `sash`. Optional `badge`, `hat`, `faceExtra`.
- Blinks and eye darts happen **before** a head turn, not with it.
- Honestly: most of the acting is in the **angle of the head** (`tilt`) and the
  **height of the hands**. Spend your time there, not on detail.

### Poses

`E.POSE` holds preset limb angles: `idle, wave, point, shock, block, shrug,
think, run, sit`. Blend between them — never hard-cut a pose unless you want a
snap:

```js
const pose = E.blend(E.POSE.idle, E.POSE.point, E.seg(t, 1.6, 1.9));
```

`E.blend` treats a key missing from either pose as `0`, which will silently
straighten legs. **Always spread a full pose** before overriding one limb:

```js
const custom = { ...E.POSE.idle, aR: 104, aR2: 96 };
```

### Holding a prop

`E.handAt(x, y, u, side, a1, a2, flip)` returns the world position of a hand using
exactly the maths `E.figure` uses internally. Use it so props stay glued:

```js
const pose = { ...E.POSE.idle, aR: 118, aR2: 130 };
E.figure(370, 1400, 98, { ...pose, head: 'round', ... });
const hand = E.handAt(370, 1400, 98, 1, pose.aR, pose.aR2);
E.propCube(hand[0], hand[1] - 44, 112);
```

If you move the arm, the prop follows. If you forget `handAt` and hardcode a
position, the prop will drift off the hand the moment you retime the shot.

---

## Writing a shot

A scene file exposes one object:

```js
E.scene = {
  name: 'ep001',
  duration: 15.0,
  shots: [
    { t0: 0.0,  t1: 5.2,  draw: shotA },
    { t0: 5.2,  t1: 10.4, draw: shotB },
    { t0: 10.4, t1: 15.0, draw: shotC },
  ],
};
```

Each `draw(t)` receives **absolute** time and must render the entire frame for
any `t` in its range. Shots do not share state, and shot B never needs shot A to
have run.

Inside a shot, in this order:

```js
function shotA(t) {
  E.camBegin(cx, cy, zoom, rot);   // camera — required pair
  E.backdrop('kitchen', t);        // set first, always
  ...actors, back to front...
  E.camEnd();                      // must always be called
  E.caption(['Line one.', 'Line two.'], { size: 58, y: 1520 });
}
```

Captions are drawn **after** `camEnd()`, in screen space. They must not scale with
the camera.

### Word captions are cut to the voice

Shorts are watched muted, so the caption carries the line: one word at a time,
large, outlined. Every scene has a `wordLine(t, i)` helper for this. The index `i`
is the line number in `voiceover/<episode>.json`, and the start time, the spoken
length and the *text* all come from `engine/vo/<episode>.js` — a generated file,
written by `voiceover.mjs` from the measured WAVs.

```js
wordLine(t, 1);                                  // cream on ink
wordLine(t, 3, { fill: P.forest, stroke: P.paper }); // dark on light
```

Never type the words or the duration into the scene. Two copies of a line drift
apart the first time you re-record: the caption either leads the voice or trails
it. Regenerate the timings, then render — see the README's caption loop.

A caption holds for 0.3 s after its line ends, so **lines placed closer than that
overprint each other** on the same baseline. `wordLine` clamps its hold to the next
line's start (`next.t - 0.02`), which makes the hand-off safe, but the pause still
has to be deliberate: if the answer has to land hard, give it 0.3 s of air rather
than letting it run into the question.

The renderer adds paper grain and a vignette. Do not draw those yourself.

---

## Staging: keep the props out of the furniture

The most common way a shot goes wrong is not bad animation — it is a prop landing
on top of something else. Two things to know before you place anybody:

**1. A held prop sits at the end of a straight arm.** A figure's arm is about 2u
long, so a hand holding something out to the side reaches ~2u from the body
centre. At `u = 98` that is ~196 px. If a character stands beside a prop that is
250 px wide, their hand *will* end up inside it. Plan the set around the arms, not
the other way round.

**2. If two things collide, restage. Do not decorate.** Moving a character 40 px
or cutting an object from the shot is almost always better than adding a shadow,
a highlight, or a small nudge. Every fix that adds detail also adds something the
audience has to read.

A worked example, from shot B of `ep001`:

```js
// WRONG — Nani stands behind the pot, so her outstretched hand
// holds the gud cube directly above the pot. It reads as "the cube is in the pot".
const BX = 370;                       // behind the counter
E.propPot(POT.x, POT.rim, POT.s, ...);

// RIGHT — the two props ARE the shot. No counter, no pot, and the camera
// framed so the props land above the caption and the feet land below it.
const BX = 420;
// no counter, no pot
E.camBegin(600, 1091, 1.50, 0);
```

Two more staging rules that follow from the same idea:

- **Never let two limbs line up.** Both arms at `a: 80` form one horizontal bar
  through the torso. Give them different angles, or different heights, or both.
- **Leave the caption a clean strip.** Work out where the feet land on screen
  (`(GROUND - camY) * zoom + 960`) and keep them above ~y 1450, so the caption at
  y 1520 sits on the floor rather than across a shin.

---

## Timing is "reads", not seconds

This is the single biggest difference between amateur and professional-looking
work, and the hardest to teach.

A **read** is one thing the audience must notice. Finding it takes time.
Understanding it takes time. Letting it land takes time. Budget roughly:

| Beat | Cost |
|---|---|
| A new object appearing in frame | 0.3–0.5 s to be *found* |
| A facial expression changing | 0.4 s to be *understood* |
| A movement completing | 0.25–0.4 s of travel |
| The pause after a punchline | 0.4–0.8 s — never skip it |

**One read at a time.** If a character walks in *and* a prop falls *and* a caption
changes in the same half-second, the audience reads none of them.

Practically: write the shot as a list of beats with times, in a comment at the top
of the function. Then animate to that list. If a beat has no time in the list, it
does not happen.

```
// 0.0–0.8   Param runs in from the right
// 0.8–1.6   he stops, looks at the pot
// 1.6–2.6   he points at it
// 2.6–3.0   the cube falls
// 3.0–3.6   splash, he reacts
// 3.6–5.2   hold on the reaction + caption
```

---

## Transitions

**Hard cuts, no curtain.** Every seam is a clean cut between shots. The renderer
used to sweep a paper-coloured band down over the frame at each `t0`; that wipe was
removed because a white frame dropping on every scene change read as a mistake.
Do not reintroduce a full-frame wipe.

Never cut on a still frame. Never cut mid-gesture. Cut on the **arrival** of a
movement, when the eye is already moving, and change the camera framing at the same
time so the cut has a reason.

If you add a shot, add it to `E.scene.shots` with contiguous `t0`/`t1`. Do not leave
gaps or overlaps — `pickShot` will pick the last shot for any uncovered time.

---

## Cooking shots

A recipe clip is not a skit with a pan in it. It is a different grammar, and it is
judged by different rules. `engine/scenes/cook001.js` is the model.

- **Square, top-down, hands only.** 1080 × 1080, camera straight down, wrists
  entering from the frame edge. No bodies, no faces, no captions. The step strip
  along the bottom holds the words.
- **Steps are fixed beats.** `cook001` runs five 2.8 s steps then a 4 s serve. Each
  step is one action: pour, temper, add, fold, finish. Do not put two actions in
  one step.
- **Build the pan, do not redraw it.** `built(j, cur, d)` returns 1 for every step
  already done, 0 for steps not yet started, and an eased 0→1 for the current
  step. Every layer of food is drawn from that, so the pan accumulates and never
  flickers between frames.
- **Every layer has a shadow.** Food sits in a pan, not on top of a photo of a pan.
  `E.softShadow` under a heap, a tighter offset shadow under a slice, a rim
  highlight along the lit edge. A layer with no shadow reads as a sticker.
- **The hand is a contact shadow too.** It hovers above the pan, so its shadow is
  larger and softer than the hand. `E.handTop` draws it first.
- **Counts, not scatter.** See the food-count note under `kitchen.js`. A heap has a
  silhouette; if you can see the pan through it, add flakes.
- **Silent.** No voiceover, no word captions, no music baked into the render. Add
  sound at publish time if the platform wants it.

### The serve beat

The last beat is the payoff, and it is allowed to be a photograph. `cook001`:

1. The pan slides off left in 0.6 s.
2. The plate slides in from the right, timed so it only reaches frame as the pan
   clears it.
3. The real dish pops into the plate's well with `E.backOut`, and a radial vignette
   darkens its rim so it seats into the porcelain.
4. One light sweep crosses the dish, then a slow 3.5% push-in holds to the end.
5. Two drawn lemon wedges land on the porcelain, so the garnish the step strip
   promises is actually on the plate.

Two rules. **The pan must be gone before the plate arrives** — overlapping them
reads as a collision. And **the photograph must be clipped to the vessel**, with a
shadow and a rim, or it looks like a sticker dropped on the plate.

A scene must still draw something presentable when `E.IMG.<key>` is missing: the
studio preview and a fresh checkout may not have the bitmap. `cook001` falls back
to a drawn heap.

---

## Animation principles, applied

- **Anticipation.** Before a character reaches for something, they dip the
  opposite way for 2–3 frames. `E.seg` on a small negative offset does it.
- **Follow-through.** When a movement stops, something keeps going: the head
  overshoots and settles, a prop swings. Overshoot with `E.backOut` and settle
  with a damped sine.
- **Squash.** `E.figure` takes `sq`: positive stretches tall and thin, negative
  squashes wide. Use it on impacts and landings only. If everything squashes,
  nothing does.
- **Avoid twinning.** Never move both arms in perfect mirror. Offset one by a few
  degrees or a few frames.
- **Arc, don't line.** Hands travel on curves. Two-segment limbs already do this —
  don't defeat it by animating both angles identically.
- **Holds are not dead.** During a hold, keep the body breathing:
  `y + Math.sin(t * 2.3) * 2.5`. Two and a half pixels is enough.

---

## The review loop

This is the workflow. Do not skip step 3 — it is the whole reason the pipeline is
code.

1. **Write** the shot. Get it roughly right.
2. **Render a contact sheet** at 12 times across the episode:
   ```
   node render.mjs --sheet=0.9,2.6,3.5,4.9,6.0,7.5,9.7,10.2,11.0,12.0,13.6,14.6 --cols=4
   ```
3. **Look at it.** Ask, in this order:
   - Can I tell what is happening in each cell, from 3 feet away?
   - Is anybody's head the wrong shape?
   - Is any limb detached from the body?
   - Is any prop floating instead of held?
   - Is there a cell where nothing happens?
   - Is a caption covering the thing it is describing?
4. **Fix the worst thing.** One thing at a time. Re-render.
5. **Render a still at full resolution** for anything involving a face:
   ```
   node render.mjs --still=6.3 --out=out/check.png
   ```
   Faces and hands are the only things that need pixel inspection.
6. **Render the clip** when the sheet is clean:
   ```
   node render.mjs --clip
   ```

The contact sheet is 12 frames for 15 seconds. That is roughly one frame per
story beat. If you cannot evaluate the episode from 12 stills, the episode has too
much going on.

---

## The engine, reference

### core.js

| Call | Does |
|---|---|
| `E.PAL` | The brand palette. Never hardcode a hex that is already in here. |
| `E.GROUND` | 1400. The floor line. |
| `E.seg(t, a, b)` | Normalised 0→1 progress, clamped. Your main timing tool. |
| `E.ease / easeIn / easeOut / backOut / elasticOut` | Shaping functions. |
| `E.poly(pts, o)` | Filled and/or inked closed shape with hand-drawn wobble. |
| `E.stroke(pts, o)` | Open line. Limbs, laces, steam trails. |
| `E.circle(x, y, r, o)` | Ellipse with optional `ry`, ink, wobble. |
| `E.rr(x, y, w, h, r, o)` | Rounded rectangle. |
| `E.camBegin(cx, cy, zoom, rot)` | Puts `(cx, cy)` at frame centre. Always pair with `camEnd()`. |
| `E.caption(lines, o)` | Screen-space headline. Max two lines. |
| `E.kicker(text, o)` | Small letterspaced label. End cards only. |
| `E.steam(x, y, u, t, o)` | Deterministic rising puffs. |
| `E.jit(seed, i)` | The hand-drawn wobble. Seeded. Safe. |

### cast.js

| Call | Does |
|---|---|
| `E.figure(x, y, u, o)` | The whole cast. `o.head` is `'triangle'` or `'round'`. |
| `E.POSE.*` | Limb presets. |
| `E.blend(a, b, k)` | Interpolate two full poses. |
| `E.handAt(...)` | World position of a hand. |
| `E.headAt(x, y, u)` | World position of the head centre. |
| `E.shadow(x, y, u, w)` | Ground contact shadow. |

Figure options worth knowing: `eyes` (`open`, `happy`, `sad`, `closed`, `wide`,
`narrow`, `x`, `star`), `mouth` (`smile`, `frown`, `flat`, `grin`, `open`, `o`,
`smirk`, `wail`), `brow` (0–1, anger), `look` (-1 to 1), `tilt`, `blush`,
`sweat`, `sq`, `flip`, `faceExtra(u)`.

Outfit options: `shirt` (bool), `shirtCol`, `collar`, `collarCol`, `sash`,
`sashCol`, `badge`, `badgeCol`. Headwear goes in `hat(u)`. Accessories that live
inside the head transform are `E.bindi` (a bindi) and `E.scarf` (a dupatta);
`E.flatCap` is a flat cap.

### props.js

`brandMark`, `propTable`, `propPot`, `propCube`, `propJar`, `propPouch`,
`propSugar`, `backdrop('kitchen' | 'field' | 'stage' | 'plain')`.

`E.wipe` still exists as a utility but is **not called** — see Transitions.

Add a new prop by writing a function that takes `(x, y, size, opts)` and draws with
`E.poly` / `E.stroke` only. Give it a fixed `seed` so the boil is stable.

### kitchen.js — the top-down cooking kit

Loaded after `props.js`. A separate visual grammar: camera straight down, a wooden
table filling the frame, light from the upper left, hands entering from an edge.
Nothing else uses it and nothing in it is reused by the skits.

| Group | Calls |
|---|---|
| Surfaces | `E.woodTop({})` (fills the frame, with a light gradient and vignette), `E.hobTop(x, y, w, h)` |
| Vessels | `E.kadhai(x, y, r)` (a pan; `o.surface`, `o.handle`), `E.tawa`, `E.saucepan`, `E.bowlTop`, `E.plateTop`, `E.lidTop`, `E.boardTop`, `E.sieveTop` |
| Contents | `E.panFill(x, y, r, { fill, level })` (a liquid pool with a meniscus and gloss), `E.grains`, `E.chunks`, `E.flakes`, `E.flecks`, `E.curryLeaves`, `E.powder`, `E.lemonWedge`, `E.bubbles` |
| One ingredient | `E.ingredient(kind, x, y, s)` — `mustard`, `leaf`, `onion`, `poha`, `turmeric`, `lemon`, `coriander`, `cashew`, `peanut`, `urad`, `ginger`, `garlic`, `tomato`, `chilli`, `salt`, `sugar`, `ghee`, `water` |
| Tools | `E.spoonTop`, `E.spatulaTop`, `E.ladleTop`, `E.kettleTop` — all `(x, y, ang, len, s)` |
| Hands | `E.handTop(x, y, s, { rot, flip, skin })`, `E.handSpoon(x, y, ang, s, { reach })`, `E.handBowl(x, y, ang, s, { contents })`, `E.handPinch(...)`, `E.handLemon(...)` |
| Motion | `E.pourStream(x0, y0, x1, y1, k)`, `E.steamTop`, `E.splutter`, `E.sheen` |
| Strip | `E.stepBar({ label, amount, n, total, y })`, `E.timerCard(k)` |

Hand rule: `ang` points **from the wrist toward the target**, and `reach` is in
multiples of `s` — so a tool tip lands as `x + cos(ang) · reach · s`. Push it into
the pan with `reach`, not by moving the wrist.

Tonal kit, shared by every piece of food:

| Call | Does |
|---|---|
| `E.tint(hex, k)` | Lightens toward white (`k > 0`) or darkens toward black (`k < 0`). |
| `E.rgba(hex, a)` | The same colour at an alpha. |
| `E.softShadow(x, y, rx, ry, a)` | A radial-falloff ellipse: contact shadow, not a drop shadow. |
| `E.sphere3d(x, y, r, o)` | A round body with a lit gradient, a specular dot and an optional shadow. |

Light is fixed at `LX = -0.52, LY = -0.78`, upper left, in every cooking shot.
Keep it there: a second light direction makes the food look pasted on.

Food counts are per-heap, and the count matters. Below ~150 flakes a pan of poha
reads as scattered crumbs; above ~300 it becomes a solid disc. `cook001` builds
the pan to 760 flakes (each flattened and matte), 220 grains, 46 onion slices and a
turmeric powder layer. Fat is a puddle, not a pan fill: 2 tbsp is `level: 0.44`.

---

## Things that will break the video

| Mistake | Symptom |
|---|---|
| `Math.random()` anywhere | Frames flicker differently every render. |
| Forgetting `E.camEnd()` | Every later frame is drawn through a stale camera. |
| Caption inside the camera block | Text scales and drifts when the camera moves. |
| A round head on Param | The brand disappears. |
| Blending a partial pose | Legs snap straight mid-shot. |
| Two reads in one beat | The audience reads neither. |
| Character not on `E.GROUND` | They float, and the shadow gives it away. |
| Text below y ≈ 1700 | Instagram's UI eats it. |
| A hold with no breathing | The frame looks frozen, not still. |

---

## Before you ship a shot

- [ ] Param is the only triangle head, and it is the **inverted** rounded wedge.
- [ ] Every character's feet touch `E.GROUND` (or the surface they stand on).
- [ ] Every held prop uses `E.handAt`.
- [ ] Something moves in every 0.5 s window.
- [ ] The caption is readable at 300 px wide.
- [ ] Nothing important is below y = 1700.
- [ ] The contact sheet has no cell where you cannot tell what is happening.
- [ ] The clip plays at 30 fps without a duplicated or dropped beat.
