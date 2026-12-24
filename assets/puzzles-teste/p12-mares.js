/* Puzzle XII — A Bússola das Marés
 * Museum-grade nocturnal Aegean sea-gate cove & oxidized verdigris-bronze
 * astronomical tide observatory with 3 rotary hammered-bronze dials (Lua, Sol, Vento),
 * spring-damped living waterline & directional current streaks on Canvas2D,
 * twin physical brass needle gauges, and floating bronze lantern galley.
 */
(() => {
  "use strict";

  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook } = CORE;

  /* ==================== MATHEMATICAL INVARIANTS ==================== */
  // Verified unique solution out of 64 combinations:
  // Lua = Crescente (1: d=-1, c=+2), Sol = Meia-Noite (3: d=-1, c=-1), Vento = Euro (L) (1: d=+1, c=-1)
  // depth = 6 - 1 - 1 + 1 = 5  |  drift = +2 - 1 - 1 = 0
  const BASE_DEPTH = 6;
  const BASE_DRIFT = 0;
  const TARGET_DEPTH = 5;
  const TARGET_DRIFT = 0;

  const DIALS = [
    {
      id: "lua",
      numeral: "I",
      label: "LUA",
      sub: "Fase Lunar",
      cy: 128,
      stops: [
        { name: "Nova",      d:  3, c: -1, short: "NV" },
        { name: "Crescente", d: -1, c:  2, short: "CR" },
        { name: "Cheia",     d:  2, c:  1, short: "CH" },
        { name: "Minguante", d: -2, c: -2, short: "MG" }
      ]
    },
    {
      id: "sol",
      numeral: "II",
      label: "SOL",
      sub: "Altura Solar",
      cy: 320,
      stops: [
        { name: "Alba",       d:  1, c: -2, short: "AL" },
        { name: "Zênite",     d: -2, c:  1, short: "ZN" },
        { name: "Ocaso",      d:  2, c:  2, short: "OC" },
        { name: "Meia-Noite", d: -1, c: -1, short: "MN" }
      ]
    },
    {
      id: "vento",
      numeral: "III",
      label: "VENTO",
      sub: "Rosa dos Ventos",
      cy: 512,
      stops: [
        { name: "Bóreas (N)", d: -2, c:  3, short: "N", deg:   0 },
        { name: "Euro (L)",   d:  1, c: -1, short: "L", deg:  90 },
        { name: "Noto (S)",   d:  3, c: -2, short: "S", deg: 180 },
        { name: "Zéfiro (O)", d: -1, c:  1, short: "O", deg: 270 }
      ]
    }
  ];

  // Initial scrambled state: Lua=Nova(0), Sol=Ocaso(2), Vento=Noto(2) -> depth=14, drift=-1
  const INITIAL_STATE = [0, 2, 2];

  const HINTS = [
    "A profundidade do porto parte da base de 6 côvados e precisa baixar exatamente 1 côvado (soma das três marés = −1). Ao mesmo tempo, os três vetores de corrente devem se anular exatamente (soma = 0).",
    "Experimente fixar o Vento em Euro (L) (Maré +1, Corrente −1). Com ele, Lua e Sol juntos precisam somar Maré −2 e Corrente +1 — há apenas um par de posições capaz de produzir esse resultado.",
    "Ajuste a Lua para Crescente (−1, +2), o Sol para Meia-Noite (−1, −1) e o Vento para Euro (L) (+1, −1). Assim, 6 − 1 − 1 + 1 = 5 côvados e +2 − 1 − 1 = 0 de corrente."
  ];

  /* ==================== SCENE GEOMETRY CONSTANTS (500 x 620 HARBOR STAGE) ==================== */
  const STAGE_W = 500;
  const STAGE_H = 620;
  const COVE = { x: 18, y: 18, w: 464, h: 462, archCx: 250, channelL: 108, channelR: 392 };
  // Waterline vertical mapping: depth 0 -> y=466 (stone sill), depth 5 -> y=336, depth 12 -> y=154, depth 14 -> y=102
  const depthToY = d => 466 - d * 26;

  // Twin brass gauges mounted on lower stone sill
  const GAUGE_DEPTH = { cx: 132, cy: 552, r: 46 };
  const GAUGE_DRIFT = { cx: 368, cy: 552, r: 46 };

  /* ==================== DOM REFERENCES ==================== */
  const svg = $("mar-svg");
  const canvas = $("mar-canvas");
  const obsEl = $("mar-obs");
  const ctx = canvas ? canvas.getContext("2d") : null;
  if (!svg || !obsEl) return;

  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => !!(reducedMotionMQ && reducedMotionMQ.matches);

  /* ==================== PUZZLE & ANIMATION STATE ==================== */
  let dialIdx = INITIAL_STATE.slice();
  let hintsShown = 0;
  let solvedNow = false;
  let everSolved = false;
  let moveCount = 0;

  // Continuous physics state
  let smoothDepth = 14;
  let velDepth = 0;
  let smoothDrift = -1;
  let velDrift = 0;
  let smoothSolve = 0;
  let solveBurst = 0;

  // Smooth rotational angles (degrees) for each of the 3 bronze dials
  const dialCurDeg = INITIAL_STATE.map(s => s * 90);
  const dialTargetDeg = INITIAL_STATE.map(s => s * 90);
  const dialVelDeg = [0, 0, 0];

  // Animation loop management
  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;

  // Canvas2D ambient & dynamic particles
  const stars = Array.from({ length: 38 }, (_, i) => {
    const t1 = (i * 0.6180339887) % 1;
    const t2 = ((i * 0.381966 + 0.17) % 1);
    return {
      x: 54 + t1 * 398,
      y: 36 + t2 * 148,
      r: 0.75 + ((i * 13) % 5) * 0.32,
      phase: i * 1.43,
      speed: 1.1 + ((i * 7) % 5) * 0.42,
      tint: i % 4 === 0 ? "#ffe7b5" : i % 3 === 0 ? "#c5e4ff" : "#eef6ff"
    };
  });

  const currentStreaks = Array.from({ length: 28 }, (_, i) => ({
    x: COVE.channelL + ((i * 37.3) % (COVE.channelR - COVE.channelL)),
    depthFrac: 0.04 + ((i * 0.293) % 0.88),
    len: 18 + ((i * 11) % 28),
    speedMul: 0.72 + ((i * 17) % 7) * 0.11,
    alpha: 0.22 + ((i * 5) % 4) * 0.1
  }));

  const splashDrops = [];
  const victorySparks = [];

  /* ==================== SVG ELEMENT HANDLES ==================== */
  let shipGroup = null;
  let shipLanternGlow = null;
  let rulerPointerGroup = null;
  let archTargetBand = null;
  let archKeystoneGlow = null;
  let skyMoonGroup = null;
  let skySunGlow = null;
  let gaugeDepthNeedle = null;
  let gaugeDriftNeedle = null;
  let gaugeDepthText = null;
  let gaugeDriftText = null;
  let gaugeDepthPill = null;
  let gaugeDriftPill = null;
  let centerLampL = null;
  let centerLampR = null;
  let centerJewel = null;
  const dialUI = []; // per-dial refs

  /* ==================== HELPERS ==================== */
  function fmtSigned(n) {
    if (n > 0) return `+${n}`;
    if (n < 0) return `−${Math.abs(n)}`;
    return "0";
  }

  function computePhysics() {
    const m = DIALS[0].stops[dialIdx[0]];
    const s = DIALS[1].stops[dialIdx[1]];
    const w = DIALS[2].stops[dialIdx[2]];
    const depth = BASE_DEPTH + m.d + s.d + w.d;
    const drift = BASE_DRIFT + m.c + s.c + w.c;
    return { depth, drift, m, s, w };
  }

  function gaugeAngleForDepth(d) {
    // Scale 0..14 spans -120° (left) to +120° (right)
    const clamped = Math.max(0, Math.min(14, d));
    return -120 + (clamped / 14) * 240;
  }

  function gaugeAngleForDrift(c) {
    // Symmetric scale -7..+7 spans -120° (left/west) to +120° (right/east), 0° = straight up
    const clamped = Math.max(-7, Math.min(7, c));
    return (clamped / 7) * 120;
  }

  /* ==================== SVG DEFS & MATERIALS ==================== */
  function buildDefs(defs) {
    // 1. Nocturnal Aegean color-grading filter for bg-polias.jpg
    // Transforms warm cream clouds & sunny water into deep midnight indigo-teal harbor twilight
    const nightF = sv("filter", { id: "mar-night-grade", "color-interpolation-filters": "sRGB" }, defs);
    sv("feColorMatrix", {
      type: "matrix",
      values: [
        "0.08 0.06 0.04 0 -0.02",
        "0.06 0.16 0.12 0 -0.01",
        "0.11 0.18 0.36 0  0.04",
        "0    0    0    1  0"
      ].join(" ")
    }, nightF);

    // 2. Subtle carved limestone grain filter
    const stoneF = sv("filter", { id: "mar-stone-grain", x: "-5%", y: "-5%", width: "110%", height: "110%" }, defs);
    sv("feTurbulence", { type: "fractalNoise", baseFrequency: "0.045", numOctaves: "3", seed: "14", result: "n" }, stoneF);
    const diff = sv("feDiffuseLighting", { in: "n", surfaceScale: "1.4", "lighting-color": "#c9d4d6", result: "lit" }, stoneF);
    sv("feDistantLight", { azimuth: "230", elevation: "52" }, diff);
    sv("feComposite", { in: "lit", in2: "SourceAlpha", operator: "in", result: "litMask" }, stoneF);
    sv("feBlend", { in: "SourceGraphic", in2: "litMask", mode: "multiply" }, stoneF);

    // 3. Emerald-gold nautical glow filter
    const emGlow = sv("filter", { id: "mar-emerald-glow", x: "-50%", y: "-50%", width: "200%", height: "200%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "4.5", result: "b" }, emGlow);
    const emM = sv("feMerge", {}, emGlow);
    sv("feMergeNode", { in: "b" }, emM);
    sv("feMergeNode", { in: "SourceGraphic" }, emM);

    // 4. Warm lantern glow
    const lanGlow = sv("filter", { id: "mar-lantern-glow", x: "-80%", y: "-80%", width: "260%", height: "260%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "7", result: "b" }, lanGlow);
    const lanM = sv("feMerge", {}, lanGlow);
    sv("feMergeNode", { in: "b" }, lanM);
    sv("feMergeNode", { in: "SourceGraphic" }, lanM);

    // 5. Clip paths
    const coveClip = sv("clipPath", { id: "mar-cove-clip" }, defs);
    sv("rect", { x: COVE.x, y: COVE.y, width: COVE.w, height: COVE.h, rx: 4 }, coveClip);

    const archSkyClip = sv("clipPath", { id: "mar-arch-open-clip" }, defs);
    sv("path", {
      d: `M ${COVE.channelL} ${COVE.y + COVE.h} L ${COVE.channelL} 214 A 142 142 0 0 1 ${COVE.channelR} 214 L ${COVE.channelR} ${COVE.y + COVE.h} Z`
    }, archSkyClip);

    // 6. Gradients
    // Outer stage slate backdrop
    const bgGrad = sv("linearGradient", { id: "mar-stage-bg", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#11171a" }, bgGrad);
    sv("stop", { offset: "100%", "stop-color": "#090d0f" }, bgGrad);

    // Nocturnal twilight sky veil over bg-polias.jpg
    const skyVeil = sv("linearGradient", { id: "mar-sky-veil", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#050b18", "stop-opacity": "0.86" }, skyVeil);
    sv("stop", { offset: "34%", "stop-color": "#0c1d34", "stop-opacity": "0.52" }, skyVeil);
    sv("stop", { offset: "50%", "stop-color": "#183e54", "stop-opacity": "0.32" }, skyVeil);
    sv("stop", { offset: "72%", "stop-color": "#09212d", "stop-opacity": "0.68" }, skyVeil);
    sv("stop", { offset: "100%", "stop-color": "#041118", "stop-opacity": "0.92" }, skyVeil);

    // Distant moon aura
    const moonAura = sv("radialGradient", { id: "mar-moon-aura", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#e8f3ff", "stop-opacity": "0.75" }, moonAura);
    sv("stop", { offset: "35%", "stop-color": "#90bee0", "stop-opacity": "0.28" }, moonAura);
    sv("stop", { offset: "100%", "stop-color": "#183c58", "stop-opacity": "0" }, moonAura);

    // Ancient weathered nocturnal limestone
    const stonePierL = sv("linearGradient", { id: "mar-stone-l", x1: "0", y1: "0", x2: "1", y2: "0" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#20272a" }, stonePierL);
    sv("stop", { offset: "65%", "stop-color": "#343d3e" }, stonePierL);
    sv("stop", { offset: "92%", "stop-color": "#454f4e" }, stonePierL);
    sv("stop", { offset: "100%", "stop-color": "#1a2224" }, stonePierL);

    const stonePierR = sv("linearGradient", { id: "mar-stone-r", x1: "0", y1: "0", x2: "1", y2: "0" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#1a2224" }, stonePierR);
    sv("stop", { offset: "12%", "stop-color": "#454f4e" }, stonePierR);
    sv("stop", { offset: "45%", "stop-color": "#323b3c" }, stonePierR);
    sv("stop", { offset: "100%", "stop-color": "#1e2528" }, stonePierR);

    // Lower stone sill
    const sillGrad = sv("linearGradient", { id: "mar-sill-grad", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#2a3133" }, sillGrad);
    sv("stop", { offset: "18%", "stop-color": "#1c2325" }, sillGrad);
    sv("stop", { offset: "100%", "stop-color": "#101517" }, sillGrad);

    // Hammered bronze bezel metallic gradient
    const bronzeRim = sv("linearGradient", { id: "mar-bronze-rim", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f3cc82" }, bronzeRim);
    sv("stop", { offset: "28%", "stop-color": "#c6893a" }, bronzeRim);
    sv("stop", { offset: "62%", "stop-color": "#7c4e19" }, bronzeRim);
    sv("stop", { offset: "86%", "stop-color": "#b47b33" }, bronzeRim);
    sv("stop", { offset: "100%", "stop-color": "#4a2c0c" }, bronzeRim);

    // Bronze lug button gradient
    const lugGrad = sv("linearGradient", { id: "mar-lug-grad", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#946224" }, lugGrad);
    sv("stop", { offset: "18%", "stop-color": "#694316" }, lugGrad);
    sv("stop", { offset: "84%", "stop-color": "#3c240a" }, lugGrad);
    sv("stop", { offset: "100%", "stop-color": "#261606" }, lugGrad);

    // Observatory verdigris dark tint wash
    const obsWash = sv("linearGradient", { id: "mar-obs-wash", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#112022", "stop-opacity": "0.84" }, obsWash);
    sv("stop", { offset: "50%", "stop-color": "#0d181a", "stop-opacity": "0.88" }, obsWash);
    sv("stop", { offset: "100%", "stop-color": "#091214", "stop-opacity": "0.92" }, obsWash);

    // Deep obsidian/lapis dial face
    const dialFace = sv("radialGradient", { id: "mar-dial-face", cx: "42%", cy: "36%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#1c2d34" }, dialFace);
    sv("stop", { offset: "60%", "stop-color": "#0f1b20" }, dialFace);
    sv("stop", { offset: "100%", "stop-color": "#080f13" }, dialFace);

    // Brass gauge interior face
    const gaugeFace = sv("radialGradient", { id: "mar-gauge-face", cx: "50%", cy: "38%", r: "64%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#1a2326" }, gaugeFace);
    sv("stop", { offset: "72%", "stop-color": "#0e1518" }, gaugeFace);
    sv("stop", { offset: "100%", "stop-color": "#070b0d" }, gaugeFace);

    // Safe passage emerald-gold band
    const safeBand = sv("linearGradient", { id: "mar-safe-band", x1: "0", y1: "0", x2: "1", y2: "0" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#45d4a6", "stop-opacity": "0.38" }, safeBand);
    sv("stop", { offset: "50%", "stop-color": "#f4ce74", "stop-opacity": "0.24" }, safeBand);
    sv("stop", { offset: "100%", "stop-color": "#45d4a6", "stop-opacity": "0.42" }, safeBand);

    // Ship hull cedar & bronze gradient
    const hullGrad = sv("linearGradient", { id: "mar-hull-grad", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#c98b3e" }, hullGrad);
    sv("stop", { offset: "45%", "stop-color": "#7b481b" }, hullGrad);
    sv("stop", { offset: "100%", "stop-color": "#381e0a" }, hullGrad);

    // Warm ship lantern radial glow
    const lanRad = sv("radialGradient", { id: "mar-lantern-rad", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff4cc", "stop-opacity": "0.95" }, lanRad);
    sv("stop", { offset: "35%", "stop-color": "#f7b94a", "stop-opacity": "0.52" }, lanRad);
    sv("stop", { offset: "100%", "stop-color": "#d6771a", "stop-opacity": "0" }, lanRad);

    // Forged brass needle gradient
    const needleGrad = sv("linearGradient", { id: "mar-needle-grad", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffebb3" }, needleGrad);
    sv("stop", { offset: "55%", "stop-color": "#d99a42" }, needleGrad);
    sv("stop", { offset: "100%", "stop-color": "#875114" }, needleGrad);
  }

  /* ==================== LEFT STAGE: SEA-GATE COVE & TWIN BRASS GAUGES (500 x 620) ==================== */
  function buildLeftHarbor(root) {
    // Outer recessed bronze-framed housing (x=10..490, y=10..610)
    sv("rect", {
      x: 10, y: 10, width: 480, height: 600, rx: 6,
      fill: "#0c1215", stroke: "url(#mar-bronze-rim)", "stroke-width": 2.6,
      filter: "url(#f-cast-shadow)"
    }, root);

    // ---- 1. NOCTURNAL AEGEAN SEA-GATE VIEWPORT (x=18..482, y=18..480) ----
    const coveG = sv("g", { "clip-path": "url(#mar-cove-clip)" }, root);

    // Base nocturnal color-graded bg-polias.jpg cropped to open sky + distant cliffs + horizon sea
    sv("image", {
      href: "./assets/puzzles-teste/bg-polias.jpg",
      x: -75, y: -115, width: 660, height: 495,
      preserveAspectRatio: "none",
      filter: "url(#mar-night-grade)"
    }, coveG);

    // Twilight indigo-to-abyss atmospheric wash
    sv("rect", {
      x: COVE.x, y: COVE.y, width: COVE.w, height: COVE.h,
      fill: "url(#mar-sky-veil)"
    }, coveG);

    // Dynamic ambient sky moon & horizon glow (reflects Moon/Sun dial moods subtly!)
    skySunGlow = sv("ellipse", {
      cx: COVE.archCx, cy: 192, rx: 160, ry: 52,
      fill: "#e88a42", opacity: "0.22"
    }, coveG);

    skyMoonGroup = sv("g", { transform: `translate(${COVE.archCx}, 122)` }, coveG);
    sv("circle", { cx: 0, cy: 0, r: 58, fill: "url(#mar-moon-aura)" }, skyMoonGroup);

    // Distant rocky island silhouette along horizon (y ~ 192)
    sv("path", {
      d: "M 92 198 Q 134 178 170 190 Q 198 196 226 196 L 288 196 Q 326 184 366 176 Q 396 172 418 198 Z",
      fill: "#0a1724", opacity: "0.78"
    }, coveG);
    // Tiny distant lighthouse spark on right headland
    sv("circle", { cx: 368, cy: 175, r: 2.2, fill: "#ffd98c", filter: "url(#mar-lantern-glow)" }, coveG);

    // Submerged harbor floor stones & bronze sill at bottom
    sv("rect", { x: COVE.channelL - 4, y: 460, width: COVE.channelR - COVE.channelL + 8, height: 22, fill: "#132227" }, coveG);
    sv("line", { x1: COVE.channelL, y1: 466, x2: COVE.channelR, y2: 466, stroke: "#3a5a60", "stroke-width": 1.6, "stroke-dasharray": "8 4", opacity: "0.7" }, coveG);

    // ---- 2. SAFE PASSAGE WINDOW BAND AT DEPTH = 5 (y = 336) ----
    const targetY = depthToY(TARGET_DEPTH);
    archTargetBand = sv("g", { id: "mar-target-band" }, coveG);
    sv("rect", {
      x: COVE.channelL, y: targetY - 12, width: COVE.channelR - COVE.channelL, height: 24,
      fill: "url(#mar-safe-band)"
    }, archTargetBand);
    sv("line", {
      x1: COVE.channelL, y1: targetY, x2: COVE.channelR, y2: targetY,
      stroke: "#6ce6be", "stroke-width": 1.6, "stroke-dasharray": "6 5", opacity: "0.88"
    }, archTargetBand);
    // Brass channel guide studs on both inner pier walls at depth 5
    sv("polygon", {
      points: `${COVE.channelL},${targetY - 6} ${COVE.channelL + 10},${targetY} ${COVE.channelL},${targetY + 6}`,
      fill: "#f4ce74", stroke: "#281908", "stroke-width": 1.1
    }, archTargetBand);
    sv("polygon", {
      points: `${COVE.channelR},${targetY - 6} ${COVE.channelR - 10},${targetY} ${COVE.channelR},${targetY + 6}`,
      fill: "#f4ce74", stroke: "#281908", "stroke-width": 1.1
    }, archTargetBand);

    // Subtle center plumb-line for drift = 0 alignment inside arch
    sv("line", {
      x1: COVE.archCx, y1: 108, x2: COVE.archCx, y2: 462,
      stroke: "#7bd7bc", "stroke-width": 1, "stroke-dasharray": "3 7", opacity: "0.26"
    }, coveG);

    // ---- 3. FLOATING BRONZE LANTERN GALLEY / BUOY ----
    shipGroup = sv("g", { id: "mar-ship", transform: `translate(${COVE.archCx}, ${depthToY(14)})` }, coveG);
    buildBronzeShip(shipGroup);

    // ---- 4. CARVED ANCIENT LIMESTONE & BRONZE SEA-GATE ARCH ----
    buildSeaGateArch(coveG);

    // ---- 5. CHISELED STONE DEPTH RULER (1..12 côvados) ON RIGHT PIER ----
    buildDepthRuler(coveG);

    // Crisp inner bronze frame around the cove viewport
    sv("rect", {
      x: COVE.x, y: COVE.y, width: COVE.w, height: COVE.h, rx: 4,
      fill: "none", stroke: "url(#mar-bronze-rim)", "stroke-width": 2.4
    }, root);

    // ---- 6. LOWER STONE SILL & TWIN PHYSICAL BRASS NEEDLE GAUGES (y=486..604) ----
    buildLowerGaugeSill(root);
  }

  function buildBronzeShip(g) {
    // Warm lantern glow behind mast
    shipLanternGlow = sv("circle", {
      cx: 0, cy: -42, r: 30,
      fill: "url(#mar-lantern-rad)",
      opacity: "0.85"
    }, g);

    // Carved wooden mast & yardarm
    sv("line", { x1: 0, y1: -4, x2: 0, y2: -54, stroke: "#4a2c10", "stroke-width": 4.2, "stroke-linecap": "round" }, g);
    sv("line", { x1: 0, y1: -4, x2: 0, y2: -54, stroke: "#b7813c", "stroke-width": 1.8, "stroke-linecap": "round" }, g);
    // Curved bronze lantern jib arm
    sv("path", {
      d: "M -20 -46 Q 0 -55 20 -46",
      fill: "none", stroke: "url(#mar-bronze-rim)", "stroke-width": 2.6, "stroke-linecap": "round"
    }, g);

    // Hanging bronze ship lantern at masthead
    const lan = sv("g", { transform: "translate(0, -40)" }, g);
    sv("polygon", { points: "-6,-7 6,-7 4,6 -4,6", fill: "#ffdfa0", stroke: "#5c3610", "stroke-width": 1.4, filter: "url(#mar-lantern-glow)" }, lan);
    sv("path", { d: "M -7,-7 L 0,-13 L 7,-7 Z", fill: "url(#mar-bronze-rim)", stroke: "#2b1908", "stroke-width": 1 }, lan);
    sv("line", { x1: -5, y1: 6, x2: 5, y2: 6, stroke: "#d99e48", "stroke-width": 2.2 }, lan);
    sv("circle", { cx: 0, cy: -1, r: 2.8, fill: "#fffbe6" }, lan);

    // Furled linen sail slung neatly on yardarm
    sv("path", {
      d: "M -18 -45 Q -8 -37 0 -41 Q 8 -37 18 -45 Q 9 -47 0 -46 Q -9 -47 -18 -45 Z",
      fill: "#cfc1a6", stroke: "#4e3c28", "stroke-width": 1, opacity: "0.88"
    }, g);

    // Ancient Greek galley hull with curved bronze prow & sternpost volute
    sv("path", {
      d: "M -46 -12 C -42 -16 -38 -10 -34 -7 L 32 -7 C 37 -11 41 -17 47 -14 C 44 -4 36 8 24 12 L -26 12 C -37 8 -44 -2 -46 -12 Z",
      fill: "url(#mar-hull-grad)", stroke: "#261508", "stroke-width": 1.8,
      filter: "url(#f-cast-shadow)"
    }, g);
    // Bronze ram & gunwale strake highlight
    sv("path", {
      d: "M -36 -5 L 34 -5",
      fill: "none", stroke: "#f0c878", "stroke-width": 1.8, opacity: "0.8"
    }, g);
    // Painted ancient eye (ophthalmos) on prow
    sv("ellipse", { cx: 23, cy: 1, rx: 4.2, ry: 2.5, fill: "#f4e6c8", stroke: "#2a1808", "stroke-width": 0.9 }, g);
    sv("circle", { cx: 23.5, cy: 1, r: 1.4, fill: "#142733" }, g);
    // Decorative bronze shields along side rail
    [-16, -5, 6].forEach(sx => {
      sv("circle", { cx: sx, cy: -1, r: 4.2, fill: "url(#mar-bronze-rim)", stroke: "#2b1908", "stroke-width": 0.9 }, g);
    });
    // Waterline keel reflection bar
    sv("line", { x1: -26, y1: 11, x2: 24, y2: 11, stroke: "#8de4d2", "stroke-width": 1.4, opacity: "0.6" }, g);
  }

  function buildSeaGateArch(parent) {
    const archG = sv("g", { id: "mar-sea-arch" }, parent);

    // Massive carved spandrel + twin piers enclosing the semicircular sea-gate arch
    // Inner arch opening: x=108..392, springing y=214, radius 142 (crown y=72)
    const masonryPath = [
      `M ${COVE.x} ${COVE.y}`,
      `L ${COVE.x + COVE.w} ${COVE.y}`,
      `L ${COVE.x + COVE.w} ${COVE.y + COVE.h}`,
      `L ${COVE.channelR} ${COVE.y + COVE.h}`,
      `L ${COVE.channelR} 214`,
      `A 142 142 0 0 0 ${COVE.channelL} 214`,
      `L ${COVE.channelL} ${COVE.y + COVE.h}`,
      `L ${COVE.x} ${COVE.y + COVE.h}`,
      "Z"
    ].join(" ");

    sv("path", {
      d: masonryPath,
      fill: "url(#mar-stone-l)",
      stroke: "#111719",
      "stroke-width": 1.6,
      filter: "url(#mar-stone-grain)"
    }, archG);

    // Right pier subtle shading override so ruler sits on crisp dark stone
    sv("rect", {
      x: COVE.channelR, y: 120, width: COVE.x + COVE.w - COVE.channelR, height: 362,
      fill: "url(#mar-stone-r)", opacity: "0.86"
    }, archG);

    // Ashlar masonry horizontal courses on left pier
    for (let y = 70; y < 476; y += 36) {
      sv("line", { x1: COVE.x, y1: y, x2: COVE.channelL, y2: y, stroke: "#101618", "stroke-width": 1.2, opacity: "0.7" }, archG);
      sv("line", { x1: COVE.x, y1: y + 1.4, x2: COVE.channelL, y2: y + 1.4, stroke: "#687678", "stroke-width": 0.7, opacity: "0.28" }, archG);
      const jx = (Math.floor(y / 36) % 2 === 0) ? 68 : 88;
      sv("line", { x1: jx, y1: y, x2: jx, y2: y + 36, stroke: "#101618", "stroke-width": 1.1, opacity: "0.58" }, archG);
    }

    // Damp verdigris sea-moss near lower pier bases
    sv("rect", { x: COVE.x, y: 344, width: COVE.channelL - COVE.x, height: 138, fill: "#1a4a44", opacity: "0.22" }, archG);

    // Bronze mooring ring bolted to left pier (at y = 276)
    sv("circle", { cx: 88, cy: 274, r: 9.5, fill: "none", stroke: "#2b1a09", "stroke-width": 4.4 }, archG);
    sv("circle", { cx: 88, cy: 274, r: 9.5, fill: "none", stroke: "url(#mar-bronze-rim)", "stroke-width": 2.4 }, archG);
    sv("circle", { cx: 88, cy: 266, r: 4.5, fill: "url(#mar-bronze-rim)", stroke: "#251607", "stroke-width": 1.1 }, archG);

    // Sculpted bronze-inlaid arch voussoir band around the semicircular vault
    sv("path", {
      d: `M ${COVE.channelL - 10} 214 A 152 152 0 0 1 ${COVE.channelR + 10} 214`,
      fill: "none", stroke: "#181d1f", "stroke-width": 24
    }, archG);
    sv("path", {
      d: `M ${COVE.channelL - 10} 214 A 152 152 0 0 1 ${COVE.channelR + 10} 214`,
      fill: "none", stroke: "url(#pat-bronze)", "stroke-width": 18, opacity: "0.68"
    }, archG);
    sv("path", {
      d: `M ${COVE.channelL} 214 A 142 142 0 0 1 ${COVE.channelR} 214`,
      fill: "none", stroke: "url(#mar-bronze-rim)", "stroke-width": 3.2
    }, archG);
    sv("path", {
      d: `M ${COVE.channelL - 20} 214 A 162 162 0 0 1 ${COVE.channelR + 20} 214`,
      fill: "none", stroke: "url(#mar-bronze-rim)", "stroke-width": 2, opacity: "0.78"
    }, archG);

    // Radial bronze voussoir joints around the arch
    for (let deg = 15; deg <= 165; deg += 15) {
      const rad = (deg * Math.PI) / 180;
      const x1 = COVE.archCx - Math.cos(rad) * 142;
      const y1 = 214 - Math.sin(rad) * 142;
      const x2 = COVE.archCx - Math.cos(rad) * 162;
      const y2 = 214 - Math.sin(rad) * 162;
      sv("line", { x1, y1, x2, y2, stroke: "#181007", "stroke-width": 1.6, opacity: "0.8" }, archG);
    }

    // Carved bronze pier capitals at springing line (y = 210..224)
    sv("rect", {
      x: COVE.x + 2, y: 210, width: COVE.channelL - COVE.x + 4, height: 14, rx: 2,
      fill: "url(#mar-bronze-rim)", stroke: "#281706", "stroke-width": 1.3
    }, archG);
    sv("rect", {
      x: COVE.channelR - 4, y: 210, width: COVE.x + COVE.w - COVE.channelR + 2, height: 14, rx: 2,
      fill: "url(#mar-bronze-rim)", stroke: "#281706", "stroke-width": 1.3
    }, archG);

    // Ornate carved bronze Keystone Medallion at arch crown (250, 62)
    const keyG = sv("g", { transform: `translate(${COVE.archCx}, 62)` }, archG);
    archKeystoneGlow = sv("circle", {
      cx: 0, cy: 0, r: 28,
      fill: "#f5cf72", opacity: "0", filter: "url(#mar-emerald-glow)"
    }, keyG);
    sv("polygon", {
      points: "-20,-20 20,-20 14,18 -14,18",
      fill: "url(#mar-bronze-rim)", stroke: "#261506", "stroke-width": 1.8,
      filter: "url(#f-bronze-bevel)"
    }, keyG);
    // Miniature Poseidon trident engraved on keystone
    sv("path", {
      d: "M 0 11 L 0 -10 M -8 -4 L -8 -10 M 8 -4 L 8 -10 M -8 -4 Q 0 1 8 -4",
      fill: "none", stroke: "#211408", "stroke-width": 2.2, "stroke-linecap": "round"
    }, keyG);

    // Engraved arch top frieze plaque
    sv("rect", {
      x: 42, y: 34, width: 170, height: 22, rx: 3,
      fill: "rgba(10,16,19,0.78)", stroke: "rgba(218,166,86,0.45)", "stroke-width": 1
    }, archG);
    const titleT = sv("text", {
      x: 127, y: 49, "text-anchor": "middle",
      fill: "#e9d2a4", "font-family": "Marcellus, Georgia, serif", "font-size": 11.5, "letter-spacing": "1.2"
    }, archG);
    titleT.textContent = "ARCO DO PORTO";

    sv("rect", {
      x: 294, y: 34, width: 170, height: 22, rx: 3,
      fill: "rgba(10,16,19,0.78)", stroke: "rgba(108,230,190,0.48)", "stroke-width": 1
    }, archG);
    const goalT = sv("text", {
      x: 379, y: 49, "text-anchor": "middle",
      fill: "#98f0d4", "font-family": "Marcellus, Georgia, serif", "font-size": 11.5, "letter-spacing": "1"
    }, archG);
    goalT.textContent = "ALVO: 5 CÔV. · CORR. 0";
  }

  function buildDepthRuler(parent) {
    const rG = sv("g", { id: "mar-depth-ruler" }, parent);

    // Recessed dark-slate ruler inlay plate embedded in right stone pier (x=396..472, y=132..474)
    sv("rect", {
      x: 398, y: 134, width: 74, height: 340, rx: 3,
      fill: "#10181b", stroke: "rgba(212,162,84,0.52)", "stroke-width": 1.3
    }, rG);

    // Header label "CÔV."
    const hdr = sv("text", {
      x: 435, y: 149, "text-anchor": "middle",
      fill: "#d4b47a", "font-family": "Marcellus, Georgia, serif", "font-size": 10.5, "letter-spacing": "1.2"
    }, rG);
    hdr.textContent = "CÔV.";

    // Highlighted emerald-gold target recess at depth 5
    const y5 = depthToY(5);
    sv("rect", {
      x: 400, y: y5 - 12, width: 70, height: 24, rx: 2,
      fill: "rgba(44, 148, 114, 0.38)", stroke: "#6ee6bf", "stroke-width": 1.3
    }, rG);

    // Ticks from 1 to 12 côvados
    for (let d = 1; d <= 12; d++) {
      const y = depthToY(d);
      const isTarget = d === TARGET_DEPTH;
      const isMajor = d % 2 === 0 || isTarget;
      sv("line", {
        x1: 399, y1: y,
        x2: isTarget ? 426 : (isMajor ? 419 : 411), y2: y,
        stroke: isTarget ? "#7cf2cb" : (d >= 11 ? "#df7d66" : "#c9a466"),
        "stroke-width": isTarget ? 2.4 : (isMajor ? 1.5 : 1)
      }, rG);

      if (isMajor) {
        const num = sv("text", {
          x: 446, y: y + 4.5, "text-anchor": "middle",
          fill: isTarget ? "#fff3c9" : (d >= 11 ? "#f09982" : "#d8ccb4"),
          "font-family": "Marcellus, Georgia, serif",
          "font-size": isTarget ? 15.5 : 13,
          "font-weight": isTarget ? "700" : "400"
        }, rG);
        num.textContent = String(d);
      }
    }

    // Small star/diamond icon beside 5
    sv("polygon", {
      points: `463,${y5 - 4} 467,${y5} 463,${y5 + 4} 459,${y5}`,
      fill: "#f4ce74"
    }, rG);

    // Live sliding bronze waterline pointer riding along inner ruler edge (x=398)
    rulerPointerGroup = sv("g", { transform: `translate(398, ${depthToY(14)})` }, rG);
    sv("polygon", {
      points: "-8,0 4,-6 12,-6 12,6 4,6",
      fill: "url(#mar-bronze-rim)", stroke: "#1f1204", "stroke-width": 1.2,
      filter: "url(#f-cast-shadow)"
    }, rulerPointerGroup);
    sv("circle", { cx: 6, cy: 0, r: 2.2, fill: "#fff2cc" }, rulerPointerGroup);
  }

  function buildLowerGaugeSill(root) {
    // Stone instrument plinth (x=18..482, y=486..602)
    sv("rect", {
      x: 18, y: 486, width: 464, height: 116, rx: 5,
      fill: "url(#mar-sill-grad)", stroke: "url(#mar-bronze-rim)", "stroke-width": 1.8
    }, root);
    // Decorative brass sill moulding line
    sv("line", { x1: 26, y1: 493, x2: 474, y2: 493, stroke: "rgba(240,198,120,0.28)", "stroke-width": 1 }, root);

    // ---- LEFT GAUGE: PROFUNDIDADE (0..14, target 5) ----
    const gD = sv("g", { id: "mar-gauge-depth" }, root);
    buildBrassGaugeBase(gD, GAUGE_DEPTH.cx, GAUGE_DEPTH.cy, GAUGE_DEPTH.r, "PROFUNDIDADE");

    // Emerald-gold target arc wedge around 5 côvados
    const a5a = (gaugeAngleForDepth(4.4) - 90) * Math.PI / 180;
    const a5b = (gaugeAngleForDepth(5.6) - 90) * Math.PI / 180;
    const tr = GAUGE_DEPTH.r - 11;
    sv("path", {
      d: `M ${GAUGE_DEPTH.cx + Math.cos(a5a) * tr} ${GAUGE_DEPTH.cy + Math.sin(a5a) * tr} A ${tr} ${tr} 0 0 1 ${GAUGE_DEPTH.cx + Math.cos(a5b) * tr} ${GAUGE_DEPTH.cy + Math.sin(a5b) * tr}`,
      fill: "none", stroke: "#5ee4b8", "stroke-width": 7, "stroke-linecap": "round", opacity: "0.85"
    }, gD);

    // Scale ticks 0..14
    for (let v = 0; v <= 14; v++) {
      const ang = (gaugeAngleForDepth(v) - 90) * Math.PI / 180;
      const major = v === 0 || v === 5 || v === 10 || v === 14;
      const r1 = GAUGE_DEPTH.r - (major ? 14 : 10);
      const r2 = GAUGE_DEPTH.r - 5;
      sv("line", {
        x1: GAUGE_DEPTH.cx + Math.cos(ang) * r1, y1: GAUGE_DEPTH.cy + Math.sin(ang) * r1,
        x2: GAUGE_DEPTH.cx + Math.cos(ang) * r2, y2: GAUGE_DEPTH.cy + Math.sin(ang) * r2,
        stroke: v === 5 ? "#7cf4cc" : (v >= 12 ? "#e87c64" : "#d8be8a"),
        "stroke-width": v === 5 ? 2.4 : (major ? 1.6 : 0.9)
      }, gD);
      if (major) {
        const lr = GAUGE_DEPTH.r - 22;
        const t = sv("text", {
          x: GAUGE_DEPTH.cx + Math.cos(ang) * lr,
          y: GAUGE_DEPTH.cy + Math.sin(ang) * lr + 3.5,
          "text-anchor": "middle",
          fill: v === 5 ? "#9af7d8" : "#c5b79c",
          "font-family": "Marcellus, Georgia, serif",
          "font-size": v === 5 ? 11.5 : 9.5,
          "font-weight": v === 5 ? "700" : "400"
        }, gD);
        t.textContent = String(v);
      }
    }

    // Needle for Depth
    gaugeDepthNeedle = sv("g", { transform: `translate(${GAUGE_DEPTH.cx}, ${GAUGE_DEPTH.cy}) rotate(0)` }, gD);
    buildGaugeNeedle(gaugeDepthNeedle, GAUGE_DEPTH.r - 12);

    // Digital/engraved brass readout plate below Depth dial
    gaugeDepthPill = sv("rect", {
      x: GAUGE_DEPTH.cx - 58, y: 575, width: 116, height: 22, rx: 3,
      fill: "#0b1113", stroke: "rgba(218,165,86,0.52)", "stroke-width": 1.1
    }, gD);
    gaugeDepthText = sv("text", {
      x: GAUGE_DEPTH.cx, y: 590.5, "text-anchor": "middle",
      fill: "#f2dfba", "font-family": "Alegreya Sans, sans-serif", "font-size": 14, "font-weight": "700"
    }, gD);
    gaugeDepthText.textContent = "14 / Alvo 5";

    // ---- RIGHT GAUGE: CORRENTE (-7..0..+7, target 0) ----
    const gC = sv("g", { id: "mar-gauge-drift" }, root);
    buildBrassGaugeBase(gC, GAUGE_DRIFT.cx, GAUGE_DRIFT.cy, GAUGE_DRIFT.r, "CORRENTE");

    // Emerald-gold calm zone arc centered at 0 (top 12 o'clock)
    const a0a = (gaugeAngleForDrift(-0.65) - 90) * Math.PI / 180;
    const a0b = (gaugeAngleForDrift(0.65) - 90) * Math.PI / 180;
    sv("path", {
      d: `M ${GAUGE_DRIFT.cx + Math.cos(a0a) * tr} ${GAUGE_DRIFT.cy + Math.sin(a0a) * tr} A ${tr} ${tr} 0 0 1 ${GAUGE_DRIFT.cx + Math.cos(a0b) * tr} ${GAUGE_DRIFT.cy + Math.sin(a0b) * tr}`,
      fill: "none", stroke: "#5ee4b8", "stroke-width": 7, "stroke-linecap": "round", opacity: "0.85"
    }, gC);

    // Scale ticks -6..+6
    for (let v = -6; v <= 6; v++) {
      const ang = (gaugeAngleForDrift(v) - 90) * Math.PI / 180;
      const major = v === -6 || v === -3 || v === 0 || v === 3 || v === 6;
      const r1 = GAUGE_DRIFT.r - (major ? 14 : 10);
      const r2 = GAUGE_DRIFT.r - 5;
      sv("line", {
        x1: GAUGE_DRIFT.cx + Math.cos(ang) * r1, y1: GAUGE_DRIFT.cy + Math.sin(ang) * r1,
        x2: GAUGE_DRIFT.cx + Math.cos(ang) * r2, y2: GAUGE_DRIFT.cy + Math.sin(ang) * r2,
        stroke: v === 0 ? "#7cf4cc" : "#d8be8a",
        "stroke-width": v === 0 ? 2.4 : (major ? 1.5 : 0.9)
      }, gC);
      if (v === -6 || v === 0 || v === 6) {
        const lr = GAUGE_DRIFT.r - 22;
        const t = sv("text", {
          x: GAUGE_DRIFT.cx + Math.cos(ang) * lr,
          y: GAUGE_DRIFT.cy + Math.sin(ang) * lr + 3.5,
          "text-anchor": "middle",
          fill: v === 0 ? "#9af7d8" : "#c5b79c",
          "font-family": "Marcellus, Georgia, serif",
          "font-size": v === 0 ? 11.5 : 9.5,
          "font-weight": v === 0 ? "700" : "400"
        }, gC);
        t.textContent = v === 0 ? "0" : (v < 0 ? "−6" : "+6");
      }
    }

    // Needle for Drift
    gaugeDriftNeedle = sv("g", { transform: `translate(${GAUGE_DRIFT.cx}, ${GAUGE_DRIFT.cy}) rotate(0)` }, gC);
    buildGaugeNeedle(gaugeDriftNeedle, GAUGE_DRIFT.r - 12);

    // Readout plate below Drift dial
    gaugeDriftPill = sv("rect", {
      x: GAUGE_DRIFT.cx - 58, y: 575, width: 116, height: 22, rx: 3,
      fill: "#0b1113", stroke: "rgba(218,165,86,0.52)", "stroke-width": 1.1
    }, gC);
    gaugeDriftText = sv("text", {
      x: GAUGE_DRIFT.cx, y: 590.5, "text-anchor": "middle",
      fill: "#f2dfba", "font-family": "Alegreya Sans, sans-serif", "font-size": 14, "font-weight": "700"
    }, gC);
    gaugeDriftText.textContent = "−1 / Alvo 0";

    // ---- CENTER BRONZE LOCK MEDALLION BETWEEN GAUGES (cx=250, cy=546) ----
    const lockG = sv("g", { transform: "translate(250, 546)" }, root);
    sv("rect", {
      x: -36, y: -38, width: 72, height: 78, rx: 5,
      fill: "#0d1417", stroke: "rgba(212,162,84,0.44)", "stroke-width": 1.2
    }, lockG);
    const lockLbl = sv("text", {
      x: 0, y: -23, "text-anchor": "middle",
      fill: "#cbb58b", "font-family": "Marcellus, Georgia, serif", "font-size": 9.5, "letter-spacing": "1"
    }, lockG);
    lockLbl.textContent = "SELO";

    // Two small indicator jewels (Left=Depth OK, Right=Drift OK)
    centerLampL = sv("circle", { cx: -17, cy: -8, r: 5.5, fill: "#1b282b", stroke: "#8a6835", "stroke-width": 1.2 }, lockG);
    centerLampR = sv("circle", { cx:  17, cy: -8, r: 5.5, fill: "#1b282b", stroke: "#8a6835", "stroke-width": 1.2 }, lockG);

    // Central passage seal jewel
    sv("circle", { cx: 0, cy: 16, r: 16, fill: "url(#mar-bronze-rim)", stroke: "#281706", "stroke-width": 1.4 }, lockG);
    centerJewel = sv("circle", { cx: 0, cy: 16, r: 10.5, fill: "#162a30", stroke: "#4d3210", "stroke-width": 1.2 }, lockG);
    // Tiny ship/wave anchor emblem inside seal
    sv("path", {
      d: "M 0 9 L 0 22 M -5 18 Q 0 24 5 18 M -4 12 L 4 12",
      fill: "none", stroke: "#c9b385", "stroke-width": 1.4, "stroke-linecap": "round"
    }, lockG);
  }

  function buildBrassGaugeBase(parent, cx, cy, r, title) {
    // Engraved title directly above gauge
    const lbl = sv("text", {
      x: cx, y: 503, "text-anchor": "middle",
      fill: "#e7cfa0", "font-family": "Marcellus, Georgia, serif", "font-size": 12, "letter-spacing": "1.2"
    }, parent);
    lbl.textContent = title;

    // Outer hammered bronze bezel
    sv("circle", {
      cx, cy, r: r + 4,
      fill: "url(#mar-bronze-rim)", stroke: "#261607", "stroke-width": 1.6,
      filter: "url(#f-bronze-bevel)"
    }, parent);
    // Recessed dark gauge face
    sv("circle", {
      cx, cy, r: r - 2,
      fill: "url(#mar-gauge-face)", stroke: "#483014", "stroke-width": 1.2
    }, parent);
    // Subtle inner bronze ring
    sv("circle", {
      cx, cy, r: r - 15,
      fill: "none", stroke: "rgba(218,168,88,0.22)", "stroke-width": 0.9
    }, parent);
  }

  function buildGaugeNeedle(g, len) {
    sv("polygon", {
      points: `-3.2,8 0,${-len} 3.2,8`,
      fill: "#1a0e03", transform: "translate(1.5, 2)", opacity: "0.55"
    }, g);
    sv("polygon", {
      points: `-3,8 0,${-len} 3,8`,
      fill: "url(#mar-needle-grad)", stroke: "#3a2107", "stroke-width": 0.8
    }, g);
    sv("circle", { cx: 0, cy: 0, r: 6.2, fill: "url(#mar-bronze-rim)", stroke: "#2a1806", "stroke-width": 1.1 }, g);
    sv("circle", { cx: 0, cy: 0, r: 2.2, fill: "#fff2cc" }, g);
  }

  /* ==================== RIGHT CABINET: RESPONSIVE OBSERVATORY & 3 ROTARY BRONZE DIALS ==================== */
  function injectObservatoryStyles() {
    if (document.getElementById("mar-obs-style")) return;
    const st = document.createElement("style");
    st.id = "mar-obs-style";
    st.textContent = `
      .mar-obs-head{
        display:flex;align-items:center;justify-content:space-between;gap:8px;
        padding-bottom:7px;border-bottom:1px solid rgba(218,168,88,.28);
      }
      .mar-obs-title{
        font-family:Marcellus,Georgia,serif;font-size:13px;letter-spacing:.16em;
        text-transform:uppercase;color:#edd094;
      }
      .mar-obs-base{
        font-size:12.5px;color:#a8b8b0;font-weight:600;
      }
      .mar-dial-list{
        display:flex;flex-direction:column;gap:10px;flex:1;justify-content:space-evenly;
      }
      .mar-dial-card{
        display:grid;grid-template-columns:126px minmax(0,1fr);gap:12px;align-items:center;
        padding:10px 12px;border-radius:5px;
        background:linear-gradient(180deg,rgba(14,24,27,.84),rgba(8,14,16,.94));
        border:1px solid rgba(206,156,78,.36);
        box-shadow:inset 0 2px 8px rgba(0,0,0,.55), 0 4px 10px rgba(0,0,0,.35);
      }
      .mar-dial-svg{
        width:126px;height:126px;display:block;cursor:pointer;
        filter:drop-shadow(0 5px 8px rgba(0,0,0,.55));
      }
      .mar-dial-info{
        display:flex;flex-direction:column;gap:6px;min-width:0;
      }
      .mar-dial-top{
        display:flex;align-items:center;justify-content:space-between;gap:6px;
      }
      .mar-dial-cat{
        font-family:Marcellus,Georgia,serif;font-size:12px;letter-spacing:.14em;
        color:#d9b066;text-transform:uppercase;
      }
      .mar-pips{display:flex;gap:5px;align-items:center}
      .mar-pip{
        width:8px;height:8px;border-radius:50%;
        background:#162326;border:1.2px solid #8a6936;
        transition:background .18s,border-color .18s,box-shadow .18s;
      }
      .mar-pip.on{
        background:#f5ce74;border-color:#fff2c9;box-shadow:0 0 6px rgba(245,206,116,.65);
      }
      .mar-dial-name{
        font-family:Marcellus,Georgia,serif;font-size:22px;line-height:1.1;
        color:#faf0dc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
      }
      .mar-vec-row{
        display:grid;grid-template-columns:1fr 1fr;gap:6px;
      }
      .mar-vec-chip{
        padding:4px 7px;border-radius:4px;text-align:center;
        background:#091114;border:1px solid rgba(212,162,84,.36);
        font-size:14.5px;font-weight:700;letter-spacing:.02em;
      }
      .mar-turn-row{
        display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px;
      }
      .mar-turn-hint{
        font-size:12px;color:#9daea6;font-style:italic;
      }
      .mar-lug-pair{display:flex;gap:8px}
      .mar-knob-btn{
        width:44px;height:44px;min-height:44px;padding:0;border-radius:50%;
        display:inline-flex;align-items:center;justify-content:center;
        font-family:Marcellus,Georgia,serif;font-size:19px;font-weight:700;color:#fff2cf;
        background:
          radial-gradient(circle at 35% 28%, rgba(196,138,58,.92), rgba(102,62,18,.96) 65%, rgba(56,33,9,.99)),
          url("./assets/puzzles-teste/tex-bronze-patina.jpg") center/140px;
        background-blend-mode:multiply;
        border:1.5px solid #eec372;
        box-shadow:inset 0 1px 1px rgba(255,238,194,.45), 0 3px 8px rgba(0,0,0,.55);
      }
      .mar-knob-btn:hover{border-color:#fff0be;filter:brightness(1.1)}
      .mar-knob-btn:active{transform:scale(.95)}
      @media (max-width:440px){
        .mar-dial-card{grid-template-columns:108px minmax(0,1fr);gap:10px;padding:8px 9px}
        .mar-dial-svg{width:108px;height:108px}
        .mar-dial-name{font-size:19px}
        .mar-vec-chip{font-size:13.5px;padding:3px 5px}
        .mar-turn-hint{display:none}
      }
    `;
    document.head.appendChild(st);
  }

  function buildRightObservatory() {
    injectObservatoryStyles();
    obsEl.replaceChildren();
    dialUI.length = 0;

    const head = h("div", { class: "mar-obs-head" });
    head.append(
      h("span", { class: "mar-obs-title" }, "Observatório das Marés"),
      h("span", { class: "mar-obs-base" }, "Base: 6 côv. · 0 corr.")
    );
    obsEl.appendChild(head);

    const list = h("div", { class: "mar-dial-list" });
    DIALS.forEach((dial, idx) => {
      const card = h("div", { class: "mar-dial-card", "data-dial": dial.id });

      // Left: Inline SVG Hammered-Bronze Circular Rotary Dial (viewBox -76 -76 152 152)
      const dSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      dSvg.setAttribute("viewBox", "-76 -76 152 152");
      dSvg.setAttribute("class", "mar-dial-svg");
      dSvg.setAttribute("role", "button");
      dSvg.setAttribute("tabindex", "0");
      dSvg.setAttribute("aria-label", `${dial.label}: avançar posição`);

      // Outer scalloped hammered-bronze fixed bezel
      sv("circle", { cx: 0, cy: 0, r: 71, fill: "url(#pat-bronze)", stroke: "#2b1908", "stroke-width": 2.2 }, dSvg);
      sv("circle", { cx: 0, cy: 0, r: 71, fill: "url(#mar-bronze-rim)", opacity: "0.58", filter: "url(#f-bronze-bevel)" }, dSvg);

      // 16 milled gear-edge knurling ticks
      for (let k = 0; k < 16; k++) {
        const a = (k * 22.5 * Math.PI) / 180;
        const isCard = k % 4 === 0;
        sv("line", {
          x1: Math.cos(a) * (isCard ? 61 : 65), y1: Math.sin(a) * (isCard ? 61 : 65),
          x2: Math.cos(a) * 70, y2: Math.sin(a) * 70,
          stroke: isCard ? "#fff0c4" : "#3a220b",
          "stroke-width": isCard ? 2 : 1.2,
          opacity: isCard ? "0.85" : "0.65"
        }, dSvg);
      }

      // Rotating engraved bronze rotor ring
      const rotorG = sv("g", { class: "mar-dial-rotor", transform: `rotate(${dialCurDeg[idx]})` }, dSvg);
      sv("circle", { cx: 0, cy: 0, r: 59, fill: "#181d1e", stroke: "#d9a24b", "stroke-width": 3.4 }, rotorG);
      sv("circle", { cx: 0, cy: 0, r: 53, fill: "none", stroke: "rgba(235,190,112,0.34)", "stroke-width": 1, "stroke-dasharray": "4 4" }, rotorG);
      for (let s = 0; s < 4; s++) {
        const a = ((s * 90 - 90) * Math.PI) / 180;
        sv("circle", {
          cx: Math.cos(a) * 53, cy: Math.sin(a) * 53, r: s === 0 ? 5.2 : 3.8,
          fill: s === 0 ? "#ffe39c" : "#c8903c", stroke: "#241405", "stroke-width": 1.1
        }, rotorG);
      }

      // Deep recessed obsidian/lapis center medallion
      sv("circle", { cx: 0, cy: 0, r: 44, fill: "#0e1a20", stroke: "#d9a24b", "stroke-width": 2.2 }, dSvg);
      sv("circle", { cx: 0, cy: 0, r: 39, fill: "none", stroke: "rgba(125,195,180,0.24)", "stroke-width": 1 }, dSvg);

      // Center sculpted emblem
      const emblemG = sv("g", { class: "mar-dial-emblem" }, dSvg);
      let windArrowG = null;
      if (dial.id === "vento") {
        windArrowG = buildWindCompassEmblem(emblemG);
      }

      // Fixed 12 o'clock golden index triangle pointer
      sv("polygon", { points: "-7,-72 7,-72 0,-59", fill: "#ffd982", stroke: "#281706", "stroke-width": 1.3 }, dSvg);

      dSvg.addEventListener("click", () => stepDial(idx, 1));
      dSvg.addEventListener("keydown", e => {
        if (e.key === "ArrowLeft") { e.preventDefault(); stepDial(idx, -1); }
        else if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") { e.preventDefault(); stepDial(idx, 1); }
      });

      // Right: Clean engraved info + vector chips + circular hammered-bronze ↺ ↻ knobs
      const info = h("div", { class: "mar-dial-info" });
      const topRow = h("div", { class: "mar-dial-top" });
      topRow.appendChild(h("span", { class: "mar-dial-cat" }, `${dial.numeral} · ${dial.label}`));
      const pipsWrap = h("div", { class: "mar-pips", "aria-hidden": "true" });
      const pips = [];
      for (let p = 0; p < 4; p++) {
        const pip = h("span", { class: "mar-pip" });
        pipsWrap.appendChild(pip);
        pips.push(pip);
      }
      topRow.appendChild(pipsWrap);

      const nameEl = h("div", { class: "mar-dial-name" }, dial.stops[dialIdx[idx]].name);

      const vecRow = h("div", { class: "mar-vec-row" });
      const vecDepthEl = h("span", { class: "mar-vec-chip" });
      const vecDriftEl = h("span", { class: "mar-vec-chip" });
      vecRow.append(vecDepthEl, vecDriftEl);

      const turnRow = h("div", { class: "mar-turn-row" });
      turnRow.appendChild(h("span", { class: "mar-turn-hint" }, dial.sub));
      const lugPair = h("div", { class: "mar-lug-pair" });
      const prevBtn = h("button", {
        type: "button", class: "mar-knob-btn",
        "aria-label": `${dial.label}: girar para posição anterior`,
        onclick: () => stepDial(idx, -1)
      }, "↺");
      const nextBtn = h("button", {
        type: "button", class: "mar-knob-btn",
        "aria-label": `${dial.label}: girar para próxima posição`,
        onclick: () => stepDial(idx, 1)
      }, "↻");
      lugPair.append(prevBtn, nextBtn);
      turnRow.appendChild(lugPair);

      info.append(topRow, nameEl, vecRow, turnRow);
      card.append(dSvg, info);
      list.appendChild(card);

      dialUI[idx] = {
        rotorG, emblemG, windArrowG,
        nameEl, vecDepthEl, vecDriftEl, pips, dialHit: dSvg
      };
    });

    obsEl.appendChild(list);
  }

  /* ==================== SCULPTED DIAL EMBLEMS ==================== */
  function renderMoonEmblem(g, stopIdx) {
    g.replaceChildren();
    // Tiny decorative starlight dots inside lunar medallion
    [[-24, -18], [22, -20], [25, 16], [-21, 20]].forEach(([sx, sy], i) => {
      sv("circle", { cx: sx, cy: sy, r: i % 2 === 0 ? 1.5 : 1.1, fill: "#d6e9ff", opacity: "0.62" }, g);
    });

    if (stopIdx === 0) {
      // Nova: dark obsidian disc with silver-bronze eclipse corona
      sv("circle", { cx: 0, cy: 0, r: 23, fill: "#0a1116", stroke: "#8aa5b8", "stroke-width": 1.6, "stroke-dasharray": "4 3" }, g);
      sv("circle", { cx: 0, cy: 0, r: 19, fill: "#070c10", stroke: "rgba(180,210,235,0.28)", "stroke-width": 1 }, g);
    } else if (stopIdx === 1) {
      // Crescente: glowing silver-gold waxing crescent (bright right limb)
      sv("circle", { cx: 0, cy: 0, r: 22, fill: "#0c161d", stroke: "rgba(190,218,235,0.28)", "stroke-width": 1 }, g);
      sv("path", {
        d: "M 2 -22 A 22 22 0 1 1 2 22 A 15 22 0 1 0 2 -22 Z",
        fill: "#f3e8c8", stroke: "#d4a450", "stroke-width": 1.1,
        filter: "url(#f-gold-glow)"
      }, g);
    } else if (stopIdx === 2) {
      // Cheia: radiant sculpted full moon pearl with subtle maria
      sv("circle", { cx: 0, cy: 0, r: 22, fill: "#f6ecd4", stroke: "#e5b864", "stroke-width": 1.5, filter: "url(#f-gold-glow)" }, g);
      sv("circle", { cx: -6, cy: -5, r: 6.5, fill: "#d8cbb0", opacity: "0.55" }, g);
      sv("circle", { cx: 7, cy: 5, r: 5, fill: "#d0c2a4", opacity: "0.48" }, g);
      sv("circle", { cx: 4, cy: -9, r: 3.2, fill: "#d4c7ac", opacity: "0.45" }, g);
    } else {
      // Minguante: waning crescent (bright left limb)
      sv("circle", { cx: 0, cy: 0, r: 22, fill: "#0c161d", stroke: "rgba(190,218,235,0.28)", "stroke-width": 1 }, g);
      sv("path", {
        d: "M -2 -22 A 22 22 0 1 0 -2 22 A 15 22 0 1 1 -2 -22 Z",
        fill: "#dbe8f2", stroke: "#7fb8c7", "stroke-width": 1.1
      }, g);
    }
  }

  function renderSunEmblem(g, stopIdx) {
    g.replaceChildren();
    // Horizon line across lower third of solar medallion
    const horY = 12;
    sv("path", {
      d: `M -35 ${horY} Q -18 ${horY - 3} 0 ${horY} Q 18 ${horY + 3} 35 ${horY}`,
      fill: "none", stroke: "#5da3a0", "stroke-width": 1.5, opacity: "0.75"
    }, g);

    if (stopIdx === 0) {
      // Alba: rose-gold rising sun half over horizon with morning rays
      for (let a = -160; a <= -20; a += 28) {
        const r = (a * Math.PI) / 180;
        sv("line", {
          x1: Math.cos(r) * 16, y1: horY + Math.sin(r) * 16,
          x2: Math.cos(r) * 28, y2: horY + Math.sin(r) * 28,
          stroke: "#f4bd6c", "stroke-width": 2, "stroke-linecap": "round"
        }, g);
      }
      sv("path", {
        d: `M -14 ${horY} A 14 14 0 0 1 14 ${horY} Z`,
        fill: "#ffd98a", stroke: "#c97e2a", "stroke-width": 1.2, filter: "url(#f-gold-glow)"
      }, g);
    } else if (stopIdx === 1) {
      // Zênite: blazing high-noon golden Helios disc with 12 sculpted rays
      const sy = -7;
      for (let i = 0; i < 12; i++) {
        const r = (i * 30 * Math.PI) / 180;
        const longRay = i % 2 === 0;
        sv("line", {
          x1: Math.cos(r) * 14, y1: sy + Math.sin(r) * 14,
          x2: Math.cos(r) * (longRay ? 24 : 20), y2: sy + Math.sin(r) * (longRay ? 24 : 20),
          stroke: longRay ? "#ffe08c" : "#d99b3c", "stroke-width": longRay ? 2.2 : 1.4, "stroke-linecap": "round"
        }, g);
      }
      sv("circle", { cx: 0, cy: sy, r: 12, fill: "#fff0b3", stroke: "#d98d28", "stroke-width": 1.4, filter: "url(#f-gold-glow)" }, g);
    } else if (stopIdx === 2) {
      // Ocaso: deep amber-crimson setting sun dipping below horizon
      for (let a = -150; a <= -30; a += 30) {
        const r = (a * Math.PI) / 180;
        sv("line", {
          x1: Math.cos(r) * 15, y1: horY + 2 + Math.sin(r) * 15,
          x2: Math.cos(r) * 25, y2: horY + 2 + Math.sin(r) * 25,
          stroke: "#e6734c", "stroke-width": 1.8, "stroke-linecap": "round", opacity: "0.85"
        }, g);
      }
      sv("path", {
        d: `M -13 ${horY} A 13 13 0 0 1 13 ${horY} Z`,
        fill: "#e86e42", stroke: "#8f2c16", "stroke-width": 1.2
      }, g);
      // Shimmering sunset reflection under sea line
      sv("line", { x1: -11, y1: horY + 6, x2: 11, y2: horY + 6, stroke: "#f08a58", "stroke-width": 2, opacity: "0.7" }, g);
      sv("line", { x1: -6, y1: horY + 11, x2: 6, y2: horY + 11, stroke: "#e6734c", "stroke-width": 1.5, opacity: "0.5" }, g);
    } else {
      // Meia-Noite: dark zenith night sky with 3 bright compass stars & sunken sun halo below horizon
      [[-14, -14], [0, -21], [15, -12]].forEach(([sx, sy], i) => {
        const sz = i === 1 ? 5.5 : 3.8;
        sv("path", {
          d: `M ${sx} ${sy - sz} L ${sx + sz * 0.28} ${sy - sz * 0.28} L ${sx + sz} ${sy} L ${sx + sz * 0.28} ${sy + sz * 0.28} L ${sx} ${sy + sz} L ${sx - sz * 0.28} ${sy + sz * 0.28} L ${sx - sz} ${sy} L ${sx - sz * 0.28} ${sy - sz * 0.28} Z`,
          fill: "#e6f2ff", opacity: i === 1 ? "0.95" : "0.78"
        }, g);
      });
      sv("path", {
        d: `M -10 ${horY + 1} A 10 10 0 0 0 10 ${horY + 1}`,
        fill: "none", stroke: "#5c8bb8", "stroke-width": 1.5, "stroke-dasharray": "3 2", opacity: "0.7"
      }, g);
    }
  }

  function buildWindCompassEmblem(g) {
    // 8-point engraved compass rose star
    sv("polygon", {
      points: "0,-26 4,-4 26,0 4,4 0,26 -4,4 -26,0 -4,-4",
      fill: "rgba(110,168,158,0.22)", stroke: "rgba(218,168,88,0.45)", "stroke-width": 0.9
    }, g);

    // Cardinal letters N / L / S / O engraved neatly inside medallion
    const cards = [
      ["N", 0, -26], ["L", 28, 4], ["S", 0, 34], ["O", -28, 4]
    ];
    cards.forEach(([ch, x, y]) => {
      const t = sv("text", {
        x, y, "text-anchor": "middle",
        fill: "#d6be8e", "font-family": "Marcellus, Georgia, serif", "font-size": 11, "font-weight": "700"
      }, g);
      t.textContent = ch;
    });

    // Rotating forged-gold wind arrow (rotates cleanly to 0°/90°/180°/270°)
    const arrow = sv("g", { transform: `rotate(${dialCurDeg[2]})` }, g);
    sv("polygon", {
      points: "0,-23 6.5,5 0,0 -6.5,5",
      fill: "#ffd87d", stroke: "#3b2107", "stroke-width": 1.1,
      filter: "url(#f-gold-glow)"
    }, arrow);
    sv("polygon", {
      points: "0,21 4.2,2 0,6 -4.2,2",
      fill: "#7c5b2a", stroke: "#281706", "stroke-width": 1
    }, arrow);
    sv("circle", { cx: 0, cy: 0, r: 4.4, fill: "url(#mar-bronze-rim)", stroke: "#261506", "stroke-width": 1 }, arrow);
    return arrow;
  }

  /* ==================== INTERACTION & STATE SYNC ==================== */
  function stepDial(idx, dir) {
    const prev = computePhysics();
    dialIdx[idx] = (dialIdx[idx] + dir + 4) % 4;
    dialTargetDeg[idx] += dir * 90;
    moveCount++;

    const next = computePhysics();

    // Layered mechanical + nautical micro-foley
    foley.ratchetClick();
    setTimeout(() => {
      try { foley.waterSplash(); } catch {}
    }, 36);

    // Spawn water splash droplets proportional to tide shift
    spawnSplash(next.depth - prev.depth, next.drift - prev.drift);

    if (prefersReducedMotion()) {
      smoothDepth = next.depth;
      smoothDrift = next.drift;
      dialCurDeg[idx] = dialTargetDeg[idx];
    }

    updateUI(true);
  }

  function spawnSplash(deltaD, deltaC) {
    const count = Math.min(18, 6 + Math.abs(deltaD) * 2 + Math.abs(deltaC) * 2);
    const wy = depthToY(smoothDepth);
    for (let i = 0; i < count; i++) {
      splashDrops.push({
        x: COVE.channelL + 22 + Math.random() * (COVE.channelR - COVE.channelL - 44),
        y: wy + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 48 + deltaC * 16,
        vy: -32 - Math.random() * 54 - Math.abs(deltaD) * 6,
        r: 1.5 + Math.random() * 2.2,
        life: 1
      });
    }
  }

  function spawnVictoryBurst() {
    solveBurst = 1;
    const wy = depthToY(TARGET_DEPTH);
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const spd = 28 + Math.random() * 78;
      victorySparks.push({
        x: COVE.archCx + (Math.random() - 0.5) * 80,
        y: wy - 20 + (Math.random() - 0.5) * 50,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        r: 1.8 + Math.random() * 2.8,
        life: 1,
        gold: i % 3 !== 0
      });
    }
  }

  function updateUI(allowSolveTrigger) {
    const { depth, drift } = computePhysics();
    const depthOk = depth === TARGET_DEPTH;
    const driftOk = drift === TARGET_DRIFT;
    const isSolved = depthOk && driftOk;

    // 1. Update each of the 3 responsive observatory dials
    DIALS.forEach((dial, idx) => {
      const ui = dialUI[idx];
      const st = dial.stops[dialIdx[idx]];
      ui.nameEl.textContent = st.name;

      ui.vecDepthEl.textContent = `Maré: ${fmtSigned(st.d)}`;
      ui.vecDepthEl.style.color = st.d < 0 ? "#85ebd0" : st.d > 0 ? "#f5c478" : "#dce6e0";

      ui.vecDriftEl.textContent = `Corr: ${fmtSigned(st.c)}`;
      ui.vecDriftEl.style.color = st.c < 0 ? "#9ad8ff" : st.c > 0 ? "#f2b082" : "#dce6e0";

      ui.pips.forEach((pip, pIdx) => {
        pip.classList.toggle("on", pIdx === dialIdx[idx]);
      });

      if (dial.id === "lua") renderMoonEmblem(ui.emblemG, dialIdx[idx]);
      else if (dial.id === "sol") renderSunEmblem(ui.emblemG, dialIdx[idx]);

      ui.dialHit.setAttribute("aria-label", `${dial.label}: ${st.name} (Maré ${fmtSigned(st.d)}, Corrente ${fmtSigned(st.c)}). Clique para avançar.`);
    });

    // 2. Modulate twilight harbor sky subtly by Lua & Sol stops
    if (skyMoonGroup) {
      const moonOpacity = [0.22, 0.72, 1.0, 0.56][dialIdx[0]];
      skyMoonGroup.setAttribute("opacity", String(moonOpacity));
    }
    if (skySunGlow) {
      const sunStyles = [
        { fill: "#e69460", op: "0.34" }, // Alba
        { fill: "#69b0d8", op: "0.30" }, // Zênite (pale nocturnal azure lift)
        { fill: "#d95b3c", op: "0.38" }, // Ocaso
        { fill: "#183354", op: "0.14" }  // Meia-Noite
      ][dialIdx[1]];
      skySunGlow.setAttribute("fill", sunStyles.fill);
      skySunGlow.setAttribute("opacity", sunStyles.op);
    }

    // 3. Update physical gauge readouts & center seal lamps
    if (gaugeDepthText) {
      gaugeDepthText.textContent = depthOk ? "5 côv. ✓" : `${depth} / Alvo 5`;
      gaugeDepthText.setAttribute("fill", depthOk ? "#86f5cf" : (depth >= 12 || depth <= 2 ? "#f79c84" : "#f2dfba"));
      gaugeDepthPill.setAttribute("stroke", depthOk ? "#5ee4b8" : "rgba(218,165,86,0.52)");
    }
    if (gaugeDriftText) {
      gaugeDriftText.textContent = driftOk ? "0 · Calma ✓" : `${fmtSigned(drift)} / Alvo 0`;
      gaugeDriftText.setAttribute("fill", driftOk ? "#86f5cf" : "#f2dfba");
      gaugeDriftPill.setAttribute("stroke", driftOk ? "#5ee4b8" : "rgba(218,165,86,0.52)");
    }

    if (centerLampL) {
      centerLampL.setAttribute("fill", depthOk ? "#5ee4b8" : "#1b282b");
      centerLampL.setAttribute("stroke", depthOk ? "#d7fff1" : "#8a6835");
    }
    if (centerLampR) {
      centerLampR.setAttribute("fill", driftOk ? "#5ee4b8" : "#1b282b");
      centerLampR.setAttribute("stroke", driftOk ? "#d7fff1" : "#8a6835");
    }
    if (centerJewel) {
      centerJewel.setAttribute("fill", isSolved ? "#f5cf6e" : (depthOk || driftOk ? "#29695e" : "#162a30"));
      centerJewel.setAttribute("filter", isSolved ? "url(#mar-emerald-glow)" : "");
    }
    if (archKeystoneGlow) {
      archKeystoneGlow.setAttribute("opacity", isSolved ? "0.9" : "0");
    }

    // 4. Stat pill & status bar
    const statEl = $("mar-stat");
    if (statEl) {
      statEl.textContent = `Profundidade: ${depth} / 5 côv. · Corrente: ${fmtSigned(drift)} / 0`;
    }

    if (isSolved) {
      setStatus(
        "mar-status",
        "ok",
        "Janela marinha alinhada! Profundidade exata em 5 côvados e corrente nula — o arco do porto brilha em ouro e a passagem está livre."
      );
      if (allowSolveTrigger && !solvedNow) {
        solvedNow = true;
        everSolved = true;
        spawnVictoryBurst();
        markSolved("mares");
        renderVictory(
          "mar-victory",
          "mares",
          "O Arco das Marés se Abre!",
          "Lua Crescente (−1, +2), Sol à Meia-Noite (−1, −1) e Vento Euro a Leste (+1, −1) compõem a única janela segura dentre as 64 combinações.\nA superfície do porto repousa serena em exatamente 5 côvados, sem corrente lateral, permitindo que a embarcação atravesse sob a chave de bronze.",
          () => resetPuzzle(true)
        );
      }
    } else {
      solvedNow = false;
      if (depthOk) {
        setStatus(
          "mar-status",
          "warn",
          `Profundidade exata de 5 côvados alcançada! Falta anular a corrente lateral (${fmtSigned(drift)}, puxando para ${drift > 0 ? "leste" : "oeste"}).`
        );
      } else if (driftOk) {
        setStatus(
          "mar-status",
          "warn",
          `Águas perfeitamente calmas (corrente 0), mas a profundidade está em ${depth} côvados — ${depth > TARGET_DEPTH ? "ainda alta demais" : "baixa demais"} para o alvo 5.`
        );
      } else if (depth >= 12) {
        setStatus(
          "mar-status",
          "warn",
          `Arco inundado (${depth} côvados) com corrente ${fmtSigned(drift)}. Combine Lua, Sol e Vento para drenar a maré até 5 côvados e zerar a corrente.`
        );
      } else if (depth <= 2) {
        setStatus(
          "mar-status",
          "warn",
          `Maré baixa demais (${depth} côvados, risco de encalhe) e corrente ${fmtSigned(drift)}. Eleve a água para 5 côvados e equilibre a corrente em 0.`
        );
      } else {
        setStatus(
          "mar-status",
          "info",
          `Profundidade em ${depth} côvados (${depth > TARGET_DEPTH ? "acima" : "abaixo"} do alvo 5) e corrente lateral ${fmtSigned(drift)} para ${drift > 0 ? "leste" : "oeste"}.`
        );
      }
    }

    // Immediate SVG transform sync & single canvas repaint (keeps reduced-motion crisp)
    applyDynamicSvgTransforms();
    renderCanvas(0.016);
  }

  function applyDynamicSvgTransforms() {
    const wy = depthToY(smoothDepth);
    const waveBob = prefersReducedMotion() ? 0 : Math.sin(elapsed * 2.1) * 2.8;
    const waveTilt = prefersReducedMotion() ? 0 : Math.cos(elapsed * 1.65) * 1.6;

    // Floating bronze lantern ship position & drift tilt
    if (shipGroup) {
      const shipX = Math.max(COVE.channelL + 52, Math.min(COVE.channelR - 52, COVE.archCx + smoothDrift * 13.5));
      const shipY = Math.max(108, Math.min(454, wy - 3 + waveBob));
      const tilt = Math.max(-18, Math.min(18, smoothDrift * 3.1 + waveTilt));
      shipGroup.setAttribute("transform", `translate(${shipX.toFixed(1)}, ${shipY.toFixed(1)}) rotate(${tilt.toFixed(2)})`);
    }
    if (shipLanternGlow) {
      const flicker = prefersReducedMotion() ? 0.85 : 0.78 + Math.sin(elapsed * 5.7) * 0.08 + smoothSolve * 0.2;
      shipLanternGlow.setAttribute("opacity", String(Math.min(1, flicker).toFixed(3)));
    }

    // Sliding bronze pointer on right-pier depth ruler
    if (rulerPointerGroup) {
      const py = Math.max(138, Math.min(468, wy));
      rulerPointerGroup.setAttribute("transform", `translate(398, ${py.toFixed(1)})`);
    }

    // Twin physical brass gauge needles
    if (gaugeDepthNeedle) {
      const aD = gaugeAngleForDepth(smoothDepth);
      gaugeDepthNeedle.setAttribute("transform", `translate(${GAUGE_DEPTH.cx}, ${GAUGE_DEPTH.cy}) rotate(${aD.toFixed(2)})`);
    }
    if (gaugeDriftNeedle) {
      const aC = gaugeAngleForDrift(smoothDrift);
      gaugeDriftNeedle.setAttribute("transform", `translate(${GAUGE_DRIFT.cx}, ${GAUGE_DRIFT.cy}) rotate(${aC.toFixed(2)})`);
    }

    // 3 Rotary bronze dial rotors + Wind compass golden needle
    for (let i = 0; i < 3; i++) {
      const ui = dialUI[i];
      if (!ui) continue;
      ui.rotorG.setAttribute("transform", `rotate(${dialCurDeg[i].toFixed(2)})`);
      if (ui.windArrowG) {
        ui.windArrowG.setAttribute("transform", `rotate(${dialCurDeg[i].toFixed(2)})`);
      }
    }
  }

  /* ==================== CANVAS2D LIVING TIDE, STARS & CURRENT STREAKS ==================== */
  function renderCanvas(dt) {
    if (!ctx) return;
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);

    const wy = Math.max(92, Math.min(472, depthToY(smoothDepth)));
    const driftMag = Math.abs(smoothDrift);
    const reduced = prefersReducedMotion();

    ctx.save();
    // Clip strictly to the semicircular sea-gate arch opening so water NEVER overlaps stone piers!
    ctx.beginPath();
    ctx.moveTo(COVE.channelL, COVE.y + COVE.h);
    ctx.lineTo(COVE.channelL, 214);
    ctx.arc(COVE.archCx, 214, 142, Math.PI, 0, false);
    ctx.lineTo(COVE.channelR, COVE.y + COVE.h);
    ctx.closePath();
    ctx.clip();

    // 1. Twinkling nocturnal Aegean stars in the twilight sky above the waterline
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      if (st.y > Math.min(188, wy - 14)) continue;
      const tw = reduced ? 0.65 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * st.speed + st.phase));
      ctx.globalAlpha = tw * 0.85;
      ctx.fillStyle = st.tint;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 2. Subtle moonlit volumetric mist / golden victory shafts descending through arch
    if (smoothSolve > 0.01) {
      const shaftGrad = ctx.createLinearGradient(COVE.archCx, 82, COVE.archCx, wy + 25);
      shaftGrad.addColorStop(0, `rgba(255, 224, 138, ${0.42 * smoothSolve})`);
      shaftGrad.addColorStop(0.55, `rgba(116, 238, 198, ${0.22 * smoothSolve})`);
      shaftGrad.addColorStop(1, "rgba(116, 238, 198, 0)");
      ctx.fillStyle = shaftGrad;
      ctx.beginPath();
      ctx.moveTo(COVE.archCx - 54, 82);
      ctx.lineTo(COVE.archCx + 54, 82);
      ctx.lineTo(COVE.archCx + 128, wy + 30);
      ctx.lineTo(COVE.archCx - 128, wy + 30);
      ctx.closePath();
      ctx.fill();
    }

    // 3. Living Translucent Aegean Water Body (spring-interpolated height!)
    const waveAmp = reduced ? 1.5 : 2.2 + Math.min(4.2, driftMag * 0.75);
    const wavePhase = elapsed * (1.8 + smoothDrift * 0.75);

    const waterGrad = ctx.createLinearGradient(0, wy - 6, 0, COVE.y + COVE.h);
    if (smoothSolve > 0.5) {
      waterGrad.addColorStop(0, "rgba(44, 138, 132, 0.52)");
      waterGrad.addColorStop(0.28, "rgba(16, 72, 86, 0.68)");
      waterGrad.addColorStop(1, "rgba(5, 22, 32, 0.84)");
    } else {
      waterGrad.addColorStop(0, "rgba(32, 108, 126, 0.54)");
      waterGrad.addColorStop(0.32, "rgba(14, 56, 76, 0.70)");
      waterGrad.addColorStop(1, "rgba(4, 18, 28, 0.86)");
    }

    ctx.beginPath();
    ctx.moveTo(COVE.channelL - 4, COVE.y + COVE.h + 4);
    for (let x = COVE.channelL - 4; x <= COVE.channelR + 4; x += 6) {
      const y = wy
        + Math.sin(x * 0.038 - wavePhase) * waveAmp
        + Math.cos(x * 0.072 + elapsed * 1.4) * (waveAmp * 0.35);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(COVE.channelR + 4, COVE.y + COVE.h + 4);
    ctx.closePath();
    ctx.fillStyle = waterGrad;
    ctx.fill();

    // 4. Shimmering golden ship lantern reflection on the water surface
    const shipX = Math.max(COVE.channelL + 52, Math.min(COVE.channelR - 52, COVE.archCx + smoothDrift * 13.5));
    for (let r = 0; r < 7; r++) {
      const ry = wy + 10 + r * 11;
      if (ry > COVE.y + COVE.h - 4) break;
      const rw = Math.max(6, 28 - r * 3.1) + (reduced ? 0 : Math.sin(elapsed * 3.4 + r * 1.3) * 3.5);
      const rx = shipX + (reduced ? 0 : Math.sin(elapsed * 2.6 + r * 1.7) * (2.5 + driftMag * 1.1));
      ctx.fillStyle = `rgba(255, 212, 124, ${(0.38 - r * 0.048).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rw, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Horizontal Current Flow Streaks (speed & direction literally match `drift`, glassy calm at 0!)
    const waterHeight = Math.max(12, COVE.y + COVE.h - wy);
    if (driftMag < 0.12) {
      // Calm water: serene horizontal moonlit shimmer ripples
      ctx.strokeStyle = smoothSolve > 0.4 ? "rgba(148, 248, 214, 0.34)" : "rgba(176, 226, 236, 0.24)";
      ctx.lineWidth = 1.25;
      for (let i = 0; i < 8; i++) {
        const sy = wy + 16 + (i / 8) * (waterHeight - 24);
        const sx = COVE.channelL + 34 + ((i * 53) % 190);
        const len = 26 + (reduced ? 0 : Math.sin(elapsed * 1.4 + i) * 6);
        ctx.beginPath();
        ctx.moveTo(sx - len * 0.5, sy);
        ctx.lineTo(sx + len * 0.5, sy);
        ctx.stroke();
      }
    } else {
      // Active directional current streaks moving left (drift < 0) or right (drift > 0)
      const dirSign = smoothDrift >= 0 ? 1 : -1;
      for (let i = 0; i < currentStreaks.length; i++) {
        const s = currentStreaks[i];
        if (!reduced) {
          s.x += smoothDrift * 38 * s.speedMul * dt;
          if (s.x > COVE.channelR + 30) s.x = COVE.channelL - 30;
          if (s.x < COVE.channelL - 30) s.x = COVE.channelR + 30;
        }
        const sy = wy + 8 + s.depthFrac * (waterHeight - 16);
        if (sy > COVE.y + COVE.h - 4) continue;
        const streakLen = s.len * (0.55 + Math.min(1.4, driftMag * 0.28));
        const grad = ctx.createLinearGradient(s.x - dirSign * streakLen, sy, s.x, sy);
        grad.addColorStop(0, "rgba(140, 224, 238, 0)");
        grad.addColorStop(1, `rgba(186, 240, 250, ${(s.alpha * Math.min(1, 0.45 + driftMag * 0.18)).toFixed(3)})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(s.x - dirSign * streakLen, sy);
        ctx.lineTo(s.x, sy);
        ctx.stroke();

        // Tiny directional arrowhead glint on fast currents (|drift| >= 2)
        if (driftMag >= 1.8 && i % 4 === 0) {
          ctx.fillStyle = "rgba(218, 248, 255, 0.52)";
          ctx.beginPath();
          ctx.arc(s.x, sy, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 6. Luminous moonlit foam & specular meniscus crest right along water surface
    ctx.beginPath();
    for (let x = COVE.channelL; x <= COVE.channelR; x += 5) {
      const y = wy
        + Math.sin(x * 0.038 - wavePhase) * waveAmp
        + Math.cos(x * 0.072 + elapsed * 1.4) * (waveAmp * 0.35);
      if (x === COVE.channelL) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = smoothSolve > 0.5 ? "rgba(170, 255, 228, 0.88)" : "rgba(190, 236, 248, 0.78)";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 7. Dynamic water splash droplets on dial turns
    for (let i = splashDrops.length - 1; i >= 0; i--) {
      const p = splashDrops[i];
      if (!reduced) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 175 * dt;
        p.life -= dt * 1.55;
      } else {
        p.life = 0;
      }
      if (p.life <= 0) {
        splashDrops.splice(i, 1);
        continue;
      }
      ctx.fillStyle = `rgba(202, 244, 255, ${(p.life * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 8. Golden victory sea-spray & spark particles
    for (let i = victorySparks.length - 1; i >= 0; i--) {
      const p = victorySparks[i];
      if (!reduced) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 42 * dt;
        p.life -= dt * 0.72;
      } else {
        p.life = 0;
      }
      if (p.life <= 0) {
        victorySparks.splice(i, 1);
        continue;
      }
      ctx.fillStyle = p.gold
        ? `rgba(255, 226, 138, ${(p.life * 0.92).toFixed(3)})`
        : `rgba(126, 248, 212, ${(p.life * 0.9).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Subtle decaying golden halo pulse around center seal medallion on solve
    if (solveBurst > 0.01) {
      solveBurst = Math.max(0, solveBurst - dt * 0.9);
      const r = 24 + (1 - solveBurst) * 68;
      ctx.strokeStyle = `rgba(248, 214, 122, ${(solveBurst * 0.72).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(250, 562, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /* ==================== ANIMATION LOOP ==================== */
  function tick(ts) {
    if (!tabActive) {
      rafId = 0;
      return;
    }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    elapsed += dt;

    const { depth, drift } = computePhysics();
    const isSolved = depth === TARGET_DEPTH && drift === TARGET_DRIFT;

    if (prefersReducedMotion()) {
      smoothDepth = depth;
      smoothDrift = drift;
      smoothSolve = isSolved ? 1 : 0;
      for (let i = 0; i < 3; i++) dialCurDeg[i] = dialTargetDeg[i];
    } else {
      // Spring-damped harbor waterline & lateral current
      const fDepth = (depth - smoothDepth) * 28 - velDepth * 7.8;
      velDepth += fDepth * dt;
      smoothDepth += velDepth * dt;

      const fDrift = (drift - smoothDrift) * 26 - velDrift * 7.5;
      velDrift += fDrift * dt;
      smoothDrift += velDrift * dt;

      // Crisp mechanical detent spring for each circular bronze dial
      for (let i = 0; i < 3; i++) {
        const fAng = (dialTargetDeg[i] - dialCurDeg[i]) * 78 - dialVelDeg[i] * 13.5;
        dialVelDeg[i] += fAng * dt;
        dialCurDeg[i] += dialVelDeg[i] * dt;
      }

      const targetSolve = isSolved ? 1 : 0;
      smoothSolve += (targetSolve - smoothSolve) * Math.min(1, dt * 4.5);
    }

    applyDynamicSvgTransforms();
    renderCanvas(dt);

    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (!rafId && tabActive) {
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  /* ==================== RESET & CONTROLS ==================== */
  function resetPuzzle(withSound) {
    dialIdx = INITIAL_STATE.slice();
    for (let i = 0; i < 3; i++) {
      dialTargetDeg[i] = INITIAL_STATE[i] * 90;
      dialVelDeg[i] = 0;
      if (prefersReducedMotion()) dialCurDeg[i] = dialTargetDeg[i];
    }
    solvedNow = false;
    moveCount = 0;
    hintsShown = 0;
    const vBox = $("mar-victory");
    if (vBox) vBox.hidden = true;
    renderHints("mar-hints", "mar-hint", HINTS, hintsShown);
    if (withSound) {
      foley.ratchetClick();
      foley.waterSplash();
    }
    updateUI(false);
  }

  function buildScene() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);
    buildDefs(defs);

    // Stage outer slate backdrop (500 x 620)
    sv("rect", { x: 0, y: 0, width: STAGE_W, height: STAGE_H, fill: "url(#mar-stage-bg)" }, svg);

    // Left Stage: Nocturnal Aegean Sea-Gate Cove + Stone Depth Ruler + Twin Brass Needle Gauges
    buildLeftHarbor(svg);

    // Right Responsive Observatory Cabinet: Oxidized Verdigris-Slate + 3 Circular Hammered-Bronze Dials
    buildRightObservatory();
  }

  /* ==================== INITIALIZATION ==================== */
  buildScene();

  // Initialize continuous physics right on the initial scrambled state
  const initPhys = computePhysics();
  smoothDepth = initPhys.depth;
  smoothDrift = initPhys.drift;

  const hintBtn = $("mar-hint");
  if (hintBtn) {
    hintBtn.addEventListener("click", () => {
      if (hintsShown < HINTS.length) {
        hintsShown++;
        foley.paperSnap();
        renderHints("mar-hints", "mar-hint", HINTS, hintsShown);
      }
    });
  }

  const resetBtn = $("mar-reset");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => resetPuzzle(true));
  }

  renderHints("mar-hints", "mar-hint", HINTS, 0);
  updateUI(false);

  // Sync Canvas2D animation loop cleanly to the "mares" tab lifecycle
  registerTabHook("mares", active => {
    tabActive = active;
    if (active) {
      renderCanvas(0.016);
      startLoop();
    } else {
      stopLoop();
    }
  });
})();
