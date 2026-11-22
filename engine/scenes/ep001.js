/* =============================================================================
   scenes/ep001.js — "Why did grandma always add jaggery?"
   -----------------------------------------------------------------------------
   A 15-second vertical short, three shots:

     A  0.0 -  5.2   Kitchen. Nani stirs the pot. Param walks in, points,
                     a jaggery cube plops in.   "Why did grandma always add jaggery?"
     B  5.2 - 10.4   Close. Nani weighs sugar against jaggery, drops the sugar.
                                                     "Sugar = sweet. That's it."
                                                     "Jaggery = sweet + flavour."
     C 10.4 - 15.0   Product. Pouch reveal, Param points, CTA.

   Everything in here is a pure function of t. Change the numbers, re-render,
   look at out/sheet.png.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;

  const GROUND = E.GROUND;
  const CAP_Y = 1520;

  /* Settled: the site footer's handle is the real account. One constant, one place. */
  const HANDLE = '@param.kisan';

  const NX = 370, NU = 98;          // Nani, behind the counter
  const PX = 870, PU = 104;         // Param, shot A/B
  const PGY = 1440;                 // Param's feet — slightly in front

  const COUNTER = { x: 330, y: 1120, w: 470, h: GROUND - 1120 };
  const POT = { x: 560, s: 115, rim: 1120 - 1.12 * 115 };

  /* Param stands to the right of the pot, so he is mirrored to face it.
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
     Reference shorts change the caption on nearly every spoken word. The start
     time and the spoken length of each line come from engine/vo/ep001.js,
     which voiceover.mjs writes from the actual WAVs — so a word can never run
     ahead of or behind the voice. One word is on screen at a time, popping in
     on its own beat, and the last word lingers briefly after the line ends.   */
  const WORD_Y = 1480;
  const WORD = { size: 128, fill: null, stroke: null, strokeW: 26 };

  if (!E.VO) {
    console.warn('[captions] engine/vo/ep001.js is not loaded — run `node voiceover.mjs --episode=ep001` first.');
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

  /* ============================================================== SHOT A === */

  function shotA(t) {
    cam(t, [
      { t: 0.00, cx: 545, cy: 930,  zoom: 1.03 },  // wide: kitchen, Nani at the pot
      { t: 1.10, cx: 840, cy: 1000, zoom: 1.35 },  // Param arrives, close
      { t: 2.10, cx: 640, cy: 1010, zoom: 1.22 },  // two-shot: Nani, the pot, Param
      { t: 3.00, cx: 860, cy: 1000, zoom: 1.35 },  // Param's reaction to the splash
      { t: 4.10, cx: 545, cy: 930,  zoom: 1.10 },  // wide again before the cut
    ]);

    E.backdrop('kitchen', t);

    /* ---- Nani, stirring ------------------------------------------------- */
    const stir = t * 5.0;
    const nani = {
      ...E.POSE.idle,
      aL: 26, aL2: 34,
      aR: 57 + Math.sin(stir) * 7,
      aR2: 87 + Math.sin(stir + 0.8) * 10,
      tilt: 5 + Math.sin(stir * 0.5) * 2,
    };
    E.figure(NX, GROUND, NU, {
      ...nani, head: 'round', col: P.jaggery, headCol: P.cream,
      shirtCol: P.chilli, collarCol: P.cream,
      collar: false, sash: true, sashCol: P.cream,
      hat: naniScarf,
      eyes: 'happy', mouth: 'smile', look: 1, seed: 4, faceExtra: bindi,
    });

    /* ---- counter, pot, spoon --------------------------------------------- */
    counter(COUNTER.x, COUNTER.y, COUNTER.w, COUNTER.h);
    E.propPot(POT.x, POT.rim, POT.s, t, { liquid: '#B08048' });

    const hand = E.handAt(NX, GROUND, NU, 1, nani.aR, nani.aR2);
    E.stroke([hand, [hand[0] - 20, hand[1] + 40], [hand[0] - 30, hand[1] + 74]],
      { color: P.jaggery, w: 11, seed: 8 });
    E.circle(hand[0] - 34, hand[1] + 84, 24,
      { ry: 11, fill: P.jaggery, ink: P.ink, lw: 4, seed: 9 });

    /* ---- the cube falls -------------------------------------------------- */
    if (t > 2.55) {
      const fk = E.seg(t, 2.55, 3.0);
      if (fk < 1) {
        const cy = E.lerp(300, POT.rim - 40, fk * fk);
        E.ctx.save();
        E.ctx.translate(POT.x + fk * 14, cy);
        E.ctx.rotate(fk * 1.6);
        E.propCube(0, 0, 104, { seed: 300 });
        E.ctx.restore();
      }
    }

    /* ---- splash ---------------------------------------------------------- */
    if (t > 3.0 && t < 3.7) {
      const k = E.seg(t, 3.0, 3.7);
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (i - 3) * 0.40;
        const d = 130 * E.easeOut(k);
        const x = POT.x + Math.cos(a) * d;
        const y = POT.rim + Math.sin(a) * d + 260 * k * k;
        E.circle(x, y, 12 * (1 - k * 0.55),
          { fill: P.turmeric, ink: P.ink, lw: 3, seed: 320 + i });
      }
    }

    /* ---- Param walks in and points --------------------------------------- */
    const px = E.lerp(1200, PX, E.easeOut(E.seg(t, 0.05, 0.80)));
    const runK = 1 - E.seg(t, 0.45, 0.78);
    const pointK = E.seg(t, 1.55, 1.90) * (1 - E.seg(t, 3.05, 3.45));

    let pose = E.blend(E.POSE.idle, E.POSE.run, runK);
    pose = E.blend(pose, E.POSE.point, pointK);

    const bob = Math.sin(t * 9) * 5 * runK + Math.sin(t * 2.4) * 2.5 * (1 - runK);
    const pop = t > 3.0 && t < 3.55 ? E.elasticOut(E.seg(t, 3.0, 3.55)) : 0;

    E.shadow(px, PGY, PU, 1.5);
    E.figure(px, PGY + bob - pop * 26, PU, {
      ...pose,
      ...PFACE_LEFT,
      head: 'triangle', col: P.forest, headCol: P.gold,
      shirtCol: P.forest, collarCol: P.cream,
      eyes: t > 3.02 && t < 3.55 ? 'wide' : 'open',
      mouth: t > 3.02 && t < 3.6 ? 'o' : 'smile',
      tilt: -3 + 7 * pointK - pop * 6,
      brow: t > 1.6 && t < 3.0 ? 0.5 : 0,
      seed: 7,
    });

    E.camEnd();

    /* ---- caption: VO line 1, 1.92 s ------------------------------------- */
    wordLine(t, 0);
  }

  /* ============================================================== SHOT B === */

  function shotB(t) {
    const tb = t - 5.2;

    /* A close two-shot. No counter, no pot — the two props ARE the shot, so
       nothing else may compete with them. Framed so the props land above the
       caption and the feet land below it. */
    const BX = 420, BX_P = 820;

    cam(tb, [
      { t: 0.00, cx: 600, cy: 1000, zoom: 1.45 },  // two-shot, weighing
      { t: 1.40, cx: 360, cy: 1010, zoom: 1.90 },  // close on the sugar sack
      { t: 2.60, cx: 600, cy: 1000, zoom: 1.26 },  // the drop, both in frame
      { t: 3.50, cx: 820, cy: 1040, zoom: 1.70 },  // Param's reaction
    ]);
    E.backdrop('kitchen', t);

    /* ---- Nani weighs the two ----------------------------------------------
       0.00–0.45  brings both hands up: sack out left, jaggery out right
       2.45–2.95  drops the sugar — her left arm falls
       2.95–3.55  lifts the jaggery — the payoff
       Arm heights deliberately differ, or the two limbs read as one bar.     */
    const holdPose = { ...E.POSE.idle, aL: 22, aL2: 28, aR: 70, aR2: 110 };
    const dropPose = { ...E.POSE.idle, aL: 10, aL2: 14, aR: 70, aR2: 110 };
    const raised = { ...E.POSE.idle, aL: 10, aL2: 14, aR: 100, aR2: 130 };

    let pose = E.blend(E.POSE.idle, holdPose, E.seg(tb, 0.00, 0.45));
    pose = E.blend(pose, dropPose, E.seg(tb, 2.45, 2.95));
    pose = E.blend(pose, raised, E.seg(tb, 2.95, 3.55));

    const frown = tb < 2.55;
    const shake = Math.sin(tb * 26) * 2.2 * (frown ? 1 : 0);

    E.shadow(BX, GROUND, NU, 1.5);
    E.figure(BX + shake, GROUND, NU, {
      ...pose,
      head: 'round', col: P.jaggery, headCol: P.cream,
      shirtCol: P.chilli, collarCol: P.cream,
      collar: false, sash: true, sashCol: P.cream,
      hat: naniScarf,
      eyes: frown ? 'open' : 'happy',
      mouth: frown ? 'flat' : 'grin',
      brow: frown ? 0.55 : 0,
      look: frown ? -1 : 0,
      tilt: frown ? -6 : 6,
      blush: !frown,
      seed: 4,
      faceExtra: bindi,
    });

    /* ---- the props in her hands ------------------------------------------ */
    const farHand = E.handAt(BX, GROUND, NU, -1, pose.aL, pose.aL2);
    const nearHand = E.handAt(BX, GROUND, NU, 1, pose.aR, pose.aR2);

    if (tb < 2.45) {
      const bagK = E.backOut(E.seg(tb, 0.08, 0.42));
      if (bagK > 0.01) {
        E.ctx.save();
        E.ctx.translate(farHand[0], farHand[1] + 124);
        E.ctx.scale(bagK, bagK);
        E.propSugar(0, 0, 104);
        E.ctx.restore();
      }
    } else {
      /* She lets it go. The fall is short and lands on the floor — the old arc
         carried the sack past the bottom of frame and it simply vanished. */
      const k = E.clamp((tb - 2.45) / 0.50, 0, 1);
      const rel = E.handAt(BX, GROUND, NU, -1, holdPose.aL, holdPose.aL2);
      const x = rel[0] + 46 * k;
      const y0 = rel[1] + 124;
      const y = y0 + (GROUND - 8 - y0) * k * k;
      if (k > 0.02) {
        if (k > 0.72) E.shadow(x + 8, GROUND, 74, 1.05);
        E.ctx.save();
        E.ctx.translate(x, y);
        E.ctx.rotate(-0.22 - 1.05 * k);
        E.propSugar(0, 0, 104);
        E.ctx.restore();
      }
    }

    E.propCube(nearHand[0], nearHand[1] - 46, 112, { seed: 200 });

    /* ---- Param reacts ----------------------------------------------------- */
    const ppose = E.blend(E.POSE.idle, E.POSE.shrug,
      E.seg(tb, 3.20, 3.50) * (1 - E.seg(tb, 4.30, 4.70)));

    E.shadow(BX_P, PGY, PU, 1.5);
    E.figure(BX_P, PGY + Math.sin(t * 2.2) * 2.5, PU, {
      ...ppose,
      ...PFACE_LEFT,
      head: 'triangle', col: P.forest, headCol: P.gold,
      shirtCol: P.forest, collarCol: P.cream,
      eyes: tb > 2.55 && tb < 3.15 ? 'wide' : (tb > 3.80 ? 'happy' : 'open'),
      mouth: tb < 2.55 ? 'o' : 'smile',
      tilt: -4,
      seed: 7,
    });

    E.camEnd();

    /* ---- captions: VO lines 2 and 3 ------------------------------------- */
    wordLine(t, 1);
    wordLine(t, 2);
  }

  /* ============================================================== SHOT C === */

  function shotC(t) {
    const tc = t - 10.4;
    cam(tc, [
      { t: 0.00, cx: 540, cy: 960,  zoom: 1.00 },  // the stage
      { t: 1.30, cx: 540, cy: 1040, zoom: 1.16 },  // pouch, Param and the lockup in frame
      { t: 3.30, cx: 400, cy: 1040, zoom: 1.18 },  // Param, waving
    ]);

    /* ---- hero backdrop ---------------------------------------------------- */
    E.backdrop('stage', t);

    const ringK = E.easeOut(E.seg(tc, 0.0, 0.9));
    E.circle(630, 940, 340 + 18 * ringK,
      { fill: P.gold, ink: null, alpha: 0.48 * ringK, seed: 5, amp: 2.4 });
    E.circle(630, 940, 306 - 10 * ringK,
      { fill: null, ink: P.forest, lw: 5, alpha: 0.6 * ringK, seed: 6, amp: 2.4 });

    /* ---- brand lockup ------------------------------------------------------
       Drawn after camEnd: it is a fixed graphic, not set dressing. Inside
       camera space the 1.25x push at 3.3 s slid it off the right edge.      */
    const lockK = E.backOut(E.seg(tc, 0.35, 0.80));

    /* ---- the pouch -------------------------------------------------------- */
    const pk = E.backOut(E.seg(tc, 0.05, 0.70));
    if (pk > 0.01) {
      const bob = Math.sin(tc * 2.0) * 7;
      E.ctx.save();
      E.ctx.translate(630, 1200 + bob);
      E.ctx.rotate(Math.sin(tc * 1.6) * 0.012);
      E.ctx.scale(pk, pk);
      E.propPouch(0, 0, 350, { text: 'PARAM KISAN' });
      E.ctx.restore();
    }

    /* ---- Param sells it ---------------------------------------------------- */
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

    wordLine(t, 3, DARK);
    wordLine(t, 4, { ...DARK, y: 1500 });

    const ka = vis(t, 13.30, 15.40, 0.25, 0.20);
    if (ka > 0.001) {
      E.kicker(HANDLE, { y: 1690, size: 34, fill: P.forest, spacing: 2, alpha: ka });
    }
  }

  /* ================================================================ scene === */

  E.scene = {
    name: 'ep001',
    duration: 15.0,
    shots: [
      { t0: 0.0, t1: 5.2, draw: shotA },
      { t0: 5.2, t1: 10.4, draw: shotB },
      { t0: 10.4, t1: 15.0, draw: shotC },
    ],
  };
})();
