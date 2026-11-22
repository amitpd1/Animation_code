# Production practices adopted from Stickman Video Director

Source: [kaomei/stickman-video-director](https://github.com/kaomei/stickman-video-director) (MIT, © 2026 contributors).

That project generates stickman videos through AI video models and TTS, driven by
prompts and a Node autopilot. We draw in code instead, so its *tooling* does not
transfer. Its *direction and QA rules* do, and they are listed here. Where a rule
is generic, the mapping to this engine is given in brackets.

---

## 1. Narrative: five stages in every episode

1. **Golden hook.** A counter-intuitive question or visual paradox in the first
   2–5 seconds. Never a greeting, never a logo.
   [ep001: "Why did grandma always add jaggery?" at 0.3 s.]
2. **Disrupt the assumption.** State what the viewer believes, then break it in
   one sentence. [ep001: "Sugar = sweet. That's it."]
3. **Reveal the mechanism.** Pull back the curtain on the hidden reason.
   [ep001: "Jaggery = sweet + flavour."]
4. **Deliver the truth with payoff.** [ep001: "Less sweet. More swaad."]
5. **Punchline and a reason to respond.** A memorable line, and ideally a
   question that invites comments. [ep001 ends on the handle; a comment prompt is
   still missing. Add one when the VO is recorded.]

## 2. Shot planning

- Every shot divides into **three timed beats**: setup, escalation, payoff. Write
  them as a comment above `shotX(t)` before coding them.
- **A visual change every 2–3 seconds.** A held frame is not a shot.
- **Never leave a character idle for long.** Under this engine's rule: no
  principal figure may sit still for more than about 2.5 s. Breathing is not
  motion; a gesture, a glance or a prop is.
- **Avoid abstract morphing.** Drive motion with concrete actions: picking up,
  pouring, pointing, weighing, dropping.
- **Vary the viewpoint.** Do not reuse one framing for every line. Change the
  camera scale or the subject when the meaning changes.
- **Cut on the action.** Match each shot's last movement to the next shot's first.

## 3. Character consistency

- **Freeze the character anchor.** One definition, reused verbatim. In code that
  is `E.figure` plus the `E.PAL` colours. No per-shot head tweaks.
- **Same drawing grammar, different acting.** Expressions and poses change; head
  shape, line weight and proportions do not.
- **Expressions must be exaggerated enough to read at thumbnail size.** Combine the
  eyes, brow and mouth. A worried face for the whole episode is a failure.
- **Act with the whole body.** Head tilt, lean, arm height and weight shift
  together. Two arms at the same angle form one bar and read as a single limb.
  (Applied in ep001 shot B.)

## 4. Props and contact

- **Every held prop has visible contact.** Use `E.handAt()`. A prop that floats
  beside a hand is the most common reason a shot looks wrong.
- **Stage the props so they do not collide.** A prop must not land on another
  object by accident. (Applied in ep001 shot B: the counter and pot were removed
  from the close two-shot.)

## 5. Captions and text

- **Captions read as phrases, not as word counts.** Split at natural boundaries:
  "Gud = sweet / + flavour." Never strand a preposition at a line end.
- **Keep the caption band clear of faces and feet.** Captions sit at y ≈ 1520, below
  the floor line.
- **Large, short, one emphasis.** Max two lines, one focal word where it helps.
- **No on-screen text in the generated art beyond the brand and captions.** The
  handle and brand lockup are the only other text.

## 6. Sound (when the VO and SFX are added)

- **Voice first.** The VO is recorded before animation timing is finalised, then
  the beats are nudged to land on the words.
- **Action SFX only.** A sound on each important action (pour, drop, splash, pop),
  not on every word.
- **Keep one narrator and one voice for the whole episode.**
- **SFX sits below the intelligible voice.**

## 7. Whole-episode QA gate

Run this before publishing. Each item is checked on the contact sheet or the
encoded clip, not assumed.

- [ ] The first 2 seconds contain a question or a visual paradox.
- [ ] Every shot has three beats, and a visual change at least every 3 seconds.
- [ ] No principal figure is still for more than 2.5 seconds.
- [ ] Param is the only wedge head (inverted rounded triangle); every other character is round.
- [ ] Every held prop uses `E.handAt()` and touches the hand.
- [ ] No two props or limbs overlap by accident.
- [ ] Captions are phrase-grouped, sit above the feet, and do not cover a face.
- [ ] The episode ends with a payoff and a reason to respond.
- [ ] Health and cure claims are absent (FSS Advertising and Claims, 2018).

## 8. Cooking clips: a separate grammar

The top-down recipe is not a skit. Keep the two formats from borrowing each
other's rules.

- **The reference grammar, kept:** square frame, camera straight down, a pan on
  wood, hands entering from the frame edge, a step strip along the bottom. Those
  four things are the format. Do not copy another channel's branding, handle or
  watermark.
- **One action per step.** Pour, temper, add, fold, finish. A step that does two
  things is two steps.
- **Every step must change the pan.** If step 4 looks like step 3, the viewer has
  no reason to keep watching.
- **The food accumulates.** Draw earlier layers at full strength and ease in the
  current one; never redraw the pan from scratch each frame.
- **Depth is shadows, not outlines.** Food needs a contact shadow and a lit edge.
  Ingredient shapes must survive a full-resolution still: a poha flake should read
  as flattened rice, not as a petal.
- **Silent by default.** No voice, no captions. If sound is added at publish time,
  put an SFX on each action only.
- **The serve is the payoff.** Clear the pan, bring the plate, seat the dish, hold
  it long enough to read. If a photograph is used, clip it to the plate and
  darken its rim so it sits in the vessel rather than on top of it.
- **Record the licence.** A photographed dish carries an attribution; the asset
  and the video both need it.

### Cooking QA gate

- [ ] The clip is square and the step strip is legible at 300 px wide.
- [ ] No hand, tool or prop floats; every tool tip touches the food or the pan.
- [ ] No step is a repeat of the previous frame.
- [ ] Every ingredient is recognisable at full resolution.
- [ ] The pan is clear of frame before the plate arrives.
- [ ] The served dish is held for at least 3 seconds.
- [ ] No voiceover and no word captions.
- [ ] Every bitmap has a recorded licence and attribution.

---

## What we did not take

- The prompt contracts, voice-lock text and generated-clip anchors: they target
  video generators, not code.
- The autopilot, TTS, Gemini and A6 pipelines: different tools, not needed here.
- Its style catalogue: our look is the Param Kisan brand, not their Styles 1–6.
