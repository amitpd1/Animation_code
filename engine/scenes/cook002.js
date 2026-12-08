/* =============================================================================
   scenes/cook002.js — "Rava upma in five steps, served"
   -----------------------------------------------------------------------------
   A 20.6-second, square (1080 x 1080) top-down recipe, silent.

      0.0 - 2.6   intro · dish name, then the ingredient card (2 s)
      2.6 - 5.4   1 · temper            (ghee, cashews, mustard, urad, curry leaf)
      5.4 - 8.2   2 · onion             (onion, green chilli, ginger)
      8.2 - 11.0  3 · water             (kettle pours, the pan comes to a boil)
     11.0 - 13.8  4 · rava in           (semolina rains in and drinks the water)
     13.8 - 16.6  5 · finish            (lemon, coriander, a spoon of ghee)
     16.6 - 20.6  6 · serve             (pan slides off, plate slides in)

   Pure function of time. Kit: engine/kitchen.js.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;
  const FONT = '"Segoe UI", system-ui, -apple-system, Arial, sans-serif';

  const CX = 540, CY = 500, R = 330;   // the pan
  const IR = R * 0.868;                // its cooking surface
  const PR = 316;                      // the serving plate
  const INTRO = 2.6;                   // dish name + ingredient card
  const STEP = 2.8;
  const SERVE_T = 5 * STEP;            // 14.0 s after the intro
  const BAR_Y = 920;

  /* Hand position: enters from the right, at the height of the pan's centre. */
  const WX = 1000, WY = 470, HS = 100;

  const STEPS = [
    { label: 'Temper', amount: 'ghee, cashew' },
    { label: 'Onion', amount: '1, with chilli' },
    { label: 'Water', amount: '3 cups' },
    { label: 'Rava in', amount: '1 cup' },
    { label: 'Finish', amount: 'lemon + ghee' },
    { label: 'Serve', amount: 'hot, with chutney' },
  ];

  /* The ingredient card: kind for the icon, name, quantity. */
  const LIST = [
    ['rava', 'RAVA', '1 cup'], ['water', 'WATER', '3 cups'],
    ['onion', 'ONION', '1 medium'], ['chilli', 'GREEN CHILLI', '1'],
    ['ginger', 'GINGER', '1 inch'], ['mustard', 'MUSTARD', '1 tsp'],
    ['urad', 'URAD DAL', '1 tsp'], ['leaf', 'CURRY LEAF', '1 sprig'],
    ['cashew', 'CASHEW', '8'], ['ghee', 'GHEE', '2 tbsp'],
    ['lemon', 'LEMON', '1'], ['salt', 'SALT', 'to taste'],
  ];

  /** Which step is on, and how far into it. Step 6 is the serve beat. */
  function stepAt(tt) {
    if (tt >= SERVE_T) return { k: 5, tk: tt - SERVE_T };
    const k = Math.floor(tt / STEP);
    return { k, tk: tt - k * STEP };
  }

  /** How far step j has got into the pan. Earlier steps are full; the current one builds. */
  function built(j, cur, d) {
    if (j < cur.k) return 1;
    if (j > cur.k) return 0;
    return E.easeOut(E.seg(cur.tk, 0.0, d));
  }

  /** Direction from a hand at (x, y) toward the middle of the pan. */
  function toPan(x, y) {
    return Math.atan2(CY - y, CX - x);
  }

  /** Semolina falling from a bowl lip into the pan: a stream of granules. */
  function ravaFall(x0, y0, x1, y1, t, k) {
    if (k <= 0.01) return;
    const c = E.ctx;
    const n = 40;
    for (let i = 0; i < n; i++) {
      const ph = E.frac(t * 2.1 + i / n);
      const f = Math.pow(ph, 1.5) * k;
      const px = E.lerp(x0, x1, f) + Math.sin(ph * 7 + i) * 7;
      const py = E.lerp(y0, y1, f);
      const s = 3.0 + E.hash(1500 + i) * 2.4;
      c.save();
      c.translate(px, py);
      c.rotate(ph * 6 + i);
      E.poly([
        [-s, -s * 0.5], [s * 0.7, -s * 0.8], [s, s * 0.4], [-s * 0.6, s * 0.8],
      ], {
        fill: E.hash(1540 + i) < 0.3 ? '#DCC08A' : '#F6EBD3',
        ink: 'rgba(140,112,74,0.30)', lw: 0.6,
        seed: 1560 + i, smooth: false, amp: 0.2,
      });
      c.restore();
    }
  }

  /* ---------------------------------------------------------- the intro */

  /** The dish name, then the ingredient card, for two seconds before the cooking starts. */
  function drawIntro(t) {
    const c = E.ctx;
    const card = E.seg(t, 0.35, 0.80) * (1 - E.seg(t, 2.25, INTRO));
    if (card > 0.01) {
      c.save();
      c.globalAlpha = card;
      E.rr(90, 140, 900, 826, 34, {
        fill: 'rgba(247,243,233,0.97)', ink: 'rgba(60,40,18,0.35)', seed: 9300,
      });
      c.font = `800 46px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = P.ink;
      c.fillText('INGREDIENTS', 540, 232);
      c.font = `600 26px ${FONT}`;
      c.fillStyle = '#8A6230';
      c.fillText('serves 2', 540, 274);
      c.restore();

      LIST.forEach(([kind, name, qty], i) => {
        const col = i % 3, row = Math.floor(i / 3);
        const x = 240 + col * 300;
        const y = 330 + row * 165;
        const pop = E.backOut(E.seg(t, 0.55 + i * 0.05, 0.85 + i * 0.05));
        if (pop <= 0.01) return;
        c.save();
        c.globalAlpha = card * E.clamp(pop, 0, 1);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        /* the chilli is drawn taller than the others, so it sits a little lower */
        E.ingredient(kind, x, y + (kind === 'chilli' ? 14 : 0), 84 * Math.max(0.2, pop));
        c.font = `800 25px ${FONT}`;
        c.fillStyle = P.ink;
        c.fillText(name, x, y + 80);
        c.font = `600 22px ${FONT}`;
        c.fillStyle = '#8A6230';
        c.fillText(qty, x, y + 104);
        c.restore();
      });
    }

    const na = E.seg(t, 0.0, 0.45);
    if (na > 0.01) {
      c.save();
      c.globalAlpha = na;
      c.font = `800 96px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = P.ink;
      c.fillText('UPMA', E.W / 2 + 60, 92);
      c.restore();
    }
  }

  /* ----------------------------------------------------------- the pan */

  function drawPan(t, cur, dx) {
    const c = E.ctx;
    const b0 = built(0, cur, 1.2);
    const b1 = built(1, cur, 1.2);
    const b2 = built(2, cur, 1.7);
    const b3 = built(3, cur, 1.7);
    const b4 = built(4, cur, 1.3);

    c.save();
    c.translate(dx, 0);
    E.kadhai(CX, CY, R, { seed: 400 });

    E.panClip(CX, CY, IR, () => {
      if (b0 > 0.01) {
        /* the ghee is a puddle, not a pan fill */
        E.panFill(CX, CY, IR, { fill: P.ghee, level: 0.40 * b0, seed: 300, alpha: 0.92 });
      }

      /* the water: a pale, clear pool, not a sheet of foam */
      const wat = b2 * (1 - b3);
      if (wat > 0.01) {
        E.panFill(CX, CY, IR, {
          fill: P.water, level: 0.80 * wat, seed: 310, alpha: 0.78,
        });
      }

      /* the rava: a cream mass with the granules that give it texture */
      if (b3 > 0.01) {
        E.panFill(CX, CY, IR, { fill: '#E9D7B2', level: 0.84 * b3, seed: 320, alpha: 0.96 });
        E.rava(CX, CY, IR * 0.84, { n: 900, size: 4.8, appear: b3, seed: 820, spread: 0.86 });
      }

      /* the temper sits on top of the bed, so it never disappears under it */
      if (b0 > 0.01) {
        E.cashews(CX, CY, IR, {
          n: 13, size: 34, appear: b0, seed: 760, spread: 0.74,
        });
        E.grains(CX, CY, IR, {
          n: 150, size: 4.0, fill: '#4A3119', appear: b0, seed: 620, spread: 0.82, gloss: true,
        });
        E.grains(CX, CY, IR, {
          n: 120, size: 3.6, fill: '#EFDCA8', appear: b0, seed: 640, spread: 0.80,
        });
        E.curryLeaves(CX, CY, IR, {
          n: 16, size: 40, appear: b0, seed: 660, spread: 0.78,
        });
      }

      if (b1 > 0.01) {
        E.chunks(CX, CY, IR, {
          n: 44, size: 40, fill: P.onion, appear: b1, seed: 720, spread: 0.72,
        });
        E.grains(CX, CY, IR, {
          n: 22, size: 7.4, fill: '#4E8A2E', appear: b1, seed: 740, spread: 0.70,
        });
        E.grains(CX, CY, IR, {
          n: 16, size: 6.0, fill: '#E2C88F', appear: b1, seed: 750, spread: 0.66,
        });
      }

      if (b4 > 0.01) {
        E.flecks(CX, CY, IR, {
          n: 48, size: 24, appear: b4, seed: 900, spread: 0.72,
        });
        /* the last spoon of ghee melts over the top */
        E.panFill(CX, CY, IR, {
          fill: P.ghee, level: 0.30 * b4, seed: 330, alpha: 0.28,
        });
        E.sheen(CX, CY, IR * 0.80, { alpha: 0.30 * b4 });
      }
    });

    c.restore();

    /* steam while the water comes to a boil and while the rava drinks it */
    if (cur.k === 2 || cur.k === 3) {
      E.steamTop(CX, CY, IR * 0.88, t, { n: 7, alpha: 0.20, speed: 0.36 });
    }
  }

  /* ---------------------------------------------------------- the hands */

  function drawHand(cur) {
    switch (cur.k) {
      case 0: {
        /* a bowl of ghee tipped into the pan */
        const ang = toPan(WX, WY);
        const bx = WX + Math.cos(ang) * 1.15 * HS;
        const by = WY + Math.sin(ang) * 1.15 * HS;
        E.pourStream(bx - 50, by, CX + 90, CY - 30, E.clamp(cur.tk / 0.9, 0, 1), {
          col: P.ghee, w: 14,
        });
        E.handBowl(WX, WY, ang, HS, { contents: P.ghee, bowlFill: '#D9B56A' });
        break;
      }
      case 1: {
        /* the spoon folds the onion through the temper */
        const ang = toPan(WX, WY) + Math.sin(cur.tk * 5) * 0.06;
        E.handSpoon(WX, WY, ang, HS, { reach: 2.10 });
        break;
      }
      case 2: {
        /* a steel kettle pours the water */
        const ang = toPan(WX, WY);
        E.kettleTop(WX, WY, ang, HS);
        const tx = WX + Math.cos(ang) * 1.05 * HS;
        const ty = WY + Math.sin(ang) * 1.05 * HS - 0.18 * HS * 0.85;
        E.pourStream(tx, ty, CX + 40, CY - 20, E.clamp(cur.tk / 1.0, 0, 1), {
          col: P.water, w: 12, ink: 'rgba(70,110,124,0.45)',
        });
        break;
      }
      case 3: {
        /* the rava bowl, tipped, and the semolina raining into the pan */
        const ang = toPan(WX, WY);
        const bx = WX + Math.cos(ang) * 1.15 * HS;
        const by = WY + Math.sin(ang) * 1.15 * HS;
        const k = E.clamp(cur.tk / 1.3, 0, 1);
        ravaFall(bx - 52, by - 4, CX + 120, CY - 60, cur.tk, k);
        E.handBowl(WX, WY, ang, HS, { contents: '#EFE0BE', bowlFill: '#E6D3AE' });
        break;
      }
      case 4: {
        E.handLemon(WX, WY, toPan(WX, WY), 90);
        break;
      }
    }
  }

  /* --------------------------------------------------------- the serve */

  /**
   * The serve beat: the pan leaves, the plate arrives, and the finished upma is
   * the real photograph in assets/upma_dish.jpg, seated in the plate's well.
   */
  function drawServe(cur) {
    const c = E.ctx;
    const arrive = E.easeOut(E.seg(cur.tk, 0.45, 1.20));
    const px = CX + (1 - arrive) * 1150;
    const py = CY;

    /* once it has landed, the camera keeps easing in on the plate */
    const push = 1 + 0.035 * E.seg(cur.tk, 2.9, 4.0);
    c.save();
    c.translate(px, py);
    c.scale(push, push);
    c.translate(-px, -py);

    E.plateTop(px, py, PR, { seed: 460 });

    const img = E.IMG && E.IMG.upma_dish;
    const dish = E.backOut(E.seg(cur.tk, 1.10, 1.90));

    if (!img || dish <= 0.01) {
      /* no photograph available (e.g. a bare studio.html preview): a plain heap */
      if (dish > 0.01) {
        E.rava(px, py, PR * 0.5, {
          n: 260, size: 6, appear: dish, seed: 1120, spread: 0.9,
        });
      }
      c.restore();
      return;
    }

    const rad = PR * 0.735 * dish;

    /* the food sits in the well: a shadow under its rim */
    E.softShadow(px + 5, py + 12, rad * 1.04, rad * 0.98, 0.34);

    c.save();
    c.beginPath();
    c.arc(px, py, rad, 0, E.TAU);
    c.clip();

    c.drawImage(img, px - rad, py - rad, rad * 2, rad * 2);

    /* seat the photo: darken its rim so it melts into the plate */
    const vg = c.createRadialGradient(
      px - rad * 0.22, py - rad * 0.28, rad * 0.30,
      px, py, rad);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.80, 'rgba(60,40,16,0.10)');
    vg.addColorStop(1, 'rgba(44,28,10,0.46)');
    c.fillStyle = vg;
    c.fillRect(px - rad, py - rad, rad * 2, rad * 2);

    /* once it has landed, one soft sweep of light across the dish */
    const k = E.seg(cur.tk, 2.05, 2.95);
    if (k > 0 && k < 1) {
      const sx = px - rad * 1.6 + k * rad * 3.2;
      const sg = c.createLinearGradient(sx - rad * 0.5, py - rad, sx + rad * 0.5, py + rad);
      sg.addColorStop(0, 'rgba(255,250,235,0)');
      sg.addColorStop(0.5, 'rgba(255,250,235,0.16)');
      sg.addColorStop(1, 'rgba(255,250,235,0)');
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = sg;
      c.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();

    /* a warm rim where the food meets the porcelain */
    c.save();
    c.beginPath();
    c.arc(px, py, rad * 0.995, 0, E.TAU);
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(255,246,224,0.38)';
    c.stroke();
    c.restore();

    /* two lemon wedges on the porcelain, so "with lemon" is on the plate */
    const lem = E.backOut(E.seg(cur.tk, 2.0, 2.6));
    if (lem > 0.01) {
      for (const a of [-1.05, 2.10]) {
        E.lemonWedge(
          px + Math.cos(a) * PR * 0.795,
          py + Math.sin(a) * PR * 0.795,
          44 * lem, a
        );
      }
    }

    c.restore();
  }

  /* ----------------------------------------------------- the shot */

  /** The brand mark, a small white card in the top-left corner, behind everything. */
  function drawLogo() {
    const img = E.IMG && E.IMG.param_logo;
    if (!img) return;
    const c = E.ctx;
    const h = 118, w = h * (img.naturalWidth / img.naturalHeight);
    const x = 40, y = 40;
    c.save();
    c.globalAlpha = 0.94;
    c.shadowColor = 'rgba(30,18,6,0.35)';
    c.shadowBlur = 14;
    c.shadowOffsetY = 4;
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.roundRect(x - 10, y - 10, w + 20, h + 20, 12);
    c.fill();
    c.shadowColor = 'transparent';
    c.drawImage(img, x, y, w, h);
    c.restore();
  }

  function draw(t) {
    const c = E.ctx;

    E.woodTop();
    drawLogo();

    if (t < INTRO) {
      drawIntro(t);
      return;
    }

    const tt = t - INTRO;
    const cur = stepAt(tt);
    const serving = cur.k === 5;

    if (serving) {
      /* the pan slides off to the left, then the plate comes in from the right */
      const leave = E.easeIn(E.seg(cur.tk, 0, 0.60));
      if (leave < 1) drawPan(t, cur, -leave * 1100);
      drawServe(cur);
    } else {
      drawPan(t, cur, 0);
      drawHand(cur);
    }

    /* ---- step bar, title ------------------------------------------------- */
    const bar = STEPS[cur.k];
    const barA = E.clamp(cur.tk / 0.25, 0, 1);
    E.stepBar({
      y: BAR_Y, label: bar.label, amount: bar.amount,
      n: cur.k + 1, total: STEPS.length, alpha: barA,
    });

    const ta = 1 - E.seg(tt, 1.9, 2.6);
    if (ta > 0.01) {
      c.save();
      c.globalAlpha = ta;
      c.font = `800 96px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = P.ink;
      c.fillText('UPMA', E.W / 2 + 60, 92);
      c.restore();
    }

    const sa = E.seg(tt, SERVE_T + 2.2, SERVE_T + 2.9);
    if (sa > 0.01) {
      c.save();
      c.globalAlpha = sa;
      c.font = `800 96px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = P.ink;
      c.fillText('UPMA READY', E.W / 2 + 60, 92);
      c.restore();
    }
  }

  E.scene = {
    name: 'cook002',
    size: { w: 1080, h: 1080 },
    duration: INTRO + SERVE_T + 4.0,
    shots: [
      { t0: 0.0, t1: INTRO + SERVE_T + 4.0, draw },
    ],
  };
})();
