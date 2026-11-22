# Param Kisan — Animation Studio: Master Plan

*Jaggery, Byadagi chilli, turmeric. Vertical video for Instagram Reels and YouTube Shorts.*
*Version 2.0 · November 2026 · Everything here is free and open source.*

---

## 0. The decision in one page

**What this is:** a repeatable animation factory that produces 3–4 vertical videos
(15–45 s) per week, at zero software cost, starring a triangle-headed stickman
named **Param**.

**The important change since v1:** animation is **written as code**, not drawn in
Blender. There is no rig to click, no timeline to scrub, no `.blend` file. A shot
is a JavaScript function of time. You edit numbers, run one command, and get a
video. That is the whole studio.

**Why:** three reasons, in order of importance.

1. **A coding agent can do it.** The person making these videos is not a 2D
   animator. A text-based animation format is one an AI can write, review and
   revise. Blender files are not.
2. **It is deterministic.** The same code always produces the same frames, on any
   machine, forever. A Blender scene drifts with versions, driver settings and
   hardware.
3. **It iterates in seconds.** Change a pose, re-render a contact sheet of 12
   frames in ~4 seconds, look at it, change it again. That loop is the actual
   skill. Everything else is ceremony.

**The stack, decided:**

| Layer | Tool | Licence | Cost |
|---|---|---|---|
| Animation engine | **Custom Canvas 2D** (`engine/`) | MIT | ₹0 |
| Renderer | **puppeteer-core** + installed Chrome | Apache-2.0 | ₹0 |
| Encode | **ffmpeg-static** (bundled FFmpeg) | LGPL-2.1+ | ₹0 |
| Runtime | **Node.js 22** | MIT | ₹0 |
| Voice | Your own mic, or IndicF5 / Kokoro | MIT / Apache-2.0 | ₹0 |
| Captions | faster-whisper (optional) | MIT | ₹0 |
| Music / SFX | Pixabay, Freesound (CC0), Kenney | CC0 | ₹0 |
| Fonts | Manrope + Cormorant Garamond | SIL OFL | ₹0 |

**Total: ₹0.** Optional spend: a ₹1,200 lavalier mic.

**Time to a published video:** an afternoon.
**Time per episode once familiar:** 1–2 hours.
**Realistic output:** 3 Reels + 2 Shorts per week.

---

## 1. The reference: how Claude does animation

The prompt was "check how Claude does animation." There is a real, working answer,
and it is not what most people assume.

