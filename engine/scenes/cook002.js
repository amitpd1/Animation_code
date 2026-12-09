/* =============================================================================
   scenes/cook002.js — "Rava Upma in five steps, served" (studio edition)
   -----------------------------------------------------------------------------
   A 25.6-second, square (1080 x 1080) top-down recipe, silent.

      0.0 -  2.8   intro  · ingredient card over the warm cooking set
      2.8 - 10.4   1 · temper    (ghee -> mustard -> urad dal -> cashews -> curry leaves -> stir)
     10.4 - 13.2   2 · onion     (onion, green chilli & ginger sauté to golden glow)
     13.2 - 16.0   3 · water     (hand pours from steel kettle, rolling boil + steam)
     16.0 - 18.8   4 · rava in   (semolina rains in, absorbs into billowy upma folds)
     18.8 - 21.6   5 · finish    (lemon spritz, coriander flutter, golden ghee drizzle)
     21.6 - 25.6   6 · serve     (pan exits, plated upma + coconut chutney katori)

   Pure function of time. Kit: engine/kitchen.js.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;

  const CX = 540, CY = 508, R = 298;   // kadhai center & outer radius
  const IR = R * 0.868;                // cooking floor radius
  const PR = 304;                      // serving plate radius (room for chutney katori!)
  const INTRO = 2.8;
  const STEP_DURS = [7.6, 2.8, 2.8, 2.8, 2.8, 4.0];
  const STEP_STARTS = [];
  {
    let acc = 0;
    for (const d of STEP_DURS) {
      STEP_STARTS.push(acc);
      acc += d;
    }
  }
  const TOTAL_COOK = STEP_DURS.reduce((a, b) => a + b, 0);
  const BAR_Y = 928;
  const HS = 104;

  const STEPS = [
    { label: 'Temper', amount: 'ghee, mustard, dal, cashew, leaves' },
    { label: 'Sauté onion', amount: 'chilli + ginger' },
    { label: 'Boil water', amount: '3 cups' },
    { label: 'Rava in', amount: '1 cup semolina' },
    { label: 'Finish', amount: 'lemon, herbs + ghee' },
    { label: 'Serve', amount: 'hot, with chutney' },
  ];

  const LIST = [
    ['rava', 'RAVA', '1 cup'], ['water', 'WATER', '3 cups'],
    ['onion', 'ONION', '1 medium'], ['chilli', 'GREEN CHILLI', '1'],
    ['ginger', 'GINGER', '1 inch'], ['mustard', 'MUSTARD', '1 tsp'],
    ['urad', 'URAD DAL', '1 tsp'], ['leaf', 'CURRY LEAF', '1 sprig'],
    ['cashew', 'CASHEW', '8'], ['ghee', 'GHEE', '2 tbsp'],
    ['lemon', 'LEMON', '1'], ['salt', 'SALT', 'to taste'],
  ];

  function stepAt(tt) {
    for (let k = STEP_STARTS.length - 1; k >= 0; k--) {
      if (tt >= STEP_STARTS[k]) return { k, tk: tt - STEP_STARTS[k], dur: STEP_DURS[k] };
    }
    return { k: 0, tk: 0, dur: STEP_DURS[0] };
  }

  function built(j, cur, t0, t1) {
    if (j < cur.k) return 1;
    if (j > cur.k) return 0;
    return E.easeOut(E.seg(cur.tk, t0, t1));
  }

  function handEnv(tk, a, b, ramp) {
    const r = ramp || 0.30;
    const enter = E.easeOut(E.seg(tk, a, a + r));
    const exit = 1 - E.easeIn(E.seg(tk, b - r, b));
    return E.clamp(enter * exit, 0, 1);
  }

  function swirlAt(tt) {
    const s0 = E.ease(E.seg(tt, STEP_STARTS[0] + 6.25, STEP_STARTS[1] - 0.10)) * 0.65;
    const s1 = E.ease(E.seg(tt, STEP_STARTS[1] + 0.90, STEP_STARTS[2] - 0.15)) * 1.15;
    const s2 = E.ease(E.seg(tt, STEP_STARTS[2] + 0.50, STEP_STARTS[3])) * 0.30; // gentle rolling boil motion
    const s3 = E.ease(E.seg(tt, STEP_STARTS[3] + 1.25, STEP_STARTS[4] - 0.15)) * 1.25;
    return s0 + s1 + s2 + s3;
  }

  function step1Subtitle(tk) {
    if (tk < 1.52) return '2 tbsp ghee';
    if (tk < 2.72) return '1 tsp mustard seeds';
    if (tk < 3.92) return '1 tsp urad dal';
    if (tk < 5.18) return '8 whole cashews';
    if (tk < 6.28) return '1 sprig curry leaves';
    return 'toast golden';
  }

  /* ----------------------------------------------------------- the pan */

  function drawPan(t, tt, cur, dx) {
    const c = E.ctx;
    const bGhee = built(0, cur, 0.30, 1.25);
    const bMustard = built(0, cur, 1.75, 2.50);
    const bUrad = built(0, cur, 2.95, 3.70);
    const bCashew = built(0, cur, 4.15, 4.95);
    const bCurry = built(0, cur, 5.40, 6.10);
    const bOnion = built(1, cur, 0.24, 1.05);
    const bWater = built(2, cur, 0.32, 1.65);
    const bRava = built(3, cur, 0.25, 1.85);
    const bHerbs = built(4, cur, 1.10, 1.95);
    const bDrizzle = built(4, cur, 1.85, 2.65);

    const swirl = swirlAt(tt);
    const cashewToast = E.seg(tt, STEP_STARTS[0] + 4.80, STEP_STARTS[2] + 0.6);
    const onionCook = E.seg(tt, STEP_STARTS[1] + 0.90, STEP_STARTS[2] + 0.30);
    const boilInt = cur.k === 2
      ? E.seg(cur.tk, 0.85, 1.65)
      : cur.k === 3
        ? (1 - E.seg(cur.tk, 0.4, 1.65)) * 0.85
        : 0;
    const flame = cur.k < 5 ? (cur.k === 4 ? 0.30 : cur.k === 2 ? 1.0 : 0.85) : 0;

    c.save();
    c.translate(dx, 0);

    E.burnerTop(CX, CY, R, { t, flame });
    E.kadhai(CX, CY, R, { seed: 400 });

    E.panClip(CX, CY, IR, () => {
      /* Step 1: molten golden ghee puddle */
      if (bGhee > 0.01) {
        const gheeVis = 1 - Math.max(bWater * 0.72, bRava * 0.85);
        if (gheeVis > 0.02) {
          E.panFill(CX, CY, IR, {
            fill: P.ghee, level: 0.48 * bGhee, seed: 300, alpha: 0.92 * gheeVis, t,
          });
        }
      }

      /* Hot oil sizzle during temper & onion sauté */
      if (cur.k === 0 || cur.k === 1) {
        const siz = cur.k === 0 ? E.seg(cur.tk, 1.75, 2.25) : 0.85;
        E.sizzle(CX, CY, IR * 0.72, t, { n: 18, intensity: siz, seed: 868 });
      }

      /* Step 3: shimmering clear water pool that swells and gets absorbed by rava */
      const wat = bWater * (1 - bRava * 0.92);
      if (wat > 0.01) {
        E.panFill(CX, CY, IR, {
          fill: '#C6DDE6', level: 0.86 * E.easeOut(bWater), seed: 310, alpha: 0.80 * wat, t,
        });
      }

      /* Step 4: billowy, moist, spoon-folded semolina upma bed */
      if (bRava > 0.01) {
        E.upmaBed(CX, CY, IR, {
          appear: bRava, swirl, glossy: bDrizzle * 0.85, seed: 1250,
        });
        E.rava(CX, CY, IR * 0.84, {
          n: 460, size: 3.6, appear: bRava, seed: 820, spread: 0.86, swirl, radial: true,
        });
      }

      /* Step 1 temper: each ingredient appears separately in sequence! */
      if (bMustard > 0.01) {
        E.grains(CX, CY, IR, {
          n: 130, size: 3.9, fill: '#432A14', appear: bMustard, seed: 620,
          spread: 0.80, gloss: true, swirl, radial: true,
        });
      }
      if (bUrad > 0.01) {
        E.grains(CX, CY, IR, {
          n: 95, size: 3.6, fill: '#F0DEA8', appear: bUrad, seed: 640,
          spread: 0.78, swirl, radial: true,
        });
      }
      if (bCashew > 0.01) {
        E.cashews(CX, CY, IR, {
          n: 13, size: 34, appear: bCashew, seed: 760,
          spread: 0.74, toast: cashewToast, swirl, radial: true,
        });
      }
      if (bCurry > 0.01) {
        E.curryLeaves(CX, CY, IR, {
          n: 16, size: 38, appear: bCurry, seed: 660,
          spread: 0.76, crisp: cashewToast * 0.8, swirl, radial: true,
        });
      }

      /* Step 2: onion crescents, chopped green chilli & ginger */
      if (bOnion > 0.01) {
        E.chunks(CX, CY, IR, {
          n: 40, size: 36, fill: P.onion, appear: bOnion, seed: 720,
          spread: 0.74, cook: onionCook, swirl, radial: true,
        });
        E.grains(CX, CY, IR, {
          n: 20, size: 6.8, fill: '#4C8B2D', appear: bOnion, seed: 740,
          spread: 0.70, gloss: true, swirl, radial: true,
        });
        E.grains(CX, CY, IR, {
          n: 16, size: 5.2, fill: '#E8CC8C', appear: bOnion, seed: 750,
          spread: 0.66, swirl, radial: true,
        });
      }

      /* Live rolling boil bubbles & shimmering perimeter foam during water boil! */
      if (boilInt > 0.02) {
        E.bubbles(CX, CY, IR * 0.84, t, {
          n: 22, size: 18, speed: 1.5, intensity: boilInt, seed: 952,
        });
      }

      /* Step 5: fresh coriander leaves + glistening golden spiral ghee drizzle */
      if (bHerbs > 0.01) {
        E.flecks(CX, CY, IR, {
          n: 44, size: 24, appear: bHerbs, seed: 900, spread: 0.72, radial: true,
        });
      }
      if (bDrizzle > 0.01) {
        E.gheeDrizzle(CX, CY, IR * 0.82, bDrizzle);
        E.sheen(CX, CY, IR * 0.82, { alpha: 0.30 * bDrizzle });
      }

      /* Energetic mustard splutter once mustard seeds hit hot ghee */
      if (cur.k === 0 && cur.tk > 1.85) {
        E.splutter(CX, CY, IR * 0.70, t, { n: 8, size: 3.5, seed: 874 });
      }
    });

    /* Rich curling steam during rolling boil, rava absorption & hot finish */
    if (cur.k >= 2) {
      const steamA = cur.k === 2 ? 0.30 * E.seg(cur.tk, 0.7, 1.5)
        : cur.k === 3 ? 0.34
          : 0.28;
      if (steamA > 0.01) {
        E.steamTop(CX, CY, IR * 0.84, t, { n: 10, alpha: steamA, speed: 0.36 });
      }
    }

    c.restore();
  }

  /* ---------------------------------------------------------- the hands */

  function drawStirHand(tk, t0, t1, coat) {
    const env = handEnv(tk, t0, t1, 0.28);
    if (env <= 0.01) return;
    const phase = Math.max(0, tk - t0) * 3.9;
    const tipX = CX + Math.cos(phase) * 110;
    const tipY = CY + Math.sin(phase) * 88;
    const wxBase = 965 + Math.cos(phase) * 26;
    const wyBase = 480 + Math.sin(phase) * 44;
    const wx = E.lerp(1220, wxBase, env);
    const wy = E.lerp(520, wyBase, env);
    const ang = Math.atan2(tipY - wy, tipX - wx);
    const dist = Math.hypot(tipX - wx, tipY - wy);
    E.handSpatula(wx, wy, ang, HS, { reach: dist / HS, coat });
  }

  function drawHand(t, cur) {
    const tk = cur.tk;
    switch (cur.k) {
      case 0: {
        /* Beat 1 (0.00..1.55): hand brings ghee katori right over pan & pours golden ghee */
        const envG = handEnv(tk, 0.0, 1.55, 0.26);
        if (envG > 0.01) {
          const tip = E.ease(E.seg(tk, 0.22, 0.46)) * (1 - E.ease(E.seg(tk, 1.05, 1.32)));
          const wx = E.lerp(1180, 778 - tip * 18, envG);
          const wy = E.lerp(495, 470 - tip * 8, envG);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.02 * HS;
          const by = wy + Math.sin(ang) * 1.02 * HS;
          const lipX = bx + Math.cos(ang) * 0.44 * HS;
          const lipY = by + Math.sin(ang) * 0.44 * HS;
          const grow = E.seg(tk, 0.26, 0.52);
          const taper = 1 - E.seg(tk, 1.02, 1.26);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(lipX, lipY, CX + 18, CY - 4, grow, {
              col: P.ghee, w: 14, t, taper, droop: 5,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: P.ghee, tip, reach: 1.02 });
        }

        /* Beat 2 (1.50..2.75): pinching hand sprinkles dark mustard seeds into hot ghee */
        const envM = handEnv(tk, 1.50, 2.75, 0.24);
        if (envM > 0.01) {
          const open = Math.sin(E.seg(tk, 1.70, 2.48) * Math.PI);
          const sway = Math.sin((tk - 1.50) * 6.0) * 26;
          const wx = E.lerp(1180, 755, envM);
          const wy = E.lerp(410, 445 + sway, envM);
          const ang = Math.atan2(CY - wy, CX - wx);
          const px = wx + Math.cos(ang) * 0.90 * HS;
          const py = wy + Math.sin(ang) * 0.90 * HS;
          E.spiceRain(px, py, CX + 10, CY, t, open, { kind: 'mustard', n: 28, spread: 135 });
          E.handPinch(wx, wy, ang, HS * 0.96, { contents: open > 0.15 ? '#432A14' : null, open });
        }

        /* Beat 3 (2.70..3.95): hand tips small katori of cream urad dal */
        const envU = handEnv(tk, 2.70, 3.95, 0.24);
        if (envU > 0.01) {
          const tip = E.ease(E.seg(tk, 2.90, 3.12)) * (1 - E.ease(E.seg(tk, 3.55, 3.78)));
          const wx = E.lerp(1180, 865 - tip * 18, envU);
          const wy = E.lerp(440, 456, envU);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.02 * HS;
          const by = wy + Math.sin(ang) * 1.02 * HS;
          E.spiceRain(bx - 32, by, CX + 20, CY, t, tip, { kind: 'urad', n: 26, spread: 130 });
          E.handBowl(wx, wy, ang, HS, { contents: '#F0DEA8', texture: 'grains', tip, reach: 1.02, seed: 640 });
        }

        /* Beat 4 (3.90..5.20): hand tips katori of whole ivory cashews */
        const envCa = handEnv(tk, 3.90, 5.20, 0.24);
        if (envCa > 0.01) {
          const tip = E.ease(E.seg(tk, 4.10, 4.32)) * (1 - E.ease(E.seg(tk, 4.78, 5.02)));
          const wx = E.lerp(1180, 860 - tip * 18, envCa);
          const wy = E.lerp(470, 464, envCa);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.02 * HS;
          const by = wy + Math.sin(ang) * 1.02 * HS;
          E.spiceRain(bx - 32, by, CX + 15, CY, t, tip, { kind: 'cashew', n: 10, spread: 120, speed: 1.9 });
          E.handBowl(wx, wy, ang, HS, { contents: '#EFE0BE', texture: 'cashews', tip, reach: 1.02, seed: 760 });
        }

        /* Beat 5 (5.15..6.32): pinching hand flutters fresh green curry leaves */
        const envCu = handEnv(tk, 5.15, 6.32, 0.24);
        if (envCu > 0.01) {
          const open = Math.sin(E.seg(tk, 5.34, 6.08) * Math.PI);
          const sway = Math.sin((tk - 5.15) * 6.2) * 26;
          const wx = E.lerp(1180, 755, envCu);
          const wy = E.lerp(380, 435 + sway, envCu);
          const ang = Math.atan2(CY - wy, CX - wx);
          const px = wx + Math.cos(ang) * 0.90 * HS;
          const py = wy + Math.sin(ang) * 0.90 * HS;
          E.spiceRain(px, py, CX, CY, t, open, { kind: 'curryLeaf', n: 12, spread: 135, speed: 1.9 });
          E.handPinch(wx, wy, ang, HS * 0.96, { contents: open > 0.15 ? '#3A7C28' : null, open });
        }

        /* Beat 6 (6.20..7.55): wooden spatula stirs & toasts the sizzling temper */
        drawStirHand(tk, 6.20, 7.55, P.ghee);
        break;
      }
      case 1: {
        /* Beat A (0..0.95): tip onion + green chilli into pan */
        const envA = handEnv(tk, 0.0, 0.98, 0.24);
        if (envA > 0.01) {
          const tip = E.seg(tk, 0.16, 0.36) * (1 - E.seg(tk, 0.70, 0.90));
          const wx = E.lerp(1200, 935, envA);
          const wy = E.lerp(430, 448, envA);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.05 * HS;
          const by = wy + Math.sin(ang) * 1.05 * HS;
          E.spiceRain(bx - 36, by, CX + 30, CY, t, tip, { kind: 'onion', n: 18, spread: 135 });
          E.handBowl(wx, wy, ang, HS, { contents: '#F2E4DC', texture: 'grains', tip });
        }
        /* Beat B (0.88..2.75): spatula sautés onions & chillies */
        drawStirHand(tk, 0.88, 2.75, '#E2B454');
        break;
      }
      case 2: {
        /* Hand slides in gripping steel kettle handle, pours clear water arc, then exits so rolling boil shines! */
        const envK = handEnv(tk, 0.0, 1.85, 0.30);
        if (envK > 0.01) {
          const tip = E.ease(E.seg(tk, 0.22, 0.48)) * (1 - E.ease(E.seg(tk, 1.25, 1.56)));
          const wx = E.lerp(1260, 918 - tip * 28, envK);
          const wy = E.lerp(470, 472 - tip * 10, envK);
          const ang = Math.atan2(CY - wy, CX - wx);
          const kx = wx + Math.cos(ang) * 1.18 * HS;
          const ky = wy + Math.sin(ang) * 1.18 * HS;
          const spX = kx + Math.cos(ang) * 1.12 * HS;
          const spY = ky + Math.sin(ang) * 1.12 * HS;
          const grow = E.seg(tk, 0.26, 0.56);
          const taper = 1 - E.seg(tk, 1.22, 1.52);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(spX, spY, CX + 15, CY - 6, grow, {
              col: '#CBE5EF', ink: 'rgba(68,118,140,0.48)', w: 13, t, taper, droop: 6,
            });
          }
          E.handKettle(wx, wy, ang, HS, { reach: 1.18 });
        }
        break;
      }
      case 3: {
        /* Beat A (0..1.45): hand tips rava bowl, fine semolina rains into boiling pan */
        const envR = handEnv(tk, 0.0, 1.48, 0.26);
        if (envR > 0.01) {
          const tip = E.ease(E.seg(tk, 0.20, 0.45)) * (1 - E.ease(E.seg(tk, 1.12, 1.38)));
          const sway = Math.sin(tk * 4.5) * 24;
          const wx = E.lerp(1200, 925 - tip * 24, envR);
          const wy = E.lerp(430, 450 + sway * 0.6, envR);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.05 * HS;
          const by = wy + Math.sin(ang) * 1.05 * HS;
          E.spiceRain(bx - 36, by, CX + 35, CY + sway * 0.5, t, tip, {
            kind: 'rava', n: 44, spread: 130, speed: 2.5,
          });
          E.handBowl(wx, wy, ang, HS, { contents: '#EFE0BE', texture: 'rava', tip });
        }
        /* Beat B (1.30..2.75): wooden spatula folds thickening creamy upma */
        drawStirHand(tk, 1.30, 2.75, '#EFE0BE');
        break;
      }
      case 4: {
        /* Beat A (0..1.18): lemon squeeze with bright citrus spritz */
        const envL = handEnv(tk, 0.0, 1.20, 0.24);
        if (envL > 0.01) {
          const sq = Math.sin(E.seg(tk, 0.24, 0.94) * Math.PI);
          const wx = E.lerp(1200, 745, envL);
          const wy = E.lerp(450, 455 + sq * 8, envL);
          const ang = Math.atan2(CY - wy, CX - wx);
          const lx = wx + Math.cos(ang) * 1.05 * HS;
          const ly = wy + Math.sin(ang) * 1.05 * HS;
          if (sq > 0.08) {
            E.lemonSpritz(lx - 18, ly + 8, CX - 10, CY + 10, t, sq, { n: 16 });
          }
          E.handLemon(wx, wy, ang, HS * 0.95, { squeeze: sq });
        }
        /* Beat B (1.05..2.02): pinching hand flutters fresh green coriander */
        const envC = handEnv(tk, 1.05, 2.02, 0.24);
        if (envC > 0.01) {
          const open = Math.sin(E.seg(tk, 1.22, 1.82) * Math.PI);
          const sway = Math.sin((tk - 1.05) * 6.5) * 28;
          const wx = E.lerp(1200, 760, envC);
          const wy = E.lerp(360, 415 + sway, envC);
          const ang = Math.atan2(CY - wy, CX - wx);
          const px = wx + Math.cos(ang) * 0.92 * HS;
          const py = wy + Math.sin(ang) * 0.92 * HS;
          E.spiceRain(px, py, CX, CY, t, open, { kind: 'coriander', n: 16, spread: 135 });
          E.handPinch(wx, wy, ang, HS * 0.94, { contents: open > 0.2 ? '#4E8D2E' : null, open });
        }
        /* Beat C (1.80..2.75): spoon spirals glossy finishing ghee over hot upma */
        const envS = handEnv(tk, 1.80, 2.75, 0.22);
        if (envS > 0.01) {
          const k = E.seg(tk, 1.85, 2.65);
          const a = -0.8 + k * 1.75 * E.TAU;
          const rad = IR * 0.82 * (0.14 + k * 0.56);
          const tx = CX + Math.cos(a) * rad;
          const ty = CY + Math.sin(a) * rad;
          const wx = E.lerp(1200, 965, envS);
          const wy = E.lerp(510, 480 + Math.sin(a) * 35, envS);
          const ang = Math.atan2(ty - wy, tx - wx);
          const dist = Math.hypot(tx - wx, ty - wy);
          E.handSpoon(wx, wy, ang, HS * 0.96, { reach: dist / (HS * 0.96), coat: P.ghee });
        }
        break;
      }
    }
  }

  /* --------------------------------------------------------- the serve */

  function drawServe(t, cur) {
    const c = E.ctx;
    const arrive = E.easeOut(E.seg(cur.tk, 0.42, 1.25));
    if (arrive <= 0.005) return;

    const px = CX - 42 + (1 - arrive) * 1160;
    const py = CY + 12;
    const push = 1 + 0.042 * E.ease(E.seg(cur.tk, 1.25, 4.0));

    c.save();
    c.translate(CX, CY + 6);
    c.scale(push, push);
    c.translate(-CX, -(CY + 6));

    /* Side stainless katori of fresh coconut chutney ("hot, with chutney"!) */
    const chutArrive = E.backOut(E.seg(cur.tk, 0.72, 1.48));
    if (chutArrive > 0.01) {
      const chX = 875 + (1 - chutArrive) * 320;
      const chY = 278;
      E.chutneyBowl(chX, chY, 108, {});
    }

    E.plateTop(px, py, PR, { seed: 460 });

    const img = E.IMG && E.IMG.upma_dish;
    const rad = PR * 0.72;

    if (!img) {
      E.upmaBed(px, py, rad, { appear: 1, glossy: 0.7, seed: 1120 });
      E.rava(px, py, rad * 0.85, { n: 220, size: 4.5, appear: 1, seed: 1130 });
    } else {
      /* Rich contact shadow grounding the katori-molded upma dome onto the plate well */
      E.softShadow(px + 6, py + 14, rad * 1.08, rad * 1.04, 0.44);

      c.save();
      c.beginPath();
      c.arc(px, py, rad, 0, E.TAU);
      c.clip();
      /* Zoom cleanly into the katori-molded upma dome so no outer slate edge shows */
      const imgRad = rad * 1.18;
      c.drawImage(img, px - imgRad, py - imgRad, imgRad * 2, imgRad * 2);

      /* Natural dome shading & seamless seating into the stoneware plate well */
      const vg = c.createRadialGradient(
        px - rad * 0.20, py - rad * 0.24, rad * 0.42,
        px, py, rad);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.76, 'rgba(42,26,10,0.12)');
      vg.addColorStop(1, 'rgba(20,12,4,0.48)');
      c.fillStyle = vg;
      c.fillRect(px - rad, py - rad, rad * 2, rad * 2);

      /* Warm specular studio light sweep across the hot upma */
      const k = E.seg(cur.tk, 1.55, 2.65);
      if (k > 0 && k < 1) {
        const sx = px - rad * 1.6 + k * rad * 3.2;
        const sg = c.createLinearGradient(sx - rad * 0.5, py - rad, sx + rad * 0.5, py + rad);
        sg.addColorStop(0, 'rgba(255,250,235,0)');
        sg.addColorStop(0.5, 'rgba(255,250,235,0.20)');
        sg.addColorStop(1, 'rgba(255,250,235,0)');
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = sg;
        c.fillRect(px - rad, py - rad, rad * 2, rad * 2);
        c.globalCompositeOperation = 'source-over';
      }
      c.restore();

      /* Soft upper-left rim highlight on the upma dome */
      c.save();
      c.beginPath();
      c.arc(px, py, rad * 0.992, -2.55, -0.75);
      c.lineWidth = 2.4;
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(255,248,228,0.28)';
      c.stroke();
      c.restore();
    }

    /* Fresh lemon wedge resting cleanly on the ceramic rim */
    const gar = E.backOut(E.seg(cur.tk, 1.25, 1.85));
    if (gar > 0.01) {
      E.lemonWedge(
        px + Math.cos(2.22) * PR * 0.79,
        py + Math.sin(2.22) * PR * 0.79,
        44 * gar, 2.22
      );
    }

    /* Gentle curling hot steam off the served upma */
    E.steamTop(px, py - 10, rad * 0.76, t, { n: 8, alpha: 0.26 * arrive, speed: 0.30, seed: 1220 });

    c.restore();
  }

  /* ----------------------------------------------------- the shot */

  function draw(t) {
    E.woodTop();

    const inCooking = t >= INTRO;
    const tt = Math.max(0, t - INTRO);
    const cur = stepAt(tt);
    const serving = inCooking && cur.k === 5;
    const panLeave = serving ? E.easeIn(E.seg(cur.tk, 0, 0.62)) : 0;

    const camZoom = !inCooking
      ? 1.0
      : serving
        ? 1.0
        : 1.0 + 0.018 * Math.sin(tt * 0.45) + (cur.k === 2 ? 0.016 * E.seg(cur.tk, 0.8, 1.8) : 0);

    E.camBegin(E.W / 2, E.H / 2, camZoom, 0);
    E.tableAccents({ slide: panLeave });

    if (!inCooking) {
      E.burnerTop(CX, CY, R, { t, flame: 0.25 });
      E.kadhai(CX, CY, R, { seed: 400 });
      E.camEnd();

      E.cookingHeader({
        title: 'RAVA UPMA',
        titleAlpha: E.seg(t, 0.0, 0.35),
      });
      E.ingredientCard(t, {
        duration: INTRO,
        badge: 'PARAM KISAN KITCHEN',
        heading: 'INGREDIENTS',
        sub: 'Serves 2 · 12 mins · 5 easy steps',
        list: LIST,
        cols: 3,
      });
      return;
    }

    if (serving) {
      if (panLeave < 1) drawPan(t, tt, cur, -panLeave * 1160);
      drawServe(t, cur);
    } else {
      drawPan(t, tt, cur, 0);
      drawHand(t, cur);
    }

    E.camEnd();

    /* ---- Screen-space editorial UI ---- */
    const bar = STEPS[cur.k];
    const barAmount = cur.k === 0 ? step1Subtitle(cur.tk) : bar.amount;
    const barA = E.easeOut(E.seg(cur.tk, 0, 0.25));
    const overallProg = serving
      ? (5 + E.seg(cur.tk, 0, 2.0)) / STEPS.length
      : (cur.k + E.clamp(cur.tk / cur.dur, 0, 1)) / STEPS.length;

    E.stepBar({
      y: BAR_Y, label: bar.label, amount: barAmount,
      n: cur.k + 1, total: STEPS.length, alpha: barA, progress: overallProg,
    });

    const titleOut = 1 - E.seg(tt, 1.5, 2.2);
    const readyIn = serving ? E.seg(cur.tk, 1.65, 2.25) : 0;
    if (readyIn > 0.01) {
      E.cookingHeader({ title: 'UPMA READY', titleAlpha: readyIn, celebrate: true });
    } else if (titleOut > 0.01) {
      E.cookingHeader({ title: 'RAVA UPMA', titleAlpha: titleOut });
    } else {
      E.cookingHeader({ title: null });
    }
  }

  E.scene = {
    name: 'cook002',
    size: { w: 1080, h: 1080 },
    duration: INTRO + TOTAL_COOK,
    shots: [
      { t0: 0.0, t1: INTRO + TOTAL_COOK, draw },
    ],
  };
})();
