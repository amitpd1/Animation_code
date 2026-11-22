# Content Engine — Formats, Hooks, Scripts, Calendar

*The idea file. Open this before you open the scene file.*

---

## 1. The 4-beat structure

Every episode, no exceptions:

```
0.0–2.0 s   HOOK       absurd image + question. No logo. No "hi guys".
2.0–6.0 s   SETUP      the claim / the normal world
6.0–12 s    TURN       the reason is not what you assumed
12–15 s     PAYOFF     the product as proof + CTA
```

That is the 15-second shape the engine renders (`engine/scenes/ep001.js`). For a
30-second cut, stretch TURN to 6–25 s and PAYOFF to 25–35 s. The beat names do not
change; only the budget does.

**Word budget:** ~3 spoken words per second. A 30-second video is ~85 words, maximum.
If it doesn't fit, cut words. Do not speed up the voice.

---

## 1b. The format to steal: a curiosity gap with a turn

The reference channel is **[@RicksClips3000](https://www.youtube.com/@RicksClips3000/shorts)** —
125K subscribers, 146 videos, top videos at 5M–30M views. Their hits are:

> *Why Sailors Carried Storm Oil · The Ancient Jar That Warned an Empire ·
> Why the Second Draw Always Wins · How a Mirror Rigged a Horse Race ·
> Why Cashiers Keep Winning The Lottery*

Not one is a product video. Every one is a **question the viewer did not know they
wanted answered**, resolved in under 40 seconds, with a turn at the end.

What to copy is the *structure*, not the art style:

1. **Ask something that sounds slightly wrong.** "Why did Dadi always add gud?"
   sounds like a mistake until you hear the answer.
2. **Give the answer everyone assumes first.** "Because it's healthier." This earns
   the viewer's trust, then breaks it.
3. **Turn.** The real reason is mechanical, not moral — gud carries flavour and
   minerals that sugar has been stripped of, so a smaller amount does more work.
4. **Pay off with the product as evidence.** Never as the subject.

That is why this channel makes explainers and not ads. An ad is skipped; a question
is not.

**The product rule:** the product is the *proof*, never the *premise*. If the first
two seconds are about the pouch, it is an ad and it will be scrolled past.

---

## 2. The script template

Copy this for every episode.

```
EPISODE:        EP0XX
FORMAT:         [Kitchen Crime / Real vs Fake / Nani's 3 / Chilli Test /
                 Farm to Pack / Price Math / Kitchen Fail / Guess the Dish /
                 Milawat Man / Festival]
PRODUCT:        [Jaggery / Turmeric / Chilli / Trio]
TARGET LENGTH:  30 s
TRIANGLE GAG:   [which gag from the brand bible]

--- SCRIPT ---
HOOK (0:00-0:02)
  VO:
  ON SCREEN:
  VISUAL:

SETUP (0:02-0:06)
  VO:
  VISUAL:

TURN (0:06-0:25)
  BEAT 1 — the cheat:
  BEAT 2 — Param reacts:
  BEAT 3 — the reveal:
  VISUAL:

PAYOFF (0:25-0:35)
  VO:
  ON SCREEN:
  VISUAL:

--- PRODUCTION ---
Audio file:      audio/voice.wav        [ ]
Blockout done:                          [ ]
Polish done:                            [ ]
Captions:                               [ ]
Captioned render:                       [ ]
Published IG:                           [ ]
Published YT:                           [ ]
Metrics logged:                         [ ]
```

---

## 3. Eleven formats (each with a worked example)

### Format 1 — Kitchen Crime
*Your strongest format. It dramatises "no added colour" as a crime scene.*

**EP001 — "Haldi me colour"** (30 s)
- **Hook:** close-up of violently orange haldi powder. On screen: `YE ASLI NAHI HAI.`
  VO: *"Aapki haldi me colour hai."*
- **Setup:** Param sniffs it, recoils. Guddu sneezes a cloud of orange.
- **Turn:** Milawat Man appears with a paint bucket labelled COLOUR, pouring it in.
  Param grabs the bucket. Cut to a glass of water — real haldi sinks and stays golden;
  fake haldi turns the water bright orange and floats.
- **Payoff:** Param holds the Param Kisan pouch. "Sirf haldi. Bas." Triangle head
  flips into a warning sign with a tick. Text: `NO ADDED COLOUR`.
- **CTA:** *"Param Kisan. Amazon par."*

### Format 2 — Real vs Fake (no dialogue)
Split screen, same dish, two ingredients. Silent except music + SFX. Travels
across languages, so it reaches beyond Hindi. 15–20 s. Highest share potential.

### Format 3 — Nani's 3-Ingredient
30 s recipe using the trio. One secret step ("gud ko pehle tod lo, phir daalo").
Nani speaks, Param cooks, Guddu eats the result and faints with joy.
Best for saves — saves are the strongest signal for "useful" content.

### Format 4 — Chilli Test
Param vs Byadagi. Escalating comedy: 1/4 tsp → sweat → head turns red → head becomes
a chilli → steam → he drinks an entire pot of water. Ends on the GI-tag flex.
Best for reach — comedy travels.

### Format 5 — Farm to Pack
Satisfying process animation. Sugarcane → juice → boil → pour → cut into cubes.
Stone grinder turning. Sealing a kraft pouch. No jokes, just rhythm and sound.
Best for trust and for YouTube (higher completion on longer cuts).

### Format 6 — Price Math
Manim insert: ₹/100g comparison, "why farm-direct costs less than you think."
Param as the presenter. 20 s. Best for the "why should I pay more?" objection.

### Format 7 — Kitchen Fail
Relatable disaster: turmeric stain on a white kurta. Chilli in the eye. Guddu stuck
to a ladle. Param's deadpan reaction is the joke.
Best for shares — relatability is shareable.

### Format 8 — Guess the Dish
Silhouette of a dish made with the trio. 5-second timer. Answer in the last frame.
Deliberately obvious so people comment the answer → comment bait → reach.

### Format 9 — Milawat Man (series)
The recurring villain. Episode numbers on screen ("MILAWAT MAN — EP 04"). Each episode
he tries a new trick: chalk powder in haldi, metanil yellow, sawdust in chilli.
Param catches him every time. Builds a binge-able series — the single best way to
convert a viewer into a subscriber.

### Format 10 — Festival Special
Diwali: jaggery sweets. Pongal: jaggery. Ugadi: chilli + jaggery chutney. Plan these
3 weeks ahead — festival search volume is predictable and huge.

### Format 11 — Top-down recipe (silent, square)
The food video. 1080 × 1080, camera straight down on a wooden table, a pan in the
middle, two hands from the frame edge, a step strip along the bottom. Five steps,
one action each, then the finished dish served on a plate. No voice, no captions —
the action and the strip carry it, so it travels across languages and reads with
the sound off.

Built with `engine/kitchen.js`; `cook001` (poha) is the template. The last beat
may use a real photograph of the dish, seated in the plate. Aim for 15–20 s and
hold the finished plate for at least 3 s. Best for saves and for the recipe
library on the profile.

---

## 4. Thirty hooks

Write them short, confrontational, and specific. Rotate — never repeat within 6 weeks.

**Turmeric**
1. Aapki haldi me colour hai. Aur aapko pata bhi nahi.
2. Haldi ko paani me daalo. Agar turant orange ho — nakli hai.
3. Is haldi ki keemat ₹40 hai. Woh ₹400 me bik rahi hai.
4. Ghar ki haldi aur market ki haldi — farak dekho.
5. Haldi chamakti nahi hai. Woh bas haldi hoti hai.
6. "Natural colour" likha hai. Matlab kuch bhi nahi.

**Chilli**
7. Byadagi chilli GI-tagged hai. Aapki nahi.
8. Yeh chilli powder noodles me dal sakte ho? Nahi.
9. Laal rang zyada = mirchi zyada? Bilkul galat.
10. Ek chutki. Bas ek chutki. — Param, before disaster.
11. Mirchi ka rang aur mirchi ka taste alag cheez hai.
12. 3 second me pata karo mirchi asli hai ya rang hai.

**Jaggery**
13. ₹300 ka gud, ya ₹90 ka gud — farak kya hai?
14. Gud toot ta hai ya chapta hai? Test karo.
15. Cheeni chhodo. Gud ko try karo. — Nani
16. Gud ka rang dark kyun hota hai?
17. Ek cube. Ek chai. Poora din.
18. Jaggery me iron hota hai — par yeh dawa nahi hai. (safe claim)
19. Kachcha gud aur pakka gud — dono alag hain.
20. Gud ko fridge me kyun nahi rakhte?

**Brand / bundle**
21. Teen masale. Ek order. Poora mahina.
22. Amazon par ₹X me milta hai — par kya milega?
23. Farm se kitchen tak — beech me kaun hai?
24. Hum colour nahi dalte. Isliye haldi haldi jaisi dikhti hai.
25. Sabse chhota ingredient list. Sabse bada farak.
26. Trio pack kholte hi — dekho kya hai andar.
27. Yeh packet 100g ka hai. Toh 100g kya hai?
28. Chai banane se pehle yeh dekho.
29. Aapke nani ka haldi ka nuskha kya hai? Comment karo.
30. 5 second me pata karo — asli ya nakli.

> **Note on #18:** "iron hota hai" is a borderline nutrition claim. Safer:
> *"Gud me naturally minerals hote hain"* — or drop it entirely. When in doubt,
> cut the claim. See PLAN.md §8.

---

## 5. 12-week posting calendar

| Week | Mon | Wed | Fri | Sun |
|---|---|---|---|---|
| 1 | — | F1 Kitchen Crime | F7 Kitchen Fail | — |
| 2 | F2 Real vs Fake | — | F4 Chilli Test | — |
| 3 | F3 Nani's 3 | F1 (variation) | F5 Farm to Pack | — |
| 4 | F8 Guess the Dish | F2 (variation) | **Milawat Man EP01** | compilation |
| 5 | F3 | F6 Price Math | Milawat Man EP02 | — |
| 6 | F7 | F1 | F10 Festival prep | compilation |
| 7 | F2 | Milawat Man EP03 | F3 | — |
| 8 | F4 | F6 | **top format × 2** | compilation |
| 9 | Review week: cut bottom 2 formats | | | |
| 10–12 | 4 videos/week, 80% in top 2 formats, series numbering on screen | | | |

**Posting time:** 11:00–13:00 IST or 19:00–21:00 IST. Pick one, keep it, don't
experiment with timing before you've fixed the content.

---

## 6. The hook checklist

Before you animate, check the hook against all six:

- [ ] Can it be understood with the sound off?
- [ ] Is the key shape readable at 25% zoom?
- [ ] Does it create a question in the viewer's head?
- [ ] Is there movement in the first 6 frames?
- [ ] Is there no logo, no title card, no "hi guys"?
- [ ] Would *you* stop scrolling?

Six out of six, or rewrite it.

---

## 7. Metrics sheet (columns)

```
ID | Date | Format | Product | Length | Hook | Views(IG) | Views(YT) |
3s hold % | Avg watch % | Saves | Shares | Comments | Profile visits |
Link clicks | Verdict (keep/kill/retry)
```

**Decision rules**

| Signal | Action |
|---|---|
| 3s hold > 65% but watch % low | Hook is great, pacing is slow. Cut 20% of the runtime. |
| Watch % high but views low | Good video, weak distribution. Change title/cover, repost in 2 weeks. |
| Saves high | Make 3 more like it. It's "useful". |
| Shares high | Make 3 more like it. It's "relatable". |
| Profile visits high | CTA and handle are working. Repeat the CTA wording exactly. |
| Nothing high after 3 tries | Kill the format. Don't "give it time". |

---

## 8. The one-sentence brief for anyone helping you

> "A 15-to-30-second vertical cartoon about a farmer named Param, whose head is
> the brand logo — an inverted rounded triangle — written as code, free tools only,
> curiosity first, product last."
>
> Param is the only wedge head. Every other character is round. That is the
> whole visual identity.
