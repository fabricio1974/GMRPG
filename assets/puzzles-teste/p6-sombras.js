/* Puzzle VI — O Relógio de Sombras
 * Museum-grade sunlit Greek marble courtyard puzzle with carved bronze floor
 * sockets, recessed obsidian curse runes, hammered-bronze sun sigils,
 * sculpted 3D limestone obelisks (heights 1, 2, 3), directional penumbra cast
 * shadows, drag-and-drop + tap + keyboard controls, and Canvas2D afternoon
 * sunbeams, drifting dust motes, and seal-sparkle particles.
 */
(() => {
  "use strict";

  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook } = CORE;

  /* ==================== MATHEMATICAL INVARIANTS (VERIFIED UNIQUE) ==================== */
  // 6 cols (0..5) x 4 rows (0..3) inside sunlit marble floor
  const COLS = 6;
  const ROWS = 4;
  const X0 = 118;
  const Y0 = 78;
  const CW = 122;
  const CH = 104;

  // 6 Carved Bronze Floor Sockets
  const SOCKETS = [
    [0, 0], [1, 0],
    [0, 1], [1, 1],
    [3, 2],
    [1, 3]
  ];

  // 4 Dark Curse Runes to COVER with shadow
  const CURSES = [
    [2, 0],
    [2, 1], [4, 1],
    [4, 2]
  ];

  // 4 Sacred Golden Sun Sigils to KEEP UNTOUCHED by shadow
  const SIGILS = [
    [3, 0],
    [5, 1],
    [5, 2],
    [2, 3]
  ];

  // 3 Movable Limestone Obelisks: heights 1, 2, 3
  // Unique solution: h=1 at (3,2), h=2 at (0,0), h=3 at (1,1)
  const OBELISKS = [1, 2, 3];
  const ROMAN = { 1: "I", 2: "II", 3: "III" };

  // Lower carved limestone tray cradles inside the SVG (y=522..626)
  const CRADLE_POS = {
    1: { x: 300, y: 582 },
    2: { x: 480, y: 582 },
    3: { x: 660, y: 582 }
  };

  const HINTS = [
    "Observe a terceira fileira (linha 3): há apenas um soquete à esquerda da runa sombria, e logo à direita dela brilha um selo solar dourado. Qual é a única altura de obelisco que cobre a runa sem encostar no selo?",
    "Na segunda fileira há duas runas sombrias separadas por uma laje, seguidas imediatamente por um selo solar na borda direita. Apenas o obelisco mais alto (3), encaixado no soquete interno (coluna 2, linha 2), cobre ambas de uma só vez.",
    "Com o obelisco 1 na linha 3 (coluna 4) e o obelisco 3 na linha 2 (coluna 2), encaixe o obelisco 2 no soquete do canto superior esquerdo (coluna 1, linha 1): sua sombra de 2 casas sela a última runa e para antes do selo solar."
  ];

  /* ==================== DOM & PREFERENCES ==================== */
  const svg = $("som-svg");
  const canvas = $("som-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  if (!svg) return;

  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => !!(reducedMotionMQ && reducedMotionMQ.matches);

  /* ==================== COORDINATE HELPERS ==================== */
  const cellKey = (c, r) => `${c},${r}`;
  const cellCenterX = c => X0 + (c + 0.5) * CW;
  const cellCenterY = r => Y0 + (r + 0.5) * CH;
  const socketIndexByKey = new Map(SOCKETS.map(([c, r], idx) => [cellKey(c, r), idx]));
  const curseSet = new Set(CURSES.map(([c, r]) => cellKey(c, r)));
  const sigilSet = new Set(SIGILS.map(([c, r]) => cellKey(c, r)));

  /* ==================== STATE ==================== */
  // placement[h] = socketIdx (0..5) or null (seated in lower limestone cradle)
  const placement = { 1: null, 2: null, 3: null };
  // Animated shadow deployment progress per obelisk (0..1)
  const shadowProgress = { 1: 0, 2: 0, 3: 0 };
  // Smooth obelisk position interpolation when snapping into place
  const obVisualPos = {
    1: { x: CRADLE_POS[1].x, y: CRADLE_POS[1].y },
    2: { x: CRADLE_POS[2].x, y: CRADLE_POS[2].y },
    3: { x: CRADLE_POS[3].x, y: CRADLE_POS[3].y }
  };

  let selectedH = null;       // obelisk height selected in tap mode (1|2|3|null)
  let hoverSocketIdx = null;  // socket hovered by pointer when selecting/dragging
  let hintsShown = 0;
  let solvedNow = false;
  let prevCoveredSet = new Set();

  // Active pointer drag state
  let drag = null;
  // { pointerId, h, fromSocketIdx, startClientX, startClientY, active, svgX, svgY, snapSocketIdx, overTray }

  // Animation loop & particles
  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  let solveBurst = 0;
  let sparkles = [];

  // 26 warm Mediterranean sunlit dust motes drifting left -> right
  const dustMotes = Array.from({ length: 26 }, (_, i) => ({
    x: ((i * 37.7 + 42) % 860) + 30,
    y: ((i * 53.3 + 64) % 445) + 64,
    r: 1.15 + ((i * 7) % 5) * 0.42,
    vx: 6.5 + ((i * 11) % 7) * 1.9,
    vyAmp: 3.2 + ((i * 13) % 5) * 1.1,
    phase: i * 1.29,
    alpha: 0.28 + ((i * 5) % 4) * 0.14
  }));

  /* ==================== SVG LAYER HANDLES ==================== */
  let previewLayer = null;
  let shadowsLayer = null;
  let feedbackLayer = null;
  let obelisksLayer = null;
  let dragLayer = null;
  let sunFriezeGroup = null;

  const socketEls = [];       // idx -> { root, ring, beacon, hit }
  const curseEls = new Map(); // key -> { root, exposedG, sealedG, overlayG }
  const sigilEls = new Map(); // key -> { root, sunG, warnOverlayG }
  const cradleEls = {};       // h -> { root, emptyHint, ring, hit }
  const obeliskEls = {};      // h -> { root, body, selRing, shadowUnder }

  /* ==================== SHADOW LOGIC ==================== */
  function getSocketOccupant(sockIdx) {
    for (const h of OBELISKS) {
      if (placement[h] === sockIdx) return h;
    }
    return null;
  }

  function getObeliskShadowCells(h, sockIdx) {
    if (sockIdx == null) return [];
    const [sx, sy] = SOCKETS[sockIdx];
    const cells = [];
    for (let step = 1; step <= h; step++) {
      const col = sx + step;
      if (col < COLS) cells.push([col, sy]);
    }
    return cells;
  }

  function computeShadowState() {
    const shadowed = new Set();
    const byObelisk = {};
    for (const h of OBELISKS) {
      const idx = placement[h];
      const cells = getObeliskShadowCells(h, idx);
      byObelisk[h] = cells;
      for (const [c, r] of cells) shadowed.add(cellKey(c, r));
    }
    const coveredCurses = CURSES.filter(([c, r]) => shadowed.has(cellKey(c, r)));
    const hitSigils = SIGILS.filter(([c, r]) => shadowed.has(cellKey(c, r)));
    return {
      shadowed,
      byObelisk,
      coveredCurses,
      hitSigils,
      isSolved: coveredCurses.length === CURSES.length && hitSigils.length === 0
    };
  }

  function obeliskTargetPos(h) {
    const sockIdx = placement[h];
    if (sockIdx == null) return { x: CRADLE_POS[h].x, y: CRADLE_POS[h].y };
    const [c, r] = SOCKETS[sockIdx];
    return { x: cellCenterX(c), y: cellCenterY(r) };
  }

  /* ==================== SVG COORD CONVERSION ==================== */
  function clientToSvg(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 480, y: 320 };
    const res = pt.matrixTransform(ctm.inverse());
    return { x: res.x, y: res.y };
  }

  function findNearestSocket(svgX, svgY, maxDist = 70) {
    let bestIdx = null;
    let bestD = maxDist;
    for (let i = 0; i < SOCKETS.length; i++) {
      const [c, r] = SOCKETS[i];
      const dx = svgX - cellCenterX(c);
      const dy = svgY - cellCenterY(r);
      const d = Math.hypot(dx, dy);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  /* ==================== BUILD SVG DEFS & SCENE ==================== */
  function buildDefs(parent) {
    const defs = sv("defs", {}, parent);

    // Warm golden solar wash from left colonnade steps
    const sunWash = sv("linearGradient", { id: "som-sun-wash", x1: "0%", y1: "50%", x2: "100%", y2: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffe8a6", "stop-opacity": "0.34" }, sunWash);
    sv("stop", { offset: "38%", "stop-color": "#ffdc8a", "stop-opacity": "0.14" }, sunWash);
    sv("stop", { offset: "100%", "stop-color": "#ffdc8a", "stop-opacity": "0" }, sunWash);

    // Directional cast shadow gradient (rich dark indigo-umber)
    const shGrad = sv("linearGradient", { id: "som-shadow-grad", x1: "0%", y1: "50%", x2: "100%", y2: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#101728", "stop-opacity": "0.80" }, shGrad);
    sv("stop", { offset: "58%", "stop-color": "#151e34", "stop-opacity": "0.70" }, shGrad);
    sv("stop", { offset: "100%", "stop-color": "#1c263f", "stop-opacity": "0.56" }, shGrad);

    // Penumbra blur filter for soft realistic shadow edge
    const penFlt = sv("filter", { id: "som-penumbra", x: "-12%", y: "-25%", width: "124%", height: "150%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "3.2" }, penFlt);

    // Limestone faces (sunlit from LEFT)
    const limeLit = sv("linearGradient", { id: "som-lime-lit", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff9ea" }, limeLit);
    sv("stop", { offset: "55%", "stop-color": "#f3e4c3" }, limeLit);
    sv("stop", { offset: "100%", "stop-color": "#dec89f" }, limeLit);

    const limeMid = sv("linearGradient", { id: "som-lime-mid", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#e9d7b3" }, limeMid);
    sv("stop", { offset: "100%", "stop-color": "#c6ae84" }, limeMid);

    const limeShade = sv("linearGradient", { id: "som-lime-shade", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#cfb991" }, limeShade);
    sv("stop", { offset: "100%", "stop-color": "#9d8560" }, limeShade);

    const limeDark = sv("linearGradient", { id: "som-lime-dark", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#9e8868" }, limeDark);
    sv("stop", { offset: "100%", "stop-color": "#6c5942" }, limeDark);

    // Gilded pyramidion faces
    const goldLit = sv("linearGradient", { id: "som-gold-lit", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff8d6" }, goldLit);
    sv("stop", { offset: "100%", "stop-color": "#e5b24c" }, goldLit);

    const goldMid = sv("linearGradient", { id: "som-gold-mid", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#e8bc62" }, goldMid);
    sv("stop", { offset: "100%", "stop-color": "#ad7220" }, goldMid);

    const goldDark = sv("linearGradient", { id: "som-gold-dark", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#a76f22" }, goldDark);
    sv("stop", { offset: "100%", "stop-color": "#5e390c" }, goldDark);

    // Carved lower limestone tray ledge gradient
    const ledgeGrad = sv("linearGradient", { id: "som-ledge-grad", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#efe2c6" }, ledgeGrad);
    sv("stop", { offset: "18%", "stop-color": "#dfd0b0" }, ledgeGrad);
    sv("stop", { offset: "86%", "stop-color": "#c6b18b" }, ledgeGrad);
    sv("stop", { offset: "100%", "stop-color": "#99825e" }, ledgeGrad);

    // Recessed cradle bed gradient
    const cradleBed = sv("radialGradient", { id: "som-cradle-bed", cx: "42%", cy: "38%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#7b674b", "stop-opacity": "0.68" }, cradleBed);
    sv("stop", { offset: "72%", "stop-color": "#4f402d", "stop-opacity": "0.86" }, cradleBed);
    sv("stop", { offset: "100%", "stop-color": "#34291c", "stop-opacity": "0.94" }, cradleBed);

    // Curse basin radial gradient (obsidian-violet)
    const curseBg = sv("radialGradient", { id: "som-curse-bg", cx: "45%", cy: "42%", r: "58%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#3a1638" }, curseBg);
    sv("stop", { offset: "62%", "stop-color": "#1d1024" }, curseBg);
    sv("stop", { offset: "100%", "stop-color": "#0e0814" }, curseBg);

    // Sealed curse verdigris-gold glow
    const sealGlow = sv("radialGradient", { id: "som-seal-glow", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#8be2cc", "stop-opacity": "0.52" }, sealGlow);
    sv("stop", { offset: "60%", "stop-color": "#4e9a87", "stop-opacity": "0.24" }, sealGlow);
    sv("stop", { offset: "100%", "stop-color": "#4e9a87", "stop-opacity": "0" }, sealGlow);

    // Crimson warning halo for shadowed sun sigils
    const warnGlow = sv("radialGradient", { id: "som-warn-glow", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ff4b36", "stop-opacity": "0.65" }, warnGlow);
    sv("stop", { offset: "58%", "stop-color": "#c92418", "stop-opacity": "0.34" }, warnGlow);
    sv("stop", { offset: "100%", "stop-color": "#9b160c", "stop-opacity": "0" }, warnGlow);

    // Sun sigil warm radiance
    const sunDisc = sv("radialGradient", { id: "som-sun-disc", cx: "36%", cy: "32%", r: "66%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff4be" }, sunDisc);
    sv("stop", { offset: "45%", "stop-color": "#ecc05e" }, sunDisc);
    sv("stop", { offset: "84%", "stop-color": "#b47420" }, sunDisc);
    sv("stop", { offset: "100%", "stop-color": "#75470e" }, sunDisc);

    // Subtle crimson-violet glow filter for exposed curses
    const curseFlt = sv("filter", { id: "som-curse-glow", x: "-35%", y: "-35%", width: "170%", height: "170%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "2.6", result: "b" }, curseFlt);
    const cm = sv("feMerge", {}, curseFlt);
    sv("feMergeNode", { in: "b" }, cm);
    sv("feMergeNode", { in: "SourceGraphic" }, cm);

    // Grid clip path for cast shadows
    const clip = sv("clipPath", { id: "som-grid-clip" }, defs);
    sv("rect", { x: X0 - 2, y: Y0 - 2, width: COLS * CW + 4, height: ROWS * CH + 4, rx: 3 }, clip);

    // Local SVG animation rules
    const style = sv("style", {}, defs);
    style.textContent = `
      @keyframes somPulseBeacon {
        0%, 100% { opacity: 0.45; transform: scale(0.97); }
        50% { opacity: 0.98; transform: scale(1.04); }
      }
      @keyframes somWarnPulse {
        0%, 100% { opacity: 0.62; }
        50% { opacity: 1; }
      }
      @keyframes somCurseBreathe {
        0%, 100% { opacity: 0.78; }
        50% { opacity: 1; }
      }
      .som-beacon-on { animation: somPulseBeacon 1.65s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
      .som-warn-pulse { animation: somWarnPulse 1.05s ease-in-out infinite; }
      .som-curse-pulse { animation: somCurseBreathe 2.3s ease-in-out infinite; }
      .som-interactive { cursor: pointer; }
      .som-obelisk-grab { cursor: grab; }
      .som-obelisk-grabbing { cursor: grabbing; }
      @media (prefers-reduced-motion: reduce) {
        .som-beacon-on, .som-warn-pulse, .som-curse-pulse { animation: none !important; }
      }
    `;
  }

  function buildLeftSolarFrieze(parent) {
    const g = sv("g", { id: "som-sun-frieze", "pointer-events": "none" }, parent);
    sunFriezeGroup = g;

    // Warm golden sunlight wash entering cleanly across the sunlit courtyard floor (inside left wall)
    sv("rect", { x: 96, y: 58, width: 220, height: 454, fill: "url(#som-sun-wash)" }, g);

    // Sculpted bronze Helios half-sun azimuth dial centered on the sunlit western staircase landing
    const cx = 42;
    const cy = 314;
    const dial = sv("g", { transform: `translate(${cx},${cy})` }, g);

    // Soft golden outer solar aura
    sv("circle", { cx: 4, cy: 0, r: 58, fill: "#ffe494", opacity: "0.18", filter: "url(#f-gold-glow)" }, dial);

    // 7 sculpted golden rays fanning rightward (+x)
    const rayAngles = [-66, -44, -22, 0, 22, 44, 66];
    rayAngles.forEach((deg, idx) => {
      const rad = (deg * Math.PI) / 180;
      const len = idx % 2 === 1 ? 58 : 48;
      const w = idx === 3 ? 6.5 : 4.5;
      const x1 = Math.cos(rad) * 24;
      const y1 = Math.sin(rad) * 24;
      const x2 = Math.cos(rad) * len;
      const y2 = Math.sin(rad) * len;
      const px = -Math.sin(rad) * w;
      const py = Math.cos(rad) * w;
      sv("polygon", {
        points: `${(x1 + px * 0.7).toFixed(1)},${(y1 + py * 0.7).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${(x1 - px * 0.7).toFixed(1)},${(y1 - py * 0.7).toFixed(1)}`,
        fill: idx === 3 ? "url(#som-gold-lit)" : "url(#pat-bronze)",
        stroke: "#6a4312",
        "stroke-width": "0.9",
        filter: "url(#f-bronze-bevel)"
      }, dial);
    });

    // Bronze azimuth arc ring
    sv("path", {
      d: "M 0,-34 A 34,34 0 0,1 0,34 Z",
      fill: "url(#pat-bronze)",
      stroke: "#f6d382",
      "stroke-width": "1.6",
      filter: "url(#f-bronze-bevel)"
    }, dial);

    // Inner gleaming solar boss
    sv("path", {
      d: "M 0,-21 A 21,21 0 0,1 0,21 Z",
      fill: "url(#som-sun-disc)",
      stroke: "#6e4410",
      "stroke-width": "1.1"
    }, dial);

    // Vertical bronze bar anchoring the half-sun to the western steps
    sv("rect", {
      x: -7, y: -38, width: 9, height: 76, rx: 2,
      fill: "url(#pat-bronze)", stroke: "#5c390e", "stroke-width": "1.2",
      filter: "url(#f-cast-shadow)"
    }, dial);
    sv("circle", { cx: -2.5, cy: -31, r: 2.1, fill: "#f7d98e" }, dial);
    sv("circle", { cx: -2.5, cy: 31, r: 2.1, fill: "#f7d98e" }, dial);

    // Subtle inlaid golden solar ray chevrons along the left edge of each row
    for (let r = 0; r < ROWS; r++) {
      const ry = cellCenterY(r);
      const rg = sv("g", { transform: `translate(${X0 - 15}, ${ry})`, opacity: "0.86" }, g);
      sv("path", {
        d: "M -10,-8 L 0,0 L -10,8 M -2,-5.5 L 5.5,0 L -2,5.5",
        fill: "none",
        stroke: "#d8962e",
        "stroke-width": "2.2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      }, rg);
    }
  }

  function buildCourtyardGrid(parent) {
    const g = sv("g", { id: "som-grid", "pointer-events": "none" }, parent);

    // Subtle outer inlaid bronze-sepia courtyard frame
    sv("rect", {
      x: X0, y: Y0, width: COLS * CW, height: ROWS * CH,
      fill: "none",
      stroke: "#6c4e2a",
      "stroke-width": "1.6",
      "stroke-opacity": "0.24",
      filter: "url(#f-ink-bleed)"
    }, g);

    // Clean mortar grid divisions + subtle inlaid brass intersection studs so counting 1, 2, 3 is effortless
    for (let c = 1; c < COLS; c++) {
      const x = X0 + c * CW;
      sv("line", {
        x1: x, y1: Y0, x2: x, y2: Y0 + ROWS * CH,
        stroke: "#5c4324", "stroke-width": "1.35", "stroke-opacity": "0.24"
      }, g);
    }
    for (let r = 1; r < ROWS; r++) {
      const y = Y0 + r * CH;
      sv("line", {
        x1: X0, y1: y, x2: X0 + COLS * CW, y2: y,
        stroke: "#5c4324", "stroke-width": "1.35", "stroke-opacity": "0.24"
      }, g);
    }

    // Subtle brass survey studs at every interior grid intersection
    for (let c = 1; c < COLS; c++) {
      for (let r = 1; r < ROWS; r++) {
        const ix = X0 + c * CW;
        const iy = Y0 + r * CH;
        sv("circle", { cx: ix, cy: iy, r: 2.6, fill: "#b68236", stroke: "#4a3112", "stroke-width": "0.8", opacity: "0.68" }, g);
        sv("circle", { cx: ix - 0.6, cy: iy - 0.6, r: 0.9, fill: "#ffe9ad", opacity: "0.8" }, g);
      }
    }

    // Small hammered-bronze corner studs framing the sundial floor
    const corners = [
      [X0, Y0], [X0 + COLS * CW, Y0],
      [X0, Y0 + ROWS * CH], [X0 + COLS * CW, Y0 + ROWS * CH]
    ];
    corners.forEach(([cx, cy]) => {
      sv("circle", { cx, cy, r: 4.5, fill: "url(#pat-bronze)", stroke: "#5c3b12", "stroke-width": "1", opacity: "0.72" }, g);
      sv("circle", { cx: cx - 1, cy: cy - 1, r: 1.4, fill: "#fae09c", opacity: "0.8" }, g);
    });
  }

  function buildSockets(parent) {
    const g = sv("g", { id: "som-sockets" }, parent);

    SOCKETS.forEach(([c, r], idx) => {
      const cx = cellCenterX(c);
      const cy = cellCenterY(r);
      const sg = sv("g", {
        transform: `translate(${cx},${cy})`,
        class: "som-interactive",
        role: "button",
        tabindex: "0",
        "aria-label": `Soquete de bronze na coluna ${c + 1}, linha ${r + 1}`
      }, g);

      // Soft stone recess shadow under bronze plate
      sv("polygon", {
        points: octagonPoints(36),
        fill: "#261b0f",
        opacity: "0.24",
        transform: "translate(2, 3)"
      }, sg);

      // Outer oxidized verdigris inlay octagonal rim
      sv("polygon", {
        points: octagonPoints(35),
        fill: "url(#pat-verdigris)",
        stroke: "#364d47",
        "stroke-width": "1.4"
      }, sg);

      // Recessed hammered-bronze octagonal plate
      sv("polygon", {
        points: octagonPoints(30),
        fill: "url(#pat-bronze)",
        stroke: "#f0c874",
        "stroke-width": "1.1",
        filter: "url(#f-bronze-bevel)"
      }, sg);

      // Inner dark square mortise receiving the obelisk base
      sv("rect", {
        x: -17, y: -17, width: 34, height: 34, rx: 3,
        fill: "#2a1e11", "fill-opacity": "0.78",
        stroke: "#9a6c2e", "stroke-width": "1.2"
      }, sg);
      sv("rect", {
        x: -12, y: -12, width: 24, height: 24, rx: 2,
        fill: "none", stroke: "#d4a454", "stroke-width": "0.8", "stroke-opacity": "0.45",
        "stroke-dasharray": "4 3"
      }, sg);

      // 4 tiny corner rivets on the bronze octagon
      [[-20, -20], [20, -20], [-20, 20], [20, 20]].forEach(([rx, ry]) => {
        sv("circle", { cx: rx, cy: ry, r: 2.3, fill: "#f2cc7c", stroke: "#5c380e", "stroke-width": "0.8" }, sg);
      });

      // Selection / snap beacon ring (hidden by default)
      const beacon = sv("polygon", {
        points: octagonPoints(40),
        fill: "none",
        stroke: "#ffe296",
        "stroke-width": "2.6",
        opacity: "0",
        "pointer-events": "none",
        filter: "url(#f-gold-glow)"
      }, sg);

      // Large >=44px touch target
      const hit = sv("rect", {
        x: -54, y: -48, width: 108, height: 96,
        fill: "transparent"
      }, sg);

      sg.addEventListener("click", e => {
        e.stopPropagation();
        handleSocketActivate(idx);
      });
      sg.addEventListener("pointerenter", () => {
        if (selectedH != null && !drag) {
          hoverSocketIdx = idx;
          renderPreview();
        }
      });
      sg.addEventListener("pointerleave", () => {
        if (hoverSocketIdx === idx) {
          hoverSocketIdx = null;
          renderPreview();
        }
      });
      sg.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleSocketActivate(idx);
        } else if (e.key === "Escape") {
          clearSelection();
        }
      });

      socketEls[idx] = { root: sg, beacon, hit };
    });
  }

  function octagonPoints(r) {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = ((i * 45) + 22.5) * (Math.PI / 180);
      pts.push(`${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`);
    }
    return pts.join(" ");
  }

  function buildCurseRunes(floorParent, overlayParent) {
    const fg = sv("g", { id: "som-curses", "pointer-events": "none" }, floorParent);
    const og = sv("g", { id: "som-curses-overlay", "pointer-events": "none" }, overlayParent);

    CURSES.forEach(([c, r], idx) => {
      const cx = cellCenterX(c);
      const cy = cellCenterY(r);
      const key = cellKey(c, r);

      const base = sv("g", { transform: `translate(${cx},${cy})` }, fg);

      // Recessed carved basalt-obsidian lozenge inlaid into the limestone (multiply blends cracks naturally)
      sv("polygon", {
        points: "0,-37 37,0 0,37 -37,0",
        fill: "#2b1d2e",
        opacity: "0.34",
        style: "mix-blend-mode:multiply",
        filter: "url(#f-ink-bleed)"
      }, base);

      sv("polygon", {
        points: "0,-32 32,0 0,32 -32,0",
        fill: "url(#som-curse-bg)",
        stroke: "#4c2c4a",
        "stroke-width": "1.8"
      }, base);

      // Inner carved stone bevel diamond
      sv("polygon", {
        points: "0,-25 25,0 0,25 -25,0",
        fill: "none",
        stroke: "#7c3f6e",
        "stroke-width": "1",
        "stroke-opacity": "0.55"
      }, base);

      // Exposed crimson-violet curse glyph (visible when sunlit)
      const exposedG = sv("g", { class: "som-curse-pulse", filter: "url(#som-curse-glow)" }, base);
      // Eerie dark-eclipse eye / arcane Greek thorn rune
      sv("path", {
        d: "M -15,0 Q 0,-14 15,0 Q 0,14 -15,0 Z",
        fill: "none", stroke: "#e24d86", "stroke-width": "2.1", "stroke-linejoin": "round"
      }, exposedG);
      sv("path", {
        d: "M 0,-18 L 0,-9 M 0,9 L 0,18 M -18,0 L -11,0 M 11,0 L 18,0",
        stroke: "#ff72a6", "stroke-width": "1.7", "stroke-linecap": "round"
      }, exposedG);
      // Slit pupil
      sv("ellipse", { cx: 0, cy: 0, rx: 3.2, ry: 7.5, fill: "#ff6a9e" }, exposedG);
      sv("circle", { cx: 0, cy: 0, r: 1.6, fill: "#2a0918" }, exposedG);
      // Corner curse ticks
      const tickAngle = idx * 15;
      sv("path", {
        d: "M -11,-11 L -7,-7 M 11,-11 L 7,-7 M -11,11 L -7,7 M 11,11 L 7,7",
        stroke: "#c43e72", "stroke-width": "1.3", "stroke-linecap": "round",
        transform: `rotate(${tickAngle % 15})`
      }, exposedG);

      // Sealed verdigris-gold overlay rendered ABOVE cast shadows so player sees crisp checkmark!
      const overlayG = sv("g", { transform: `translate(${cx},${cy})`, opacity: "0" }, og);
      sv("circle", { cx: 0, cy: 0, r: 34, fill: "url(#som-seal-glow)" }, overlayG);
      sv("polygon", {
        points: "0,-28 28,0 0,28 -28,0",
        fill: "#14352f", "fill-opacity": "0.78",
        stroke: "#7fd4bf", "stroke-width": "2"
      }, overlayG);
      sv("polygon", {
        points: "0,-22 22,0 0,22 -22,0",
        fill: "none", stroke: "#f0cc7c", "stroke-width": "1.1", "stroke-opacity": "0.8"
      }, overlayG);
      // Crisp sealed checkmark
      sv("path", {
        d: "M -10,1 L -3,8 L 11,-8",
        fill: "none", stroke: "#f7e3a8", "stroke-width": "3.4",
        "stroke-linecap": "round", "stroke-linejoin": "round",
        filter: "url(#f-gold-glow)"
      }, overlayG);

      curseEls.set(key, { root: base, exposedG, overlayG });
    });
  }

  function buildSunSigils(floorParent, overlayParent) {
    const fg = sv("g", { id: "som-sigils", "pointer-events": "none" }, floorParent);
    const og = sv("g", { id: "som-sigils-overlay", "pointer-events": "none" }, overlayParent);

    SIGILS.forEach(([c, r]) => {
      const cx = cellCenterX(c);
      const cy = cellCenterY(r);
      const key = cellKey(c, r);

      const base = sv("g", { transform: `translate(${cx},${cy})` }, fg);

      // Recessed marble ring
      sv("circle", {
        cx: 0, cy: 0, r: 34,
        fill: "#6a4c22", opacity: "0.2",
        style: "mix-blend-mode:multiply"
      }, base);

      const sunG = sv("g", {}, base);

      // 12 sculpted bronze sunburst rays (alternating long & short)
      const rayPts = [];
      for (let i = 0; i < 24; i++) {
        const a = (i * 15 - 90) * (Math.PI / 180);
        const rad = i % 2 === 0 ? (i % 4 === 0 ? 33 : 28.5) : 20;
        rayPts.push(`${(Math.cos(a) * rad).toFixed(1)},${(Math.sin(a) * rad).toFixed(1)}`);
      }
      sv("polygon", {
        points: rayPts.join(" "),
        fill: "url(#pat-bronze)",
        stroke: "#6f4714",
        "stroke-width": "1.1",
        filter: "url(#f-bronze-bevel)"
      }, sunG);

      // Raised hammered-gold central solar disc
      sv("circle", {
        cx: 0, cy: 0, r: 19,
        fill: "url(#som-sun-disc)",
        stroke: "#fff0b6",
        "stroke-width": "1.2"
      }, sunG);

      // Concentric engraved solar ring + central boss
      sv("circle", {
        cx: 0, cy: 0, r: 12.5,
        fill: "none", stroke: "#7c4c12", "stroke-width": "1.1", "stroke-opacity": "0.65"
      }, sunG);
      sv("circle", {
        cx: 0, cy: 0, r: 5.5,
        fill: "#fff5cc", stroke: "#8a5616", "stroke-width": "1"
      }, sunG);

      // Crimson warning overlay rendered ABOVE cast shadows if accidentally shadowed!
      const warnOverlayG = sv("g", { transform: `translate(${cx},${cy})`, opacity: "0" }, og);
      sv("circle", { cx: 0, cy: 0, r: 42, fill: "url(#som-warn-glow)", class: "som-warn-pulse" }, warnOverlayG);
      sv("circle", {
        cx: 0, cy: 0, r: 31,
        fill: "#3d0b08", "fill-opacity": "0.52",
        stroke: "#ff5a45", "stroke-width": "2.8",
        "stroke-dasharray": "7 4",
        class: "som-warn-pulse"
      }, warnOverlayG);
      // Warning cross/eclipse mark
      sv("path", {
        d: "M -11,-11 L 11,11 M 11,-11 L -11,11",
        stroke: "#ffd6cc", "stroke-width": "3.2", "stroke-linecap": "round"
      }, warnOverlayG);

      sigilEls.set(key, { root: base, sunG, warnOverlayG });
    });
  }

  function buildLimestoneTray(parent) {
    const g = sv("g", { id: "som-tray" }, parent);

    // Sculpted carved travertine bench integrated along the bottom colonnade (y=522..626)
    const lx = 152;
    const ly = 522;
    const lw = 656;
    const lh = 104;

    // Grounded architectural cast shadow
    sv("rect", {
      x: lx + 4, y: ly + 6, width: lw, height: lh, rx: 5,
      fill: "#1a1209", opacity: "0.42", filter: "url(#som-penumbra)"
    }, g);

    // Main carved limestone plinth
    sv("rect", {
      x: lx, y: ly, width: lw, height: lh, rx: 4,
      fill: "url(#som-ledge-grad)",
      stroke: "#7c6544",
      "stroke-width": "2"
    }, g);

    // Upper sunlit limestone chamfer bevel
    sv("line", {
      x1: lx + 3, y1: ly + 2.5, x2: lx + lw - 3, y2: ly + 2.5,
      stroke: "#fff8e6", "stroke-width": "2", "stroke-opacity": "0.85"
    }, g);

    // Lower carved shadow molding
    sv("rect", {
      x: lx + 1, y: ly + lh - 8, width: lw - 2, height: 7, rx: 2,
      fill: "#7c6647", opacity: "0.45"
    }, g);

    // Subtle incised decorative meander cornice line (clean, no microscopic caption text)
    sv("line", {
      x1: lx + 26, y1: ly + 11, x2: lx + lw - 26, y2: ly + 11,
      stroke: "#8d7350", "stroke-width": "1", "stroke-opacity": "0.42"
    }, g);

    // Corner bronze mounting clasps
    [[lx + 11, ly + 11], [lx + lw - 11, ly + 11], [lx + 11, ly + lh - 11], [lx + lw - 11, ly + lh - 11]].forEach(([bx, by]) => {
      sv("circle", { cx: bx, cy: by, r: 4.5, fill: "url(#pat-bronze)", stroke: "#5c3b12", "stroke-width": "1" }, g);
      sv("circle", { cx: bx - 1.1, cy: by - 1.1, r: 1.4, fill: "#fae29f" }, g);
    });

    // Build the 3 recessed limestone cradles at x=300, 480, 660, y=582
    OBELISKS.forEach(h => {
      const { x, y } = CRADLE_POS[h];
      const cg = sv("g", {
        transform: `translate(${x},${y})`,
        class: "som-interactive",
        role: "button",
        tabindex: "0",
        "aria-label": `Berço do obelisco ${h}`
      }, g);

      // Recessed dark-stone bed
      sv("rect", {
        x: -66, y: -34, width: 132, height: 68, rx: 5,
        fill: "url(#som-cradle-bed)",
        stroke: "#6f593b",
        "stroke-width": "1.5"
      }, cg);

      // Inner sunlit bottom-right rim catching afternoon light
      sv("path", {
        d: "M -64,33 L 64,33 L 64,-32",
        fill: "none", stroke: "#f7ebd0", "stroke-width": "1.2", "stroke-opacity": "0.55"
      }, cg);

      // Small bronze clamp notches on left & right of cradle
      sv("rect", { x: -69, y: -8, width: 6, height: 16, rx: 1.5, fill: "url(#pat-bronze)", stroke: "#5a3910", "stroke-width": "0.9" }, cg);
      sv("rect", { x: 63, y: -8, width: 6, height: 16, rx: 1.5, fill: "url(#pat-bronze)", stroke: "#5a3910", "stroke-width": "0.9" }, cg);

      // Empty-cradle etched guide — ONLY visible when obelisk h is currently placed on the courtyard!
      // (Zero ghost duplicate numbers when seated in cradle!)
      const emptyHint = sv("g", { display: "none", "pointer-events": "none" }, cg);
      sv("rect", {
        x: -24, y: -22, width: 48, height: 44, rx: 3,
        fill: "none", stroke: "#d9c298", "stroke-width": "1.2",
        "stroke-dasharray": "4 3", "stroke-opacity": "0.48"
      }, emptyHint);
      const rTxt = sv("text", {
        x: 0, y: 5, "text-anchor": "middle",
        fill: "#e7d3ad", "fill-opacity": "0.52",
        "font-family": "Marcellus, Georgia, serif", "font-size": "15", "letter-spacing": "1.5"
      }, emptyHint);
      rTxt.textContent = ROMAN[h];

      // Return-target highlight ring (when dragging/selecting to return obelisk)
      const ring = sv("rect", {
        x: -69, y: -36, width: 138, height: 74, rx: 6,
        fill: "none", stroke: "#ffe192", "stroke-width": "2.4",
        opacity: "0", "pointer-events": "none", filter: "url(#f-gold-glow)"
      }, cg);

      // Generous hit area
      const hit = sv("rect", { x: -74, y: -42, width: 148, height: 84, fill: "transparent" }, cg);

      cg.addEventListener("click", e => {
        e.stopPropagation();
        handleCradleActivate(h);
      });
      cg.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleCradleActivate(h);
        } else if (e.key === "Escape") {
          clearSelection();
        }
      });

      cradleEls[h] = { root: cg, emptyHint, ring, hit };
    });
  }

  /* ==================== SCULPTED 3D LIMESTONE OBELISK GRAPHIC ==================== */
  function createObeliskNode(h) {
    const root = sv("g", {
      class: "som-obelisk-grab",
      role: "button",
      tabindex: "0",
      "aria-label": `Obelisco ${h} (${ROMAN[h]}), projeta sombra de ${h} ${h === 1 ? "casa" : "casas"} para a direita`
    });

    // Clearly graduated silhouettes by height so 1, 2, 3 are unmistakable at a glance (desktop + 375px mobile)
    const cfg = {
      1: { bw: 22, bh: 18, sw: 16, sh: 13, tw: 9.5, th: 7.5, liftY: -4, apexY: -10 },
      2: { bw: 26, bh: 21, sw: 19.5, sh: 16, tw: 11, th: 8.5, liftY: -14, apexY: -24 },
      3: { bw: 30, bh: 24, sw: 22.5, sh: 18.5, tw: 12.5, th: 9.5, liftY: -24, apexY: -39 }
    }[h];

    // Local contact shadow beneath plinth (angled right from western sunlight)
    const shadowUnder = sv("polygon", {
      points: `${-cfg.bw + 3},${-cfg.bh + 4} ${cfg.bw + 11},${-cfg.bh + 4} ${cfg.bw + 13},${cfg.bh + 6} ${-cfg.bw + 5},${cfg.bh + 6}`,
      fill: "#151c2c",
      opacity: "0.34",
      filter: "url(#som-penumbra)"
    }, root);

    // Selection halo ring (visible when tapped/selected)
    const selRing = sv("rect", {
      x: -cfg.bw - 6, y: -cfg.bh - 6,
      width: (cfg.bw + 6) * 2, height: (cfg.bh + 6) * 2, rx: 6,
      fill: "none",
      stroke: "#ffe596",
      "stroke-width": "2.8",
      opacity: "0",
      filter: "url(#f-gold-glow)",
      "pointer-events": "none"
    }, root);

    const body = sv("g", { filter: "url(#f-cast-shadow)" }, root);

    // Stepped limestone pedestal plinth
    sv("rect", {
      x: -cfg.bw, y: -cfg.bh, width: cfg.bw * 2, height: cfg.bh * 2, rx: 2.5,
      fill: "url(#som-lime-shade)", stroke: "#5c4a32", "stroke-width": "1.4"
    }, body);
    // Sunlit left & top rim of plinth
    sv("path", {
      d: `M ${-cfg.bw + 1},${cfg.bh - 1} L ${-cfg.bw + 1},${-cfg.bh + 1} L ${cfg.bw - 1},${-cfg.bh + 1}`,
      fill: "none", stroke: "#fff7e2", "stroke-width": "1.6", "stroke-opacity": "0.85"
    }, body);

    // 4 Tapered 3D Shaft Faces connecting base (±sw, ±sh) to pyramidion shoulder (0, liftY) ± (tw, th)
    const bxL = -cfg.sw, bxR = cfg.sw, byT = -cfg.sh, byB = cfg.sh;
    const txL = -cfg.tw, txR = cfg.tw, tyT = cfg.liftY - cfg.th, tyB = cfg.liftY + cfg.th;

    // North face (top)
    sv("polygon", {
      points: `${bxL},${byT} ${bxR},${byT} ${txR},${tyT} ${txL},${tyT}`,
      fill: "url(#som-lime-mid)", stroke: "#6f5b40", "stroke-width": "1"
    }, body);
    // East face (right — shaded)
    sv("polygon", {
      points: `${bxR},${byT} ${bxR},${byB} ${txR},${tyB} ${txR},${tyT}`,
      fill: "url(#som-lime-dark)", stroke: "#51412d", "stroke-width": "1"
    }, body);
    // West face (left — brightly sunlit!)
    sv("polygon", {
      points: `${bxL},${byT} ${bxL},${byB} ${txL},${tyB} ${txL},${tyT}`,
      fill: "url(#som-lime-lit)", stroke: "#8a7352", "stroke-width": "1"
    }, body);
    // South face (bottom — front visible slope showing carved bronze height bands)
    sv("polygon", {
      points: `${bxL},${byB} ${bxR},${byB} ${txR},${tyB} ${txL},${tyB}`,
      fill: "url(#som-lime-shade)", stroke: "#5f4c34", "stroke-width": "1.1"
    }, body);

    // Carved hammered-bronze height collar bands (1, 2, or 3 distinct bands!)
    for (let b = 0; b < h; b++) {
      const t = 0.24 + (b + 0.5) * (0.58 / h);
      const yBand = byB + (tyB - byB) * t;
      const xL = bxL + (txL - bxL) * t;
      const xR = bxR + (txR - bxR) * t;
      // Left sunlit band segment
      const ySideL = byB + (tyB - byB) * t;
      sv("line", {
        x1: xL - 1.5, y1: ySideL - 2.2, x2: xL, y2: yBand,
        stroke: "#f4cd78", "stroke-width": "2.4", "stroke-linecap": "round"
      }, body);
      // Front carved bronze band across south face
      sv("line", {
        x1: xL + 0.6, y1: yBand, x2: xR - 0.6, y2: yBand,
        stroke: "#52320b", "stroke-width": "3.4", "stroke-linecap": "butt"
      }, body);
      sv("line", {
        x1: xL + 1, y1: yBand - 0.5, x2: xR - 1, y2: yBand - 0.5,
        stroke: "#eab85b", "stroke-width": "1.7", "stroke-linecap": "butt"
      }, body);
    }

    // 4-Faceted Gilded Bronze Pyramidion Cap at top of obelisk
    const ax = 0;
    const ay = cfg.apexY;
    // Left facet (brightest sunlight)
    sv("polygon", {
      points: `${txL},${tyT} ${txL},${tyB} ${ax},${ay}`,
      fill: "url(#som-gold-lit)", stroke: "#8f5c18", "stroke-width": "0.8"
    }, body);
    // North facet
    sv("polygon", {
      points: `${txL},${tyT} ${txR},${tyT} ${ax},${ay}`,
      fill: "url(#som-gold-mid)", stroke: "#7d4e14", "stroke-width": "0.8"
    }, body);
    // South facet
    sv("polygon", {
      points: `${txL},${tyB} ${txR},${tyB} ${ax},${ay}`,
      fill: "url(#som-gold-mid)", stroke: "#6c4210", "stroke-width": "0.8"
    }, body);
    // East facet (deep bronze shadow)
    sv("polygon", {
      points: `${txR},${tyT} ${txR},${tyB} ${ax},${ay}`,
      fill: "url(#som-gold-dark)", stroke: "#4c2d09", "stroke-width": "0.8"
    }, body);
    // Specular highlight glint on pyramidion peak
    sv("circle", { cx: ax - 1, cy: ay + 0.5, r: 1.9, fill: "#fffbe0", opacity: "0.95" }, body);

    // Sculpted Hammered-Bronze Height Cartouche (crisp large numeral 1/2/3 roundel readable on 375px mobile)
    const badgeY = cfg.bh - 3;
    const med = sv("g", { transform: `translate(0, ${badgeY})` }, body);
    // Horizontal hammered-bronze plinth strap bearing Roman numeral on left
    sv("rect", {
      x: -31, y: -13, width: 62, height: 26, rx: 13,
      fill: "url(#pat-bronze)", stroke: "#fae09b", "stroke-width": "1.6",
      filter: "url(#f-bronze-bevel)"
    }, med);
    sv("rect", {
      x: -28, y: -10, width: 56, height: 20, rx: 10,
      fill: "#221305", stroke: "#c9923d", "stroke-width": "1"
    }, med);
    // Engraved Roman numeral (I, II, III) on left side of cartouche
    const romTxt = sv("text", {
      x: -12, y: 4.8, "text-anchor": "middle",
      fill: "#f0cb7e", "font-family": "Marcellus, Georgia, serif",
      "font-size": "13.5", "font-weight": "700", "letter-spacing": "0.6"
    }, med);
    romTxt.textContent = ROMAN[h];
    // Vertical gilded divider bead
    sv("line", {
      x1: 2, y1: -6.5, x2: 2, y2: 6.5,
      stroke: "#c9923d", "stroke-width": "1.1", "stroke-opacity": "0.75"
    }, med);
    // High-contrast Arabic numeral (1, 2, 3) inside raised golden-rimmed boss on right
    sv("circle", {
      cx: 15.5, cy: 0, r: 13,
      fill: "#1a0e04", stroke: "#ffe5a0", "stroke-width": "1.7"
    }, med);
    const numTxt = sv("text", {
      x: 15.5, y: 6.8, "text-anchor": "middle",
      fill: "#fff9e0", "font-family": "Marcellus, Georgia, serif",
      "font-size": "20", "font-weight": "700"
    }, med);
    numTxt.textContent = String(h);

    // Large >=44px invisible touch hit box
    sv("rect", { x: -46, y: -46, width: 92, height: 92, fill: "transparent" }, root);

    // Pointer drag + tap handlers
    root.addEventListener("pointerdown", e => onObeliskPointerDown(e, h));
    root.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleObeliskTap(h);
      } else if (e.key === "Escape") {
        clearSelection();
      }
    });

    return { root, body, selRing, shadowUnder };
  }

  function buildScene() {
    svg.replaceChildren();
    buildDefs(svg);

    // 1. Full-bleed sunlit courtyard artwork
    const bgLayer = sv("g", { id: "som-bg-layer" }, svg);
    sv("image", {
      href: "./assets/puzzles-teste/bg-sombras.jpg",
      x: 0, y: 0, width: 960, height: 640,
      preserveAspectRatio: "xMidYMid slice"
    }, bgLayer);

    // Click on empty courtyard backdrop clears selection
    const backdropHit = sv("rect", { x: 0, y: 0, width: 960, height: 640, fill: "transparent" }, bgLayer);
    backdropHit.addEventListener("click", () => {
      if (selectedH != null) clearSelection();
    });

    // 2. Solar Azimuth Frieze on left sunlit steps
    buildLeftSolarFrieze(svg);

    // 3. Faint architectural grid lines
    buildCourtyardGrid(svg);

    // 4. Floor features (sockets, curses, sun sigils)
    const floorFeatures = sv("g", { id: "som-floor-features" }, svg);
    buildSockets(floorFeatures);

    // 5. Shadow preview layer (for drag/hover)
    previewLayer = sv("g", { id: "som-preview-layer", "pointer-events": "none", "clip-path": "url(#som-grid-clip)" }, svg);

    // 6. Real directional cast shadows layer (above recessed floor runes, below feedback overlays & obelisks)
    shadowsLayer = sv("g", { id: "som-shadows-layer", "pointer-events": "none", "clip-path": "url(#som-grid-clip)" }, svg);

    // 7. Above-shadow feedback overlays (sealed verdigris checkmarks + crimson sigil warning halos)
    feedbackLayer = sv("g", { id: "som-feedback-layer", "pointer-events": "none" }, svg);
    buildCurseRunes(floorFeatures, feedbackLayer);
    buildSunSigils(floorFeatures, feedbackLayer);

    // 8. Lower carved limestone tray ledge (inside SVG, y=528..624)
    buildLimestoneTray(svg);

    // 9. Sculpted 3D obelisks layer
    obelisksLayer = sv("g", { id: "som-obelisks-layer" }, svg);
    OBELISKS.forEach(h => {
      const node = createObeliskNode(h);
      obeliskEls[h] = node;
      obelisksLayer.appendChild(node.root);
    });

    // 10. Active drag layer (always topmost)
    dragLayer = sv("g", { id: "som-drag-layer", "pointer-events": "none" }, svg);
  }

  /* ==================== CAST SHADOW POLYGON RENDERER ==================== */
  function buildShadowPolygonPoints(sx, sy, h, progress) {
    const endCol = Math.min(COLS - 1, sx + h);
    const fullTipX = X0 + (endCol + 0.91) * CW;
    const baseX = cellCenterX(sx) + 10;
    const cy = cellCenterY(sy);
    const tipX = baseX + (fullTipX - baseX) * Math.max(0.05, Math.min(1, progress));
    const shoulderX = Math.max(baseX + 12, tipX - 24);
    const baseHalfW = 24 + h * 1.4;
    const shoulderHalfW = 31;

    return {
      umbra: `${baseX.toFixed(1)},${(cy - baseHalfW).toFixed(1)} ${shoulderX.toFixed(1)},${(cy - shoulderHalfW).toFixed(1)} ${tipX.toFixed(1)},${cy.toFixed(1)} ${shoulderX.toFixed(1)},${(cy + shoulderHalfW).toFixed(1)} ${baseX.toFixed(1)},${(cy + baseHalfW).toFixed(1)}`,
      penumbra: `${(baseX - 2).toFixed(1)},${(cy - baseHalfW - 4).toFixed(1)} ${(shoulderX + 2).toFixed(1)},${(cy - shoulderHalfW - 5).toFixed(1)} ${(tipX + 5).toFixed(1)},${cy.toFixed(1)} ${(shoulderX + 2).toFixed(1)},${(cy + shoulderHalfW + 5).toFixed(1)} ${(baseX - 2).toFixed(1)},${(cy + baseHalfW + 4).toFixed(1)}`
    };
  }

  function renderShadows() {
    shadowsLayer.replaceChildren();

    const state = computeShadowState();

    // Subtle tile veil on each covered cell so exact tile boundaries are crystal clear
    state.shadowed.forEach(k => {
      const [c, r] = k.split(",").map(Number);
      sv("rect", {
        x: X0 + c * CW + 2,
        y: Y0 + r * CH + 2,
        width: CW - 4,
        height: CH - 4,
        rx: 3,
        fill: "#121a2d",
        opacity: "0.17"
      }, shadowsLayer);
    });

    // Tapered obelisk cast shadows (penumbra + umbra)
    OBELISKS.forEach(h => {
      const sockIdx = placement[h];
      if (sockIdx == null) return;
      if (drag && drag.active && drag.h === h) return; // lifted off socket while dragging
      const prog = prefersReducedMotion() ? 1 : shadowProgress[h];
      if (prog <= 0.01) return;

      const [sx, sy] = SOCKETS[sockIdx];
      const pts = buildShadowPolygonPoints(sx, sy, h, prog);

      // Soft atmospheric penumbra
      sv("polygon", {
        points: pts.penumbra,
        fill: "#101729",
        opacity: "0.34",
        filter: "url(#som-penumbra)"
      }, shadowsLayer);

      // Crisp directional umbra core
      sv("polygon", {
        points: pts.umbra,
        fill: "url(#som-shadow-grad)"
      }, shadowsLayer);

      // Subtle inner longitudinal spine ridge reflecting the tapered pyramidion silhouette
      const endCol = Math.min(COLS - 1, sx + h);
      const baseX = cellCenterX(sx) + 14;
      const tipX = baseX + (X0 + (endCol + 0.89) * CW - baseX) * prog;
      const cy = cellCenterY(sy);
      sv("line", {
        x1: baseX, y1: cy, x2: tipX, y2: cy,
        stroke: "#090e1a", "stroke-width": "1.6", "stroke-opacity": "0.26"
      }, shadowsLayer);
    });
  }

  function renderPreview() {
    previewLayer.replaceChildren();

    let previewH = null;
    let previewSockIdx = null;
    if (drag && drag.active && drag.snapSocketIdx != null) {
      previewH = drag.h;
      previewSockIdx = drag.snapSocketIdx;
    } else if (selectedH != null && hoverSocketIdx != null && placement[selectedH] !== hoverSocketIdx) {
      previewH = selectedH;
      previewSockIdx = hoverSocketIdx;
    }

    if (previewH == null || previewSockIdx == null) return;

    const [sx, sy] = SOCKETS[previewSockIdx];
    const cells = getObeliskShadowCells(previewH, previewSockIdx);
    const hitsSigil = cells.some(([c, r]) => sigilSet.has(cellKey(c, r)));
    const hitsCurse = cells.some(([c, r]) => curseSet.has(cellKey(c, r)));
    const pts = buildShadowPolygonPoints(sx, sy, previewH, 1);

    const strokeCol = hitsSigil ? "#ff6852" : (hitsCurse ? "#7ed6be" : "#f2cf7e");
    const fillCol = hitsSigil ? "rgba(175,38,24,0.28)" : "rgba(22,34,58,0.34)";

    sv("polygon", {
      points: pts.umbra,
      fill: fillCol,
      stroke: strokeCol,
      "stroke-width": "2.2",
      "stroke-dasharray": "7 5"
    }, previewLayer);
  }

  /* ==================== SYNC VISUALS & EVALUATION ==================== */
  function updateObeliskTransforms() {
    OBELISKS.forEach(h => {
      const el = obeliskEls[h];
      const isDragged = drag && drag.active && drag.h === h;
      const isSelected = selectedH === h;

      if (isDragged) {
        if (el.root.parentNode !== dragLayer) dragLayer.appendChild(el.root);
        el.root.setAttribute("transform", `translate(${drag.svgX.toFixed(1)},${(drag.svgY - 8).toFixed(1)}) scale(1.07)`);
        el.body.setAttribute("filter", "url(#f-cast-shadow-deep)");
        el.shadowUnder.setAttribute("opacity", "0.14");
        el.selRing.setAttribute("opacity", "0.95");
        el.root.setAttribute("class", "som-obelisk-grabbing");
      } else {
        if (el.root.parentNode !== obelisksLayer) obelisksLayer.appendChild(el.root);
        const p = obVisualPos[h];
        const liftScale = isSelected ? 1.05 : 1;
        const liftDy = isSelected ? -4 : 0;
        el.root.setAttribute("transform", `translate(${p.x.toFixed(1)},${(p.y + liftDy).toFixed(1)}) scale(${liftScale})`);
        el.body.setAttribute("filter", isSelected ? "url(#f-cast-shadow-deep)" : "url(#f-cast-shadow)");
        el.shadowUnder.setAttribute("opacity", placement[h] != null ? "0.42" : "0.28");
        el.selRing.setAttribute("opacity", isSelected ? "0.95" : "0");
        el.root.setAttribute("class", "som-obelisk-grab");
      }
    });
  }

  function updateUIHighlights() {
    const draggingH = drag && drag.active ? drag.h : null;
    const activeH = draggingH != null ? draggingH : selectedH;

    // Socket beacons
    SOCKETS.forEach((_, idx) => {
      const sEl = socketEls[idx];
      const isSnap = drag && drag.active && drag.snapSocketIdx === idx;
      const isTargetable = activeH != null && placement[activeH] !== idx;
      if (isSnap) {
        sEl.beacon.setAttribute("opacity", "1");
        sEl.beacon.setAttribute("stroke", "#fff2b5");
        sEl.beacon.setAttribute("class", "");
      } else if (isTargetable) {
        sEl.beacon.setAttribute("opacity", "0.85");
        sEl.beacon.setAttribute("stroke", "#f2cb72");
        sEl.beacon.setAttribute("class", "som-beacon-on");
      } else {
        sEl.beacon.setAttribute("opacity", "0");
        sEl.beacon.setAttribute("class", "");
      }
    });

    // Cradles: hide empty hint when obelisk is seated (NO ghost duplicate numbers!)
    OBELISKS.forEach(h => {
      const cEl = cradleEls[h];
      const isSeated = placement[h] == null && !(drag && drag.active && drag.h === h);
      cEl.emptyHint.setAttribute("display", isSeated ? "none" : "inline");

      const showReturnGlow =
        (drag && drag.active && drag.h === h && drag.overTray) ||
        (selectedH === h && placement[h] != null);
      cEl.ring.setAttribute("opacity", showReturnGlow ? "0.92" : "0");
      cEl.ring.setAttribute("class", showReturnGlow ? "som-beacon-on" : "");
    });
  }

  function spawnSealSparkles(cx, cy, count = 14, color = "verdigris") {
    if (prefersReducedMotion()) return;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = 22 + Math.random() * 44;
      sparkles.push({
        x: cx + (Math.random() - 0.5) * 14,
        y: cy + (Math.random() - 0.5) * 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 14,
        r: 1.8 + Math.random() * 2.2,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
        color
      });
    }
  }

  function evaluateBoard(fromUserAction = false) {
    const state = computeShadowState();

    // Update Curse Runes visual state & spawn sparkles on newly covered runes
    const nowCoveredSet = new Set(state.coveredCurses.map(([c, r]) => cellKey(c, r)));
    CURSES.forEach(([c, r]) => {
      const key = cellKey(c, r);
      const el = curseEls.get(key);
      const covered = nowCoveredSet.has(key);
      el.exposedG.setAttribute("opacity", covered ? "0.14" : "1");
      el.overlayG.setAttribute("opacity", covered ? "1" : "0");
      if (fromUserAction && covered && !prevCoveredSet.has(key)) {
        spawnSealSparkles(cellCenterX(c), cellCenterY(r), 14, "verdigris");
      }
    });
    prevCoveredSet = nowCoveredSet;

    // Update Sun Sigils visual state
    const hitSet = new Set(state.hitSigils.map(([c, r]) => cellKey(c, r)));
    SIGILS.forEach(([c, r]) => {
      const key = cellKey(c, r);
      const el = sigilEls.get(key);
      const hit = hitSet.has(key);
      el.warnOverlayG.setAttribute("opacity", hit ? "1" : "0");
      el.sunG.setAttribute("opacity", hit ? "0.52" : "1");
    });

    // Update stat pill
    const statEl = $("som-stat");
    if (statEl) {
      if (state.isSolved) {
        statEl.textContent = "Runas cobertas: 4/4 · Selado ✓";
      } else if (state.hitSigils.length > 0) {
        statEl.textContent = `Runas: ${state.coveredCurses.length}/4 · ${state.hitSigils.length} selo${state.hitSigils.length > 1 ? "s" : ""} obstruído${state.hitSigils.length > 1 ? "s" : ""}`;
      } else {
        statEl.textContent = `Runas cobertas: ${state.coveredCurses.length}/4`;
      }
    }

    // Status message & victory check
    if (state.isSolved) {
      setStatus("som-status", "ok", "Equilíbrio solar perfeito! As 4 runas sombrias foram seladas e todos os selos solares permanecem intactos.");
      if (!solvedNow) {
        solvedNow = true;
        solveBurst = 1;
        CURSES.forEach(([c, r]) => spawnSealSparkles(cellCenterX(c), cellCenterY(r), 20, "gold"));
        OBELISKS.forEach(h => {
          const p = obeliskTargetPos(h);
          spawnSealSparkles(p.x, p.y - 16, 12, "gold");
        });
        markSolved("sombras");
        renderVictory(
          "som-victory",
          "sombras",
          "O Relógio de Sombras Foi Selado!",
          "Os três obeliscos alinharam suas sombras com precisão geométrica: o obelisco 2 no canto superior esquerdo (1,1), o obelisco 3 no eixo central (2,2) e o obelisco 1 na terceira fileira (4,3).\nTodas as quatro runas sombrias repousam sob o véu, enquanto os quatro selos solares seguem radiantes ao sol da tarde.",
          resetPuzzle
        );
      }
    } else if (state.hitSigils.length > 0) {
      const plural = state.hitSigils.length > 1;
      setStatus(
        "som-status",
        "warn",
        `Atenção: a sombra está cobrindo ${state.hitSigils.length} selo${plural ? "s" : ""} solar${plural ? "es" : ""} dourado${plural ? "s" : ""}! Reposicione um obelisco para deixá-lo${plural ? "s" : ""} à luz.`
      );
    } else if (selectedH != null) {
      const seated = placement[selectedH] == null;
      setStatus(
        "som-status",
        "info",
        seated
          ? `Obelisco ${selectedH} selecionado (sombra de ${selectedH} ${selectedH === 1 ? "casa" : "casas"} para a direita). Toque em um soquete de bronze para encaixar.`
          : `Obelisco ${selectedH} selecionado. Toque em outro soquete para mover/trocar, ou toque nele novamente / na borda inferior para recolher.`
      );
    } else if (state.coveredCurses.length > 0) {
      const rem = CURSES.length - state.coveredCurses.length;
      setStatus(
        "som-status",
        "info",
        `${state.coveredCurses.length} de 4 runas sombrias seladas e nenhum selo solar atingido. Falta cobrir ${rem} runa${rem > 1 ? "s" : ""}.`
      );
    } else {
      setStatus(
        "som-status",
        "info",
        "Toque (ou arraste) um obelisco da borda inferior e encaixe-o num soquete de bronze do pátio."
      );
    }
  }

  /* ==================== PLACEMENT MUTATIONS ==================== */
  function clearSelection() {
    selectedH = null;
    hoverSocketIdx = null;
    updateObeliskTransforms();
    updateUIHighlights();
    renderPreview();
    evaluateBoard(false);
  }

  function placeObelisk(h, targetSockIdx) {
    const prevSockIdx = placement[h];
    if (prevSockIdx === targetSockIdx) {
      selectedH = null;
      hoverSocketIdx = null;
      updateObeliskTransforms();
      updateUIHighlights();
      renderPreview();
      return;
    }

    const occupant = getSocketOccupant(targetSockIdx);
    if (occupant != null && occupant !== h) {
      // Swap cleanly: if h came from another socket, occupant takes it; otherwise occupant returns to its cradle
      placement[occupant] = prevSockIdx;
      shadowProgress[occupant] = prevSockIdx != null ? 0.08 : 0;
    }

    placement[h] = targetSockIdx;
    shadowProgress[h] = prefersReducedMotion() ? 1 : 0.08;
    selectedH = null;
    hoverSocketIdx = null;

    if (prefersReducedMotion()) {
      OBELISKS.forEach(k => {
        const tp = obeliskTargetPos(k);
        obVisualPos[k].x = tp.x;
        obVisualPos[k].y = tp.y;
        shadowProgress[k] = placement[k] != null ? 1 : 0;
      });
    }

    foley.stoneThud();
    renderShadows();
    renderPreview();
    updateObeliskTransforms();
    updateUIHighlights();
    evaluateBoard(true);
  }

  function returnObeliskToCradle(h) {
    if (placement[h] == null) {
      clearSelection();
      return;
    }
    placement[h] = null;
    shadowProgress[h] = 0;
    selectedH = null;
    hoverSocketIdx = null;

    if (prefersReducedMotion()) {
      obVisualPos[h].x = CRADLE_POS[h].x;
      obVisualPos[h].y = CRADLE_POS[h].y;
    }

    foley.stoneThud();
    renderShadows();
    renderPreview();
    updateObeliskTransforms();
    updateUIHighlights();
    evaluateBoard(true);
  }

  /* ==================== TAP & KEYBOARD HANDLERS ==================== */
  function handleObeliskTap(h) {
    if (selectedH === h) {
      // Tapping an already-selected placed obelisk returns it to its cradle; tapping selected tray obelisk deselects
      if (placement[h] != null) {
        returnObeliskToCradle(h);
      } else {
        foley.ratchetClick();
        clearSelection();
      }
      return;
    }

    if (selectedH != null && placement[h] != null) {
      // Another obelisk is selected and player tapped an occupied socket -> swap!
      placeObelisk(selectedH, placement[h]);
      return;
    }

    // Select this obelisk
    selectedH = h;
    hoverSocketIdx = null;
    foley.bronzeClink(0.88 + h * 0.09);
    updateObeliskTransforms();
    updateUIHighlights();
    renderPreview();
    evaluateBoard(false);
  }

  function handleSocketActivate(sockIdx) {
    const occ = getSocketOccupant(sockIdx);
    if (selectedH != null) {
      if (occ === selectedH) {
        returnObeliskToCradle(selectedH);
      } else {
        placeObelisk(selectedH, sockIdx);
      }
      return;
    }

    if (occ != null) {
      handleObeliskTap(occ);
    } else {
      foley.ratchetClick();
      setStatus("som-status", "info", "Selecione primeiro um obelisco (1, 2 ou 3) na borda inferior — ou arraste-o diretamente até este soquete.");
    }
  }

  function handleCradleActivate(h) {
    if (selectedH != null && placement[selectedH] != null) {
      returnObeliskToCradle(selectedH);
      return;
    }
    if (placement[h] == null) {
      handleObeliskTap(h);
    } else {
      // Clicking the empty home cradle of a placed obelisk recalls it smoothly
      returnObeliskToCradle(h);
    }
  }

  /* ==================== POINTER DRAG-AND-DROP ==================== */
  function onObeliskPointerDown(e, h) {
    if (e.button != null && e.button !== 0) return;
    e.stopPropagation();
    const p = clientToSvg(e.clientX, e.clientY);
    drag = {
      pointerId: e.pointerId,
      h,
      fromSocketIdx: placement[h],
      startClientX: e.clientX,
      startClientY: e.clientY,
      active: false,
      svgX: p.x,
      svgY: p.y,
      snapSocketIdx: null,
      overTray: false
    };
    try { svg.setPointerCapture(e.pointerId); } catch {}
  }

  function onSvgPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
    const p = clientToSvg(e.clientX, e.clientY);
    drag.svgX = Math.max(40, Math.min(920, p.x));
    drag.svgY = Math.max(40, Math.min(606, p.y));

    if (!drag.active && dist >= 6) {
      drag.active = true;
      selectedH = null;
      hoverSocketIdx = null;
      foley.stoneGrind();
      renderShadows();
    }

    if (drag.active) {
      const snap = findNearestSocket(drag.svgX, drag.svgY, 72);
      drag.snapSocketIdx = snap;
      drag.overTray = snap == null && drag.svgY > 504;
      updateObeliskTransforms();
      updateUIHighlights();
      renderPreview();
    }
  }

  function onSvgPointerUpOrCancel(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    try { svg.releasePointerCapture(e.pointerId); } catch {}

    if (!d.active) {
      // Quick tap!
      handleObeliskTap(d.h);
      return;
    }

    // Active drag release
    obVisualPos[d.h].x = d.svgX;
    obVisualPos[d.h].y = d.svgY;

    if (d.snapSocketIdx != null) {
      if (d.snapSocketIdx === d.fromSocketIdx) {
        foley.stoneThud();
        shadowProgress[d.h] = 1;
        renderShadows();
        renderPreview();
        updateObeliskTransforms();
        updateUIHighlights();
      } else {
        placeObelisk(d.h, d.snapSocketIdx);
      }
    } else if (d.overTray || (d.fromSocketIdx != null && (d.svgY > 498 || d.svgX < 92 || d.svgX > 872))) {
      returnObeliskToCradle(d.h);
    } else {
      // Snap back gently to previous spot
      foley.stoneThud();
      renderShadows();
      renderPreview();
      updateObeliskTransforms();
      updateUIHighlights();
    }
  }

  svg.addEventListener("pointermove", onSvgPointerMove);
  svg.addEventListener("pointerup", onSvgPointerUpOrCancel);
  svg.addEventListener("pointercancel", onSvgPointerUpOrCancel);

  /* ==================== ANIMATION & CANVAS2D ATMOSPHERE ==================== */
  function stepVisualInterpolation(dtSec) {
    let shadowsDirty = false;
    let obsDirty = false;
    const smooth = 1 - Math.exp(-16 * dtSec);
    const shSmooth = 1 - Math.exp(-11 * dtSec);

    OBELISKS.forEach(h => {
      if (drag && drag.active && drag.h === h) return;

      const target = obeliskTargetPos(h);
      const vp = obVisualPos[h];
      const dx = target.x - vp.x;
      const dy = target.y - vp.y;
      if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
        vp.x += dx * smooth;
        vp.y += dy * smooth;
        obsDirty = true;
      } else if (vp.x !== target.x || vp.y !== target.y) {
        vp.x = target.x;
        vp.y = target.y;
        obsDirty = true;
      }

      const targetSh = placement[h] != null ? 1 : 0;
      if (Math.abs(targetSh - shadowProgress[h]) > 0.004) {
        shadowProgress[h] += (targetSh - shadowProgress[h]) * shSmooth;
        shadowsDirty = true;
      } else if (shadowProgress[h] !== targetSh) {
        shadowProgress[h] = targetSh;
        shadowsDirty = true;
      }
    });

    if (obsDirty) updateObeliskTransforms();
    if (shadowsDirty) renderShadows();
  }

  function isPointInShadow(x, y, shadowedSet) {
    if (x < X0 || x >= X0 + COLS * CW || y < Y0 || y >= Y0 + ROWS * CH) return false;
    const c = Math.floor((x - X0) / CW);
    const r = Math.floor((y - Y0) / CH);
    return shadowedSet.has(cellKey(c, r));
  }

  function drawAtmosphere(dtSec) {
    if (!ctx) return;
    ctx.clearRect(0, 0, 960, 640);

    const state = computeShadowState();

    // 1. Diagonal golden afternoon sunbeams strictly clipped inside the courtyard masonry walls
    ctx.save();
    ctx.beginPath();
    ctx.rect(96, 56, 774, 456);
    ctx.clip();
    ctx.globalCompositeOperation = "screen";

    const beams = [
      { y0: 55, y1: 185, len: 540, spread: 34, phase: 0.0, alpha: 0.10 },
      { y0: 165, y1: 315, len: 650, spread: 46, phase: 1.4, alpha: 0.125 },
      { y0: 295, y1: 435, len: 600, spread: 40, phase: 2.7, alpha: 0.105 },
      { y0: 410, y1: 515, len: 480, spread: 28, phase: 4.1, alpha: 0.08 }
    ];

    beams.forEach(b => {
      const shimmer = 0.86 + 0.14 * Math.sin(elapsed * 0.72 + b.phase);
      const a = b.alpha * shimmer * (1 + solveBurst * 0.55);
      const grad = ctx.createLinearGradient(96, b.y0, 96 + b.len, b.y1);
      grad.addColorStop(0, `rgba(255, 232, 165, ${(a * 1.25).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(255, 220, 140, ${(a * 0.72).toFixed(3)})`);
      grad.addColorStop(1, "rgba(255, 215, 130, 0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(96, b.y0);
      ctx.lineTo(96 + b.len, b.y0 + b.spread);
      ctx.lineTo(96 + b.len, b.y1 + b.spread);
      ctx.lineTo(96, b.y1);
      ctx.closePath();
      ctx.fill();
    });

    // 2. Drifting golden dust motes (dim softly when crossing into obelisk shadows!)
    dustMotes.forEach(m => {
      if (dtSec > 0) {
        m.x += m.vx * dtSec;
        if (m.x > 890) m.x = 24;
      }
      const my = m.y + Math.sin(elapsed * 0.85 + m.phase) * m.vyAmp;
      const inSh = isPointInShadow(m.x, my, state.shadowed);
      const twinkle = 0.65 + 0.35 * Math.sin(elapsed * 2.1 + m.phase);
      const alpha = m.alpha * twinkle * (inSh ? 0.22 : 1);

      ctx.beginPath();
      ctx.arc(m.x, my, m.r, 0, Math.PI * 2);
      ctx.fillStyle = inSh
        ? `rgba(170, 190, 220, ${alpha.toFixed(3)})`
        : `rgba(255, 238, 178, ${alpha.toFixed(3)})`;
      ctx.fill();
    });

    // 3. Ambient micro-shimmer over sealed curses (calm verdigris-gold motes)
    state.coveredCurses.forEach(([c, r], idx) => {
      const cx = cellCenterX(c);
      const cy = cellCenterY(r);
      const ang = elapsed * 1.1 + idx * 1.7;
      for (let k = 0; k < 2; k++) {
        const a2 = ang + k * Math.PI;
        const sx = cx + Math.cos(a2) * 20;
        const sy = cy + Math.sin(a2) * 20;
        const op = 0.32 + 0.25 * Math.sin(elapsed * 2.6 + idx + k * 2);
        ctx.beginPath();
        ctx.arc(sx, sy, 2.0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(150, 236, 212, ${op.toFixed(3)})`;
        ctx.fill();
      }
    });

    // 4. Celebration & seal-burst sparkles
    if (solveBurst > 0 && dtSec > 0) {
      solveBurst = Math.max(0, solveBurst - dtSec * 0.65);
      // Warm solar sweep wave across the marble courtyard
      const waveX = (1 - solveBurst) * 960;
      const wg = ctx.createLinearGradient(waveX - 110, 0, waveX + 110, 0);
      wg.addColorStop(0, "rgba(255, 235, 165, 0)");
      wg.addColorStop(0.5, `rgba(255, 236, 174, ${(solveBurst * 0.24).toFixed(3)})`);
      wg.addColorStop(1, "rgba(255, 235, 165, 0)");
      ctx.fillStyle = wg;
      ctx.fillRect(0, 60, 960, 456);
    }

    for (let i = sparkles.length - 1; i >= 0; i--) {
      const sp = sparkles[i];
      if (dtSec > 0) {
        sp.life += dtSec;
        sp.x += sp.vx * dtSec;
        sp.y += sp.vy * dtSec;
        sp.vx *= 0.96;
        sp.vy *= 0.96;
      }
      if (sp.life >= sp.maxLife) {
        sparkles.splice(i, 1);
        continue;
      }
      const t = 1 - sp.life / sp.maxLife;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * (0.45 + 0.55 * t), 0, Math.PI * 2);
      ctx.fillStyle = sp.color === "gold"
        ? `rgba(255, 232, 148, ${(t * 0.9).toFixed(3)})`
        : `rgba(136, 232, 206, ${(t * 0.88).toFixed(3)})`;
      ctx.fill();
    }

    ctx.restore();
  }

  function tick(ts) {
    if (!tabActive) {
      rafId = 0;
      return;
    }
    const dtMs = lastTs ? Math.min(50, ts - lastTs) : 16.667;
    lastTs = ts;
    const dtSec = dtMs / 1000;
    elapsed += dtSec;

    stepVisualInterpolation(dtSec);
    drawAtmosphere(dtSec);

    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (prefersReducedMotion()) {
      OBELISKS.forEach(h => {
        const tp = obeliskTargetPos(h);
        obVisualPos[h].x = tp.x;
        obVisualPos[h].y = tp.y;
        shadowProgress[h] = placement[h] != null ? 1 : 0;
      });
      updateObeliskTransforms();
      renderShadows();
      drawAtmosphere(0);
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
  function clearObelisksToCradles() {
    const anyPlaced = OBELISKS.some(h => placement[h] != null);
    OBELISKS.forEach(h => {
      placement[h] = null;
      shadowProgress[h] = 0;
      if (prefersReducedMotion()) {
        obVisualPos[h].x = CRADLE_POS[h].x;
        obVisualPos[h].y = CRADLE_POS[h].y;
      }
    });
    selectedH = null;
    hoverSocketIdx = null;
    drag = null;
    if (anyPlaced) foley.stoneGrind();
    else foley.ratchetClick();

    renderShadows();
    renderPreview();
    updateObeliskTransforms();
    updateUIHighlights();
    evaluateBoard(false);
  }

  function resetPuzzle() {
    OBELISKS.forEach(h => {
      placement[h] = null;
      shadowProgress[h] = 0;
      obVisualPos[h].x = CRADLE_POS[h].x;
      obVisualPos[h].y = CRADLE_POS[h].y;
    });
    selectedH = null;
    hoverSocketIdx = null;
    drag = null;
    hintsShown = 0;
    solvedNow = false;
    solveBurst = 0;
    sparkles = [];
    prevCoveredSet = new Set();

    const vBox = $("som-victory");
    if (vBox) {
      vBox.hidden = true;
      vBox.replaceChildren();
    }

    renderHints("som-hints", "som-hint", HINTS, hintsShown);
    renderShadows();
    renderPreview();
    updateObeliskTransforms();
    updateUIHighlights();
    evaluateBoard(false);
    foley.stoneThud();
  }

  const btnClear = $("som-clear");
  if (btnClear) btnClear.addEventListener("click", clearObelisksToCradles);

  const btnHint = $("som-hint");
  if (btnHint) {
    btnHint.addEventListener("click", () => {
      if (hintsShown < HINTS.length) {
        hintsShown++;
        foley.paperLift();
        renderHints("som-hints", "som-hint", HINTS, hintsShown);
      }
    });
  }

  const btnReset = $("som-reset");
  if (btnReset) btnReset.addEventListener("click", resetPuzzle);

  /* ==================== INITIALIZATION ==================== */
  buildScene();
  renderHints("som-hints", "som-hint", HINTS, 0);
  renderShadows();
  renderPreview();
  updateObeliskTransforms();
  updateUIHighlights();
  evaluateBoard(false);

  registerTabHook("sombras", isActive => {
    tabActive = isActive;
    if (isActive) {
      startLoop();
    } else {
      stopLoop();
    }
  });
})();