**[ClaudeAnimationBase](https://github.com/JohnHeibel/ClaudeAnimationBase)** (MIT)
is a starter kit built *from* a music video that was animated entirely by a coding
agent. Its structure is the insight:

```
ANIMATION_GUIDE.md   ← a rulebook written FOR the model
src/                 ← the scene code
render.mjs           ← headless Chrome → FFmpeg
docs/emotions.jpg    ← model sheets to look at
```

Three things make it work, and this repo copies all three:

1. **A written rulebook, not a tutorial.** The guide states what "good" means
   (handmade / alive), what the timing unit is ("a read"), and what is forbidden.
   A model with a rulebook produces far better work than a model with a blank file.
2. **Frames are pure functions of time.** `draw(t)` renders the whole frame from
   nothing. No state, no randomness. This is what allows the renderer to run
   frames in any order, in parallel, and to jump straight to frame 214 for a check.
3. **The contact sheet review loop.** Render 12 stills, look at them, fix the worst
   thing, repeat. Not "render the video and hope." Twelve stills cost four seconds;
   a bad video costs a week.

The engine here is a **self-contained Canvas 2D** implementation rather than
p5.js + p5.brush, because the brand look is flat vector — canvas paths with an ink
outline and a 12 fps line boil give the same result with zero dependency risk and
about 8× faster rendering.

**Licence note on the wider ecosystem:** Motion Canvas and Revideo are MIT and
would work. **Remotion is source-available, not OSI open source** — its core
carries a custom commercial licence. If open source matters to you (it was in the
original brief), Remotion is out.

---

## 2. What I found (brand audit)

From paramkisan.in and Instagram:

| Signal | What it means for video |
|---|---|
| Tagline: *"Farmers trust, family first"* | Warmth, not luxury. Param should feel like a neighbour. |
| USP: **no added colour, no fillers, no preservatives** | The best content engine you have. "Real vs fake" is visual. |
| Byadagi chilli is **GI-tagged** | A credibility detail worth a recurring flex. |
| Sold only via **Amazon.in** | No direct checkout. Every CTA is "link in bio → Amazon". |
| Products: jaggery 490g, turmeric 100g, chilli 100g, combos | Small catalogue = a reusable cast of three. |
| Fonts: **Manrope** + **Cormorant Garamond** | Free OFL. Use them so brand and video match. |
| Palette: forest `#2F5D46`, gold `#C9A24A`, cream `#F1ECE2`, ink `#1B1915` | Already a perfect animation palette. No redesign needed. |

**Two things to fix before publishing anything:**

1. **Handle mismatch.** The site footer links to **`@param.kisan`**, but
   `@paramkisan` is an unrelated personal account. Every video ends on a handle; if
   it is wrong, every view leaks. It is a single constant in
   `engine/scenes/ep001.js` — fix it in one place.
2. **On-screen claims.** You are advertising food, so claims are regulated (§7).
   "No added colour" is safe and true. "Boosts immunity" is not.

---

## 3. The character system

### Param

The brand logo for a head: an inverted, rounded triangle. Forest-green shirt.
Gold face. That is the whole design, and the wedge is the point — it is the one
shape that survives being 90 pixels tall in a feed. A circle head is invisible; a
wedge is a silhouette.

The triangle is also generative. It can *become*:

| Triangle becomes… | For |
|---|---|
| A rooftop | Farm-to-home origin stories |
| A mountain | Sourcing / Byadagi region |
| A samosa | Festival food |
| A warning sign | "Added colour" reveals |
| A funnel | Filtering / "no fillers" |
| A chilli tip | Chilli episodes |
| An arrow | Pointing at ingredients |

Nine recurring gags from one shape. A circle cannot do this.

### The cast rule

**Param is the only triangle.** Every other character is round. This is not a
style preference — it is how the audience knows who the hero is in a 0.2-second
glance. It is enforced by one line in `engine/cast.js`.

| Who | Head | Role |
|---|---|---|
| **Param** | inverted rounded wedge, gold | Hero, farmer, the brand |
| **Nani** | round, cream | Recipe authority; "family first" |
| **Guddu** | a jaggery cube with a face | Comic relief, never speaks |
| Anyone else | round | Whatever the episode needs |

### Visual rules

- Cream paper background, ink outlines, one gold accent per frame.
- Thick rounded strokes. Never a hairline.
- 12 fps line boil on everything — that is the "hand-drawn" tell.
- Flat colour only. No gradients, no drop shadows, no 3D, no lens flares.
- The camera moves for two reasons only: a push-in to raise tension, a reframe to
  change subject. Never for decoration.

Full rules: `docs/BRAND_BIBLE.md`. **How to actually write a shot:**
`docs/ANIMATION_GUIDE.md` — read that one first if you are about to make something.

---

## 4. The repo

```
stickman_animation/
├─ engine/
│  ├─ core.js              canvas primitives, palette, easing, camera, paper
│  ├─ cast.js              E.figure — the whole cast, expressions, poses
│  ├─ props.js             pot, jar, cube, pouch, backdrops, brand mark
│  ├─ scenes/ep001.js      THE EPISODE — edit this to change the video
│  └─ main.js              frame API: __renderFrame / __still / __contactSheet / __castSheet
├─ render.mjs              headless Chrome → PNGs → FFmpeg
├─ studio.html             live scrub preview in a browser
├─ serve.mjs               tiny static server for the studio
├─ out/                    stills, contact sheets, mp4
├─ assets/
│  └─ param_character_sheet.png   cast sheet + palette, drawn by the engine
└─ docs/
   ├─ ANIMATION_GUIDE.md   the rulebook
   ├─ BRAND_BIBLE.md       character + palette rules
   └─ CONTENT_ENGINE.md    formats, hooks, calendar
```

**The one-file rule:** to make a new episode, copy `engine/scenes/ep001.js`, point
`render.mjs` at it, and write new shots. The engine does not change between
episodes. That is what makes episode 20 as fast as episode 2.

---

## 5. The production loop

Each step lists what you do and what comes out.

### Step 1 — Idea (batch, 45 min/week)

Keep 20 ideas in a sheet at all times. Never sit down to "think of an idea" on
production day. Columns: `ID | Hook | Product | Format | Status`.

### Step 2 — Script, as beats (15 min)

Not prose. A list of beats with times, because time is the unit you animate in.

```
0.0–2.0   HOOK      Grandma drops a lump of jaggery into the pot. Caption: "Why?"
2.0–5.0   SETUP     Nani keeps stirring, unbothered.
5.0–9.0   TURN      She weighs sugar vs jaggery. Drops the sugar.
9.0–13.0  PAYOFF    The jaggery. "Less sweet. More swaad."
13.0–15.0  CTA      Product + handle.
```

Rule: **one read at a time.** If two things happen in the same half-second, the
audience reads neither. See `ANIMATION_GUIDE.md` for how long a read costs.

### Step 3 — Write the shot (30–60 min)

Edit the scene file. Write the beats as a comment above each `draw(t)`, then
implement them. Use `E.seg(t, a, b)` for every transition — the times in your
comment become the arguments.

### Step 4 — Review (repeat 3–5×, 5 min each)

```
node render.mjs --sheet=0.9,2.6,3.5,4.9,6.0,7.5,9.7,10.2,11.0,12.0,13.6,14.6 --cols=4
```

Look at `out/sheet.png`. Ask, in order: can I tell what is happening? Is anybody's
head the wrong shape? Is a limb detached? Is a prop floating? Is a cell dead?

Fix the worst thing. Repeat. This is the job.

### Step 5 — Clip (2–5 min)

```
node render.mjs --clip
```

450 frames at 1080×1920. Encodes to `out/ep001.mp4`, H.264, yuv420p, faststart.

### Step 6 — Sound (30 min)

Voice first, always. Record the VO, cut it to the beats, then nudge the animation
to land on the words — not the other way round. Add music at −18 to −22 dB under
the voice, SFX at −8 to −12 dB. Minimum kit: pop, whoosh, boing, ding,
record-scratch.

Mux it in one command:

```
ffmpeg -i out/ep001.mp4 -i voice.wav -c:v copy -c:a aac -b:a 192k \
  -af loudnorm=I=-14:TP=-1.5 -shortest out/ep001_vo.mp4
```

### Step 7 — Publish (15 min)

Native upload to Reels **and** Shorts, separately, with different titles and
covers. Never post a watermarked file.

---

## 6. Content engine

The reference channel for tone is **[@RicksClips3000](https://www.youtube.com/@RicksClips3000/shorts)** —
125K subscribers, 146 videos, top videos at 5M–30M views. Look at what actually
performs there:

> *Why Sailors Carried Storm Oil · The Ancient Jar That Warned an Empire ·
> Why the Second Draw Always Wins · How a Mirror Rigged a Horse Race ·
> Why Cashiers Keep Winning The Lottery*

Not one of them is a product video. Every one is a **curiosity gap**: a question
the viewer did not know they wanted answered, resolved in under 40 seconds, with a
turn at the end.

That is the format to steal — not the art style, the *structure*.

### The format

```
0–2s    a question that sounds slightly wrong
2–8s    the setup everyone thinks they know
8–30s   the turn: the reason is not what you assumed
30–40s  the payoff, then the product as proof
```

The product is never the subject. It is the **evidence**. "Why did our
grandmothers always add jaggery?" is a video. "Buy our jaggery" is not.

### Formats that fit this brand

1. **Why did Grandma…?** — lost food wisdom. *Why jaggery, not sugar. Why temper
   spices. Why soak. Why stone-grind.*
2. **The Test** — one visual test the viewer can repeat in their own kitchen.
3. **Real vs Fake** — split screen, no dialogue needed. Your USP, dramatised.
4. **Two Prices** — ₹90 jaggery vs ₹300 jaggery, and what the difference actually is.
5. **The Label** — what "no added colour" legally means and what it hides.
6. **Byadagi** — the GI tag, the region, why the colour is different.
7. **Kitchen Fail** — relatable disaster. Turmeric stain. Chilli in the eye.
8. **Nani's Rule** — one 30-second rule for better cooking.

### Cadence and kill rule

| Weeks | Reels | Shorts |
|---|---|---|
| 1–2 | 2 (test formats 1, 3) | mirror both |
| 3–4 | 3 (add 4, 5) | 3 |
| 5–8 | 3 + 1 carousel | 3 + 1 compilation |
| 9–12 | 4, doubling down on the top 2 | Shorts + compilations |

**Kill rule:** if a format's 3-second hold rate is under ~55% after 3 attempts,
retire it. Optimise formats, not individual videos.

Full hook list and script templates in `docs/CONTENT_ENGINE.md`.

---

## 7. Compliance (India) — read before episode 1

You are advertising food. This is regulated.

1. **FSS (Advertising and Claims) Regulations, 2018.** No disease prevention or
   cure claims. No "boosts immunity", "detox", "anti-cancer". Safe and true:
   *no added colour, no preservatives, stone-ground, farm-direct, GI-tagged region.*
   Keep supplier records and lab reports for every claim you make.
2. **No health implication by image either.** A character glowing after eating
   turmeric is a health claim. A character enjoying the taste is not.
3. **Music licensing.** Instagram's commercial music library is restricted for
   business accounts. Use CC0 / Pixabay / commissioned audio, or original sound.
4. **AI voice.** Clone your own voice only, and keep the consent on record.
5. **No fake testimonials, no before/after body imagery, no fake urgency.**
6. **Amazon.** "Available on Amazon" is fine. Never imply Amazon endorses or
   manufactures the product.
7. **ASCI code** applies to any paid creator collaboration — disclose it.

---

## 8. Publishing

| Lever | What to do |
|---|---|
| **First frame** | Readable at thumbnail size. Big shape, high contrast, no logo. |
| **First 3 s** | Hook in audio *and* on screen. Assume sound off. |
| **Loop** | Last frame should flow into the first. |
| **Length** | 15–30 s for reach, 30–60 s for saves. Test both. |
| **Captions** | Always burned in. 80%+ of feed viewing is muted. |
| **Safe areas** | Text inside the middle 70%. Instagram UI eats the bottom ~15%. |
| **Language** | Hinglish is an advantage in Indian food; keep one English line for reach. |

**The link problem:** you sell only on Amazon, and Instagram won't deep-link a
product in a Reel. So: bio link → `paramkisan.in` → Amazon buttons. Spoken CTA
every episode. Brand name on the end card. Amazon store URL in the YouTube
description, where links work.

**Measure four things only:**

| Metric | Healthy | Tells you |
|---|---|---|
| 3-second hold rate | > 60% | Hook works |
| Average watch % | > 45% | Pacing works |
| Saves + shares | > 2% of views | Idea works |
| Profile visits → clicks | > 1.5% | CTA works |

---

## 9. 30-day roadmap

### Days 1–5 — Ship something ugly

| Day | Task |
|---|---|
| 1 | `npm install`, `node render.mjs --sheet=...`, look at `out/sheet.png`. |
| 2 | Change one thing in `engine/scenes/ep001.js`. Re-render. Feel the loop speed. |
| 3 | Read `docs/ANIMATION_GUIDE.md` properly. Rewrite shot A from scratch. |
| 4 | Record the voice-over for ep001. Mux it in. |
| 5 | **Publish ep001.** Ugly is fine. Published is better. |

### Days 6–15 — Find the format

- Publish 3 videos/week, same time, same look.
- Make formats 1, 3 and 5 at least twice each.
- After 9 videos, rank by 3-second hold rate. Keep the top two.

### Days 16–30 — Compound

- 4 videos/week, 80% in the two winning formats.
- Cut one 3-minute compilation for YouTube.
- Add one "duet bait" post per week ("show me your nani's trick").
- Review by **profile visits**, not views. That is the video to make again.

---

## 10. Costs and effort

| Item | Cost |
|---|---|
| All software | **₹0** |
| Lavalier mic (best ROI purchase) | ₹800–1,500 one-time |
| Optional stock music | ₹0–2,000/month |
| **Total to start** | **₹0–1,500** |

Any laptop from the last five years. Rendering is CPU-bound canvas work plus
H.264 encoding; a 15-second episode takes 2–5 minutes.

| Phase | Per episode |
|---|---|
| Episode 1 (learning the engine) | 4–6 hours |
| Episodes 2–5 | 2–3 hours |
| Episodes 6+ (templates working) | 1–2 hours |

The cost curve is the point. In Blender, a new episode means re-posing a rig for
every shot. Here, a new episode means writing new beat lists against an unchanged
engine, and every prop you ever built is already there.

---

## 11. Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Animation looks "cheap" | Medium | Line boil, sound design and hold discipline do 70% of the work. Not detail. |
| Everything looks the same after 20 episodes | **High** | New props and backdrops, not new characters. Rotate the nine triangle gags. |
| Writing beats is slow at first | High | Copy shot C — an end card is 20 lines and can be reused verbatim. |
| Over-animating one shot | Medium | The contact sheet exposes it. If one cell took 40 lines, cut it. |
| Virality doesn't come | **Likely at first** | It is a lottery with loaded dice. Optimise the dice (hooks, loops, formats), judge over 12 videos. |
| Legal claim problem | Low but severe | §7. Only claim what you can prove. |
| Handle stays wrong | Medium | One constant. Fix it before ep001 ships. |

---

## Appendix — the commands

```bash
npm install                              # once

node render.mjs --still=6.3              # one full-res frame  → out/still.png
node render.mjs --sheet=0,3,6,9,12 --cols=3
node render.mjs --clip                   # full episode        → out/ep001.mp4
node render.mjs --clip --from=0 --to=5.2 --out=out/shotA.mp4
node render.mjs --frames --keep-frames   # PNGs only, for debugging

npm run studio                           # http://localhost:4173/studio.html
```

`render.mjs` finds Chrome automatically. Override with `--chrome=...` or the
`CHROME_PATH` environment variable. FFmpeg is bundled — no system install.
