/* =============================================================================
   scenes/ep002.js — "Why is the powder redder than the chilli?"
   -----------------------------------------------------------------------------
   A 15-second vertical short, three shots. Story: docs/stories/ep002-chilli-powder.md

     A  0.0 -  5.2   Nani grinds dried chillies into dull brown powder.
                     Param walks in, points at the chilli, then at the powder.
                                       "Why is chilli powder redder than the chilli?"
                                       "It shouldn't be."
     B  5.2 - 10.65  Milawat Man tips a vial of colour into the bowl. The powder
                     blooms scarlet. Nani recoils.
                                       "The chilli is dull brown."
                                       "So why is this powder so red?"
                                       "Someone added colour."      <- the answer
     C 10.65 - 15.0  Product. Pouch reveal, Param points, CTA.
                                       "Real chilli. Nothing added."
                                       "Param Kisan chilli."

   The question is asked in A, sharpened in B as the vial appears, and answered
   the moment the powder turns: the powder is red because colour was added to it.
   Shot C is the payoff of the answer — a powder that needs no colour at all.
   The two powder colours are the story: P.brick (real) and P.dye (added).
   Everything here is a pure function of t. Change the numbers, re-render,
   look at out/sheet.png.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;

  const GROUND = E.GROUND;
  const TAU = Math.PI * 2;

  /* Settled: the site footer's handle is the real account. One constant, one place. */
  const HANDLE = '@param.kisan';

  const NX = 370, NU = 98;          // Nani, behind the counter
  const PX = 870, PU = 104;         // Param, shot A
  const PGY = 1440;                 // Param's feet — slightly in front

  const COUNTER = { x: 330, y: 1120, w: 470, h: GROUND - 1120 };
  const BOWL = { x: 566, rim: 1038, s: 156 };

  /* Param stands to the right of the bowl, so he is mirrored to face it.
     Mirrored, look:+1 reads as looking screen-left. */
  const PFACE_LEFT = { flip: true, look: 1 };

  /* Nani's bindi and dupatta come from the cast library, so the sheet and the
     scenes always show the same character. */
  const bindi = E.bindi;
  const naniScarf = E.scarf;

  /* ------------------------------------------------------------- helpers --- */

  function vis(t, t0, t1, fi, fo) {
    if (t < t0 || t > t1) return 0;
    const a = fi ? E.clamp((t - t0) / fi, 0, 1) : 1;
    const b = fo ? E.clamp((t1 - t) / fo, 0, 1) : 1;
    return Math.min(a, b);
  }

  /* ---------------------------------------------------- word captions ----
     One word on screen at a time, cut to the measured WAV (engine/vo/ep002.js).
     Same rule as ep001: the scene never guesses how long a word lasts.       */
  const WORD_Y = 1480;
  const WORD = { size: 128, fill: null, stroke: null, strokeW: 26 };

  if (!E.VO) {
    console.warn('[captions] engine/vo/ep002.js is not loaded — run `node voiceover.mjs --episode=ep002` first.');
  }

  function wordLine(t, lineIndex, o) {
    const line = E.VO && E.VO.lines[lineIndex];
    if (!line) return;

    const ws = line.text.split(' ');
    const n = ws.length;
    const t0 = line.t;
    const dur = line.dur;
    /* A caption holds for a beat after its line — but never into the next line.
       Without the clamp, back-to-back lines stack two captions on the same
       baseline for a frame or two, and the words overprint each other. */
    const next = E.VO.lines[lineIndex + 1];
    const end = Math.min(t0 + dur + 0.30, next ? next.t - 0.02 : Infinity);
    if (t < t0 || t > end) return;

    const i = t >= t0 + dur ? n - 1 : Math.min(n - 1, Math.floor(((t - t0) / dur) * n));
    const start = t0 + (dur * i) / n;
    const k = E.backOut(E.clamp((t - start) / 0.12, 0, 1));
    const alpha = E.clamp((end - t) / 0.20, 0, 1);

    const y = o && o.y || WORD_Y;
    const c = E.ctx;
    c.save();
    c.translate(E.W / 2, y);
    const s = 0.78 + 0.22 * k;
    c.scale(s, s);
    c.translate(-E.W / 2, -y);
    E.caption([ws[i]], {
      size: WORD.size, y, alpha,
      fill: o && o.fill || WORD.fill || E.PAL.cream,
      stroke: o && o.stroke || WORD.stroke || E.PAL.ink,
      strokeW: o && o.strokeW || WORD.strokeW,
    });
    c.restore();
  }

  /** Hard camera cuts. table = [{ t, cx, cy, zoom }] in shot-local seconds. */
  function cam(t, table) {
    let f = table[0];
    for (const k of table) if (t >= k.t) f = k;
    E.camBegin(f.cx, f.cy, f.zoom, 0);
  }

  /** The kitchen counter the story happens on. */
  function counter(x, y, w, h) {
    E.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]],
      { fill: P.jaggery, ink: P.ink, lw: 6, seed: 62 });

    // inset front panel — reads as joinery, not a crate
    E.poly(E.rrPts(x + 26, y + 44, w - 52, h - 92, 6),
      { fill: null, ink: P.ink, lw: 4, seed: 66, alpha: 0.35, smooth: true });

    // worktop slab + the shadow it casts
    E.poly([[x - 12, y - 6], [x + w + 12, y - 6], [x + w + 12, y + 30], [x - 12, y + 30]],
      { fill: P.ink, ink: null, alpha: 0.22, seed: 67 });
    E.poly([[x - 12, y - 26], [x + w + 12, y - 26], [x + w + 12, y + 22], [x - 12, y + 22]],
      { fill: P.goldLt, ink: P.ink, lw: 6, seed: 63 });

    for (let i = 0; i < 2; i++) {
      const yy = y + 120 + i * 88;
      E.stroke([[x + 60, yy], [x + w - 68, yy + 7]],
        { color: P.ink, w: 4, seed: 65 + i, alpha: 0.13, smooth: false });
    }
  }

  /** Dried chillies on the counter, plus one leaning by the bowl. */
  function chilliPile(t) {
    const pieces = [
      [404, 1076, 112, -1.30, 1],
      [452, 1088, 104, -1.52, -1],
      [430, 1102, 96, -1.18, 1],
      [664, 1078, 104, -1.22, 1],
    ];
    pieces.forEach(([x, y, s, rot, flip], i) => {
      E.ctx.save();
      E.ctx.translate(x, y + Math.sin(t * 2.1 + i) * 0.8);
      E.ctx.rotate(rot);
      E.propChilli(0, 0, s, { seed: 481 + i * 7, flip: flip < 0 });
      E.ctx.restore();
    });
  }

  /* ============================================================== SHOT A === */

  function shotA(t) {
    cam(t, [
      { t: 0.00, cx: 545, cy: 930,  zoom: 1.03 },  // wide: kitchen, Nani at the kundi
      { t: 1.10, cx: 840, cy: 1000, zoom: 1.32 },  // Param arrives
      { t: 2.05, cx: 615, cy: 1005, zoom: 1.24 },  // two-shot: Nani, powder, Param
      { t: 3.10, cx: 566, cy: 1010, zoom: 1.52 },  // the chilli next to its powder
      { t: 4.15, cx: 545, cy: 930,  zoom: 1.09 },  // wide again before the cut
    ]);

    E.backdrop('kitchen', t);

    /* ---- Nani, grinding ------------------------------------------------
       The hand stays over the bowl; the pestle is what lifts. That is how a
       real kundi is worked, and it keeps the hand where handAt says it is. */
    const grind = t * 6.2;
    const lifted = E.seg(t, 1.85, 2.25) * (1 - E.seg(t, 4.05, 4.40));
    const restR = 57 + Math.sin(grind) * 6;
    const restR2 = 87 + Math.sin(grind + 0.9) * 8;
    const aR = E.lerp(restR, 80, lifted);
    const aR2 = E.lerp(restR2, 120, lifted);

    E.figure(NX, GROUND, NU, {
      ...E.POSE.idle, aL: 18, aL2: 24, aR, aR2,
      tilt: 5 + Math.sin(grind * 0.5) * 2 + 3 * lifted,
      head: 'round', col: P.jaggery, headCol: P.cream,
      shirtCol: P.chilli, collarCol: P.cream,
      collar: false, sash: true, sashCol: P.cream,
      hat: naniScarf,
      eyes: lifted > 0.4 ? 'open' : 'happy',
      mouth: 'smile', look: lifted > 0.4 ? 1 : 1,
      seed: 4, faceExtra: bindi,
    });

    /* ---- counter, chillies, bowl ---------------------------------------- */
    counter(COUNTER.x, COUNTER.y, COUNTER.w, COUNTER.h);
    chilliPile(t);

    E.propKundi(BOWL.x, BOWL.rim, BOWL.s, { powder: P.brick, seed: 470 });

    /* ---- the pestle ------------------------------------------------------
       Resting in the powder until 2.55, then lifted clear; a little dust
       falls off the head. Everything hangs off the real hand position.     */
    const hand = E.handAt(NX, GROUND, NU, 1, aR, aR2);
    const tipRest = [
      BOWL.x - 6 + Math.sin(grind * 2.4) * 11,
      BOWL.rim + 20 + Math.cos(grind * 2.4) * 6,
    ];
    const tipUp = [hand[0] + 12, hand[1] + 104];
    const tip = [
      E.lerp(tipRest[0], tipUp[0], lifted),
      E.lerp(tipRest[1], tipUp[1], lifted),
    ];
    E.propPestle(hand[0], hand[1], tip[0], tip[1], 100);

    if (lifted > 0.3) {
      const dk = E.seg(t, 2.30, 2.95);
      for (let i = 0; i < 4; i++) {
        const fall = E.frac(dk * 1.4 + i * 0.25);
        E.circle(tip[0] - 12 + i * 8, tip[1] + fall * 46, 4 * (1 - fall * 0.4),
          { fill: P.brick, ink: null, alpha: 0.75 * (1 - fall), seed: 520 + i });
      }
    }

    /* ---- Param walks in and points -------------------------------------- */
    const px = E.lerp(1200, PX, E.easeOut(E.seg(t, 0.05, 0.82)));
    const runK = 1 - E.seg(t, 0.45, 0.78);
    const atChillies = E.seg(t, 1.65, 1.95) * (1 - E.seg(t, 2.50, 2.75));
    const atPowder = E.seg(t, 2.75, 3.05) * (1 - E.seg(t, 3.70, 4.00));

    let pose = E.blend(E.POSE.idle, E.POSE.run, runK);
    pose = E.blend(pose, { ...E.POSE.point, aR: 58, aR2: 64 }, atChillies);
    pose = E.blend(pose, { ...E.POSE.point, aR: 52, aR2: 58 }, atPowder);

    const bob = Math.sin(t * 9) * 5 * runK + Math.sin(t * 2.4) * 2.5 * (1 - runK);

    E.shadow(px, PGY, PU, 1.5);
    E.figure(px, PGY + bob, PU, {
      ...pose,
      ...PFACE_LEFT,
      head: 'triangle', col: P.forest, headCol: P.gold,
      shirtCol: P.forest, collarCol: P.cream,
      eyes: atPowder > 0.5 ? 'wide' : 'open',
      mouth: atPowder > 0.5 ? 'o' : 'smile',
      tilt: -3 + 6 * atPowder,
      seed: 7,
    });

    E.camEnd();

    /* ---- captions: VO lines 1 and 2 ------------------------------------- */
    wordLine(t, 0);
    wordLine(t, 1);
  }

  /* ============================================================== SHOT B === */

  function shotB(t) {
    const tb = t - 5.2;
    const MX = 890, MU = 100;         // Milawat Man, right of the counter
    const BX = BOWL.x;

    cam(tb, [
      { t: 0.00, cx: 566, cy: 1000, zoom: 1.72 },  // close: dull powder
      { t: 1.25, cx: 566, cy: 990,  zoom: 1.50 },  // the pestle comes out
      { t: 2.35, cx: 650, cy: 1020, zoom: 1.35 },  // he arrives
      { t: 3.15, cx: 600, cy: 1000, zoom: 1.62 },  // the vial over the bowl
      { t: 3.60, cx: 590, cy: 990,  zoom: 1.25 },  // the bloom, all three in frame
      { t: 4.45, cx: 880, cy: 1010, zoom: 1.68 },  // "someone" — the man with the vial
    ]);
    E.backdrop('kitchen', t);

    /* ---- Nani ------------------------------------------------------------ */
    const lift = E.seg(tb, 0.10, 0.55) * (1 - E.seg(tb, 2.20, 2.70));
    const shock = E.seg(tb, 3.52, 3.85);
    let np = {
      ...E.POSE.idle, aL: 18, aL2: 24,
      aR: E.lerp(57, 80, lift),
      aR2: E.lerp(87, 120, lift),
      tilt: E.lerp(4, 7, lift),
    };
    /* Hands up in front on the recoil. Her right arm must stay near her body:
       thrown out to 92 it reaches into the next crop and lands beside Milawat's
       vial, where it reads as if she were the one adding the colour. */
    np = E.blend(np, E.POSE.shock, shock);

    E.shadow(NX, GROUND, NU, 1.5);
    E.figure(NX, GROUND, NU, {
      ...np,
      head: 'round', col: P.jaggery, headCol: P.cream,
      shirtCol: P.chilli, collarCol: P.cream,
      collar: false, sash: true, sashCol: P.cream,
      hat: naniScarf,
      eyes: shock > 0.3 ? 'wide' : 'happy',
      mouth: shock > 0.3 ? 'o' : 'smile',
      brow: 0,
      look: shock > 0.3 ? 0 : 1,
      tilt: np.tilt + 6 * shock,
      seed: 4, faceExtra: bindi,
    });

    /* ---- counter and bowl ------------------------------------------------ */
    counter(COUNTER.x, COUNTER.y, COUNTER.w, COUNTER.h);
    chilliPile(t);

    const dyed = tb > 3.48;
    E.propKundi(BX, BOWL.rim, BOWL.s, {
      powder: dyed ? P.dye : P.brick, seed: 470,
    });

    /* pestle: lifted clear, then yanked up in the shock */
    const handN = E.handAt(NX, GROUND, NU, 1, np.aR, np.aR2);
    let tipN = [
      E.lerp(BOWL.x + 4, handN[0] + 12, lift),
      E.lerp(BOWL.rim + 4, handN[1] + 104, lift),
    ];
    tipN = [
      E.lerp(tipN[0], handN[0] + 18, shock),
      E.lerp(tipN[1], handN[1] + 96, shock),
    ];
    E.propPestle(handN[0], handN[1], tipN[0], tipN[1], 100);

    /* ---- the colour lands ------------------------------------------------ */
    if (dyed) {
      const k = E.seg(tb, 3.48, 4.15);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + 0.28;
        const rr = 30 + 150 * E.easeOut(k);
        E.circle(BX + Math.cos(a) * rr * 0.55, BOWL.rim - 30 + Math.sin(a) * rr * 0.30,
          26 * (1 - k * 0.55),
          { fill: P.dye, ink: null, alpha: 0.55 * (1 - k), seed: 560 + i });
      }
      E.circle(BX, BOWL.rim - 28, 54 + 120 * k, {
        ry: (54 + 120 * k) * 0.38,
        fill: null, ink: P.dye, lw: 6, alpha: 0.6 * (1 - k), seed: 570,
      });
    }

    /* ---- Milawat Man ----------------------------------------------------- */
    const mx = E.lerp(1230, MX, E.easeOut(E.seg(tb, 1.60, 2.35)));
    const walk = 1 - E.seg(tb, 2.10, 2.45);
    const tipK = E.seg(tb, 2.95, 3.45);
    const soWhat = E.seg(tb, 4.05, 4.40);
    /* Accused, he rights the vial and lets it drop to his side — at the 1.72x
       Nani framing his body is out of frame, and a floating vial beside her
       thrown-out arm reads as if she were the one holding it. */
    const hide = E.seg(tb, 3.95, 4.35);

    const vialArm = { aL: 105, aL2: 70 };
    let mp = { ...E.POSE.idle, ...vialArm, aR: 16, aR2: 22, tilt: -6 };
    mp = { ...mp, aL: E.lerp(105, 18, hide), aL2: E.lerp(70, 24, hide) };
    mp = E.blend(mp, { ...mp, aR: 58, aR2: 94, tilt: 3 }, soWhat);
    mp = E.blend(E.POSE.run, mp, E.seg(tb, 1.80, 2.40));

    const bobM = Math.sin(t * 8) * 5 * walk;

    E.shadow(mx, GROUND, MU, 1.5);
    E.figure(mx, GROUND + bobM, MU, {
      ...mp,
      head: 'round', col: P.muted, headCol: P.muted,
      shirtCol: P.grey, collarCol: P.cream,
      eyes: 'narrow',
      mouth: tb > 3.30 ? 'smirk' : null,
      brow: 0.45,
      look: -1,
      tilt: -6,
      seed: 5,
      hat: (u) => E.flatCap(u, P.iron),
    });

    /* the vial, tipped over the bowl */
    const handM = E.handAt(mx, GROUND, MU, -1, mp.aL, mp.aL2);
    const va = E.lerp(E.lerp(-0.35, -2.42, tipK), -0.30, hide);
    E.ctx.save();
    E.ctx.translate(handM[0], handM[1]);
    E.ctx.rotate(va);
    E.propVial(0, 0, 118);
    E.ctx.restore();

    if (tipK > 0.35 && !dyed) {
      const mouthX = handM[0] + 70.8 * Math.sin(va);
      const mouthY = handM[1] - 70.8 * Math.cos(va);
      E.stroke([[mouthX, mouthY], [mouthX + 4, mouthY + 40 + 22 * Math.sin(tb * 21)]],
        { color: P.dye, w: 5, seed: 580, smooth: false });
      E.circle(mouthX + 5, mouthY + 52, 7,
        { fill: P.dye, ink: null, seed: 581, amp: 0.3 });
    }

    E.camEnd();

    /* ---- captions: VO lines 3, 4 and the answer ------------------------- */
    wordLine(t, 2);
    wordLine(t, 3);
    wordLine(t, 4);
  }

  /* ============================================================== SHOT C === */

  function shotC(t) {
    const tc = t - 10.65;
    cam(tc, [
      { t: 0.00, cx: 540, cy: 960,  zoom: 1.00 },  // the stage
      { t: 1.30, cx: 540, cy: 1040, zoom: 1.16 },  // pouch, Param and the lockup
      { t: 3.30, cx: 400, cy: 1040, zoom: 1.18 },  // Param, waving
    ]);

    /* ---- hero backdrop --------------------------------------------------- */
    E.backdrop('stage', t);

    const ringK = E.easeOut(E.seg(tc, 0.0, 0.9));
    E.circle(630, 940, 340 + 18 * ringK,
      { fill: P.gold, ink: null, alpha: 0.48 * ringK, seed: 5, amp: 2.4 });
    E.circle(630, 940, 306 - 10 * ringK,
      { fill: null, ink: P.forest, lw: 5, alpha: 0.6 * ringK, seed: 6, amp: 2.4 });

    /* ---- brand lockup ----------------------------------------------------
       Drawn after camEnd: it is a fixed graphic, not set dressing. Inside
       camera space the 1.18x push at 3.3 s slides it off the right edge.   */
    const lockK = E.backOut(E.seg(tc, 0.35, 0.80));

    /* ---- the pouch --------------------------------------------------------
       Starts at 16%, not 0: the cut lands on a visible pouch instead of one
       blank stage frame while the pop-in scales up from nothing.            */
    const pk = 0.16 + 0.84 * E.backOut(E.seg(tc, 0.02, 0.66));
    if (pk > 0.01) {
      const bob = Math.sin(tc * 2.0) * 7;
      E.ctx.save();
      E.ctx.translate(630, 1200 + bob);
      E.ctx.rotate(Math.sin(tc * 1.6) * 0.012);
      E.ctx.scale(pk, pk);
      E.propPouch(0, 0, 350, {
        text: 'PARAM KISAN', sub: 'CHILLI POWDER', label: P.chilli,
      });
      E.ctx.restore();
    }

    /* ---- dried chillies at the foot of the pouch ------------------------- */
    const chillies = [[880, 1338, 108, 1.42], [926, 1352, 100, 1.22], [900, 1318, 96, 1.60]];
    chillies.forEach(([x, y, s, rot], i) => {
      E.shadow(x + 6, 1368, 70, 0.7);
      E.ctx.save();
      E.ctx.translate(x, y + Math.sin(tc * 1.8 + i) * 1.5);
      E.ctx.rotate(rot);
      E.propChilli(0, 0, s, { seed: 590 + i * 5 });
      E.ctx.restore();
    });

    /* ---- Param sells it --------------------------------------------------- */
    const waveK = E.seg(tc, 3.30, 3.70);
    const cpose = E.blend(E.POSE.point, E.POSE.wave, waveK);

    E.shadow(250, GROUND, 96, 1.5);
    E.figure(250, GROUND + Math.sin(t * 2.3) * 2.5, 96, {
      ...cpose,
      head: 'triangle', col: P.forest, headCol: P.gold,
      shirtCol: P.forest, collarCol: P.cream,
      eyes: 'happy', mouth: 'grin', look: 1,
      tilt: 3,
      seed: 7,
    });

    E.camEnd();

    if (lockK > 0.01) {
      E.ctx.save();
      E.ctx.translate(452, 330);
      E.ctx.scale(lockK, lockK);
      E.brandMark(0, 0, 40, P.forest, 0);
      E.ctx.restore();
      E.kicker('PARAM KISAN', {
        x: 536, y: 332, size: 44, fill: P.forest, align: 'left',
        spacing: 5, alpha: lockK,
      });
    }

    /* dark on light, so these captions knock out instead of glowing */
    const DARK = { fill: P.forest, stroke: P.paper };

    wordLine(t, 5, DARK);
    wordLine(t, 6, { ...DARK, y: 1500 });

    const ka = vis(t, 13.30, 15.40, 0.25, 0.20);
    if (ka > 0.001) {
      E.kicker(HANDLE, { y: 1690, size: 34, fill: P.forest, spacing: 2, alpha: ka });
    }
  }

  /* ================================================================ scene === */

  E.scene = {
    name: 'ep002',
    duration: 15.0,
    shots: [
      { t0: 0.0, t1: 5.2, draw: shotA },
      { t0: 5.2, t1: 10.65, draw: shotB },
      { t0: 10.65, t1: 15.0, draw: shotC },
    ],
  };
})();
