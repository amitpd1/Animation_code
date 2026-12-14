# PROJECT_CONTEXT

Living notes on the state of the project. Update after every major change.

## Stack
- Code-first animation studio: Canvas 2D engine (`engine/*.js`) plus a Three.js r187 3D layer for the cooking shorts (`engine/kitchen3d.js`), rendered headlessly by `render.mjs` (Puppeteer → PNG → FFmpeg). `studio.html` is the live preview (`npm run studio`).
- No GLB/GLTF assets: every 3D asset (vessels, hands, tools, ingredients, textures, environment) is procedural in `kitchen3d.js`.

## 2026-12-12: HD rendering upgrade (kitchen3d)
- **Quality tiers** (`QUALITY` in kitchen3d.js): `high` (render default: 2× SSAA, 4× MSAA HalfFloat composer, 4096 shadows, GTAO, bloom, DoF), `preview` (desktop studio), `low` (touch/mobile: no GTAO/bloom/DoF). Set with `render.mjs --quality=` / `studio.html?quality=` / `window.__K3D_QUALITY`.
- **Fixed:** MSAA was lost through EffectComposer (it now uses a multisampled target). `PCFSoftShadowMap` (removed in r187) is now explicit `PCFShadowMap` + radius. Per-material `envMapIntensity` was ignored by three.js, so it was removed in favour of one consistent `scene.environmentIntensity`. The food disc and plated-dish dome were cones (`CircleGeometry` has no interior vertices); they are now polar-subdivided.
- **Lighting:** procedural HDR studio environment (`buildStudioEnvironment`) with softboxes aligned to the key, fill and rim lights; rebalanced lights; GTAO plus contact-shadow decals (`addContactShadow`).
- **Materials/textures:** metals at metalness 1 (shared anisotropic steel, lacquered hammered brass), glass-ceramic hob, sheen on clay, linen and skin. Textures are the same procedural designs at 2–4× resolution, with CPU normal maps (`heightToNormal`) replacing bump maps, max anisotropy, and trilinear mips.
- **Geometry:** `smoothProfile()` (arc-length Catmull-Rom through the original lathe points) and denser radial segments.
- **Post:** RenderPass → GTAO → Bokeh → UnrealBloom (threshold 2.0) → Output → grade (`GRADE_SHADER`). Objects with `userData.noAO` (steam, flames, glow, ripples, decals) are excluded from the GTAO/Bokeh prepasses.
- **Hygiene:** shared materials and geometries across pools; material `needsUpdate` is set only when a map slot changes; `E.K3D.dispose()` (called on studio `pagehide`).
- **Cost:** offline `high` takes about 1.2 s per frame vs 0.66 s before (measured on cook003, 60 frames).
- Backup of the pre-upgrade files: the conversation scratch folder (`kitchen3d.before.js`, `render.before.mjs`, `studio.before.html`).

## 2026-12-13: Cook series code review, 3D bug fixes & ~20x rendering speedup
- **Pipeline (`render.mjs`):**
  - Added `--force_high_performance_gpu` + background-throttling disable flags so dual-GPU Windows machines use the discrete GPU (e.g. GTX 1060) instead of integrated Intel UHD Graphics in headless Chrome.
  - Replaced serial single-tab `page.screenshot()` + disk PNG round-trips with an isolated multi-context worker pool (`--workers=<n>`) that fuses `__renderFrame(t)` + direct `#stage` SIMD canvas capture (`0.98` MJPEG pipe by default, or lossless PNG via `--lossless` / `--keep-frames`) streamed directly into `ffmpeg` `stdin` (`image2pipe`).
  - Served `assets/manifest.json` bitmaps over the local HTTP server (filtered to assets referenced by the active scene) instead of Base64-inlining all ~2.4 MB of JPEGs into HTML; skipped unused `RoomEnvironment.js`, `vo/<scene>.js`, and `kitchen3d.js` loads when not needed by a scene.
- **3D/2D Engine Optimizations (`kitchen3d.js`, `kitchen.js`, `core.js`, `main.js`):**
  - Tuned `QUALITY.high` to `1.5x` SSAA + `4x` MSAA, `2048` shadows, and `texScale: 2`; ran `GTAOPass` at `1x` stage resolution (`1080x1080`) and gated `BokehPass` to rack-focus intro cards (`frame.hasCard`).
  - Capped `FOOD_RES` at `1024` with `generateMipmaps = false` (`LinearFilter`), added offscreen bitmap caching (`drawCachedScatter`) for dense static/non-stirring particle beds (`E.flakes`, `E.rava`), batched procedural texture Canvas 2D paths, removed unused `bump` `CanvasTexture` uploads, and made 3D vessels/textures lazy-instantiated per episode.
  - Moved subtle static paper grain into `GRADE_SHADER` on the GPU (eliminating two full-screen 2D post passes and double vignetting when 3D is active) and cached `CanvasPattern` / `CanvasGradient` in `E.paper()`.
