/* =============================================================================
   scenes/cook001.js — "Poha in five steps, served"
   -----------------------------------------------------------------------------
   An 18-second, square (1080 x 1080) top-down recipe, silent. A black pan sits
   on a wooden table, hands enter from the frame edge, a step bar runs under the
   pan. Five steps build the dish in the pan; then the pan slides away and the
   finished poha is served on a plate with lemon wedges and coriander.

     0.0 - 2.8   1 · heat ghee           (hand pours from a bowl)
     2.8 - 5.6   2 · mustard, curry leaf (spoon stirs, seeds pop)
     5.6 - 8.4   3 · onion               (slices slide in)
     8.4 - 11.2  4 · poha + turmeric     (spoon folds the flakes)
    11.2 - 14.0  5 · lemon, coriander    (lemon squeeze, herbs)
    14.0 - 18.0  6 · serve              (pan slides off, plate slides in)

   Pure function of time. Kit: engine/kitchen.js.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;

  const CX = 540, CY = 500, R = 330;   // the pan
  const IR = R * 0.868;                // its cooking surface
  const PR = 316;                      // the serving plate
  const STEP = 2.8;
  const SERVE_T = 5 * STEP;            // 14.0 s
  const BAR_Y = 920;

  /* Hand position: enters from the right, at the height of the pan's centre. */
  const WX = 1000, WY = 470, HS = 100;

  const STEPS = [
    { label: 'Heat ghee', amount: '2 tbsp' },
    { label: 'Temper', amount: '1 tsp mustard' },
    { label: 'Onion', amount: '1 medium' },
    { label: 'Poha + spice', amount: '2 cups' },
    { label: 'Finish', amount: '1 lemon' },
    { label: 'Serve', amount: 'hot, with lemon' },
  ];

  /** Which step is on, and how far into it. Step 6 is the serve beat. */
  function stepAt(t) {
    if (t >= SERVE_T) return { k: 5, tk: t - SERVE_T };
    const k = Math.floor(t / STEP);
    return { k, tk: t - k * STEP };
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

  /* ----------------------------------------------------------- the pan */

  function drawPan(t, cur, dx) {
    const c = E.ctx;
    const b0 = built(0, cur, 1.4);
    const b1 = built(1, cur, 1.2);
    const b2 = built(2, cur, 1.4);
    const b3 = built(3, cur, 1.4);
    const b4 = built(4, cur, 1.2);

    c.save();
    c.translate(dx, 0);
    E.kadhai(CX, CY, R, { seed: 400 });

    E.panClip(CX, CY, IR, () => {
      if (b0 > 0.01) {
        /* two tablespoons is a puddle, not a full pan */
        E.panFill(CX, CY, IR, { fill: P.ghee, level: 0.44 * b0, seed: 300, alpha: 0.90 });
      }
      if (b1 > 0.01) {
        E.grains(CX, CY, IR, {
          n: 220, size: 4.4, fill: '#4A3119', appear: b1, seed: 620, spread: 0.80, gloss: true,
        });
        E.curryLeaves(CX, CY, IR, {
          n: 22, size: 44, appear: b1, seed: 640, spread: 0.78,
        });
      }
      if (b3 > 0.01) {
        E.flakes(CX, CY, IR, {
          n: 760, size: 22, appear: b3, seed: 820, spread: 0.90,
        });
        E.powder(CX, CY, IR, {
          n: 360, size: 2.6, fill: P.turmeric, appear: b3, seed: 860, spread: 0.78, alpha: 0.9,
        });
      }
      /* the onion goes on top of the poha, or it vanishes under it */
      if (b2 > 0.01) {
        E.chunks(CX, CY, IR, {
          n: 46, size: 42, fill: P.onion, appear: b2, seed: 720, spread: 0.72,
        });
      }
      if (b4 > 0.01) {
        E.flecks(CX, CY, IR, {
          n: 56, size: 26, appear: b4, seed: 900, spread: 0.74,
        });
        E.sheen(CX, CY, IR * 0.9, { alpha: 0.22 * b4 });
      }
      /* the stove is on: seeds jump while the oil is hot */
      if (cur.k >= 1 && cur.k <= 3) {
        E.splutter(CX, CY, IR * 0.8, t, { n: 6, size: 3, seed: 870 + cur.k * 10 });
      }
    });
    c.restore();
  }

  /* ----------------------------------------------------- the hands */

  function drawHand(cur) {
    switch (cur.k) {
      case 0: {
        /* a bowl of ghee tipped into the pan */
        const ang = toPan(WX, WY);
        const bx = WX + Math.cos(ang) * 1.15 * HS;
        const by = WY + Math.sin(ang) * 1.15 * HS;
        E.pourStream(bx - 50, by, CX + 80, CY - 40, E.clamp(cur.tk / 0.9, 0, 1), {
          col: P.ghee, w: 14,
        });
        E.handBowl(WX, WY, ang, HS, { contents: P.ghee, bowlFill: '#D9B56A' });
        break;
      }
      case 1: case 2: case 3: {
        /* the spoon stirs; a small wobble so the hand is never still */
        const ang = toPan(WX, WY) + Math.sin(cur.tk * 5) * 0.06;
        E.handSpoon(WX, WY, ang, HS, { reach: 2.10 });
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
   * The serve beat: the pan leaves, the plate arrives, and the finished poha is
   * the real photograph in assets/poha_dish.jpg, seated in the plate's well.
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

    const img = E.IMG && E.IMG.poha_dish;
    const dish = E.backOut(E.seg(cur.tk, 1.10, 1.90));

    if (!img || dish <= 0.01) {
      /* no photograph available (e.g. a bare studio.html preview): a plain heap */
      if (dish > 0.01) {
        E.flakes(px, py, PR * 0.5, {
          n: 200, size: 26, appear: dish, seed: 1120, spread: 0.9,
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
    vg.addColorStop(0.80, 'rgba(70,36,8,0.10)');
    vg.addColorStop(1, 'rgba(52,26,5,0.46)');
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
    const cur = stepAt(t);
    const serving = cur.k === 5;
    const c = E.ctx;

    E.woodTop();
    drawLogo();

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

    const ta = 1 - E.seg(t, 1.9, 2.6);
    if (ta > 0.01) {
      c.save();
      c.globalAlpha = ta;
      c.font = '800 110px "Segoe UI", system-ui, -apple-system, Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = P.ink;
      c.fillText('POHA', E.W / 2, 92);
      c.restore();
    }

    const sa = E.seg(t, SERVE_T + 2.2, SERVE_T + 2.9);
    if (sa > 0.01) {
      c.save();
      c.globalAlpha = sa;
      c.font = '800 110px "Segoe UI", system-ui, -apple-system, Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = P.ink;
      c.fillText('POHA READY', E.W / 2, 92);
      c.restore();
    }
  }

  E.scene = {
    name: 'cook001',
    size: { w: 1080, h: 1080 },
    duration: 18.0,
    shots: [
      { t0: 0.0, t1: 18.0, draw },
    ],
  };
})();
