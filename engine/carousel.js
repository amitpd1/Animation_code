/* =============================================================================
   engine/carousel.js — Reusable Instagram Carousel Generator for Cooking Videos
   -----------------------------------------------------------------------------
   Renders cohesive 1080x1080 Param Kisan editorial carousel slides directly
   over clean 3D studio keyframes from any cooking scene (`cook001`, `cook002`,
   `cook003`, `cook004`, and future `cookNNN` episodes).

   Scenes may attach declarative `E.scene.carousel` metadata:
     {
       title, subtitle, badge, meta: [...],
       coverTime, finalTime,
       ingredients: [{ name, qty }, ...],
       steps: [{ t, title, desc }, ...],
       benefits: [...],
       cta, hashtags: [...]
     }
   If `E.scene.carousel` is omitted, sensible fallback slides are synthesized
   automatically from the scene duration so `--carousel` works on any scene.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;
  const TAU = E.TAU;
  const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

  function wrapLines(ctx, text, maxWidth) {
    const words = String(text || '').trim().split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(next).width <= maxWidth || !cur) {
        cur = next;
      } else {
        lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function getSpec() {
    const sc = E.scene || {};
    const dur = sc.duration || 24;
    const raw = sc.carousel || {};
    const title = raw.title || String(sc.name || 'RECIPE').toUpperCase();
    const subtitle = raw.subtitle || 'Traditional Homemade Indian Recipe';
    const badge = raw.badge || 'TRADITIONAL RECIPE';
    const meta = Array.isArray(raw.meta) && raw.meta.length ? raw.meta : ['Homemade', 'Step-by-step'];
    const coverTime = raw.coverTime != null ? raw.coverTime : Math.min(1.2, dur * 0.05);
    const finalTime = raw.finalTime != null ? raw.finalTime : Math.max(0, dur - 0.8);
    const ingredients = Array.isArray(raw.ingredients) ? raw.ingredients : [];

    let steps = Array.isArray(raw.steps) && raw.steps.length ? raw.steps : null;
    if (!steps) {
      const n = 4;
      steps = [];
      for (let i = 0; i < n; i++) {
        const t = E.lerp(Math.min(3.5, dur * 0.16), Math.max(4, dur - 4.5), i / Math.max(1, n - 1));
        steps.push({
          t: Number(t.toFixed(2)),
          title: `Step ${i + 1}`,
          desc: 'Follow along with the visual cooking guide.',
        });
      }
    }

    const benefits = Array.isArray(raw.benefits) && raw.benefits.length
      ? raw.benefits
      : ['Wholesome traditional Indian ingredients', 'Made fresh at home with simple steps'];
    const cta = raw.cta || 'Save this recipe & follow @paramkisan';
    const hashtags = Array.isArray(raw.hashtags) && raw.hashtags.length
      ? raw.hashtags
      : ['#IndianRecipes', '#TraditionalFood', '#Homemade', '#ParamKisan'];

    const slides = [];
    let idx = 1;
    const pad2 = (n) => String(n).padStart(2, '0');
    slides.push({ id: `${pad2(idx++)}_cover`, kind: 'cover', t: coverTime });
    if (ingredients.length > 0) {
      slides.push({ id: `${pad2(idx++)}_ingredients`, kind: 'ingredients', t: coverTime });
    }
    steps.forEach((st, i) => {
      slides.push({
        id: `${pad2(idx++)}_step${i + 1}`,
        kind: 'step',
        stepNum: i + 1,
        stepTotal: steps.length,
        step: st,
        t: st.t,
      });
    });
    slides.push({ id: `${pad2(idx++)}_serve`, kind: 'serve', t: finalTime });

    return {
      sceneName: sc.name || 'cook',
      title,
      subtitle,
      badge,
      meta,
      coverTime,
      finalTime,
      ingredients,
      steps,
      benefits,
      cta,
      hashtags,
      slides,
    };
  }

  /* --------------------------------------------------- shared chrome --- */

  function drawBrandBadge(c) {
    const img = E.IMG && E.IMG.param_logo;
    if (!img) return;
    const h = 76;
    const w = h * (img.naturalWidth / img.naturalHeight);
    const x = 44, y = 40;
    c.save();
    c.shadowColor = 'rgba(20,10,3,0.34)';
    c.shadowBlur = 16;
    c.shadowOffsetY = 5;
    c.fillStyle = 'rgba(250,247,239,0.96)';
    c.beginPath();
    c.roundRect(x - 10, y - 8, w + 20, h + 16, 16);
    c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = 'rgba(47,93,70,0.24)';
    c.lineWidth = 2;
    c.stroke();
    c.drawImage(img, x, y, w, h);
    c.restore();
  }

  function drawSlideCounter(c, curNum, totalNum) {
    const label = `${curNum} / ${totalNum}`;
    const w = 104, h = 46;
    const x = E.W - 40 - w, y = 46;
    c.save();
    c.shadowColor = 'rgba(18,9,2,0.28)';
    c.shadowBlur = 14;
    c.shadowOffsetY = 4;
    c.fillStyle = 'rgba(250,247,239,0.94)';
    c.beginPath();
    c.roundRect(x, y, w, h, 23);
    c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = 'rgba(201,162,74,0.48)';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = P.forest;
    c.font = `800 22px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, x + w / 2, y + h / 2 + 1);
    c.restore();
  }

  function drawProgressDots(c, cx, cy, activeIdx, total, light) {
    const gap = 18;
    const startX = cx - ((total - 1) * gap) / 2;
    c.save();
    for (let i = 0; i < total; i++) {
      const isCur = i === activeIdx;
      c.fillStyle = isCur
        ? (light ? '#FAF6EB' : P.forest)
        : (light ? 'rgba(250,246,235,0.35)' : 'rgba(47,93,70,0.24)');
      c.beginPath();
      c.arc(startX + i * gap, cy, isCur ? 6.5 : 4.8, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  function drawPill(c, x, y, w, h, bg, fg, text, fontSize) {
    c.save();
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect(x, y, w, h, h / 2);
    c.fill();
    c.fillStyle = fg;
    c.font = `800 ${fontSize || 20}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, x + w / 2, y + h / 2 + 1);
    c.restore();
  }

  /* --------------------------------------------------- slide layouts --- */

  function drawCoverOverlay(c, spec, slideIdx, totalSlides) {
    /* Rich warm editorial bottom scrim so the plated dish shines above while text pops below */
    const scrim = c.createLinearGradient(0, 560, 0, E.H);
    scrim.addColorStop(0.0, 'rgba(22,12,5,0)');
    scrim.addColorStop(0.38, 'rgba(22,12,5,0.56)');
    scrim.addColorStop(0.72, 'rgba(22,12,5,0.86)');
    scrim.addColorStop(1.0, 'rgba(18,10,4,0.95)');
    c.fillStyle = scrim;
    c.fillRect(0, 560, E.W, E.H - 560);

    drawBrandBadge(c);
    drawSlideCounter(c, slideIdx + 1, totalSlides);

    const cx = E.W / 2;

    /* Eyebrow badge */
    c.font = `800 20px ${FONT}`;
    const bw = Math.max(240, c.measureText(spec.badge).width + 48);
    drawPill(c, cx - bw / 2, 704, bw, 42, 'rgba(201,162,74,0.92)', '#1F140A', spec.badge, 19);

    /* Hero Dish Title */
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowColor = 'rgba(0,0,0,0.45)';
    c.shadowBlur = 18;
    c.shadowOffsetY = 4;
    c.fillStyle = '#FAF6EB';
    c.font = `900 76px ${FONT}`;
    c.fillText(spec.title, cx, 792);
    c.shadowColor = 'transparent';

    /* Subtitle */
    c.fillStyle = '#E8D9BE';
    c.font = `600 30px ${FONT}`;
    c.fillText(spec.subtitle, cx, 854);

    /* Metadata line */
    const metaStr = spec.meta.join('   ·   ');
    c.fillStyle = '#D2B480';
    c.font = `700 22px ${FONT}`;
    c.fillText(metaStr, cx, 904);
    c.restore();

    /* Swipe CTA pill */
    const ctaW = 336, ctaH = 58;
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.38)';
    c.shadowBlur = 18;
    c.shadowOffsetY = 6;
    drawPill(c, cx - ctaW / 2, 944, ctaW, ctaH, P.forest, '#FAF6EB', 'SWIPE FOR RECIPE  →', 22);
    c.restore();

    drawProgressDots(c, cx, 1034, slideIdx, totalSlides, true);
  }

  function drawIngredientsOverlay(c, spec, slideIdx, totalSlides) {
    /* Soft warm studio backdrop wash over the hero 3D dish */
    c.fillStyle = 'rgba(22,12,5,0.62)';
    c.fillRect(0, 0, E.W, E.H);

    drawBrandBadge(c);
    drawSlideCounter(c, slideIdx + 1, totalSlides);

    const cw = 940, ch = 824;
    const x = (E.W - cw) / 2;
    const y = 148;

    c.save();
    c.shadowColor = 'rgba(12,6,2,0.48)';
    c.shadowBlur = 34;
    c.shadowOffsetY = 14;
    c.fillStyle = 'rgba(250,247,239,0.97)';
    c.beginPath();
    c.roundRect(x, y, cw, ch, 34);
    c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = 'rgba(201,162,74,0.52)';
    c.lineWidth = 3;
    c.stroke();

    const cx = E.W / 2;
    drawPill(c, cx - 122, y + 36, 244, 40, P.forest, '#FAF6EB', 'INGREDIENTS', 19);

    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = P.ink;
    c.font = `900 48px ${FONT}`;
    c.fillText(spec.title, cx, y + 114);

    c.fillStyle = '#8F622B';
    c.font = `700 23px ${FONT}`;
    c.fillText(spec.meta.join('  ·  '), cx, y + 158);

    /* Gold hairline divider */
    c.strokeStyle = 'rgba(201,162,74,0.38)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x + 64, y + 192);
    c.lineTo(x + cw - 64, y + 192);
    c.stroke();

    /* Clean 2-column or 1-column ingredient checklist */
    const list = spec.ingredients;
    const twoCol = list.length > 5;
    const cols = twoCol ? 2 : 1;
    const rows = Math.ceil(list.length / cols);
    const padX = 62;
    const colGap = 36;
    const cellW = (cw - padX * 2 - (cols - 1) * colGap) / cols;
    const availH = ch - 300;
    const rowH = Math.min(118, Math.floor(availH / Math.max(1, rows)));
    const gridTop = y + 224;

    list.forEach((item, i) => {
      const col = twoCol ? Math.floor(i / rows) : 0;
      const row = twoCol ? (i % rows) : i;
      const ix = x + padX + col * (cellW + colGap);
      const iy = gridTop + row * rowH;

      /* Subtle warm item tile */
      c.fillStyle = 'rgba(235,227,210,0.48)';
      c.beginPath();
      c.roundRect(ix, iy, cellW, rowH - 14, 18);
      c.fill();

      /* Forest green bullet dot */
      c.fillStyle = P.forest;
      c.beginPath();
      c.arc(ix + 26, iy + (rowH - 14) / 2, 7.5, 0, TAU);
      c.fill();

      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillStyle = P.ink;
      c.font = `800 24px ${FONT}`;
      c.fillText(item.name, ix + 48, iy + (rowH - 14) * 0.36, cellW - 64);

      c.fillStyle = '#8F622B';
      c.font = `700 21px ${FONT}`;
      c.fillText(item.qty, ix + 48, iy + (rowH - 14) * 0.72, cellW - 64);
    });

    /* Footer save prompt */
    c.fillStyle = 'rgba(47,93,70,0.10)';
    c.beginPath();
    c.roundRect(x + 64, y + ch - 78, cw - 128, 48, 24);
    c.fill();
    c.fillStyle = P.forest;
    c.font = `800 20px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('SAVE THIS POST FOR YOUR NEXT COOK  ·  SWIPE FOR STEPS →', cx, y + ch - 53);
    c.restore();

    drawProgressDots(c, E.W / 2, 1024, slideIdx, totalSlides, true);
  }

  function drawStepOverlay(c, spec, slide, slideIdx, totalSlides) {
    drawBrandBadge(c);
    drawSlideCounter(c, slideIdx + 1, totalSlides);

    const padX = 38;
    const w = E.W - padX * 2;
    const h = 236;
    const y = E.H - h - 36;
    const prog = slide.stepNum / Math.max(1, slide.stepTotal);

    c.save();
    c.shadowColor = 'rgba(18,9,2,0.38)';
    c.shadowBlur = 26;
    c.shadowOffsetY = 10;
    c.fillStyle = 'rgba(250,247,239,0.96)';
    c.beginPath();
    c.roundRect(padX, y, w, h, 28);
    c.fill();
    c.shadowColor = 'transparent';

    c.strokeStyle = 'rgba(201,162,74,0.48)';
    c.lineWidth = 2.5;
    c.stroke();

    /* Bottom forest-green progress bar clipped inside card */
    c.save();
    c.beginPath();
    c.roundRect(padX, y, w, h, 28);
    c.clip();
    c.fillStyle = 'rgba(47,93,70,0.14)';
    c.fillRect(padX, y + h - 9, w, 9);
    c.fillStyle = P.forest;
    c.fillRect(padX, y + h - 9, w * prog, 9);
    c.restore();

    /* Step pill + Title row */
    const stepBadge = `STEP ${String(slide.stepNum).padStart(2, '0')} OF ${String(slide.stepTotal).padStart(2, '0')}`;
    drawPill(c, padX + 28, y + 26, 178, 42, P.forest, '#FAF6EB', stepBadge, 19);

    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = P.ink;
    c.font = `900 36px ${FONT}`;
    c.fillText(String(slide.step.title || '').toUpperCase(), padX + 224, y + 48);

    /* Wrapped step description (2 lines max, legible on mobile) */
    c.fillStyle = '#4A3525';
    c.font = `600 26px ${FONT}`;
    const lines = wrapLines(c, slide.step.desc || '', w - 64).slice(0, 2);
    lines.forEach((ln, li) => {
      c.fillText(ln, padX + 30, y + 114 + li * 36);
    });

    /* Subtle bottom row: progress dots left, swipe hint right */
    drawProgressDots(c, padX + 94, y + h - 34, slideIdx, totalSlides, false);
    c.textAlign = 'right';
    c.fillStyle = '#8F622B';
    c.font = `800 19px ${FONT}`;
    c.fillText('SWIPE  →', padX + w - 30, y + h - 33);
    c.restore();
  }

  function drawServeOverlay(c, spec, slideIdx, totalSlides) {
    const scrim = c.createLinearGradient(0, 520, 0, E.H);
    scrim.addColorStop(0.0, 'rgba(22,12,5,0)');
    scrim.addColorStop(0.35, 'rgba(22,12,5,0.48)');
    scrim.addColorStop(1.0, 'rgba(18,10,4,0.88)');
    c.fillStyle = scrim;
    c.fillRect(0, 520, E.W, E.H - 520);

    drawBrandBadge(c);
    drawSlideCounter(c, slideIdx + 1, totalSlides);

    const padX = 44;
    const w = E.W - padX * 2;
    const h = 376;
    const y = E.H - h - 56;
    const cx = E.W / 2;

    c.save();
    c.shadowColor = 'rgba(12,6,2,0.44)';
    c.shadowBlur = 30;
    c.shadowOffsetY = 12;
    c.fillStyle = 'rgba(250,247,239,0.97)';
    c.beginPath();
    c.roundRect(padX, y, w, h, 32);
    c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = 'rgba(201,162,74,0.52)';
    c.lineWidth = 2.5;
    c.stroke();

    drawPill(c, cx - 134, y + 26, 268, 40, P.forest, '#FAF6EB', 'SERVE & ENJOY', 19);

    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = P.ink;
    c.font = `900 42px ${FONT}`;
    c.fillText(`WHY YOU'LL LOVE ${spec.title}`, cx, y + 98);

    /* 3 crisp benefit rows */
    const benefits = spec.benefits.slice(0, 3);
    benefits.forEach((b, i) => {
      const by = y + 154 + i * 48;
      /* Check badge */
      c.fillStyle = 'rgba(47,93,70,0.14)';
      c.beginPath();
      c.arc(padX + 54, by, 14, 0, TAU);
      c.fill();
      c.fillStyle = P.forest;
      c.font = `900 18px ${FONT}`;
      c.textAlign = 'center';
      c.fillText('✓', padX + 54, by + 1);

      c.textAlign = 'left';
      c.fillStyle = '#3B2A1C';
      c.font = `700 25px ${FONT}`;
      c.fillText(b, padX + 82, by + 1);
    });

    /* Forest-green CTA footer bar */
    drawPill(c, padX + 32, y + h - 78, w - 64, 54, P.forest, '#FAF6EB', spec.cta, 21);
    c.restore();

    drawProgressDots(c, cx, E.H - 26, slideIdx, totalSlides, true);
  }

  function renderSlide(slideIndex) {
    const spec = getSpec();
    const slide = spec.slides[slideIndex];
    if (!slide) throw new Error(`Carousel slide index out of range: ${slideIndex}`);

    /* Render pure 3D studio frame with video HUD suppressed */
    E.suppressHud = true;
    try {
      window.__renderFrame(slide.t);
    } finally {
      E.suppressHud = false;
    }

    const c = E.ctx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';

    const total = spec.slides.length;
    if (slide.kind === 'cover') drawCoverOverlay(c, spec, slideIndex, total);
    else if (slide.kind === 'ingredients') drawIngredientsOverlay(c, spec, slideIndex, total);
    else if (slide.kind === 'step') drawStepOverlay(c, spec, slide, slideIndex, total);
    else drawServeOverlay(c, spec, slideIndex, total);

    c.restore();
    return slide;
  }

  function buildCaption() {
    const spec = getSpec();
    const lines = [
      `${spec.title} — ${spec.subtitle}`,
      spec.meta.length ? `⏱ ${spec.meta.join(' · ')}` : '',
      '',
    ];
    if (spec.ingredients.length) {
      lines.push('Ingredients:');
      for (const it of spec.ingredients) {
        lines.push(`• ${it.qty} ${it.name}`);
      }
      lines.push('');
    }
    if (spec.steps.length) {
      lines.push('Method:');
      spec.steps.forEach((st, i) => {
        lines.push(`${i + 1}. ${st.title} — ${st.desc}`);
      });
      lines.push('');
    }
    if (spec.benefits.length) {
      lines.push('Why it works:');
      for (const b of spec.benefits) lines.push(`✓ ${b}`);
      lines.push('');
    }
    lines.push(spec.cta);
    lines.push('');
    lines.push(spec.hashtags.join(' '));
    return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n').trim() + '\n';
  }

  E.Carousel = {
    getSpec,
    renderSlide,
    buildCaption,
  };
})();
