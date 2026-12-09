/* =============================================================================
   scenes/_assets.js — the cooking kit, laid out for inspection
   -----------------------------------------------------------------------------
   Not a video. Four one-second pages, each a labelled grid of one family of
   kitchen assets, so every primitive in engine/kitchen.js can be checked by eye:

     0.0 - 1.0   1 · set and vessels   (hob, kadhai, tawa, pans, bowl, plate...)
     1.0 - 2.0   2 · ingredients       (18 icons, one per kind)
     2.0 - 3.0   3 · utensils, hands, effects
     3.0 - 4.0   4 · fire, pour, UI    (ghee, pour stream, timer card, step bar)

   Render a page with:  node render.mjs --scene=_assets --still=0.5
   or a contact sheet:  node render.mjs --scene=_assets --sheet=0.5,1.5,2.5,3.5
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;
  const FONT = '"Segoe UI", system-ui, -apple-system, Arial, sans-serif';

  /** pill — a cream label card with ink text, readable over wood or paper. */
  function pill(x, y, text, size) {
    const c = E.ctx;
    size = size || 34;
    c.font = `800 ${size}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const w = c.measureText(text).width + 36;
    const h = size + 18;
    E.rr(x - w / 2, y - h / 2, w, h, h / 2, {
      fill: 'rgba(247,243,233,0.92)', ink: null, seed: 9100 + Math.round(x),
    });
    c.fillStyle = P.ink;
    c.fillText(text, x, y + 1);
  }

  function title(text) {
    pill(540, 92, text, 52);
  }

  /* ----------------------------------------------------------- page 1 */
  function page1(t) {
    E.woodTop();
    E.hobTop(60, 130, 420, 380, { glow: 1 });
    pill(270, 560, 'HOB', 30);

    E.kadhai(780, 320, 170, { seed: 400 });
    pill(780, 540, 'KADHAI', 30);

    E.tawa(230, 850, 150, { seed: 430 });
    pill(230, 1040, 'TAWA', 30);

    E.saucepan(600, 850, 140, { seed: 440 });
    pill(600, 1040, 'SAUCEPAN', 30);

    E.bowlTop(930, 850, 95, { seed: 450, contents: P.poha });
    pill(930, 1000, 'BOWL', 30);

    E.plateTop(230, 1250, 150, { seed: 460 });
    pill(230, 1425, 'PLATE', 30);

    E.lidTop(560, 1250, 150, { seed: 470 });
    pill(560, 1425, 'LID', 30);

    E.boardTop(720, 1100, 300, 250, { seed: 480 });
    pill(870, 1400, 'BOARD', 30);

    E.sieveTop(230, 1660, 130, { seed: 490 });
    pill(230, 1830, 'SIEVE', 30);

    E.kettleTop(560, 1660, -0.35, 110);
    pill(560, 1830, 'KETTLE', 30);

    E.chutneyBowl(890, 1660, 96, {});
    pill(890, 1830, 'CHUTNEY', 30);

    title('1 · SET & VESSELS');
  }

  /* ----------------------------------------------------------- page 2 */
  const INGREDIENTS = [
    ['mustard', 'MUSTARD'], ['urad', 'URAD DAL'], ['peanut', 'PEANUT'], ['cashew', 'CASHEW'],
    ['leaf', 'CURRY LEAF'], ['chilli', 'CHILLI'], ['onion', 'ONION'], ['tomato', 'TOMATO'],
    ['ginger', 'GINGER'], ['garlic', 'GARLIC'], ['coriander', 'CORIANDER'], ['lemon', 'LEMON'],
    ['turmeric', 'TURMERIC'], ['salt', 'SALT'], ['sugar', 'SUGAR'], ['ghee', 'GHEE'],
    ['poha', 'POHA'], ['rava', 'RAVA'], ['water', 'WATER'],
  ];
  const COLS = [145, 415, 685, 955];
  const ROWS = [300, 560, 820, 1080, 1340];

  function page2() {
    INGREDIENTS.forEach(([kind, label], i) => {
      const x = COLS[i % 4];
      const y = ROWS[Math.floor(i / 4)];
      E.ingredient(kind, x, y, 170);
      pill(x, y + 108, label, 26);
    });
    title('2 · INGREDIENTS');
  }

  /* ----------------------------------------------------------- page 3 */
  function page3(t) {
    E.woodTop();

    E.handTop(180, 700, 150, { sleeveLen: 1.15 });
    pill(180, 1010, 'HAND', 30);

    E.handSpoon(540, 560, Math.PI / 2, 150, { sleeveLen: 1.15 });
    pill(540, 1010, 'HAND + SPOON', 30);

    E.handBowl(900, 560, Math.PI / 2, 150, { contents: P.poha, sleeveLen: 1.15 });
    pill(900, 1010, 'HAND + BOWL', 30);

    E.woodSpatula(180, 1200, 0, 260, 110, { coat: P.turmeric });
    pill(310, 1300, 'WOOD SPATULA', 30);

    E.ladleTop(640, 1200, 0, 300, 150);
    pill(790, 1300, 'LADLE', 30);

    E.steamTop(180, 1560, 130, t);
    pill(180, 1740, 'STEAM', 30);

    E.bubbles(540, 1560, 120, t, { size: 16 });
    pill(540, 1740, 'BUBBLES', 30);

    E.sizzle(880, 1560, 110, t, {});
    E.splutter(880, 1560, 110, t, {});
    pill(880, 1740, 'SIZZLE + SPLUTTER', 30);

    title('3 · UTENSILS, HANDS, EFFECTS');
  }

  /* ----------------------------------------------------------- page 4 */
  function page4(t, tt) {
    E.woodTop();

    const r = 200, cx = 540, cy = 600;
    E.kadhai(cx, cy, r, { seed: 400 });
    E.panClip(cx, cy, r * 0.868, () => {
      E.panFill(cx, cy, r * 0.868, { fill: P.ghee, level: 0.55, seed: 300 });
    });
    pill(cx, 210, 'KADHAI + GHEE', 30);

    E.pourStream(160, 300, 470, 520, E.clamp(tt / 0.7, 0, 1), { col: P.ghee, w: 12 });

    E.timerCard(E.backOut(E.seg(tt, 0.2, 0.7)), { x: cx, y: 1000, big: 'simmer', small: '5 minutes' });
    pill(cx, 1200, 'TIMER CARD', 30);

    E.stepBar({ y: 1330, label: 'Heat the ghee', amount: '2 tbsp', n: 1, total: 5 });
    pill(cx, 1290, 'STEP BAR', 30);

    title('4 · FIRE, POUR, UI');
  }

  E.scene = {
    name: '_assets',
    duration: 4.0,
    shots: [
      { t0: 0.0, t1: 1.0, draw: (t) => page1(t) },
      { t0: 1.0, t1: 2.0, draw: (t) => page2(t) },
      { t0: 2.0, t1: 3.0, draw: (t) => page3(t) },
      { t0: 3.0, t1: 4.0, draw: (t) => page4(t, t - 3.0) },
    ],
  };
})();