- **3D Bug Fixes & Scene Deduplication (`cook001`–`cook004`):**
  - Pooled 2 `foodPool` (`CanvasTexture` + `Mesh`) slots so simultaneous multi-vessel transitions (`cook004` kadhai -> clay pot) render food in both vessels; added `covered` skip when an opaque lid is seated.
  - Fixed `onLidTop` to animate vertical 3D lift (`o.lift`) and opacity (`o.alpha`); fixed `buildSteelSpoon` `lipTip` anchor and `onHandSpoon` `coat`/`reach` handling (`cook002` ghee drizzle); derived `glCanvas` size and camera aspect from `E.W / E.H`; added 3D green chilli + curry sprig garnish to `onTableGarnish`.
  - Extracted `E.recipeTimeline`, `E.handEnv`, `E.handWhisk`, `E.tableSpoon`, and `E.platedPhoto` into `engine/kitchen.js`, removing ~400 net duplicated lines across `cook001.js`–`cook004.js`.
- **Measured Speedup (dual-GPU i7-8750H + GTX 1060, `cook003` 60 frames @ `high`):** steady-state dropped from **3.77 s/frame** (Intel iGPU + `page.screenshot`) to **0.156 s/frame** (~24x faster per frame; 60-frame clip + init dropped from ~246 s to ~36 s).

## 2026-12-13: Matte cookware/utensils, articulated right-hand rig & realistic 3D ingredients
- **Matte Non-Glare Utensils & Cookware (`kitchen3d.js`, `kitchen.js`):**
  - Replaced mirror-chrome `sharedSteel()` (`metalness: 1.0, roughness: 0.27`) with matte bead-blasted pewter-steel (`color: 0x767c84, metalness: 0.28, roughness: 0.74, specularIntensity: 0.22`) and added `sharedHandleWood()` (`color: 0x6b472b, roughness: 0.80`) for handcrafted matte walnut handles on `buildWireWhisk()` (with dark matte satin wires), `buildSteelSpoon()`, and `buildSteelKettle()` finial knob + matte charcoal inset lid.
  - Switched `buildKadhai()` body, rolled rim, and twin molded loop handles to satin-matte artisanal speckled white ceramic (`texBank.getCeramic()`, `color: 0xf4f0e8, roughness: 0.56, clearcoat: 0.14`) with a subtle unglazed stoneware rim (`0xcabca9`), toned down `buildBrassBowl()`, `buildStoveHob()` glass slab, `foodPool` clearcoat, `onLidTop()` metal lids, and `onTableSpoon()` brass; softened `buildStudioEnvironment()` key softbox peak (`2.4 -> 1.35`), lowered `scene.environmentIntensity` (`1.0 -> 0.72`), and raised `UnrealBloomPass` threshold (`2.0 -> 2.8`, strength `0.04`).
  - Disabled the 2D white crescent highlight strokes in `E.panFill` (`shimmer`) and `E.sheen` when `E.K3D.active` is true so liquid surfaces reflect only natural 3D lighting.
- **Seamless Right-Hand Anatomy & Ergonomic Grip Poses (`kitchen3d.js`):**
  - Rebuilt `buildHand3D()` as an anatomically accurate right hand (`+Z` radial thumb/index side, `-Z` ulnar pinky side) with a one-piece analytical `armPalmSeamless` loft (forearm → oval wrist → broad flattened metacarpal palm with zero wrist seam), low-contrast natural nails, 3-joint articulated fingers (`mcp -> pip -> dip`), 2-joint opposable thumb (`thumbCmc -> thumbIp`), and 3D `gripSocket` / `pinchTip` anchors.
  - Updated `placeHand()` to `YZX` Euler rotation with forearm pronation/supination `roll`, world-space `opts.gripTarget` alignment, and dedicated multi-joint poses (`kettle` closed D-handle grip, `utensil` chef handle grip for whisk/spatula/spoon, `cup` outer rear-wall & under-base cradle for katori leaving the bowl mouth unobstructed, `pinch` opposing thumb/index seasoning rub, and `squeeze` for lemon). Added analytical ray-circle rim-clearance height solver (`computeRimClearHandY`) to `onHandSpatula`, `onHandWhisk`, and `onHandSpoon` so utensil shafts always clear cleanly over vessel rims and side handles without clipping.
