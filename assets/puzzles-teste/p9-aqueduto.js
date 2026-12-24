/* Puzzle IX — As Eclusas do Aqueduto
 * Museum-grade ancient Greek sunlit limestone aqueduct hydraulic puzzle:
 * 4 recessed dark-slate water basins (A, B, C, D) with engraved 1..6 unit scales,
 * 3 mechanical hammered-bronze rack-and-pinion sluice gates (G1, G2, G3),
 * 2 true-scale sculpted Pentelic marble displacement blocks (+1 and +2) with drag & tap,
 * exact hydrostatic communicating-vessels equilibrium from INIT_W = [6, 0, 4, 2],
 * and Canvas2D living Aegean water with caustics, waves, sloshing inertia, and conduit streams.
 */
(() => {
  "use strict";

  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook } = CORE;

  /* ==================== MATHEMATICAL INVARIANTS ==================== */
  // Verified unique solution across all 8 gate states x 21 partial/full block placements (168 states):
  //   Gates: G1 = ABERTA (1), G2 = FECHADA (0), G3 = FECHADA (0)
  //   Blocks: +1 in Basin C (index 2), +2 in Basin D (index 3)
  //   Result: A=(6+0)/2=3, B=(6+0)/2=3, C=4+1=5, D=2+2=4 -> [3, 3, 5, 4]
  const BASIN_NAMES = ["A", "B", "C", "D"];
  const INIT_W = [6, 0, 4, 2];
  const TARGET = [3, 3, 5, 4];
  const BLOCK_SIZES = [1, 2];
  const GATE_LABELS = ["G1", "G2", "G3"];
  const GATE_PAIRS = ["A↔B", "B↔C", "C↔D"];

  /* ==================== GEOMETRY CONSTANTS (960 x 640) ==================== */
  const BASIN_XS = [74, 290, 506, 722];
  const BASIN_W = 164;
  const BASIN_TOP = 112;
  const BASIN_BOTTOM = 468;
  const FLOOR_Y = 466;
  const UNIT_PX = 50; // 6 units = 300px (y=466 down to y=166), leaving 54px vaulted headroom

  const GATE_XS = [264, 480, 696]; // center X of each pier (widths 238..290, 454..506, 670..722)
  const CONDUIT_TOP = 384;
  const CONDUIT_BOTTOM = 466;
  const GATE_LIFT_PX = 80;
  const WHEEL_Y = 266;

  const SILL_Y = 510;
  const SILL_FLOOR_Y = 620;
  const SILL_XS = [342, 618]; // center X of stone cradles for +1 and +2
  const BLOCK_W = 128;

  const HINTS = [
    "Quando uma comporta se abre, as bacias ligadas funcionam como vasos comunicantes: a superfície da água iguala na média exata das alturas somadas (água + blocos). Note que as águas iniciais somam 6 + 0 + 4 + 2 = 12, mas os pinos dourados somam 3 + 3 + 5 + 4 = 15 — ambos os blocos (+1 e +2) precisarão entrar nas bacias.",
    "As bacias C (alvo 5) e D (alvo 4) exigem alturas diferentes entre si e diferentes de B (alvo 3). Portanto, as comportas G2 (B↔C) e G3 (C↔D) devem ficar fechadas. Já a bacia B começa seca (0) e precisa receber água da bacia A.",
    "Abra somente a comporta G1 (entre A e B) para nivelar 6 e 0 em 3 e 3. Com G2 e G3 fechadas, desça o bloco +1 na bacia C (4 + 1 = 5) e o bloco +2 na bacia D (2 + 2 = 4)."
  ];

  /* ==================== DOM REFERENCES ==================== */
  const svg = $("aq-svg");
  const canvas = $("aq-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  if (!svg) return;

  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => !!(reducedMotionMQ && reducedMotionMQ.matches);

  /* ==================== PUZZLE & PHYSICS STATE ==================== */
  const gates = [0, 0, 0]; // 0 = FECHADA, 1 = ABERTA
  const blockInBasin = { 1: null, 2: null }; // block size -> basin index (0..3) | null (on sill)

  let selectedBlock = null; // 1 | 2 | null
  let hintsShown = 0;
  let solvedNow = false;
  let victoryTimer = 0;

  // Smooth spring-animated water & mechanical state
  const targetH = [6, 0, 4, 2];
  const curH = [6, 0, 4, 2];
  const velH = [0, 0, 0, 0];
  const slosh = [0, 0, 0, 0];
  const sloshVel = [0, 0, 0, 0];
  const rippleAmp = [0.6, 0.2, 0.6, 0.6];
  const alignedFlag = [false, false, false, false];

  const gatePos = [0, 0, 0]; // 0..1 smooth mechanical height
  const gateVel = [0, 0, 0];
  const flowDir = [0, 0, 0]; // decaying flow momentum (-1..1) across conduit

  // Active pointer drag state
  let drag = null;
  // {
  //   pointerId, size, fromBasin: number|null,
  //   startClientX, startClientY, active: boolean,
  //   svgX, svgY, prevSvgX, tilt,
  //   hoverBasin: number|null, overSill: boolean
  // }

  // Canvas2D particles & animation state
  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  let solvePulse = 0;

  const bubbles = [];       // { basin, x, y, vy, r, alpha }
  const splashes = [];      // { x, y, vx, vy, r, life, maxLife }
  const streamParts = [];   // { gate, u, yOff, speed, len, alpha }
  const victorySparks = []; // { x, y, vx, vy, r, life, maxLife, gold }

  const dustMotes = Array.from({ length: 14 }, (_, i) => ({
    x: ((i * 83 + 40) % 920) + 20,
    y: 12 + ((i * 37) % 96),
    r: 1.1 + ((i * 7) % 4) * 0.35,
    vx: 4.5 + ((i * 5) % 4) * 1.4,
    vy: 1.2 + ((i * 3) % 3) * 0.5,
    phase: i * 1.17,
    alpha: 0.26 + ((i * 5) % 4) * 0.1
  }));

  // Pre-seed gentle ambient stream particles per gate
  for (let g = 0; g < 3; g++) {
    for (let k = 0; k < 10; k++) {
      streamParts.push({
        gate: g,
        u: (k * 0.1 + (g * 0.03)) % 1,
        yOff: 0.14 + ((k * 0.29) % 0.72),
        speed: 0.45 + (k % 4) * 0.18,
        len: 7 + (k % 3) * 4,
        alpha: 0.35 + (k % 3) * 0.15
      });
    }
  }

  /* ==================== SVG ELEMENT HANDLES ==================== */
  const basinEls = []; // { root, dropGlow, targetGroup, targetHalo, targetRivet, targetLine, gaugeBg, gaugeTxt, alignedCheck, blockSlot, hitRect }
  const gateEls = [];  // { root, portcullis, rack, wheel, statusDot, statusTxt, hoverRim, hitRect }
  const cradleEls = {}; // 1|2 -> { emptyGroup, blockSlot, hoverGlow, hitRect }
  let dragLayer = null;

  /* ==================== HYDROSTATIC PHYSICS ==================== */
  function blockHeightInBasin(basinIdx) {
    if (blockInBasin[1] === basinIdx) return 1;
    if (blockInBasin[2] === basinIdx) return 2;
    return 0;
  }

  function blockSizeInBasin(basinIdx) {
    if (blockInBasin[1] === basinIdx) return 1;
    if (blockInBasin[2] === basinIdx) return 2;
    return null;
  }

  function computeEquilibrium() {
    const heights = [0, 0, 0, 0];
    let i = 0;
    while (i < 4) {
      let j = i;
      while (j < 3 && gates[j] === 1) j++;
      // Connected component [i..j]
      let totalW = 0;
      let totalB = 0;
      const count = j - i + 1;
      for (let k = i; k <= j; k++) {
        totalW += INIT_W[k];
        totalB += blockHeightInBasin(k);
      }
      if (totalW <= 0) {
        // Completely dry isolated basin (B alone): no water surface
        for (let k = i; k <= j; k++) heights[k] = 0;
      } else {
        const h = (totalW + totalB) / count;
        for (let k = i; k <= j; k++) heights[k] = h;
      }
      i = j + 1;
    }
    return heights;
  }

  function isBasinAligned(idx, hVal) {
    return Math.abs(hVal - TARGET[idx]) < 1e-4;
  }

  function fmtLevel(v) {
    if (Math.abs(v - Math.round(v)) < 1e-4) return String(Math.round(v));
    return v.toFixed(1).replace(".", ",");
  }

  function levelToY(h) {
    return clamp(FLOOR_Y - h * UNIT_PX, BASIN_TOP + 3, FLOOR_Y);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function clientToSvg(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 480, y: 320 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  /* ==================== PARTICLE SPAWNERS ==================== */
  function spawnSplash(basinIdx, intensity = 1) {
    if (prefersReducedMotion()) return;
    const bx = BASIN_XS[basinIdx];
    const sy = levelToY(Math.max(curH[basinIdx], targetH[basinIdx], 0.4));
    const dropCount = Math.round(8 * intensity);
    for (let k = 0; k < dropCount; k++) {
      const rx = bx + 20 + Math.random() * (BASIN_W - 40);
      splashes.push({
        x: rx,
        y: sy,
        vx: (Math.random() - 0.5) * 90 * intensity,
        vy: -(55 + Math.random() * 85) * intensity,
        r: 1.8 + Math.random() * 2.4,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.28
      });
    }
    const bubCount = Math.round(7 * intensity);
    for (let k = 0; k < bubCount; k++) {
      bubbles.push({
        basin: basinIdx,
        x: bx + 22 + Math.random() * (BASIN_W - 44),
        y: FLOOR_Y - 8 - Math.random() * Math.max(20, (FLOOR_Y - sy) * 0.45),
        vy: -(34 + Math.random() * 44),
        r: 1.6 + Math.random() * 2.6,
        alpha: 0.5 + Math.random() * 0.35
      });
    }
  }

  function spawnVictoryBurst() {
    if (prefersReducedMotion()) return;
    for (let i = 0; i < 4; i++) {
      const bx = BASIN_XS[i];
      const sy = levelToY(TARGET[i]);
      for (let k = 0; k < 12; k++) {
        victorySparks.push({
          x: bx + 14 + Math.random() * (BASIN_W - 28),
          y: sy + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 34,
          vy: -(24 + Math.random() * 62),
          r: 1.8 + Math.random() * 2.6,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.8,
          gold: k % 2 === 0
        });
      }
    }
  }

  /* ==================== SVG DEFS & TEXTURES ==================== */
  function buildDefs(defs) {
    // Mediterranean sunlit morning sky
    const sky = sv("linearGradient", { id: "aq-sky", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#2f5f82" }, sky);
    sv("stop", { offset: "48%", "stop-color": "#6496ae" }, sky);
    sv("stop", { offset: "85%", "stop-color": "#c6c6a3" }, sky);
    sv("stop", { offset: "100%", "stop-color": "#e5d5ab" }, sky);

    // Sunlit limestone masonry pattern from bg-sombras.jpg
    const limePat = sv("pattern", { id: "aq-limestone", patternUnits: "userSpaceOnUse", width: 960, height: 640 }, defs);
    sv("image", {
      href: "./assets/puzzles-teste/bg-sombras.jpg",
      x: 0, y: 0, width: 960, height: 640,
      preserveAspectRatio: "xMidYMid slice"
    }, limePat);

    // Warm sunlit limestone directional glaze
    const wallGlaze = sv("linearGradient", { id: "aq-wall-glaze", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f6e6c1", "stop-opacity": "0.38" }, wallGlaze);
    sv("stop", { offset: "38%", "stop-color": "#cfa977", "stop-opacity": "0.24" }, wallGlaze);
    sv("stop", { offset: "78%", "stop-color": "#5c4228", "stop-opacity": "0.42" }, wallGlaze);
    sv("stop", { offset: "100%", "stop-color": "#2c1e12", "stop-opacity": "0.58" }, wallGlaze);

    // Sunlit cornice highlight
    const corniceGrad = sv("linearGradient", { id: "aq-cornice", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#efe0bd" }, corniceGrad);
    sv("stop", { offset: "35%", "stop-color": "#c9b086" }, corniceGrad);
    sv("stop", { offset: "78%", "stop-color": "#8c724d" }, corniceGrad);
    sv("stop", { offset: "100%", "stop-color": "#54412a" }, corniceGrad);

    // Lower stone sill gradient
    const sillGrad = sv("linearGradient", { id: "aq-sill", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#9f8763" }, sillGrad);
    sv("stop", { offset: "16%", "stop-color": "#bca37c" }, sillGrad);
    sv("stop", { offset: "55%", "stop-color": "#8d7554" }, sillGrad);
    sv("stop", { offset: "100%", "stop-color": "#4f3e29" }, sillGrad);

    // Recessed dark-slate chamber interior depth gradient
    const chBg = sv("linearGradient", { id: "aq-chamber-bg", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#1a2426", "stop-opacity": "0.92" }, chBg);
    sv("stop", { offset: "24%", "stop-color": "#131d20", "stop-opacity": "0.86" }, chBg);
    sv("stop", { offset: "76%", "stop-color": "#0d1619", "stop-opacity": "0.90" }, chBg);
    sv("stop", { offset: "100%", "stop-color": "#070e11", "stop-opacity": "0.96" }, chBg);

    // Recessed chamber top shadow
    const chShadow = sv("linearGradient", { id: "aq-chamber-shadow", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#050708", "stop-opacity": "0.84" }, chShadow);
    sv("stop", { offset: "100%", "stop-color": "#050708", "stop-opacity": "0" }, chShadow);

    // Hammered bronze cylindrical shading overlay
    const bronzeCyl = sv("linearGradient", { id: "aq-bronze-cyl", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffebb8", "stop-opacity": "0.45" }, bronzeCyl);
    sv("stop", { offset: "28%", "stop-color": "#d69a46", "stop-opacity": "0.18" }, bronzeCyl);
    sv("stop", { offset: "72%", "stop-color": "#38210a", "stop-opacity": "0.42" }, bronzeCyl);
    sv("stop", { offset: "100%", "stop-color": "#1c0e04", "stop-opacity": "0.68" }, bronzeCyl);

    // Bronze portcullis vertical shade
    const gateShade = sv("linearGradient", { id: "aq-gate-shade", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f4cb7d", "stop-opacity": "0.35" }, gateShade);
    sv("stop", { offset: "45%", "stop-color": "#8e5b20", "stop-opacity": "0.22" }, gateShade);
    sv("stop", { offset: "100%", "stop-color": "#1f1206", "stop-opacity": "0.65" }, gateShade);

    // Pentelic carved marble block gradient
    const marble = sv("linearGradient", { id: "aq-marble", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f7f0e2" }, marble);
    sv("stop", { offset: "38%", "stop-color": "#e5d8bf" }, marble);
    sv("stop", { offset: "78%", "stop-color": "#c6b596" }, marble);
    sv("stop", { offset: "100%", "stop-color": "#9d8c70" }, marble);

    // Golden-bronze target rivet (unaligned)
    const goldRivet = sv("radialGradient", { id: "aq-gold-rivet", cx: "35%", cy: "30%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff5ce" }, goldRivet);
    sv("stop", { offset: "42%", "stop-color": "#e5aa46" }, goldRivet);
    sv("stop", { offset: "82%", "stop-color": "#965e18" }, goldRivet);
    sv("stop", { offset: "100%", "stop-color": "#523009" }, goldRivet);

    // Emerald-gold target rivet (aligned!)
    const emRivet = sv("radialGradient", { id: "aq-emerald-rivet", cx: "35%", cy: "30%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f2fff9" }, emRivet);
    sv("stop", { offset: "40%", "stop-color": "#6ce7bf" }, emRivet);
    sv("stop", { offset: "80%", "stop-color": "#1e8f72" }, emRivet);
    sv("stop", { offset: "100%", "stop-color": "#0d4a3c" }, emRivet);

    // Sunburst wash from upper left
    const sunWash = sv("radialGradient", { id: "aq-sunwash", cx: "12%", cy: "6%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff4d2", "stop-opacity": "0.34" }, sunWash);
    sv("stop", { offset: "45%", "stop-color": "#f7d996", "stop-opacity": "0.09" }, sunWash);
    sv("stop", { offset: "100%", "stop-color": "#f7d996", "stop-opacity": "0" }, sunWash);

    // Subtle stone grain texture for marble blocks
    const mFilter = sv("filter", { id: "aq-marble-tex", x: "-5%", y: "-5%", width: "110%", height: "110%" }, defs);
    sv("feTurbulence", { type: "fractalNoise", baseFrequency: "0.04 0.14", numOctaves: 3, seed: 19, result: "noise" }, mFilter);
    sv("feColorMatrix", {
      in: "noise", type: "matrix",
      values: "0 0 0 0 0.45  0 0 0 0 0.41  0 0 0 0 0.35  0 0 0 0.14 0",
      result: "veins"
    }, mFilter);
    sv("feComposite", { in: "veins", in2: "SourceGraphic", operator: "atop", result: "clipped" }, mFilter);
    sv("feBlend", { in: "SourceGraphic", in2: "clipped", mode: "multiply" }, mFilter);

    // Portcullis slot clips so gates slide cleanly into stone housing above the conduit
    for (let g = 0; g < 3; g++) {
      const cp = sv("clipPath", { id: `aq-gate-clip-${g}` }, defs);
      sv("rect", { x: GATE_XS[g] - 27, y: 318, width: 54, height: 152 }, cp);
    }

    // Conduit arch clip paths for recessed dark arch tunnels
    for (let g = 0; g < 3; g++) {
      const cx = GATE_XS[g];
      const cp = sv("clipPath", { id: `aq-arch-clip-${g}` }, defs);
      sv("path", {
        d: `M ${cx - 26} ${CONDUIT_BOTTOM} L ${cx - 26} ${CONDUIT_TOP + 22} A 26 24 0 0 1 ${cx + 26} ${CONDUIT_TOP + 22} L ${cx + 26} ${CONDUIT_BOTTOM} Z`
      }, cp);
    }
  }

  /* ==================== SCULPTED MARBLE DISPLACEMENT BLOCK ==================== */
  function createBlockGraphic(size, opts = {}) {
    const hPx = size * UNIT_PX;
    const wPx = BLOCK_W;
    const isLifted = !!opts.lifted;
    const isSelected = !!opts.selected;
    const isSubmerged = !!opts.submerged;

    const g = sv("g", {
      class: "aq-block",
      style: isLifted ? "pointer-events:none" : "cursor:grab"
    });

    // Selection golden halo
    if (isSelected && !isLifted) {
      sv("rect", {
        x: -wPx / 2 - 5, y: -hPx - 5, width: wPx + 10, height: hPx + 10, rx: 5,
        fill: "none", stroke: "#ffe18e", "stroke-width": 3,
        filter: "url(#f-gold-glow)"
      }, g);
    }

    // Forged hammered-bronze lifting eye-ring mounted on top center of block
    const ringG = sv("g", { transform: `translate(0, ${-hPx})` }, g);
    // Ring loop (behind staple collar)
    sv("circle", {
      cx: 0, cy: -13, r: 10,
      fill: "none", stroke: "#3a220a", "stroke-width": 5.5
    }, ringG);
    sv("circle", {
      cx: 0, cy: -13, r: 10,
      fill: "none", stroke: "url(#pat-bronze)", "stroke-width": 3.6
    }, ringG);
    sv("path", {
      d: "M -7 -18 A 9 9 0 0 1 6 -19",
      fill: "none", stroke: "#ffebb8", "stroke-width": 1.3, "stroke-linecap": "round", opacity: 0.72
    }, ringG);
    // Riveted bronze collar plate
    sv("rect", {
      x: -16, y: -4, width: 32, height: 8, rx: 2,
      fill: "url(#pat-bronze)", stroke: "#4a2c0e", "stroke-width": 1.2
    }, ringG);
    sv("rect", {
      x: -16, y: -4, width: 32, height: 8, rx: 2,
      fill: "url(#aq-bronze-cyl)", opacity: 0.75
    }, ringG);
    sv("circle", { cx: -10, cy: 0, r: 1.6, fill: "#f4cd7c" }, ringG);
    sv("circle", { cx: 10, cy: 0, r: 1.6, fill: "#f4cd7c" }, ringG);

    // Marble block body with cast shadow
    const bodyG = sv("g", {
      filter: isLifted ? "url(#f-cast-shadow-deep)" : (isSubmerged ? "" : "url(#f-cast-shadow)")
    }, g);

    sv("rect", {
      x: -wPx / 2, y: -hPx, width: wPx, height: hPx, rx: 3,
      fill: "url(#aq-marble)", stroke: "#695941", "stroke-width": 1.5,
      filter: "url(#aq-marble-tex)"
    }, bodyG);

    // Subtle organic marble veins (hand-crafted paths)
    const veinG = sv("g", { opacity: 0.24, "pointer-events": "none" }, bodyG);
    sv("path", {
      d: `M ${-wPx / 2 + 8} ${-hPx + 10} Q ${-18} ${-hPx * 0.65} ${22} ${-hPx * 0.4} T ${wPx / 2 - 6} ${-8}`,
      fill: "none", stroke: "#6b5d49", "stroke-width": 1.6
    }, veinG);
    sv("path", {
      d: `M ${-wPx / 2 + 28} ${-4} Q ${-6} ${-hPx * 0.35} ${36} ${-hPx * 0.75}`,
      fill: "none", stroke: "#8a7a61", "stroke-width": 1.1
    }, veinG);
    if (size === 2) {
      // Mid-course chiseled stone groove visually demonstrating 2-unit height!
      sv("line", {
        x1: -wPx / 2 + 4, y1: -UNIT_PX, x2: wPx / 2 - 4, y2: -UNIT_PX,
        stroke: "#6f5d44", "stroke-width": 1.2, "stroke-dasharray": "6 4", opacity: 0.55
      }, bodyG);
      sv("line", {
        x1: -wPx / 2 + 4, y1: -UNIT_PX + 1.2, x2: wPx / 2 - 4, y2: -UNIT_PX + 1.2,
        stroke: "#fff7e5", "stroke-width": 0.9, opacity: 0.45
      }, bodyG);
    }

    // Chiseled 3D top & left sunlit bevels, bottom & right shadowed bevels
    sv("path", {
      d: `M ${-wPx / 2 + 1.5} ${-1.5} L ${-wPx / 2 + 1.5} ${-hPx + 1.5} L ${wPx / 2 - 1.5} ${-hPx + 1.5}`,
      fill: "none", stroke: "#fff8e8", "stroke-width": 2.2, opacity: 0.72
    }, bodyG);
    sv("path", {
      d: `M ${wPx / 2 - 1.5} ${-hPx + 1.5} L ${wPx / 2 - 1.5} ${-1.5} L ${-wPx / 2 + 1.5} ${-1.5}`,
      fill: "none", stroke: "#5a4830", "stroke-width": 2.2, opacity: 0.65
    }, bodyG);

    // Corner bronze protective corner-brackets
    const corners = [
      [-wPx / 2 + 2, -hPx + 2, 1, 1],
      [wPx / 2 - 2, -hPx + 2, -1, 1],
      [-wPx / 2 + 2, -2, 1, -1],
      [wPx / 2 - 2, -2, -1, -1]
    ];
    for (const [cx, cy, dx, dy] of corners) {
      sv("path", {
        d: `M ${cx} ${cy + dy * 9} L ${cx} ${cy} L ${cx + dx * 9} ${cy}`,
        fill: "none", stroke: "#8f6226", "stroke-width": 2.4, "stroke-linecap": "square"
      }, bodyG);
    }

    // Engraved bronze-inlaid central plaque with crisp "+1" or "+2"
    const cyMid = -hPx / 2;
    sv("rect", {
      x: -30, y: cyMid - 15, width: 60, height: 30, rx: 4,
      fill: "#261b10", stroke: "#b78238", "stroke-width": 1.6, opacity: 0.9
    }, bodyG);
    sv("rect", {
      x: -27, y: cyMid - 12, width: 54, height: 24, rx: 2.5,
      fill: "none", stroke: "#f0c97a", "stroke-width": 0.7, opacity: 0.45
    }, bodyG);
    const numTxt = sv("text", {
      x: 0, y: cyMid + 7,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": 22,
      "font-weight": "700",
      fill: "#f7d996",
      "letter-spacing": "0.04em"
    }, bodyG);
    numTxt.textContent = `+${size}`;

    return g;
  }

  /* ==================== SCENE CONSTRUCTION ==================== */
  function buildScene() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);
    buildDefs(defs);

    /* --- Layer 1: Mediterranean Sky & Distant Aqueduct Arches --- */
    const skyLayer = sv("g", { id: "aq-layer-sky" }, svg);
    sv("rect", { x: 0, y: 0, width: 960, height: 96, fill: "url(#aq-sky)" }, skyLayer);

    // Distant sunlit Aegean hills & aqueduct arcade silhouette
    sv("path", {
      d: "M 0 88 Q 160 54 340 72 T 690 66 Q 830 56 960 76 L 960 96 L 0 96 Z",
      fill: "#889ca1", opacity: 0.46
    }, skyLayer);

    // Distant classical stone aqueduct arches on horizon
    const archG = sv("g", { fill: "#b7aa8f", opacity: 0.52 }, skyLayer);
    let archPath = "M 0 38 L 960 38 L 960 88 ";
    for (let x = 920; x >= 0; x -= 64) {
      archPath += `L ${x + 14} 88 L ${x + 14} 64 A 18 18 0 0 0 ${x - 22} 64 L ${x - 22} 88 `;
    }
    archPath += "L 0 88 Z";
    sv("path", { d: archPath }, archG);

    /* --- Layer 2: Sunlit Carved Limestone Hydraulic Wall --- */
    const wallLayer = sv("g", { id: "aq-layer-wall" }, svg);

    // Main masonry wall body (bg-sombras.jpg sunlit limestone)
    sv("rect", { x: 0, y: 54, width: 960, height: 586, fill: "url(#aq-limestone)" }, wallLayer);
    sv("rect", { x: 0, y: 54, width: 960, height: 586, fill: "url(#aq-wall-glaze)" }, wallLayer);

    // Subtle hand-carved ashlar stone joints across the hydraulic wall
    const ashlarG = sv("g", { "pointer-events": "none", opacity: 0.34 }, wallLayer);
    const courseYs = [108, 162, 216, 270, 324, 378, 432, 480];
    for (let r = 0; r < courseYs.length; r++) {
      const y = courseYs[r];
      sv("line", { x1: 0, y1: y, x2: 960, y2: y, stroke: "#2b1d0f", "stroke-width": 1.2 }, ashlarG);
      sv("line", { x1: 0, y1: y + 1.3, x2: 960, y2: y + 1.3, stroke: "#fff0cf", "stroke-width": 0.8, opacity: 0.55 }, ashlarG);
      const offset = (r % 2) * 56;
      for (let x = offset; x < 960; x += 112) {
        const yTop = r === 0 ? 78 : courseYs[r - 1];
        sv("line", { x1: x, y1: yTop, x2: x, y2: y, stroke: "#2b1d0f", "stroke-width": 1 }, ashlarG);
      }
    }

    // Top stepped limestone cornice & Doric dentil architrave (y = 48..84)
    sv("rect", { x: 0, y: 48, width: 960, height: 14, fill: "url(#aq-cornice)", stroke: "#47351f", "stroke-width": 1.2 }, wallLayer);
    sv("rect", { x: 0, y: 62, width: 960, height: 12, fill: "#695234" }, wallLayer);
    // Dentil blocks under cornice
    for (let x = 10; x < 955; x += 24) {
      sv("rect", { x, y: 62, width: 13, height: 10, fill: "#d8c29a", stroke: "#4c381f", "stroke-width": 0.7 }, wallLayer);
    }
    sv("rect", { x: 0, y: 74, width: 960, height: 6, fill: "#281b0e", opacity: 0.45 }, wallLayer);

    // Fluted Doric end pilasters (left x=0..56, right x=904..960)
    for (const px of [8, 912]) {
      sv("rect", { x: px, y: 80, width: 40, height: 400, fill: "#c6af87", opacity: 0.24, stroke: "#4d3820", "stroke-width": 1 }, wallLayer);
      for (let f = 0; f < 3; f++) {
        const fx = px + 8 + f * 12;
        sv("line", { x1: fx, y1: 92, x2: fx, y2: 472, stroke: "#3a2713", "stroke-width": 2.2, opacity: 0.35 }, wallLayer);
        sv("line", { x1: fx + 2, y1: 92, x2: fx + 2, y2: 472, stroke: "#fff0ce", "stroke-width": 1, opacity: 0.32 }, wallLayer);
      }
    }

    // Lower carved stone cornice ledge separating basins from sill (y = 474..512)
    sv("rect", { x: 0, y: 474, width: 960, height: 34, fill: "url(#aq-cornice)", stroke: "#3c2a16", "stroke-width": 1.4 }, wallLayer);
    sv("line", { x1: 0, y1: 476, x2: 960, y2: 476, stroke: "#fff3d6", "stroke-width": 1.8, opacity: 0.65 }, wallLayer);
    sv("rect", { x: 0, y: 508, width: 960, height: 10, fill: "#1a1108", opacity: 0.52 }, wallLayer);

    // Sunlit stone sill floor (y = 510..640)
    sv("rect", { x: 0, y: 510, width: 960, height: 130, fill: "url(#aq-sill)", opacity: 0.88 }, wallLayer);
    // Subtle carved sill stone slabs
    for (const sx of [160, 480, 800]) {
      sv("line", { x1: sx, y1: 510, x2: sx, y2: 640, stroke: "#352616", "stroke-width": 1.4, opacity: 0.45 }, wallLayer);
    }
    sv("line", { x1: 0, y1: 622, x2: 960, y2: 622, stroke: "#2b1d10", "stroke-width": 2, opacity: 0.6 }, wallLayer);

    // Clean sunlit stone sill (redundant flanking text plaques removed so +1 / +2 marble blocks breathe)

    /* --- Layer 3: Four Recessed Stone Water Chambers (A, B, C, D) --- */
    const chambersLayer = sv("g", { id: "aq-layer-chambers" }, svg);
    basinEls.length = 0;

    for (let i = 0; i < 4; i++) {
      const bx = BASIN_XS[i];
      const cx = bx + BASIN_W / 2;
      const g = sv("g", { class: "aq-basin", "data-basin": i }, chambersLayer);

      // Outer carved stone surround bevel
      sv("rect", {
        x: bx - 6, y: BASIN_TOP - 6, width: BASIN_W + 12, height: (BASIN_BOTTOM - BASIN_TOP) + 12, rx: 4,
        fill: "#655035", stroke: "#312212", "stroke-width": 1.6
      }, g);
      // Sunlit right/bottom inner-chamfer edge of surround
      sv("path", {
        d: `M ${bx + BASIN_W + 5} ${BASIN_TOP - 5} L ${bx + BASIN_W + 5} ${BASIN_BOTTOM + 5} L ${bx - 5} ${BASIN_BOTTOM + 5}`,
        fill: "none", stroke: "#e6d2aa", "stroke-width": 1.6, opacity: 0.65
      }, g);

      // Deep dark-slate chamber interior with oxidized verdigris stone texture
      sv("rect", {
        x: bx, y: BASIN_TOP, width: BASIN_W, height: BASIN_BOTTOM - BASIN_TOP, rx: 2,
        fill: "url(#pat-verdigris)"
      }, g);
      sv("rect", {
        x: bx, y: BASIN_TOP, width: BASIN_W, height: BASIN_BOTTOM - BASIN_TOP, rx: 2,
        fill: "url(#aq-chamber-bg)"
      }, g);

      // Faint internal wet-stone masonry joints
      const backMasonry = sv("g", { opacity: 0.16, "pointer-events": "none" }, g);
      for (let u = 1; u <= 6; u++) {
        const y = FLOOR_Y - u * UNIT_PX;
        sv("line", { x1: bx + 2, y1: y, x2: bx + BASIN_W - 2, y2: y, stroke: "#8ab8b4", "stroke-width": 0.9 }, backMasonry);
      }

      // Top lintel & left cheek cast shadow inside chamber
      sv("rect", { x: bx, y: BASIN_TOP, width: BASIN_W, height: 32, fill: "url(#aq-chamber-shadow)", "pointer-events": "none" }, g);
      sv("rect", { x: bx, y: BASIN_TOP, width: 10, height: BASIN_BOTTOM - BASIN_TOP, fill: "rgba(0,0,0,0.34)", "pointer-events": "none" }, g);

      // Wet slate chamber floor ledge
      sv("rect", {
        x: bx, y: FLOOR_Y, width: BASIN_W, height: BASIN_BOTTOM - FLOOR_Y,
        fill: "#263336", stroke: "#0e1517", "stroke-width": 1
      }, g);

      // Engraved bronze-inlaid level scale (1..6) along left inner wall
      const scaleG = sv("g", { "pointer-events": "none" }, g);
      sv("line", {
        x1: bx + 26, y1: FLOOR_Y - 6 * UNIT_PX - 8, x2: bx + 26, y2: FLOOR_Y,
        stroke: "rgba(218,176,104,0.34)", "stroke-width": 1
      }, scaleG);
      for (let u = 1; u <= 6; u++) {
        const ty = FLOOR_Y - u * UNIT_PX;
        const isTarg = u === TARGET[i];
        sv("line", {
          x1: bx + 20, y1: ty, x2: bx + 32, y2: ty,
          stroke: isTarg ? "#f5cc74" : "rgba(222,190,132,0.58)",
          "stroke-width": isTarg ? 2 : 1.3
        }, scaleG);
        // Right subtle wall tick
        sv("line", {
          x1: bx + BASIN_W - 14, y1: ty, x2: bx + BASIN_W - 3, y2: ty,
          stroke: isTarg ? "#f5cc74" : "rgba(222,190,132,0.35)",
          "stroke-width": isTarg ? 2 : 1
        }, scaleG);

        const lbl = sv("text", {
          x: bx + 12, y: ty + 5,
          "text-anchor": "middle",
          "font-family": "Marcellus, Georgia, serif",
          "font-size": isTarg ? 14 : 12.5,
          "font-weight": isTarg ? "700" : "400",
          fill: isTarg ? "#ffe194" : "#b9aa8e"
        }, scaleG);
        lbl.textContent = String(u);
      }

      // Prominent Golden-Bronze Target Rivet & Engraved Chevron Marker
      const yTarg = FLOOR_Y - TARGET[i] * UNIT_PX;
      const targetGroup = sv("g", { class: "aq-target-mark", "pointer-events": "none" }, g);

      const targetLine = sv("line", {
        x1: bx + 32, y1: yTarg, x2: bx + BASIN_W - 26, y2: yTarg,
        stroke: "#e9b555", "stroke-width": 1.8, "stroke-dasharray": "6 5", opacity: 0.72
      }, targetGroup);

      // Left golden chevron pointing right at the target line
      sv("polygon", {
        points: `${bx + 26},${yTarg - 6} ${bx + 36},${yTarg} ${bx + 26},${yTarg + 6}`,
        fill: "#f0be60", stroke: "#472c0a", "stroke-width": 0.9
      }, targetGroup);

      // Halo behind target rivet (ignites emerald-gold on alignment)
      const targetHalo = sv("circle", {
        cx: bx + BASIN_W - 22, cy: yTarg, r: 19,
        fill: "rgba(96,232,190,0.36)", filter: "url(#f-gold-glow)", opacity: 0
      }, targetGroup);

      // Right sculpted golden-bronze target rivet medallion + chevron pointer
      sv("polygon", {
        points: `${bx + BASIN_W - 36},${yTarg - 6} ${bx + BASIN_W - 46},${yTarg} ${bx + BASIN_W - 36},${yTarg + 6}`,
        fill: "#f0be60", stroke: "#472c0a", "stroke-width": 0.9
      }, targetGroup);

      const targetRivet = sv("circle", {
        cx: bx + BASIN_W - 22, cy: yTarg, r: 13.5,
        fill: "url(#aq-gold-rivet)", stroke: "#3a2208", "stroke-width": 1.6
      }, targetGroup);
      sv("circle", {
        cx: bx + BASIN_W - 22, cy: yTarg, r: 10.5,
        fill: "none", stroke: "rgba(255,244,210,0.45)", "stroke-width": 0.9
      }, targetGroup);
      const tNum = sv("text", {
        x: bx + BASIN_W - 22, y: yTarg + 5,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": 14, "font-weight": "700",
        fill: "#201305"
      }, targetGroup);
      tNum.textContent = String(TARGET[i]);

      // Submerged block container (blocks sit here, beneath Canvas2D translucent water!)
      const blockSlot = sv("g", { class: "aq-basin-block-slot" }, g);

      // Drop-zone golden highlight outline (shown during drag or tap-select)
      const dropGlow = sv("rect", {
        x: bx + 3, y: BASIN_TOP + 3, width: BASIN_W - 6, height: BASIN_BOTTOM - BASIN_TOP - 6, rx: 3,
        fill: "rgba(244, 200, 108, 0.08)",
        stroke: "#f6cf78", "stroke-width": 2.6, "stroke-dasharray": "8 6",
        opacity: 0, "pointer-events": "none"
      }, g);

      // Hammered-bronze Basin Crest Plaque above chamber (y = 66..104)
      const crestG = sv("g", { filter: "url(#f-cast-shadow)" }, g);
      sv("rect", {
        x: bx + 6, y: 66, width: BASIN_W - 12, height: 36, rx: 4,
        fill: "url(#pat-bronze)", stroke: "#3e260c", "stroke-width": 1.6
      }, crestG);
      sv("rect", {
        x: bx + 6, y: 66, width: BASIN_W - 12, height: 36, rx: 4,
        fill: "url(#aq-bronze-cyl)", opacity: 0.72
      }, crestG);
      sv("rect", {
        x: bx + 10, y: 70, width: BASIN_W - 20, height: 28, rx: 2,
        fill: "rgba(18,14,10,0.72)", stroke: "rgba(240,196,112,0.38)", "stroke-width": 0.9
      }, crestG);
      // Corner rivets on crest
      for (const [rx, ry] of [[bx + 12, 72], [bx + BASIN_W - 12, 72], [bx + 12, 96], [bx + BASIN_W - 12, 96]]) {
        sv("circle", { cx: rx, cy: ry, r: 1.7, fill: "#ecc170" }, crestG);
      }

      // Basin Letter (A, B, C, D)
      const nameTxt = sv("text", {
        x: bx + 31, y: 91,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": 21, "font-weight": "700",
        fill: "#f7dea6"
      }, crestG);
      nameTxt.textContent = BASIN_NAMES[i];

      // Vertical divider inside crest
      sv("line", { x1: bx + 50, y1: 73, x2: bx + 50, y2: 95, stroke: "rgba(220,170,88,0.38)", "stroke-width": 1 }, crestG);

      // Live bronze level readout pill inside crest (enlarged for mobile clarity)
      const gaugeBg = sv("rect", {
        x: bx + 52, y: 72, width: 98, height: 24, rx: 3,
        fill: "rgba(12,18,20,0.88)", stroke: "rgba(218,166,84,0.5)", "stroke-width": 1.1
      }, crestG);
      const gaugeTxt = sv("text", {
        x: bx + 101, y: 90,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": 16.5, "font-weight": "700",
        fill: "#f2e2be"
      }, crestG);
      gaugeTxt.textContent = `${INIT_W[i]} / ${TARGET[i]}`;

      // Tiny aligned checkmark indicator inside gauge
      const alignedCheck = sv("text", {
        x: bx + 142, y: 90,
        "text-anchor": "middle",
        "font-family": "'Alegreya Sans', sans-serif",
        "font-size": 14, "font-weight": "700",
        fill: "#79f0c8", opacity: 0
      }, crestG);
      alignedCheck.textContent = "✓";

      // Carved bronze base-volume plaque on lower ledge below basin (enlarged for 375px mobile)
      const basePlaque = sv("g", { "pointer-events": "none" }, g);
      sv("rect", {
        x: cx - 50, y: 479, width: 100, height: 24, rx: 3,
        fill: "rgba(24,18,12,0.86)", stroke: "rgba(226,178,98,0.55)", "stroke-width": 1.2
      }, basePlaque);
      const baseTxt = sv("text", {
        x: cx, y: 496,
        "text-anchor": "middle",
        "font-family": "'Alegreya Sans', sans-serif",
        "font-size": 14.5, "font-weight": "700",
        fill: "#f2e2be"
      }, basePlaque);
      baseTxt.textContent = `Fonte: ${INIT_W[i]}`;

      // Interactive clickable & focusable basin hit area (for placing/removing blocks)
      const hitRect = sv("rect", {
        x: bx, y: BASIN_TOP, width: BASIN_W, height: BASIN_BOTTOM - BASIN_TOP,
        fill: "transparent",
        tabindex: "0",
        role: "button",
        "aria-label": `Bacia ${BASIN_NAMES[i]}, alvo ${TARGET[i]}. Toque para colocar um bloco selecionado.`
      }, g);

      hitRect.addEventListener("click", () => handleBasinTap(i));
      hitRect.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleBasinTap(i);
        }
      });

      basinEls.push({
        root: g,
        dropGlow,
        targetGroup,
        targetHalo,
        targetRivet,
        targetLine,
        gaugeBg,
        gaugeTxt,
        alignedCheck,
        blockSlot,
        hitRect
      });
    }

    /* --- Layer 4: Three Hammered-Bronze Rack-and-Pinion Sluice Gates --- */
    const gatesLayer = sv("g", { id: "aq-layer-gates" }, svg);
    gateEls.length = 0;

    for (let gIdx = 0; gIdx < 3; gIdx++) {
      const cx = GATE_XS[gIdx];
      const gateG = sv("g", { class: "aq-gate", "data-gate": gIdx, style: "cursor:pointer" }, gatesLayer);

      // Arched water conduit channel at bottom of pier (y = 384..466)
      const archPathD = `M ${cx - 26} ${CONDUIT_BOTTOM} L ${cx - 26} ${CONDUIT_TOP + 22} A 26 24 0 0 1 ${cx + 26} ${CONDUIT_TOP + 22} L ${cx + 26} ${CONDUIT_BOTTOM} Z`;
      sv("path", {
        d: archPathD,
        fill: "#0a1316", stroke: "#47311a", "stroke-width": 2.2
      }, gateG);
      // Inner hammered-bronze arch collar
      sv("path", {
        d: `M ${cx - 24} ${CONDUIT_BOTTOM} L ${cx - 24} ${CONDUIT_TOP + 22} A 24 22 0 0 1 ${cx + 24} ${CONDUIT_TOP + 22} L ${cx + 24} ${CONDUIT_BOTTOM}`,
        fill: "none", stroke: "#b78238", "stroke-width": 2.4, opacity: 0.72
      }, gateG);

      // Vertical recessed bronze guide tracks for the portcullis
      sv("rect", { x: cx - 26, y: 318, width: 5, height: 150, fill: "#2b1c0e" }, gateG);
      sv("rect", { x: cx + 21, y: 318, width: 5, height: 150, fill: "#2b1c0e" }, gateG);

      // Sliding hammered-bronze portcullis plate (clipped cleanly to housing slot)
      const clipG = sv("g", { "clip-path": `url(#aq-gate-clip-${gIdx})` }, gateG);
      const portcullis = sv("g", { class: "aq-portcullis" }, clipG);

      // Main hammered-bronze gate slab (y = 382..466 when closed)
      sv("rect", {
        x: cx - 23, y: CONDUIT_TOP - 2, width: 46, height: 86, rx: 2,
        fill: "url(#pat-bronze)", stroke: "#3a2209", "stroke-width": 1.8,
        filter: "url(#f-bronze-bevel)"
      }, portcullis);
      sv("rect", {
        x: cx - 23, y: CONDUIT_TOP - 2, width: 46, height: 86, rx: 2,
        fill: "url(#aq-gate-shade)"
      }, portcullis);

      // Reinforced iron/bronze portcullis crossbars & rivets
      for (const ry of [CONDUIT_TOP + 12, CONDUIT_TOP + 40, CONDUIT_TOP + 68]) {
        sv("rect", {
          x: cx - 22, y: ry, width: 44, height: 6,
          fill: "#3b230c", stroke: "#d99d4a", "stroke-width": 0.7, opacity: 0.85
        }, portcullis);
        for (const rx of [cx - 15, cx, cx + 15]) {
          sv("circle", { cx: rx, cy: ry + 3, r: 1.7, fill: "#f2ca78" }, portcullis);
        }
      }
      for (const vx of [cx - 10, cx + 10]) {
        sv("line", { x1: vx, y1: CONDUIT_TOP, x2: vx, y2: CONDUIT_BOTTOM - 2, stroke: "#281707", "stroke-width": 2.4 }, portcullis);
      }
      // Heavy bronze bottom watertight seal lip
      sv("rect", {
        x: cx - 24, y: CONDUIT_BOTTOM - 6, width: 48, height: 6,
        fill: "#6c4516", stroke: "#e4b25c", "stroke-width": 0.9
      }, portcullis);

      // Toothed vertical bronze rack bar rising above portcullis into pinion gear
      const rackClip = sv("g", {}, gateG);
      const rack = sv("g", { class: "aq-rack" }, rackClip);
      sv("rect", {
        x: cx - 5, y: 266, width: 10, height: 118,
        fill: "url(#pat-bronze)", stroke: "#2f1b08", "stroke-width": 1.2
      }, rack);
      sv("rect", {
        x: cx - 5, y: 266, width: 10, height: 118,
        fill: "url(#aq-bronze-cyl)", opacity: 0.65
      }, rack);
      // Rack teeth notches
      for (let ty = 276; ty <= 372; ty += 10) {
        sv("rect", { x: cx + 4, y: ty, width: 4, height: 4.5, rx: 0.8, fill: "#d9a24c", stroke: "#3a2209", "stroke-width": 0.7 }, rack);
      }

      // Carved stone arch lintel over conduit slot (masks top of rising portcullis!)
      sv("rect", {
        x: cx - 28, y: 312, width: 56, height: 14, rx: 2,
        fill: "url(#aq-cornice)", stroke: "#3a2815", "stroke-width": 1.2
      }, gateG);
      sv("line", { x1: cx - 27, y1: 314, x2: cx + 27, y2: 314, stroke: "#fff2d4", "stroke-width": 1, opacity: 0.55 }, gateG);

      // Mechanical Bronze Pinion Handwheel Housing (cx, cy = WHEEL_Y = 266)
      sv("rect", {
        x: cx - 25, y: WHEEL_Y - 34, width: 50, height: 68, rx: 6,
        fill: "#261b12", stroke: "#8a5c24", "stroke-width": 1.6,
        filter: "url(#f-cast-shadow)"
      }, gateG);

      // Rotating 8-spoked hammered-bronze pinion handwheel
      const wheelWrap = sv("g", { transform: `translate(${cx}, ${WHEEL_Y})` }, gateG);
      const wheel = sv("g", { class: "aq-wheel" }, wheelWrap);

      // Gear teeth ring
      let gearPts = "";
      const teeth = 12;
      for (let t = 0; t < teeth * 2; t++) {
        const ang = (t * Math.PI) / teeth;
        const r = t % 2 === 0 ? 29 : 24.5;
        gearPts += `${(Math.cos(ang) * r).toFixed(1)},${(Math.sin(ang) * r).toFixed(1)} `;
      }
      sv("polygon", {
        points: gearPts.trim(),
        fill: "url(#pat-bronze)", stroke: "#3b230a", "stroke-width": 1.3,
        filter: "url(#f-bronze-bevel)"
      }, wheel);
      sv("circle", {
        cx: 0, cy: 0, r: 22,
        fill: "#1b140d", stroke: "#c98f3f", "stroke-width": 2.4
      }, wheel);
      // 6 sculpted spokes
      for (let s = 0; s < 6; s++) {
        const ang = (s * Math.PI) / 3;
        sv("line", {
          x1: 0, y1: 0,
          x2: (Math.cos(ang) * 20).toFixed(1),
          y2: (Math.sin(ang) * 20).toFixed(1),
          stroke: "#d89f48", "stroke-width": 3.4, "stroke-linecap": "round"
        }, wheel);
      }
      // Hub boss & bronze crank knob
      sv("circle", { cx: 0, cy: 0, r: 8, fill: "url(#aq-gold-rivet)", stroke: "#3c2309", "stroke-width": 1.4 }, wheel);
      sv("circle", { cx: 0, cy: -16, r: 4.2, fill: "#f4ce7c", stroke: "#3a2208", "stroke-width": 1.2 }, wheel);

      // Gate Nameplate & Status Medallion above wheel (widened + bolder typography for 375px mobile)
      const plaqueG = sv("g", { filter: "url(#f-cast-shadow)" }, gateG);
      sv("rect", {
        x: cx - 30, y: 146, width: 60, height: 74, rx: 5,
        fill: "url(#pat-bronze)", stroke: "#3b230a", "stroke-width": 1.6
      }, plaqueG);
      sv("rect", {
        x: cx - 26.5, y: 149.5, width: 53, height: 67, rx: 3,
        fill: "rgba(18,14,10,0.88)", stroke: "rgba(232,182,96,0.48)", "stroke-width": 0.9
      }, plaqueG);

      const gTitle = sv("text", {
        x: cx, y: 170, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": 17.5, "font-weight": "700",
        fill: "#fae0a2"
      }, plaqueG);
      gTitle.textContent = GATE_LABELS[gIdx];

      // Status indicator jewel
      const statusDot = sv("circle", {
        cx, cy: 188, r: 7.5,
        fill: "#b23726", stroke: "#f4ce80", "stroke-width": 1.4
      }, plaqueG);

      const statusTxt = sv("text", {
        x: cx, y: 210, "text-anchor": "middle",
        "font-family": "'Alegreya Sans', sans-serif",
        "font-size": 12, "font-weight": "700",
        fill: "#f0c2b4", "letter-spacing": "0.02em"
      }, plaqueG);
      statusTxt.textContent = "FECH.";

      // Subtle hover highlight ring around the handwheel & pier
      const hoverRim = sv("rect", {
        x: cx - 30, y: 148, width: 60, height: 320, rx: 6,
        fill: "rgba(255,224,148,0.06)", stroke: "#f5cd78", "stroke-width": 2,
        opacity: 0, "pointer-events": "none"
      }, gateG);

      // Generous interactive hit area (comfortable >= 44px touch target even at 375px mobile)
      const hitRect = sv("rect", {
        x: cx - 36, y: 140, width: 72, height: 332,
        fill: "transparent",
        tabindex: "0",
        role: "button",
        "aria-pressed": "false",
        "aria-label": `Comporta ${GATE_LABELS[gIdx]} (${GATE_PAIRS[gIdx]}): fechada. Toque para abrir.`
      }, gateG);

      hitRect.addEventListener("pointerenter", () => { hoverRim.setAttribute("opacity", "0.85"); });
      hitRect.addEventListener("pointerleave", () => { hoverRim.setAttribute("opacity", "0"); });
      hitRect.addEventListener("click", e => {
        e.stopPropagation();
        toggleGate(gIdx);
      });
      hitRect.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleGate(gIdx);
        }
      });

      gateEls.push({
        root: gateG,
        portcullis,
        rack,
        wheel,
        statusDot,
        statusTxt,
        hoverRim,
        hitRect
      });
    }

    /* --- Layer 5: Stone Sill Cradles for Marble Blocks (+1 and +2) --- */
    const sillLayer = sv("g", { id: "aq-layer-sill" }, svg);

    for (let idx = 0; idx < BLOCK_SIZES.length; idx++) {
      const size = BLOCK_SIZES[idx];
      const cx = SILL_XS[idx];
      const hPx = size * UNIT_PX;
      const g = sv("g", { class: "aq-cradle", "data-size": size }, sillLayer);

      // Carved stone plinth socket bed
      sv("rect", {
        x: cx - BLOCK_W / 2 - 8, y: SILL_FLOOR_Y - 3, width: BLOCK_W + 16, height: 11, rx: 3,
        fill: "#3a2a19", stroke: "#1f150b", "stroke-width": 1.2
      }, g);

      // Empty cradle ghost silhouette (HIDDEN when block sits here — zero ghost labels!)
      const emptyGroup = sv("g", { opacity: 0 }, g);
      sv("rect", {
        x: cx - BLOCK_W / 2, y: SILL_FLOOR_Y - hPx, width: BLOCK_W, height: hPx, rx: 4,
        fill: "rgba(24,17,10,0.34)", stroke: "rgba(232,192,118,0.48)",
        "stroke-width": 1.6, "stroke-dasharray": "6 5"
      }, emptyGroup);
      const eTxt = sv("text", {
        x: cx, y: SILL_FLOOR_Y - hPx / 2 + 5,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": 13.5, fill: "#dfcaa0"
      }, emptyGroup);
      eTxt.textContent = `Devolver +${size}`;

      const hoverGlow = sv("rect", {
        x: cx - BLOCK_W / 2 - 4, y: SILL_FLOOR_Y - hPx - 4, width: BLOCK_W + 8, height: hPx + 8, rx: 5,
        fill: "rgba(246,208,120,0.12)", stroke: "#ffe190", "stroke-width": 2.4,
        opacity: 0, "pointer-events": "none"
      }, g);

      const blockSlot = sv("g", { class: "aq-cradle-block-slot" }, g);

      // Clickable sill return hit area when cradle is empty
      const hitRect = sv("rect", {
        x: cx - BLOCK_W / 2 - 10, y: SILL_FLOOR_Y - 104, width: BLOCK_W + 20, height: 110,
        fill: "transparent",
        tabindex: "0",
        role: "button",
        "aria-label": `Berço do bloco +${size} na soleira`
      }, g);
      hitRect.addEventListener("click", () => handleCradleTap(size));
      hitRect.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleCradleTap(size);
        }
      });

      cradleEls[size] = { emptyGroup, blockSlot, hoverGlow, hitRect };
    }

    /* --- Subtle Ambient Sunlight Glaze over top-left --- */
    sv("rect", {
      x: 0, y: 0, width: 960, height: 640,
      fill: "url(#aq-sunwash)", "pointer-events": "none"
    }, svg);

    /* --- Layer 6: Top Drag Layer --- */
    dragLayer = sv("g", { id: "aq-drag-layer", "pointer-events": "none" }, svg);
  }

  /* ==================== RENDER BLOCKS, SLOTS & TARGETS ==================== */
  function renderBlocksAndCradles() {
    // Clear all block slots
    for (let i = 0; i < 4; i++) basinEls[i].blockSlot.replaceChildren();
    for (const size of BLOCK_SIZES) cradleEls[size].blockSlot.replaceChildren();
    dragLayer.replaceChildren();

    // Place each marble block either in its basin or on its sill cradle (unless actively dragged)
    for (const size of BLOCK_SIZES) {
      const isDragged = drag && drag.active && drag.size === size;
      const inB = blockInBasin[size];

      // Zero ghost labels: hide empty cradle label whenever block sits in its cradle!
      const cradle = cradleEls[size];
      const showEmptyCradle = inB !== null || isDragged;
      cradle.emptyGroup.setAttribute("opacity", showEmptyCradle ? "1" : "0");
      cradle.hitRect.style.pointerEvents = showEmptyCradle ? "auto" : "none";

      if (isDragged) continue;

      const isSel = selectedBlock === size;
      const blockG = createBlockGraphic(size, { selected: isSel, submerged: inB !== null });
      blockG.setAttribute("tabindex", "0");
      blockG.setAttribute("role", "button");
      blockG.setAttribute(
        "aria-label",
        inB !== null
          ? `Bloco de mármore +${size} na bacia ${BASIN_NAMES[inB]}. Arraste ou toque para mover.`
          : `Bloco de mármore +${size} na soleira. Arraste ou toque para escolher uma bacia.`
      );

      attachBlockEvents(blockG, size);

      if (inB !== null) {
        const bx = BASIN_XS[inB] + BASIN_W / 2;
        blockG.setAttribute("transform", `translate(${bx}, ${FLOOR_Y})`);
        basinEls[inB].blockSlot.appendChild(blockG);
      } else {
        const cx = SILL_XS[size - 1];
        blockG.setAttribute("transform", `translate(${cx}, ${SILL_FLOOR_Y})`);
        cradle.blockSlot.appendChild(blockG);
      }
    }

    // Render dragged block on top layer
    if (drag && drag.active) {
      const liftedG = createBlockGraphic(drag.size, { lifted: true });
      const hPx = drag.size * UNIT_PX;
      const tilt = clamp(drag.tilt || 0, -10, 10);
      liftedG.setAttribute(
        "transform",
        `translate(${drag.svgX.toFixed(1)}, ${(drag.svgY + hPx * 0.5).toFixed(1)}) rotate(${tilt.toFixed(1)})`
      );
      dragLayer.appendChild(liftedG);
    }

    // Drop-zone highlights for basins & cradles
    const activeDrag = drag && drag.active;
    for (let i = 0; i < 4; i++) {
      let op = 0;
      if (activeDrag) {
        op = drag.hoverBasin === i ? 1 : 0.34;
      } else if (selectedBlock !== null) {
        op = blockInBasin[selectedBlock] === i ? 0.25 : 0.72;
      }
      basinEls[i].dropGlow.setAttribute("opacity", String(op));
    }

    for (const size of BLOCK_SIZES) {
      const showGlow =
        (activeDrag && drag.size === size && drag.overSill && drag.fromBasin !== null) ||
        (!activeDrag && selectedBlock === size && blockInBasin[size] !== null);
      cradleEls[size].hoverGlow.setAttribute("opacity", showGlow ? "0.95" : "0");
    }
  }

  function applyGateTransforms() {
    for (let g = 0; g < 3; g++) {
      const p = gatePos[g];
      const liftY = -p * GATE_LIFT_PX;
      const el = gateEls[g];
      el.portcullis.setAttribute("transform", `translate(0, ${liftY.toFixed(2)})`);
      el.rack.setAttribute("transform", `translate(0, ${liftY.toFixed(2)})`);
      el.wheel.setAttribute("transform", `rotate(${(p * 240).toFixed(2)})`);

      const isOpen = gates[g] === 1;
      el.statusDot.setAttribute("fill", isOpen ? "#52d9ba" : "#b23726");
      el.statusDot.setAttribute("filter", isOpen ? "url(#f-gold-glow)" : "");
      el.statusTxt.textContent = isOpen ? "ABERTA" : "FECH.";
      el.statusTxt.setAttribute("fill", isOpen ? "#9ef5df" : "#f0c2b4");
      el.hitRect.setAttribute("aria-pressed", String(isOpen));
      el.hitRect.setAttribute(
        "aria-label",
        `Comporta ${GATE_LABELS[g]} (${GATE_PAIRS[g]}): ${isOpen ? "aberta" : "fechada"}. Toque para ${isOpen ? "fechar" : "abrir"}.`
      );
    }
  }

  function updateBasinReadouts(heights) {
    let alignedCount = 0;
    for (let i = 0; i < 4; i++) {
      const h = heights[i];
      const ok = isBasinAligned(i, h);
      if (ok) alignedCount++;

      // Play subtle harmonic chime when a basin newly locks onto its golden target!
      if (ok && !alignedFlag[i] && elapsed > 0.2) {
        foley.crystalChime();
      }
      alignedFlag[i] = ok;

      const el = basinEls[i];
      el.gaugeTxt.textContent = `${fmtLevel(h)} / ${TARGET[i]}`;
      el.gaugeTxt.setAttribute("fill", ok ? "#8ef7d2" : "#e8d6b2");
      el.gaugeBg.setAttribute("stroke", ok ? "#6be6be" : "rgba(218,166,84,0.45)");
      el.gaugeBg.setAttribute("fill", ok ? "rgba(14,52,44,0.9)" : "rgba(12,18,20,0.84)");
      el.alignedCheck.setAttribute("opacity", ok ? "1" : "0");

      el.targetRivet.setAttribute("fill", ok ? "url(#aq-emerald-rivet)" : "url(#aq-gold-rivet)");
      el.targetHalo.setAttribute("opacity", ok ? "1" : "0");
      el.targetLine.setAttribute("stroke", ok ? "#70f0c6" : "#e9b555");
      el.targetLine.setAttribute("opacity", ok ? "0.95" : "0.72");

      const blk = blockSizeInBasin(i);
      el.hitRect.setAttribute(
        "aria-label",
        `Bacia ${BASIN_NAMES[i]}, nível ${fmtLevel(h)} de alvo ${TARGET[i]}${blk ? `, contendo bloco +${blk}` : ""}.`
      );
    }

    const statEl = $("aq-stat");
    if (statEl) statEl.textContent = `Bacias niveladas: ${alignedCount}/4`;

    return alignedCount;
  }

  /* ==================== PUZZLE EVALUATION & VICTORY ==================== */
  function evaluateAqueduct(changedBasins = []) {
    const newH = computeEquilibrium();

    // Detect level changes for slosh & flow effects
    for (let i = 0; i < 4; i++) {
      const delta = newH[i] - targetH[i];
      if (Math.abs(delta) > 0.05) {
        sloshVel[i] += clamp(delta * 4.5, -18, 18);
        rippleAmp[i] = Math.min(3.4, rippleAmp[i] + Math.min(2.2, Math.abs(delta) * 0.7));
      }
      targetH[i] = newH[i];
      if (prefersReducedMotion()) {
        curH[i] = newH[i];
        velH[i] = 0;
      }
    }

    // Trigger splashes on explicitly disturbed basins
    for (const idx of changedBasins) {
      if (targetH[idx] > 0.05 || curH[idx] > 0.05) {
        spawnSplash(idx, 1.0);
      }
    }

    const alignedCount = updateBasinReadouts(newH);

    // Clear any pending victory timer if state moved off solution
    if (victoryTimer) {
      clearTimeout(victoryTimer);
      victoryTimer = 0;
    }

    if (alignedCount === 4) {
      const triggerWin = () => {
        if (solvedNow) return;
        // Re-verify exact equilibrium invariants before awarding victory
        const checkH = computeEquilibrium();
        if (!checkH.every((v, idx) => isBasinAligned(idx, v))) return;

        solvedNow = true;
        solvePulse = 1.0;
        spawnVictoryBurst();
        markSolved("aqueduto");
        setStatus(
          "aq-status",
          "ok",
          "Equilíbrio hidrostático perfeito! A água brilha nos quatro pinos dourados (3 · 3 · 5 · 4) e o mecanismo do aqueduto se destravou."
        );
        renderVictory(
          "aq-victory",
          "aqueduto",
          "As Eclusas do Aqueduto Destravaram!",
          "Ao abrir apenas a comporta G1 (A↔B), as bacias A e B se nivelaram pela média hidrostática (6 + 0) / 2 = 3.\nCom G2 e G3 fechadas, o bloco de mármore +1 deslocou a água da bacia C de 4 para 5, e o bloco +2 elevou a bacia D de 2 para 4 — atingindo a única combinação exata [3 · 3 · 5 · 4].",
          resetPuzzle
        );
      };

      if (prefersReducedMotion()) {
        triggerWin();
      } else {
        setStatus("aq-status", "ok", "As águas se estabilizam sobre os quatro pinos dourados (3 · 3 · 5 · 4)...");
        victoryTimer = setTimeout(triggerWin, 340);
      }
    } else if (!solvedNow) {
      const summary = BASIN_NAMES.map((n, i) => `${n}=${fmtLevel(newH[i])}`).join(" · ");
      if (selectedBlock !== null) {
        setStatus(
          "aq-status",
          "info",
          `Bloco +${selectedBlock} selecionado — toque numa bacia (A, B, C ou D) para submergi-lo${blockInBasin[selectedBlock] !== null ? " ou na soleira para devolvê-lo" : ""}. (${summary})`
        );
      } else {
        const overflow = newH.some(v => v > 6.01);
        setStatus(
          "aq-status",
          overflow ? "warn" : "info",
          overflow
            ? `Níveis atuais: ${summary}. Atenção: a bacia A já começa cheia (6) e transborda com blocos se G1 estiver fechada!`
            : `Níveis atuais: ${summary} · Alvos dourados: A=3 · B=3 · C=5 · D=4 (${alignedCount}/4 niveladas).`
        );
      }
    }

    if (prefersReducedMotion()) {
      applyGateTransforms();
      drawWaterFrame(0);
    }
  }

  /* ==================== USER INTERACTIONS ==================== */
  function toggleGate(gIdx) {
    const prevH = computeEquilibrium();
    gates[gIdx] = gates[gIdx] === 1 ? 0 : 1;

    // Directional conduit rush if opening between unequal heights
    const diff = prevH[gIdx] - prevH[gIdx + 1];
    if (gates[gIdx] === 1) {
      flowDir[gIdx] = Math.abs(diff) > 0.05 ? Math.sign(diff) * 1.4 : 0.35;
      foley.stoneGrind();
      foley.waterSplash();
      if (Math.abs(diff) > 0.1) {
        spawnSplash(gIdx, 0.85);
        spawnSplash(gIdx + 1, 0.85);
      }
    } else {
      flowDir[gIdx] = 0;
      foley.stoneGrind();
      foley.bronzeClink(0.85);
    }

    if (prefersReducedMotion()) {
      gatePos[gIdx] = gates[gIdx];
    }
    applyGateTransforms();
    evaluateAqueduct([gIdx, gIdx + 1]);
  }

  function placeBlockInBasin(size, basinIdx) {
    const prevBasin = blockInBasin[size];
    if (prevBasin === basinIdx) {
      selectedBlock = null;
      renderBlocksAndCradles();
      evaluateAqueduct([]);
      return;
    }

    const otherSize = size === 1 ? 2 : 1;
    const displaced = blockInBasin[otherSize] === basinIdx;

    if (displaced) {
      // Ergonomic swap: if dragged/moved from another basin, swap basins; if from sill, return displaced block to sill
      blockInBasin[otherSize] = prevBasin;
    }
    blockInBasin[size] = basinIdx;
    selectedBlock = null;

    foley.stoneThud();
    const newEq = computeEquilibrium();
    if (newEq[basinIdx] > 0.05) {
      foley.waterSplash();
    }

    const touched = [basinIdx];
    if (prevBasin !== null) touched.push(prevBasin);
    renderBlocksAndCradles();
    evaluateAqueduct(touched);
  }

  function returnBlockToSill(size) {
    const prevBasin = blockInBasin[size];
    if (prevBasin === null) {
      selectedBlock = null;
      renderBlocksAndCradles();
      return;
    }
    blockInBasin[size] = null;
    selectedBlock = null;
    foley.stoneThud();
    if (curH[prevBasin] > 0.1) foley.waterSplash();
    renderBlocksAndCradles();
    evaluateAqueduct([prevBasin]);
  }

  function handleBasinTap(basinIdx) {
    if (selectedBlock !== null) {
      placeBlockInBasin(selectedBlock, basinIdx);
      return;
    }
    const existing = blockSizeInBasin(basinIdx);
    if (existing !== null) {
      selectedBlock = existing;
      foley.bronzeClink(1.1);
      renderBlocksAndCradles();
      evaluateAqueduct([]);
    }
  }

  function handleCradleTap(size) {
    if (selectedBlock === size && blockInBasin[size] !== null) {
      returnBlockToSill(size);
    } else if (selectedBlock !== null && blockInBasin[selectedBlock] !== null) {
      returnBlockToSill(selectedBlock);
    }
  }

  function hitTestBasin(x, y) {
    if (y < BASIN_TOP - 24 || y > BASIN_BOTTOM + 24) return null;
    for (let i = 0; i < 4; i++) {
      if (x >= BASIN_XS[i] - 12 && x <= BASIN_XS[i] + BASIN_W + 12) return i;
    }
    return null;
  }

  function attachBlockEvents(el, size) {
    el.addEventListener("pointerdown", e => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      e.preventDefault();
      const pt = clientToSvg(e.clientX, e.clientY);
      drag = {
        pointerId: e.pointerId,
        size,
        fromBasin: blockInBasin[size],
        startClientX: e.clientX,
        startClientY: e.clientY,
        active: false,
        svgX: pt.x,
        svgY: pt.y,
        prevSvgX: pt.x,
        tilt: 0,
        hoverBasin: hitTestBasin(pt.x, pt.y),
        overSill: pt.y >= SILL_Y - 12
      };
      try { svg.setPointerCapture(e.pointerId); } catch {}
    });

    el.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        selectedBlock = selectedBlock === size ? null : size;
        foley.bronzeClink(selectedBlock ? 1.12 : 0.92);
        renderBlocksAndCradles();
        evaluateAqueduct([]);
      }
    });
  }

  svg.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.active && Math.hypot(dx, dy) > 6) {
      drag.active = true;
      selectedBlock = null;
      foley.bronzeClink(1.08);
    }
    if (!drag.active) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    const vx = pt.x - drag.prevSvgX;
    drag.tilt = drag.tilt * 0.65 + clamp(vx * 0.55, -10, 10) * 0.35;
    drag.prevSvgX = pt.x;
    drag.svgX = pt.x;
    drag.svgY = pt.y;
    drag.hoverBasin = hitTestBasin(pt.x, pt.y);
    drag.overSill = pt.y >= SILL_Y - 14;
    renderBlocksAndCradles();
  });

  function finishDrag(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    try { svg.releasePointerCapture(e.pointerId); } catch {}

    if (!d.active) {
      // Quick tap on marble block: toggle selection (or swap if another block was selected and this one is in a basin)
      if (selectedBlock !== null && selectedBlock !== d.size && blockInBasin[d.size] !== null) {
        placeBlockInBasin(selectedBlock, blockInBasin[d.size]);
      } else {
        selectedBlock = selectedBlock === d.size ? null : d.size;
        foley.bronzeClink(selectedBlock ? 1.1 : 0.9);
        renderBlocksAndCradles();
        evaluateAqueduct([]);
      }
      return;
    }

    // Active drag released
    if (d.hoverBasin !== null) {
      placeBlockInBasin(d.size, d.hoverBasin);
    } else if (d.overSill || d.fromBasin !== null) {
      returnBlockToSill(d.size);
    } else {
      renderBlocksAndCradles();
    }
  }

  svg.addEventListener("pointerup", finishDrag);
  svg.addEventListener("pointercancel", finishDrag);

  // Keyboard shortcuts when inside the Aqueduct SVG (Escape clears selection, 1/2/3 toggle gates)
  svg.addEventListener("keydown", e => {
    if (e.key === "Escape" && selectedBlock !== null) {
      selectedBlock = null;
      foley.ratchetClick();
      renderBlocksAndCradles();
      evaluateAqueduct([]);
    } else if (e.key === "1" || e.key === "2" || e.key === "3") {
      e.preventDefault();
      toggleGate(Number(e.key) - 1);
    }
  });

  /* ==================== PHYSICS STEP ==================== */
  function stepPhysics(dtSec) {
    const dt = Math.min(dtSec, 0.045);

    // 1. Water heights spring-damper + surface slosh oscillation
    const stiffness = 26;
    const damping = 7.4;
    for (let i = 0; i < 4; i++) {
      const disp = targetH[i] - curH[i];
      const acc = disp * stiffness - velH[i] * damping;
      velH[i] += acc * dt;
      curH[i] += velH[i] * dt;
      if (curH[i] < 0) {
        curH[i] = 0;
        if (velH[i] < 0) velH[i] = 0;
      }
      if (Math.abs(disp) < 0.002 && Math.abs(velH[i]) < 0.002) {
        curH[i] = targetH[i];
        velH[i] = 0;
      }

      // Surface slosh harmonic spring
      const sloshAcc = -slosh[i] * 34 - sloshVel[i] * 3.8;
      sloshVel[i] += sloshAcc * dt;
      slosh[i] += sloshVel[i] * dt;

      // Ambient gentle wave baseline
      const baseRip = curH[i] > 0.05 ? 0.65 : 0;
      rippleAmp[i] += (baseRip - rippleAmp[i]) * Math.min(1, dt * 2.2);
    }

    // 2. Bronze sluice gate portcullis smooth mechanical motion
    let gatesMoved = false;
    for (let g = 0; g < 3; g++) {
      const tgt = gates[g];
      const diff = tgt - gatePos[g];
      if (Math.abs(diff) > 0.001 || Math.abs(gateVel[g]) > 0.001) {
        const acc = diff * 52 - gateVel[g] * 11.5;
        gateVel[g] += acc * dt;
        gatePos[g] = clamp(gatePos[g] + gateVel[g] * dt, 0, 1);
        if (Math.abs(diff) < 0.003 && Math.abs(gateVel[g]) < 0.005) {
          gatePos[g] = tgt;
          gateVel[g] = 0;
        }
        gatesMoved = true;
      }

      // Decay conduit flow momentum toward gentle ambient drift when open
      const ambientDir = gates[g] === 1 ? (0.14 * Math.sin(elapsed * 0.7 + g)) : 0;
      flowDir[g] += (ambientDir - flowDir[g]) * Math.min(1, dt * 1.4);
    }
    if (gatesMoved) applyGateTransforms();

    // 3. Particles
    for (let k = bubbles.length - 1; k >= 0; k--) {
      const b = bubbles[k];
      b.y += b.vy * dt;
      b.x += Math.sin(elapsed * 7 + k) * 14 * dt;
      const surfY = levelToY(curH[b.basin]);
      if (b.y <= surfY + 2) {
        bubbles.splice(k, 1);
      }
    }

    for (let k = splashes.length - 1; k >= 0; k--) {
      const s = splashes[k];
      s.life += dt;
      s.vy += 280 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.life >= s.maxLife) splashes.splice(k, 1);
    }

    for (let k = victorySparks.length - 1; k >= 0; k--) {
      const p = victorySparks[k];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy *= 0.985;
      if (p.life >= p.maxLife) victorySparks.splice(k, 1);
    }

    for (const sp of streamParts) {
      if (gatePos[sp.gate] > 0.05) {
        const dir = flowDir[sp.gate];
        const v = (Math.abs(dir) > 0.2 ? dir * 1.55 : 0.25) * sp.speed;
        sp.u = (sp.u + v * dt + 10) % 1;
      }
    }

    for (const m of dustMotes) {
      m.x += m.vx * dt;
      m.y += (m.vy + Math.sin(elapsed * 0.9 + m.phase) * 2.2) * dt;
      if (m.x > 955) m.x = 5;
      if (m.y > 112) m.y = 10;
    }

    if (solvePulse > 0) {
      solvePulse = Math.max(0, solvePulse - dt * 0.65);
    }
  }

  /* ==================== CANVAS2D LIVING AEGEAN WATER ==================== */
  function waveYAt(basinIdx, baseY, normX, phaseShift = 0, scale = 1) {
    const sl = slosh[basinIdx] * (normX - 0.5) * 1.35;
    const amp = (1.6 + rippleAmp[basinIdx] * 1.8) * scale;
    const w1 = Math.sin(normX * Math.PI * 3.0 + elapsed * 3.1 + basinIdx * 1.4 + phaseShift) * amp;
    const w2 = Math.sin(normX * Math.PI * 5.2 - elapsed * 2.3 + basinIdx * 0.9 + phaseShift) * (amp * 0.45);
    return baseY + sl + w1 + w2;
  }

  function drawWaterFrame() {
    if (!ctx) return;
    ctx.clearRect(0, 0, 960, 640);

    // 1. Subtle sunlit dust motes drifting across the upper Mediterranean arches
    ctx.save();
    for (const m of dustMotes) {
      const flick = 0.72 + 0.28 * Math.sin(elapsed * 1.8 + m.phase);
      ctx.fillStyle = `rgba(255, 240, 198, ${(m.alpha * flick).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Open Conduit Flowing Water & Stream Particles (behind/between basins)
    for (let g = 0; g < 3; g++) {
      const gp = gatePos[g];
      if (gp <= 0.03) continue;
      const hL = curH[g];
      const hR = curH[g + 1];
      if (hL < 0.04 && hR < 0.04) continue;

      const cx = GATE_XS[g];
      const xL = cx - 26;
      const xR = cx + 26;
      const gateBottomY = CONDUIT_BOTTOM - gp * GATE_LIFT_PX;
      const yL = Math.max(CONDUIT_TOP + 2, levelToY(hL));
      const yR = Math.max(CONDUIT_TOP + 2, levelToY(hR));
      const waterTop = Math.max(gateBottomY, Math.min(yL, yR));

      if (waterTop >= CONDUIT_BOTTOM - 1) continue;

      ctx.save();
      // Clip to conduit arched opening below the rising portcullis bottom
      ctx.beginPath();
      ctx.moveTo(xL, CONDUIT_BOTTOM);
      ctx.lineTo(xL, CONDUIT_TOP + 22);
      ctx.arc(cx, CONDUIT_TOP + 22, 26, Math.PI, 0, false);
      ctx.lineTo(xR, CONDUIT_BOTTOM);
      ctx.closePath();
      ctx.clip();

      // Further clip below the sliding bronze portcullis bottom
      ctx.beginPath();
      ctx.rect(xL, gateBottomY, 52, CONDUIT_BOTTOM - gateBottomY);
      ctx.clip();

      // Sloped connecting Aegean water body
      const cGrad = ctx.createLinearGradient(0, waterTop, 0, CONDUIT_BOTTOM);
      cGrad.addColorStop(0, "rgba(74, 212, 214, 0.58)");
      cGrad.addColorStop(0.55, "rgba(24, 134, 152, 0.68)");
      cGrad.addColorStop(1, "rgba(10, 62, 82, 0.78)");
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.moveTo(xL, Math.max(gateBottomY, yL));
      ctx.lineTo(xR, Math.max(gateBottomY, yR));
      ctx.lineTo(xR, CONDUIT_BOTTOM);
      ctx.lineTo(xL, CONDUIT_BOTTOM);
      ctx.closePath();
      ctx.fill();

      // Flowing stream streaks & foam eddies through the open bronze conduit
      const rush = Math.min(1, Math.abs(flowDir[g]));
      for (const sp of streamParts) {
        if (sp.gate !== g) continue;
        const px = xL + sp.u * 52;
        const py = waterTop + sp.yOff * Math.max(8, CONDUIT_BOTTOM - waterTop - 4);
        ctx.strokeStyle = `rgba(216, 255, 252, ${(sp.alpha * (0.45 + rush * 0.55)).toFixed(3)})`;
        ctx.lineWidth = 1.2 + rush * 1.1;
        ctx.beginPath();
        ctx.moveTo(px - sp.len * 0.5, py);
        ctx.lineTo(px + sp.len * 0.5, py + Math.sin(elapsed * 8 + sp.u * 12) * 1.2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Four Basins Translucent Shimmering Aegean Water
    for (let i = 0; i < 4; i++) {
      const h = curH[i];
      if (h <= 0.015) continue;

      const bx = BASIN_XS[i];
      const innerX = bx + 1;
      const innerW = BASIN_W - 2;
      const surfY = levelToY(h);
      const depthPx = FLOOR_Y - surfY;
      const aligned = alignedFlag[i] && Math.abs(h - TARGET[i]) < 0.12;
      const steps = 22;

      ctx.save();
      ctx.beginPath();
      ctx.rect(innerX, BASIN_TOP + 1, innerW, FLOOR_Y - BASIN_TOP - 1);
      ctx.clip();

      // Soft turquoise reflected caustic shimmer on damp dark stone wall just above meniscus
      const wallRefGrad = ctx.createLinearGradient(0, surfY - 22, 0, surfY + 4);
      wallRefGrad.addColorStop(0, "rgba(72, 214, 212, 0)");
      wallRefGrad.addColorStop(1, aligned ? "rgba(116, 245, 206, 0.22)" : "rgba(72, 214, 212, 0.14)");
      ctx.fillStyle = wallRefGrad;
      ctx.fillRect(innerX, surfY - 22, innerW, 26);

      // Back wave silhouette (darker teal offset wave for depth)
      ctx.beginPath();
      ctx.moveTo(innerX, FLOOR_Y);
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const wy = waveYAt(i, surfY - 1.5, u, 2.2, 0.72);
        ctx.lineTo(innerX + u * innerW, wy);
      }
      ctx.lineTo(innerX + innerW, FLOOR_Y);
      ctx.closePath();
      ctx.fillStyle = aligned ? "rgba(22, 136, 132, 0.42)" : "rgba(16, 108, 128, 0.42)";
      ctx.fill();

      // Main front translucent Aegean water body
      ctx.beginPath();
      ctx.moveTo(innerX, FLOOR_Y);
      const frontPts = [];
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const px = innerX + u * innerW;
        const py = waveYAt(i, surfY, u, 0, 1);
        frontPts.push([px, py]);
        ctx.lineTo(px, py);
      }
      ctx.lineTo(innerX + innerW, FLOOR_Y);
      ctx.closePath();

      const wGrad = ctx.createLinearGradient(0, surfY, 0, FLOOR_Y);
      if (aligned) {
        wGrad.addColorStop(0, "rgba(96, 232, 208, 0.56)");
        wGrad.addColorStop(0.28, "rgba(42, 174, 168, 0.54)");
        wGrad.addColorStop(0.75, "rgba(16, 104, 114, 0.64)");
        wGrad.addColorStop(1, "rgba(8, 56, 72, 0.74)");
      } else {
        wGrad.addColorStop(0, "rgba(78, 214, 218, 0.54)");
        wGrad.addColorStop(0.28, "rgba(28, 152, 170, 0.54)");
        wGrad.addColorStop(0.75, "rgba(14, 92, 116, 0.64)");
        wGrad.addColorStop(1, "rgba(8, 48, 70, 0.74)");
      }
      ctx.fillStyle = wGrad;
      ctx.fill();

      // Clip to water body for underwater light caustics
      ctx.save();
      ctx.clip();

      // Slanted sunlit caustic shafts descending from water surface
      ctx.globalCompositeOperation = "lighter";
      for (let c = 0; c < 4; c++) {
        const cxTop = innerX + 18 + c * 40 + Math.sin(elapsed * 1.45 + c * 1.9 + i) * 14;
        const caustW = 16 + Math.sin(elapsed * 2.1 + c + i) * 5;
        const cAlpha = (aligned ? 0.14 : 0.10) + 0.03 * Math.sin(elapsed * 2.6 + c * 1.3);
        const rayGrad = ctx.createLinearGradient(cxTop, surfY, cxTop + 26, surfY + Math.min(depthPx, 190));
        rayGrad.addColorStop(0, `rgba(195, 255, 248, ${cAlpha.toFixed(3)})`);
        rayGrad.addColorStop(0.65, `rgba(120, 235, 230, ${(cAlpha * 0.45).toFixed(3)})`);
        rayGrad.addColorStop(1, "rgba(80, 210, 210, 0)");
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(cxTop - caustW * 0.5, surfY - 2);
        ctx.lineTo(cxTop + caustW * 0.5, surfY - 2);
        ctx.lineTo(cxTop + 34 + caustW * 0.85, FLOOR_Y);
        ctx.lineTo(cxTop + 20 - caustW * 0.85, FLOOR_Y);
        ctx.closePath();
        ctx.fill();
      }

      // Shimmering sinusoidal caustic ribbons across submerged stone & marble
      const ribbonCount = Math.min(5, Math.max(1, Math.floor(depthPx / 52)));
      for (let r = 0; r < ribbonCount; r++) {
        const ry = surfY + 26 + r * 52;
        if (ry >= FLOOR_Y - 6) break;
        const fade = Math.max(0.03, 0.15 - r * 0.025);
        ctx.strokeStyle = aligned
          ? `rgba(215, 255, 235, ${fade.toFixed(3)})`
          : `rgba(175, 248, 252, ${fade.toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let s = 0; s <= 14; s++) {
          const u = s / 14;
          const x = innerX + u * innerW;
          const y = ry + Math.sin(u * Math.PI * 3.5 + elapsed * 2.4 + r * 1.7 + i) * 5.5;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // If a marble displacement block is submerged here, add crisp aqua refraction highlight along its top bevel
      const blkSize = blockSizeInBasin(i);
      if (blkSize !== null) {
        const blkTopY = FLOOR_Y - blkSize * UNIT_PX;
        if (blkTopY > surfY + 4) {
          const shimmer = 0.24 + 0.12 * Math.sin(elapsed * 3.6 + i);
          ctx.strokeStyle = `rgba(210, 255, 250, ${shimmer.toFixed(3)})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(bx + (BASIN_W - BLOCK_W) / 2 + 4, blkTopY + 1);
          ctx.lineTo(bx + (BASIN_W + BLOCK_W) / 2 - 4, blkTopY + 1);
          ctx.stroke();
        }
      }

      ctx.restore(); // end water body clip

      // Crisp specular meniscus highlight along front wave crest
      ctx.beginPath();
      for (let s = 0; s < frontPts.length; s++) {
        const [px, py] = frontPts[s];
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = aligned ? "rgba(235, 255, 242, 0.92)" : "rgba(205, 252, 255, 0.85)";
      ctx.lineWidth = aligned ? 2.6 : 2.1;
      ctx.stroke();

      // Secondary sunlit golden-white meniscus specular glint
      ctx.beginPath();
      for (let s = 2; s < frontPts.length - 4; s++) {
        const [px, py] = frontPts[s];
        if (s === 2) ctx.moveTo(px, py - 1);
        else ctx.lineTo(px, py - 1);
      }
      ctx.strokeStyle = aligned ? "rgba(255, 240, 178, 0.72)" : "rgba(255, 250, 224, 0.42)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Overflow weir crest shimmer if water exceeds 6.5 (closed A with marble block)
      if (h > 6.5) {
        ctx.fillStyle = `rgba(225, 255, 255, ${(0.28 + 0.14 * Math.sin(elapsed * 9)).toFixed(3)})`;
        ctx.fillRect(innerX + 6, BASIN_TOP + 2, innerW - 12, 5);
      }

      // Aligned target resonance pulse along waterline
      if (aligned) {
        const pulse = 0.25 + 0.16 * Math.sin(elapsed * 3.4 + i * 0.8) + solvePulse * 0.45;
        const glowGrad = ctx.createLinearGradient(0, surfY - 12, 0, surfY + 12);
        glowGrad.addColorStop(0, "rgba(116, 245, 206, 0)");
        glowGrad.addColorStop(0.5, `rgba(176, 255, 224, ${Math.min(0.85, pulse).toFixed(3)})`);
        glowGrad.addColorStop(1, "rgba(116, 245, 206, 0)");
        ctx.fillStyle = glowGrad;
        ctx.fillRect(innerX, surfY - 12, innerW, 24);
      }

      ctx.restore(); // end basin clip
    }

    // 4. Underwater rising air bubbles
    if (bubbles.length > 0) {
      ctx.save();
      for (const b of bubbles) {
        ctx.strokeStyle = `rgba(218, 255, 255, ${b.alpha.toFixed(3)})`;
        ctx.fillStyle = `rgba(180, 248, 252, ${(b.alpha * 0.32).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Splash droplets arcing above meniscus
    if (splashes.length > 0) {
      ctx.save();
      for (const s of splashes) {
        const a = Math.max(0, 1 - s.life / s.maxLife) * 0.85;
        ctx.fillStyle = `rgba(205, 252, 255, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Victory golden-emerald ascending sparkles
    if (victorySparks.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const p of victorySparks) {
        const a = Math.max(0, 1 - p.life / p.maxLife);
        ctx.fillStyle = p.gold
          ? `rgba(255, 228, 138, ${(a * 0.92).toFixed(3)})`
          : `rgba(122, 248, 210, ${(a * 0.92).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.6 + 0.5 * a), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /* ==================== ANIMATION LOOP (ACTIVE TAB ONLY) ==================== */
  function tick(ts) {
    if (!tabActive) {
      rafId = 0;
      return;
    }
    const dtMs = lastTs ? Math.min(50, ts - lastTs) : 16.667;
    lastTs = ts;
    const dtSec = dtMs / 1000;
    elapsed += dtSec;

    stepPhysics(dtSec);
    drawWaterFrame();

    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (prefersReducedMotion()) {
      for (let g = 0; g < 3; g++) gatePos[g] = gates[g];
      for (let i = 0; i < 4; i++) curH[i] = targetH[i];
      applyGateTransforms();
      drawWaterFrame();
      return;
    }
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
    lastTs = 0;
  }

  /* ==================== CONTROLS: CLEAR, HINT, RESET ==================== */
  function clearGatesAndBlocks() {
    const anyChanged =
      gates.some(v => v !== 0) ||
      blockInBasin[1] !== null ||
      blockInBasin[2] !== null;

    if (victoryTimer) {
      clearTimeout(victoryTimer);
      victoryTimer = 0;
    }
    gates[0] = 0;
    gates[1] = 0;
    gates[2] = 0;
    blockInBasin[1] = null;
    blockInBasin[2] = null;
    selectedBlock = null;
    drag = null;

    if (anyChanged) {
      foley.stoneGrind();
      foley.waterSplash();
    } else {
      foley.ratchetClick();
    }
    renderBlocksAndCradles();
    applyGateTransforms();
    evaluateAqueduct([0, 1, 2, 3]);
  }

  function resetPuzzle() {
    if (victoryTimer) {
      clearTimeout(victoryTimer);
      victoryTimer = 0;
    }
    gates[0] = 0;
    gates[1] = 0;
    gates[2] = 0;
    blockInBasin[1] = null;
    blockInBasin[2] = null;
    selectedBlock = null;
    drag = null;
    solvedNow = false;
    solvePulse = 0;
    hintsShown = 0;
    bubbles.length = 0;
    splashes.length = 0;
    victorySparks.length = 0;

    for (let i = 0; i < 4; i++) {
      targetH[i] = INIT_W[i];
      curH[i] = INIT_W[i];
      velH[i] = 0;
      slosh[i] = 0;
      sloshVel[i] = 0;
      alignedFlag[i] = false;
    }
    for (let g = 0; g < 3; g++) {
      gatePos[g] = 0;
      gateVel[g] = 0;
      flowDir[g] = 0;
    }

    const vBox = $("aq-victory");
    if (vBox) {
      vBox.hidden = true;
      vBox.replaceChildren();
    }

    renderHints("aq-hints", "aq-hint", HINTS, 0);
    renderBlocksAndCradles();
    applyGateTransforms();
    evaluateAqueduct([]);
    setStatus(
      "aq-status",
      "info",
      "Toque nas comportas entre as bacias para abrir/fechar a passagem de água e mova os blocos +1 e +2 para elevar o nível por deslocamento."
    );
    foley.stoneThud();
    drawWaterFrame();
  }

  const btnClear = $("aq-clear");
  if (btnClear) btnClear.addEventListener("click", clearGatesAndBlocks);

  const btnHint = $("aq-hint");
  if (btnHint) {
    btnHint.addEventListener("click", () => {
      if (hintsShown < HINTS.length) {
        hintsShown++;
        foley.paperLift();
        renderHints("aq-hints", "aq-hint", HINTS, hintsShown);
      }
    });
  }

  const btnReset = $("aq-reset");
  if (btnReset) btnReset.addEventListener("click", resetPuzzle);

  /* ==================== INITIALIZATION ==================== */
  buildScene();
  renderHints("aq-hints", "aq-hint", HINTS, 0);
  renderBlocksAndCradles();
  applyGateTransforms();
  evaluateAqueduct([]);
  setStatus(
    "aq-status",
    "info",
    "Toque nas comportas entre as bacias para abrir/fechar a passagem de água e mova os blocos +1 e +2 para elevar o nível por deslocamento."
  );

  registerTabHook("aqueduto", isActive => {
    tabActive = isActive;
    if (isActive) {
      startLoop();
    } else {
      stopLoop();
    }
  });
})();