- **Detailed Vertex-Colored 3D Ingredients (`kitchen3d.js`):**
  - Replaced uniform pink cubes and solid-plugged neon chilli tori with procedural vertex-colored `BufferGeometry` pools (`createColoredGeoBuilder()`):
    - `onionDiceInst` & `onionSliceInst` (`buildOnionPieceGeometry` + `createRedOnionTexture`): UV-mapped `256x256` macro red-onion atlas (diffuse + normal map) with glistening wet `MeshPhysicalMaterial` (`roughness: 0.22, clearcoat: 0.80, sheen: 0.22`) matched to `assets/ambali_dish.jpg` — broad gently-cupped diced squares with orchid-violet veined outer scales, translucent pearlescent lilac-white purple-rimmed inner scales, and 2-layer striped knife-cut side walls.
    - `ringInst` (`buildChilliSliceGeometry`): authentic 3-lobed Indian green chilli cross-sections with dark forest-olive skin, chlorophyll-to-chartreuse radial cut flesh gradient, truly hollow 3-chambered interior, 3 slender pale pith septa + placenta hub, and 3 tiny flattened cream-gold teardrop seeds (eliminating `ringCoreInst`).
    - `flatInst` (`buildBotanicalLeafGeometry`): 3D arched, V-creased lanceolate leaves with pale midrib & pinnate vein shading.
    - `seedInst` (`buildTaperedSeedGeometry`): pointed, gently curved 5-ridged spindles for `jeera` (cumin), dal, nuts, and saffron; `cubeInst` updated to faceted `DodecahedronGeometry` crystals for `mishri`.
  - Updated `vesselCoord()` to track the exact curved 3D meniscus height of `foodGeoShared` from bowl center to rim so floating ingredients nestle naturally on the liquid surface.

## 2026-12-13: Automated Instagram Carousel Pipeline (`engine/carousel.js`, `render.mjs`, `package.json`)
- **Reusable Carousel Generator (`engine/carousel.js`):**
  - Added `E.Carousel` (`getSpec()`, `renderSlide(i)`, `buildCaption()`) to generate cohesive `1080×1080` Param Kisan editorial Instagram carousel slides (Cover, Ingredients checklist, Step-by-step cooking slides, and Serve/Benefits CTA slide) directly over clean 3D studio keyframes.
  - Added `E.suppressHud` toggle in `engine/kitchen.js` (`E.cookingHeader`, `E.stepBar`, `E.timerCard`) so carousel frames capture pure 3D visuals without video HUD overlap.
  - Scenes declare optional `E.scene.carousel` metadata (added to `cook004.js` for Ragi Ambali); scenes without it still synthesize fallback carousel slides automatically from scene duration.
- **Automatic Pipeline Integration (`render.mjs`, `package.json`):**
  - Running `render.mjs --clip` on any cooking scene (`cookNNN`) now **automatically** generates `out/<scene>_carousel/` (`01_cover.png`..`0N_serve.png`, `carousel_preview.png`, and ready-to-post `caption.txt`) unless `--no-carousel` is passed.
  - Standalone `--carousel` flag and `npm run carousel:cook001`..`carousel:cook004` scripts generate just the carousel in ~10–13s; `npm run build:cookNNN` builds both the MP4 and carousel together.

## 2026-12-13: New South Indian Recipe Episode (`cook005` — Lemon Rice / Chitranna)
- Added `engine/scenes/cook005.js` (26.6s @ 30fps): 6-step South Indian Lemon Rice (`Chitranna` / `Elumichai Sadam`) with golden oil tempering, roasting 3D peanuts/cashews/dal, mustard splutter, hollow 3-lobed green chilli slices, curry leaves, turmeric bloom (flame off), fluffy white-to-golden Sona Masuri rice folding (`drawRiceBed`), off-heat fresh lemon squeeze (`E.handLemon` + `E.lemonSpritz`), coriander garnish, plated Chitranna finale, and full `E.scene.carousel` metadata.
- Generated & registered `assets/chitranna_dish.jpg` and full-frame DSLR hero photo `assets/chitranna_hero.jpg` in `assets/manifest.json` and added `sheet:cook005`, `clip:cook005`, `carousel:cook005`, and `build:cook005` scripts to `package.json`.
- **Full-Frame DSLR Hero Intro & Serve Pipeline (`engine/kitchen.js`):** Added `E.heroServeFrame(img, o)` so cooking episodes render a single cohesive AI-generated DSLR hero photograph (plate + dish + props + table included) with smooth Ken Burns push-in and seamless crossfade over the 3D cooking scene for the intro, final serve, and Instagram carousel cover/serve slides—skipping WebGL renders when opaque for extra speed.

## 2026-12-13: New South Indian Recipe Episode (`cook006` — Curd Rice / Thayir Sadam)
- Added `engine/scenes/cook006.js` (27.0s @ 30fps): 6-step temple-style South Indian Curd Rice (`Thayir Sadam`) with smooth clay-bowl ↔ white-ceramic-kadhai vessel choreography: mashing soft Sona Masuri rice with cool milk (`drawCurdRiceBase`), whisking fresh curd with minced ginger & hollow 3-lobed green chillies, sizzling pure cow ghee tadka in the white ceramic kadhai (mustard, urad & chana dal, roasted cashews, curry leaves, broken dried red chillies, hing), pouring golden tadka ribbons over the snow-white curd rice, garnishing with jewel-like ruby pomegranate arils (`drawPomegranateArils`) & fresh coriander, and crossfading into the full-frame DSLR hero photograph (`E.heroServeFrame`).
- Generated & registered full-frame DSLR hero photo `assets/curd_rice_hero.jpg` in `assets/manifest.json` and added `sheet:cook006`, `clip:cook006`, `carousel:cook006`, and `build:cook006` scripts to `package.json`.
