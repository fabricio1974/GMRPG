/* Puzzle 6 — As Pipas Ligadas (Masmorras · Vasos Comunicantes)
 * Painted vaulted stone cellar with oak-stave wine barrels, iron hoops,
 * sight-glass wine columns, brass cross-handle tap valves, and exact
 * communicating-vessels physics (elevation equalization conserving volume).
 */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook, registerConfigHook, getConfig, mulberry32, hashSeed } = CORE;

  const svg = $("pip-svg");
  const canvas = $("pip-canvas");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

  const CAP = 12; // Internal liquid height capacity of every barrel (in units)
  const EPS = 0.06;
  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => Boolean(reducedMotionMQ && reducedMotionMQ.matches);

  /* ==================== EXACT COMMUNICATING-VESSELS PHYSICS ==================== */
  // Given connected component of barrel indices, compute exact equilibrium elevation E*
  // conserving total liquid volume V = sum(A[i] * d[i]) while respecting base[i] & CAP.
  function equalizeComponent(depths, areas, bases, comp) {
    let totalVol = 0;
    for (const i of comp) totalVol += areas[i] * depths[i];
    if (totalVol <= 1e-9) {
      for (const i of comp) depths[i] = 0;
      return;
    }

    // Collect sorted critical elevation breakpoints (base[i] and base[i] + CAP)
    const pts = [];
    for (const i of comp) {
      pts.push(bases[i], bases[i] + CAP);
    }
    pts.sort((a, b) => a - b);

    const volAt = E => {
      let v = 0;
      for (const i of comp) {
        const d = Math.max(0, Math.min(CAP, E - bases[i]));
        v += areas[i] * d;
      }
      return v;
    };

    let eqE = pts[pts.length - 1];
    for (let k = 0; k < pts.length - 1; k++) {
      const lo = pts[k];
      const hi = pts[k + 1];
      if (hi - lo < 1e-9) continue;
      const vLo = volAt(lo);
      const vHi = volAt(hi);
      if (totalVol <= vHi + 1e-9) {
        const slope = (vHi - vLo) / (hi - lo);
        eqE = slope > 1e-9 ? lo + (totalVol - vLo) / slope : lo;
        break;
      }
    }

    for (const i of comp) {
      const d = Math.max(0, Math.min(CAP, eqE - bases[i]));
      depths[i] = Math.round(d * 1000) / 1000;
    }
  }

  function applyOpenValves(depthsIn, areas, bases, pipes, openMask) {
    const n = depthsIn.length;
    const depths = depthsIn.slice();
    const visited = new Array(n).fill(false);
    for (let i = 0; i < n; i++) {
      if (visited[i]) continue;
      const comp = [i];
      visited[i] = true;
      let head = 0;
      while (head < comp.length) {
        const u = comp[head++];
        for (let e = 0; e < pipes.length; e++) {
          if (!(openMask & (1 << e))) continue;
          const [a, b] = pipes[e];
          const nxt = a === u ? b : b === u ? a : -1;
          if (nxt >= 0 && !visited[nxt]) {
            visited[nxt] = true;
            comp.push(nxt);
          }
        }
      }
      if (comp.length > 1) equalizeComponent(depths, areas, bases, comp);
    }
    return depths;
  }

  function levelsMatch(a, b) {
    for (let i = 0; i < a.length; i++) {
      if (Math.abs(a[i] - b[i]) > EPS) return false;
    }
    return true;
  }

  // Quantitative state signature (rounded to 1/40 unit to dedupe BFS cleanly)
  function stateKey(depths, openMask) {
    let s = String(openMask) + "|";
    for (let i = 0; i < depths.length; i++) {
      if (i) s += ",";
      s += Math.round(depths[i] * 40);
    }
    return s;
  }

  /* ==================== INDEPENDENT BFS SOLVER ==================== */
  // Finds minimum sequence of valve toggles (each toggle opens or closes a pipe)
  // that brings `startDepths` (with openMask=0) to `targets`.
  function solvePipasBFS(startDepths, targets, areas, bases, pipes, startOpenMask = 0, maxStates = 3200) {
    if (levelsMatch(startDepths, targets)) return [];
    const queue = [{ d: startDepths.slice(), m: startOpenMask, path: [] }];
    const seen = new Set([stateKey(startDepths, startOpenMask)]);
    let qi = 0;
    while (qi < queue.length && seen.size < maxStates) {
      const cur = queue[qi++];
      for (let e = 0; e < pipes.length; e++) {
        const nm = cur.m ^ (1 << e);
        const opening = Boolean(nm & (1 << e));
        const nd = opening ? applyOpenValves(cur.d, areas, bases, pipes, nm) : cur.d;
        const k = stateKey(nd, nm);
        if (seen.has(k)) continue;
        seen.add(k);
        const np = cur.path.concat(e);
        if (levelsMatch(nd, targets)) return np;
        if (np.length < 10) {
          queue.push({ d: nd, m: nm, path: np });
        }
      }
    }
    return null;
  }

  /* ==================== SEEDED GENERATOR + VERIFIER ==================== */
  function generatePipasConfig(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `pipas:n${nivel}`));
    const pick = arr => arr[Math.floor(rng() * arr.length)];

    const n = nivel === 1 ? 4 : nivel === 2 ? 5 : 6;
    const pipes = [];
    for (let i = 0; i < n - 1; i++) pipes.push([i, i + 1]);

    const minMoves = nivel === 1 ? 3 : nivel === 2 ? 4 : 5;
    const maxMoves = nivel === 1 ? 5 : nivel === 2 ? 7 : 8;

    for (let attempt = 0; attempt < 240; attempt++) {
      // Areas per level
      let areas;
      if (nivel === 1) {
        areas = [2, 2, 2, 2];
      } else if (nivel === 2) {
        areas = [1, 2, 3, 2, 4];
        for (let i = areas.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [areas[i], areas[j]] = [areas[j], areas[i]];
        }
      } else {
        areas = [1, 3, 2, 4, 1, 3];
        for (let i = areas.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [areas[i], areas[j]] = [areas[j], areas[i]];
        }
      }

      // Floor bases: on Level 3, exactly one interior/edge barrel sits on a raised stone step (+3 units)
      const bases = new Array(n).fill(0);
      let elevatedIdx = -1;
      if (nivel === 3) {
        elevatedIdx = 1 + Math.floor(rng() * (n - 2)); // interior barrel looks super architectural on a stone step
        bases[elevatedIdx] = 3;
      }

      // Seeded asymmetric initial depths (interesting highs and lows)
      const initDepths = [];
      for (let i = 0; i < n; i++) {
        const choices = i === elevatedIdx ? [6, 8, 9, 10] : [1, 2, 3, 8, 9, 10, 11];
        initDepths.push(pick(choices));
      }
      // Make sure there is strong vertical contrast across the cellar
      const minD = Math.min(...initDepths);
      const maxD = Math.max(...initDepths);
      if (maxD - minD < 6) continue;

      // Explore reachable states from (initDepths, openMask=0) via BFS to pick a rich target at exact depth
      const queue = [{ d: initDepths.slice(), m: 0, dist: 0, path: [] }];
      const seen = new Set([stateKey(initDepths, 0)]);
      const candidates = [];
      let qi = 0;
      while (qi < queue.length && seen.size < 1800) {
        const cur = queue[qi++];
        if (cur.dist >= minMoves && cur.dist <= maxMoves) {
          // Ensure target is genuinely distinct from initial levels on at least 3 barrels
          let changed = 0;
          let distinctLevels = new Set();
          for (let i = 0; i < n; i++) {
            if (Math.abs(cur.d[i] - initDepths[i]) >= 0.45) changed++;
            distinctLevels.add(Math.round((cur.d[i] + bases[i]) * 2));
          }
          // Avoid boring "everything flat at one single height" states (make order of valve closing matter!)
          if (changed >= Math.min(n, 3) && distinctLevels.size >= 2) {
            candidates.push({ targets: cur.d.slice(), dist: cur.dist, path: cur.path });
          }
        }
        if (cur.dist >= maxMoves) continue;
        for (let e = 0; e < pipes.length; e++) {
          const nm = cur.m ^ (1 << e);
          const opening = Boolean(nm & (1 << e));
          const nd = opening ? applyOpenValves(cur.d, areas, bases, pipes, nm) : cur.d;
          const k = stateKey(nd, nm);
          if (seen.has(k)) continue;
          seen.add(k);
          queue.push({ d: nd, m: nm, dist: cur.dist + 1, path: cur.path.concat(e) });
        }
      }

      if (!candidates.length) continue;
      // Prefer targets near upper end of allowed move depth
      candidates.sort((a, b) => b.dist - a.dist);
      const topPool = candidates.slice(0, Math.min(8, candidates.length));
      const chosen = pick(topPool);

      // Independent solver verification!
      const verifiedPath = solvePipasBFS(initDepths, chosen.targets, areas, bases, pipes, 0, 3200);
      if (!verifiedPath || verifiedPath.length < minMoves) continue;

      const firstValve = verifiedPath[0];
      const vPair = `${firstValve + 1} e ${firstValve + 2}`;
      const hints = [
        nivel === 3
          ? `Repare na pipa ${elevatedIdx + 1}, apoiada sobre o degrau de pedra: abrir a torneira iguala a altura da superfície do vinho em relação ao chão da adega, não a quantidade dentro dela.`
          : nivel === 2
            ? "Observe a largura de cada pipa antes de abrir uma torneira: a pipa larga quase não desce, enquanto a pipa estreita sobe muito."
            : "Compare o nível atual de cada pipa com a marca riscada na madeira. Abrir uma torneira iguala o nível das pipas ligadas — e fechá-la trava esse nível.",
        "Lembre-se de fechar uma torneira depois que o vinho estabilizar, antes de abrir outra vizinha: assim você preserva o nível de uma pipa enquanto ajusta as outras.",
        `Comece do estado inicial (ou toque em "Encher de novo") e abra primeiro a torneira entre as pipas ${vPair}.`
      ];

      return { n, areas, bases, elevatedIdx, pipes, initDepths, targets: chosen.targets, optimalLen: verifiedPath.length, hints };
    }

    // Guaranteed deterministic fallback
    const areas = nivel === 1 ? [2, 2, 2, 2] : nivel === 2 ? [1, 3, 2, 4, 2] : [1, 3, 2, 4, 1, 3];
    const bases = new Array(n).fill(0);
    const elevatedIdx = nivel === 3 ? 2 : -1;
    if (elevatedIdx >= 0) bases[elevatedIdx] = 3;
    const initDepths = nivel === 1 ? [10, 2, 10, 2] : nivel === 2 ? [10, 2, 9, 1, 10] : [10, 2, 8, 1, 10, 2];
    const seq = nivel === 1 ? [0, 0, 1, 1, 2] : nivel === 2 ? [0, 0, 2, 2, 1, 1, 3] : [0, 0, 2, 2, 1, 1, 4, 4, 3];
    let d = initDepths.slice();
    let m = 0;
    for (const e of seq) {
      m ^= (1 << e);
      if (m & (1 << e)) d = applyOpenValves(d, areas, bases, pipes, m);
    }
    return {
      n, areas, bases, elevatedIdx, pipes, initDepths, targets: d, optimalLen: seq.length,
      hints: [
        "Compare a altura atual do vinho com a marca riscada em cada pipa.",
        "Feche uma torneira depois de estabilizar para isolar aquela pipa antes de igualar o próximo par.",
        "Comece abrindo a torneira entre as pipas 1 e 2."
      ]
    };
  }

  /* ==================== STATE & GEOMETRY ==================== */
  let activeCfg = { seed: 4821, nivel: 2, dica: 0 };
  let puzzle = null;
  let curDepths = [];
  let visDepths = [];
  let openMask = 0;
  let moves = 0;
  let hintsShown = 0;
  let won = false;
  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;

  let barrelGeom = []; // [{ x, yBot, w, h, area, base, glassX, glassW, yTop }]
  let valveGeom = [];  // [{ e, a, b, x, y, pipeY, wheelG, badgeEl, glowEl }]
  let barrelRefs = []; // [{ wineRect, meniscusLine, targetTick, matchGlow }]
  const bubbles = [];
  const pipeFlows = []; // animated wine pulses flowing through open pipes

  function computeLayout(p) {
    const n = p.n;
    const floorY = 514;
    const unitPx = 22; // 12 units = 264px interior height
    const barrelH = CAP * unitPx + 26;
    const stepUnitPx = unitPx;

    // Width scaled cleanly by area (1..4) so wide vs narrow barrels are visually unmistakable!
    const widthForArea = a => {
      if (n <= 4) return 118;
      if (a === 1) return 68;
      if (a === 2) return 90;
      if (a === 3) return 110;
      return 128;
    };

    const widths = p.areas.map(widthForArea);
    const totalW = widths.reduce((s, v) => s + v, 0);
    const gap = Math.max(46, Math.min(84, (860 - totalW) / (n - 1)));
    const spanW = totalW + gap * (n - 1);
    let cursorX = (960 - spanW) / 2;

    barrelGeom = [];
    for (let i = 0; i < n; i++) {
      const w = widths[i];
      const cx = cursorX + w / 2;
      const yBot = floorY - p.bases[i] * stepUnitPx;
      const yTop = yBot - barrelH;
      const innerBot = yBot - 14;
      const innerTop = innerBot - CAP * unitPx;
      barrelGeom.push({
        i, cx, x: cursorX, w, h: barrelH,
        yBot, yTop, innerBot, innerTop, unitPx,
        area: p.areas[i], base: p.bases[i]
      });
      cursorX += w + gap;
    }

    valveGeom = p.pipes.map(([a, b], e) => {
      const ga = barrelGeom[a];
      const gb = barrelGeom[b];
      const x1 = ga.x + ga.w - 4;
      const x2 = gb.x + 4;
      const midX = (x1 + x2) / 2;
      // Connect pipes cleanly near bottom of the higher barrel (accurate gravity coupling)
      const pipeY = Math.min(ga.innerBot - 16, gb.innerBot - 16);
      return { e, a, b, x1, x2, midX, pipeY, ya: ga.innerBot - 16, yb: gb.innerBot - 16 };
    });

    bubbles.length = 0;
    const rng = mulberry32(9911);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 5; k++) {
        bubbles.push({
          barrel: i,
          u: rng(),
          off: (rng() - 0.5) * 14,
          r: 1.5 + rng() * 1.8,
          speed: 0.14 + rng() * 0.22
        });
      }
    }
  }

  /* ==================== MUSEUM-GRADE WINE CELLAR SVG ==================== */
  function buildScene() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);

    // Deep warm candlelit wine cellar color-grading filter over existing painted limestone alcove
    const flt = sv("filter", { id: "pip-cellar-grade" }, defs);
    sv("feColorMatrix", {
      type: "matrix",
      values: "0.52 0.08 0.02 0 -0.04  0.04 0.42 0.02 0 -0.05  0.02 0.04 0.38 0 -0.04  0 0 0 1 0"
    }, flt);

    const cellarVig = sv("radialGradient", { id: "pip-vig", cx: "50%", cy: "42%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#2a1608", "stop-opacity": "0.06" }, cellarVig);
    sv("stop", { offset: "68%", "stop-color": "#0e0805", "stop-opacity": "0.42" }, cellarVig);
    sv("stop", { offset: "100%", "stop-color": "#060403", "stop-opacity": "0.84" }, cellarVig);

    // Curved oak barrel stave horizontal shading (deep aged wine-cellar oak)
    const oakGrad = sv("linearGradient", { id: "pip-oak", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#2c1709" }, oakGrad);
    sv("stop", { offset: "20%", "stop-color": "#73441f" }, oakGrad);
    sv("stop", { offset: "40%", "stop-color": "#9a6030" }, oakGrad);
    sv("stop", { offset: "70%", "stop-color": "#553015" }, oakGrad);
    sv("stop", { offset: "100%", "stop-color": "#201006" }, oakGrad);

    // Subtle organic wood/stone grain filter for barrels & cellar plinth
    const grainFlt = sv("filter", { id: "pip-grain", x: "0%", y: "0%", width: "100%", height: "100%" }, defs);
    sv("feTurbulence", { type: "fractalNoise", baseFrequency: "0.04 0.25", numOctaves: "3", seed: "7", result: "n" }, grainFlt);
    sv("feColorMatrix", { type: "matrix", values: "0 0 0 0 0.14  0 0 0 0 0.08  0 0 0 0 0.03  0 0 0 0.22 0", in: "n", result: "t" }, grainFlt);
    sv("feComposite", { in: "t", in2: "SourceGraphic", operator: "atop", result: "c" }, grainFlt);
    const fm = sv("feMerge", {}, grainFlt);
    sv("feMergeNode", { in: "SourceGraphic" }, fm);
    sv("feMergeNode", { in: "c" }, fm);

    // Forged dark-iron hoop gradient
    const ironGrad = sv("linearGradient", { id: "pip-iron", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#141312" }, ironGrad);
    sv("stop", { offset: "28%", "stop-color": "#54504a" }, ironGrad);
    sv("stop", { offset: "56%", "stop-color": "#33302c" }, ironGrad);
    sv("stop", { offset: "100%", "stop-color": "#100f0e" }, ironGrad);

    // Copper pipe vertical cylinder shading
    const copperV = sv("linearGradient", { id: "pip-copper", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#5d3214" }, copperV);
    sv("stop", { offset: "32%", "stop-color": "#e09d56" }, copperV);
    sv("stop", { offset: "62%", "stop-color": "#965421" }, copperV);
    sv("stop", { offset: "100%", "stop-color": "#3c1d09" }, copperV);

    // Deep aged burgundy-garnet cellar wine column gradient (authentic dark red wine, never neon magenta!)
    const wineGrad = sv("linearGradient", { id: "pip-wine", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#2c0308" }, wineGrad);
    sv("stop", { offset: "32%", "stop-color": "#7f1122" }, wineGrad);
    sv("stop", { offset: "60%", "stop-color": "#5c0916" }, wineGrad);
    sv("stop", { offset: "100%", "stop-color": "#230206" }, wineGrad);

    // Sight-glass tube glass specular
    const glassGrad = sv("linearGradient", { id: "pip-glass", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffffff", "stop-opacity": "0.42" }, glassGrad);
    sv("stop", { offset: "22%", "stop-color": "#ffffff", "stop-opacity": "0.10" }, glassGrad);
    sv("stop", { offset: "78%", "stop-color": "#000000", "stop-opacity": "0.24" }, glassGrad);
    sv("stop", { offset: "100%", "stop-color": "#ffe2b0", "stop-opacity": "0.28" }, glassGrad);

    // Stone plinth gradient (warm weathered limestone block)
    const stoneG = sv("linearGradient", { id: "pip-stone", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#8c7d68" }, stoneG);
    sv("stop", { offset: "45%", "stop-color": "#615647" }, stoneG);
    sv("stop", { offset: "100%", "stop-color": "#342d24" }, stoneG);

    // 1. Painted Vaulted Cellar Backdrop
    sv("image", {
      href: "./assets/puzzles-teste/camara-balanca.jpg",
      x: 0, y: 0, width: 960, height: 620,
      preserveAspectRatio: "xMidYMid slice",
      filter: "url(#pip-cellar-grade)"
    }, svg);
    sv("rect", { x: 0, y: 0, width: 960, height: 620, fill: "url(#pip-vig)" }, svg);

    // Vaulted stone arch frame & cellar flagstone floor
    const archG = sv("g", { opacity: "0.78" }, svg);
    sv("path", {
      d: "M 0,120 Q 480,-25 960,120 L 960,0 L 0,0 Z",
      fill: "#120d0a", stroke: "#4a3826", "stroke-width": "2"
    }, archG);
    // Sculpted forged-iron wall candle sconces with warm teardrop flames
    [130, 480, 830].forEach(sx => {
      sv("circle", { cx: sx, cy: 106, r: 64, fill: "rgba(255,186,84,0.11)" }, archG);
      // Forged wall bracket & drip cup
      sv("path", { d: `M ${sx - 10},134 L ${sx + 10},134 L ${sx + 6},140 L ${sx - 6},140 Z`, fill: "#382c22", stroke: "#18110b", "stroke-width": "1.2" }, archG);
      sv("path", { d: `M ${sx},140 L ${sx},156 L ${sx - 7},162`, fill: "none", stroke: "#2b221a", "stroke-width": "2.6", "stroke-linecap": "round" }, archG);
      // Melted wax taper candle
      sv("rect", { x: sx - 3.5, y: 112, width: 7, height: 22, rx: 1.5, fill: "#dfd0ad", stroke: "#593e1e", "stroke-width": "0.8" }, archG);
      // Layered golden teardrop flame
      sv("path", { d: `M ${sx},95 Q ${sx + 5.5},104 ${sx},111 Q ${sx - 5.5},104 ${sx},95 Z`, fill: "#ffb84d" }, archG);
      sv("path", { d: `M ${sx},100 Q ${sx + 2.5},105 ${sx},110 Q ${sx - 2.5},105 ${sx},100 Z`, fill: "#fff7d6" }, archG);
    });

    // Cellar flagstone floor slab (y = 514..620)
    sv("rect", { x: 0, y: 514, width: 960, height: 106, fill: "#1e1915" }, svg);
    sv("line", { x1: 0, y1: 514, x2: 960, y2: 514, stroke: "#6f5d49", "stroke-width": "2.4" }, svg);
    for (let fx = 40; fx < 960; fx += 120) {
      sv("line", { x1: fx, y1: 514, x2: fx - 22, y2: 620, stroke: "#0e0b09", "stroke-width": "1.6", opacity: "0.7" }, svg);
    }

    // Subtle elevation reference guide lines (very faint horizontal cellar mortar lines so equal heights read effortlessly!)
    const guideG = sv("g", { opacity: "0.14", "pointer-events": "none" }, svg);
    for (let u = 0; u <= 15; u += 3) {
      const gy = 514 - 14 - u * 22;
      if (gy < 95) continue;
      sv("line", { x1: 30, y1: gy, x2: 930, y2: gy, stroke: "#ead6b2", "stroke-width": "1", "stroke-dasharray": "4 10" }, guideG);
    }

    // 2. Copper Connecting Pipes (rendered behind barrels' rim bevels, with interactive valves on top!)
    const pipesLayer = sv("g", { id: "pip-pipes-layer" }, svg);
    valveGeom.forEach(v => {
      const d = (Math.abs(v.ya - v.yb) < 2)
        ? `M ${v.x1},${v.ya} L ${v.x2},${v.yb}`
        : `M ${v.x1},${v.ya} L ${v.midX - 10},${v.ya} L ${v.midX + 10},${v.yb} L ${v.x2},${v.yb}`;
      sv("path", { d, fill: "none", stroke: "#180b04", "stroke-width": "17", "stroke-linejoin": "round", "stroke-linecap": "round" }, pipesLayer);
      sv("path", { d, fill: "none", stroke: "url(#pip-copper)", "stroke-width": "12", "stroke-linejoin": "round", "stroke-linecap": "round" }, pipesLayer);
      sv("path", { d, fill: "none", stroke: "#ffdfaa", "stroke-width": "1.6", opacity: "0.42", "stroke-linejoin": "round" }, pipesLayer);
      // Pipe flange collars at barrel walls
      [[v.x1 + 3, v.ya], [v.x2 - 3, v.yb]].forEach(([fx, fy]) => {
        sv("rect", { x: fx - 5, y: fy - 11, width: 10, height: 22, rx: 2, fill: "url(#pip-iron)", stroke: "#120e0a", "stroke-width": "1.2" }, pipesLayer);
      });
    });

    // 3. Sculpted Oak-Stave Barrels + Raised Stone Step (on Level 3)
    const barrelsLayer = sv("g", { id: "pip-barrels-layer" }, svg);
    barrelRefs = [];

    barrelGeom.forEach((b, idx) => {
      const g = sv("g", { class: "pip-barrel" }, barrelsLayer);

      // Floor cast shadow
      sv("ellipse", { cx: b.cx + 4, cy: 519, rx: b.w * 0.56, ry: 9, fill: "#070504", opacity: "0.7" }, g);

      // Sculpted rough-hewn limestone masonry step plinth if barrel is elevated (Level 3 — zero literal "DEGRAU" label!)
      if (b.base > 0) {
        const stepH = 514 - b.yBot;
        const px = b.x - 12, pw = b.w + 24;
        // Ground shadow cast right & down
        sv("rect", { x: px + 6, y: b.yBot + 4, width: pw, height: stepH, rx: 3, fill: "#060403", opacity: "0.62" }, g);
        // Two-course ashlar carved stone plinth
        sv("rect", { x: px, y: b.yBot, width: pw, height: stepH + 2, rx: 3, fill: "url(#pip-stone)", stroke: "#201912", "stroke-width": "2", filter: "url(#pip-grain)" }, g);
        // Sunlit top bevel cap slab
        sv("rect", { x: px - 3, y: b.yBot - 3, width: pw + 6, height: 11, rx: 2, fill: "#8f7f69", stroke: "#231c14", "stroke-width": "1.6" }, g);
        sv("line", { x1: px - 1, y1: b.yBot - 1, x2: px + pw + 1, y2: b.yBot - 1, stroke: "#e8dac0", "stroke-width": "1.2", opacity: "0.52" }, g);
        // Recessed ashlar masonry seams & weathered crack
        const midY = b.yBot + stepH * 0.52;
        sv("line", { x1: px + 2, y1: midY, x2: px + pw - 2, y2: midY, stroke: "#1f1812", "stroke-width": "1.6", opacity: "0.7" }, g);
        sv("line", { x1: b.cx - 8, y1: b.yBot + 8, x2: b.cx - 8, y2: midY, stroke: "#1f1812", "stroke-width": "1.5", opacity: "0.65" }, g);
        sv("line", { x1: b.cx + 12, y1: midY, x2: b.cx + 12, y2: 514, stroke: "#1f1812", "stroke-width": "1.5", opacity: "0.65" }, g);
        sv("path", { d: `M ${px + 12},${b.yBot + 14} l 9,10 l -4,11`, fill: "none", stroke: "#1a140e", "stroke-width": "1.2", opacity: "0.6" }, g);
      }

      // Barrel curved oak silhouette with aged grain texture (NO sci-fi neon outer outline!)
      const bow = Math.min(11, b.w * 0.09);
      const bodyD = [
        `M ${b.x + 4},${b.yTop}`,
        `Q ${b.x - bow},${b.yTop + b.h * 0.5} ${b.x + 4},${b.yBot}`,
        `L ${b.x + b.w - 4},${b.yBot}`,
        `Q ${b.x + b.w + bow},${b.yTop + b.h * 0.5} ${b.x + b.w - 4},${b.yTop}`,
        "Z"
      ].join(" ");
      sv("path", { d: bodyD, fill: "url(#pip-oak)", stroke: "#1e0f06", "stroke-width": "2.2", filter: "url(#pip-grain)" }, g);
      // Warm antique-gold inner sight-glass glow when matched (replaces neon-mint sci-fi box!)
      const matchGlow = sv("rect", {
        x: b.cx - Math.min(34, Math.max(24, b.w * 0.34)) / 2 - 7,
        y: b.innerTop - 7,
        width: Math.min(34, Math.max(24, b.w * 0.34)) + 14,
        height: CAP * b.unitPx + 14,
        rx: 7,
        fill: "none", stroke: "#f7d484", "stroke-width": "2.8", opacity: "0",
        filter: "url(#f-gold-glow)"
      }, g);

      // Vertical oak stave seam lines
      const staveCount = Math.max(4, Math.round(b.w / 18));
      for (let s = 1; s < staveCount; s++) {
        const t = s / staveCount;
        const sx = b.x + 4 + t * (b.w - 8);
        const midOff = (t - 0.5) * bow * 1.4;
        sv("path", {
          d: `M ${sx.toFixed(1)},${b.yTop + 2} Q ${(sx + midOff).toFixed(1)},${b.yTop + b.h * 0.5} ${sx.toFixed(1)},${b.yBot - 2}`,
          fill: "none", stroke: "#271409", "stroke-width": "1.1", opacity: "0.52"
        }, g);
      }

      // Top rim ellipse (open wine barrel rim lip)
      sv("ellipse", { cx: b.cx, cy: b.yTop + 1, rx: b.w * 0.46, ry: 7.5, fill: "#381e0e", stroke: "#9e6b3a", "stroke-width": "1.4" }, g);

      // 4 forged iron hoops across barrel height
      [0.12, 0.34, 0.66, 0.88].forEach(frac => {
        const hy = b.yTop + b.h * frac;
        const swell = Math.sin(frac * Math.PI) * bow * 0.92;
        sv("rect", {
          x: b.x + 2 - swell, y: hy - 5, width: b.w - 4 + swell * 2, height: 10, rx: 2,
          fill: "url(#pip-iron)", stroke: "#100e0d", "stroke-width": "1.1"
        }, g);
        // Brass hoop rivet
        sv("circle", { cx: b.x + 12, cy: hy, r: 1.7, fill: "#a68552" }, g);
        sv("circle", { cx: b.x + b.w - 12, cy: hy, r: 1.7, fill: "#a68552" }, g);
      });

      // Recessed Vertical Crystal Sight-Glass Gauge (center of barrel)
      const gw = Math.min(34, Math.max(24, b.w * 0.34));
      const gx = b.cx - gw / 2;
      const gTop = b.innerTop;
      const gH = CAP * b.unitPx;

      // Brass sight-glass bezel frame
      sv("rect", {
        x: gx - 4, y: gTop - 4, width: gw + 8, height: gH + 8, rx: 5,
        fill: "#26160a", stroke: "#b8823c", "stroke-width": "1.6"
      }, g);
      // Dark glass interior backing
      sv("rect", { x: gx, y: gTop, width: gw, height: gH, rx: 3, fill: "#130a0c" }, g);

      // Live ruby wine column rect (updated dynamically)
      const wineRect = sv("rect", {
        x: gx + 1, y: b.innerBot, width: gw - 2, height: 0, rx: 1.5,
        fill: "url(#pip-wine)"
      }, g);

      // Gleaming ruby meniscus line at top of wine surface
      const meniscusLine = sv("rect", {
        x: gx + 1, y: b.innerBot, width: gw - 2, height: 4, rx: 1.5,
        fill: "#ff7c94", opacity: "0.75"
      }, g);

      // Subtle graduated glass ticks
      for (let u = 2; u < CAP; u += 2) {
        const ty = b.innerBot - u * b.unitPx;
        sv("line", { x1: gx + 1, y1: ty, x2: gx + 6, y2: ty, stroke: "#e6cfa2", "stroke-width": "1", opacity: "0.35" }, g);
      }

      // Specular glass highlight overlay
      sv("rect", { x: gx, y: gTop, width: gw, height: gH, rx: 3, fill: "url(#pip-glass)", "pointer-events": "none" }, g);

      // SCRATCHED WOOD TARGET MARK (unmistakable carved notch + bright brass pointer arrows on BOTH sides of sight glass!)
      const targY = b.innerBot - puzzle.targets[idx] * b.unitPx;
      const targetTick = sv("g", { class: "pip-target-mark" }, g);
      // Scratched pale timber gouge on oak staves flanking the glass
      sv("line", {
        x1: b.x + 5, y1: targY, x2: gx - 5, y2: targY,
        stroke: "#f6dba0", "stroke-width": "2.6", "stroke-linecap": "round", opacity: "0.88"
      }, targetTick);
      sv("line", {
        x1: gx + gw + 5, y1: targY, x2: b.x + b.w - 5, y2: targY,
        stroke: "#f6dba0", "stroke-width": "2.6", "stroke-linecap": "round", opacity: "0.88"
      }, targetTick);
      // Dashed sightline across glass
      sv("line", {
        x1: gx - 1, y1: targY, x2: gx + gw + 1, y2: targY,
        stroke: "#ffe6a8", "stroke-width": "1.8", "stroke-dasharray": "4 3"
      }, targetTick);
      // Carved brass pointer triangles pointing inward to exact target height (accessible without color!)
      sv("polygon", {
        points: `${gx - 2},${targY} ${gx - 11},${targY - 5.5} ${gx - 11},${targY + 5.5}`,
        fill: "#f2c66d", stroke: "#2b1605", "stroke-width": "1.1"
      }, targetTick);
      sv("polygon", {
        points: `${gx + gw + 2},${targY} ${gx + gw + 11},${targY - 5.5} ${gx + gw + 11},${targY + 5.5}`,
        fill: "#f2c66d", stroke: "#2b1605", "stroke-width": "1.1"
      }, targetTick);

      // Bold brass number medallion above barrel (crisp even at 360px portrait!)
      sv("circle", { cx: b.cx, cy: b.yTop - 22, r: 15, fill: "#281709", stroke: "#d9a552", "stroke-width": "1.8" }, g);
      const numLbl = sv("text", {
        x: b.cx, y: b.yTop - 16, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "18", "font-weight": "700",
        fill: "#ffe6aa"
      }, g);
      numLbl.textContent = String(idx + 1);

      // Bold legible relative width plaque on cellar floor (crisp at 360px!)
      const capTag = sv("text", {
        x: b.cx, y: 546, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "18", "font-weight": "700",
        fill: "#d9c49e"
      }, g);
      capTag.textContent = puzzle.n === 4 ? "1×" : `${b.area}×`;

      // Warm gold medallion checkmark below floor tag when barrel hits target (non-color indicator!)
      const checkBadge = sv("g", { transform: `translate(${b.cx}, 578)`, opacity: "0" }, g);
      sv("circle", { cx: 0, cy: 0, r: 14, fill: "#38250e", stroke: "#f7d484", "stroke-width": "1.8" }, checkBadge);
      sv("path", { d: "M -6,0.5 L -1.5,5 L 6.5,-5", fill: "none", stroke: "#fff0be", "stroke-width": "2.6", "stroke-linecap": "round", "stroke-linejoin": "round" }, checkBadge);

      barrelRefs.push({ wineRect, meniscusLine, targetTick, matchGlow, checkBadge, gx, gw, innerBot: b.innerBot, unitPx: b.unitPx });
    });

    // 4. Interactive Forged Brass Lever/Wheel Valves (large >= 44px touch target, clear open/closed geometry without tiny micro-text!)
    const valvesLayer = sv("g", { id: "pip-valves-layer" }, svg);
    valveGeom.forEach(v => {
      const vx = v.midX;
      const vy = (v.ya + v.yb) / 2;
      const vg = sv("g", {
        transform: `translate(${vx.toFixed(1)}, ${vy.toFixed(1)})`,
        cursor: "pointer",
        tabindex: "0",
        role: "button",
        "aria-label": `Torneira entre pipa ${v.a + 1} e pipa ${v.b + 1} — fechada`
      }, valvesLayer);

      // Generous invisible touch hit area (radius 54 in 960px viewBox -> > 44px on 360px!)
      sv("circle", { cx: 0, cy: 0, r: 54, fill: "transparent" }, vg);

      // Warm amber-gold open flow halo
      const glowEl = sv("circle", {
        cx: 0, cy: 0, r: 30, fill: "rgba(246,196,94,0.22)",
        stroke: "#f6cf78", "stroke-width": "2.6", opacity: "0",
        filter: "url(#f-gold-glow)"
      }, vg);

      // Valve bronze housing boss
      sv("circle", { cx: 0, cy: 0, r: 17, fill: "#281709", stroke: "#c99242", "stroke-width": "2.2" }, vg);

      // Rotating forged brass T-lever / wheel (vertical = CLOSED across pipe; horizontal = OPEN aligned with flow!)
      const wheelG = sv("g", { style: "transition: transform 240ms cubic-bezier(.22,1.2,.36,1)" }, vg);
      sv("circle", { cx: 0, cy: 0, r: 23, fill: "none", stroke: "#231205", "stroke-width": "6.5" }, wheelG);
      sv("circle", { cx: 0, cy: 0, r: 23, fill: "none", stroke: "#d9a34c", "stroke-width": "3.4" }, wheelG);
      // Heavy forged cross-bar lever (vertical when closed, turns 90 deg horizontal when open!)
      sv("rect", { x: -4.5, y: -27, width: 9, height: 54, rx: 4, fill: "#f4ce7c", stroke: "#2b1605", "stroke-width": "1.6" }, wheelG);
      sv("circle", { cx: 0, cy: 0, r: 7, fill: "#ffe29c", stroke: "#2b1605", "stroke-width": "1.6" }, wheelG);

      // High-contrast crisp state badge pill below valve (visible & legible at 360px!)
      const pillBg = sv("rect", {
        x: -26, y: 29, width: 52, height: 22, rx: 5,
        fill: "rgba(18,13,9,0.92)", stroke: "#8a622a", "stroke-width": "1.3"
      }, vg);
      const badgeEl = sv("text", {
        x: 0, y: 45, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "14", "font-weight": "700",
        fill: "#d4c3a4"
      }, vg);
      badgeEl.textContent = "✕";

      const activate = () => toggleValve(v.e);
      vg.addEventListener("click", activate);
      vg.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); activate(); }
      });

      v.rootEl = vg;
      v.wheelG = wheelG;
      v.glowEl = glowEl;
      v.pillBg = pillBg;
      v.badgeEl = badgeEl;
      v.vx = vx;
      v.vy = vy;
    });
  }

  /* ==================== INTERACTION & ANIMATION ==================== */
  function syncBarrelVisuals() {
    for (let i = 0; i < puzzle.n; i++) {
      const ref = barrelRefs[i];
      const d = Math.max(0, Math.min(CAP, visDepths[i]));
      const hPx = d * ref.unitPx;
      const topY = ref.innerBot - hPx;
      ref.wineRect.setAttribute("y", topY.toFixed(1));
      ref.wineRect.setAttribute("height", hPx.toFixed(1));
      ref.meniscusLine.setAttribute("y", (topY - 1.5).toFixed(1));
      ref.meniscusLine.setAttribute("opacity", d > 0.05 ? "0.78" : "0");

      const matched = Math.abs(curDepths[i] - puzzle.targets[i]) <= EPS && Math.abs(visDepths[i] - curDepths[i]) < 0.12;
      ref.matchGlow.setAttribute("opacity", matched ? "0.85" : "0");
      ref.checkBadge.setAttribute("opacity", matched ? "1" : "0");
    }
  }

  function syncValveVisuals() {
    valveGeom.forEach(v => {
      const isOpen = Boolean(openMask & (1 << v.e));
      // 90° aligns lever horizontally with pipe (OPEN); 0° stands perpendicular across pipe (CLOSED)!
      v.wheelG.setAttribute("transform", isOpen ? "rotate(90)" : "rotate(0)");
      v.glowEl.setAttribute("opacity", isOpen ? "0.95" : "0");
      v.pillBg.setAttribute("stroke", isOpen ? "#f6d484" : "#8a622a");
      v.pillBg.setAttribute("fill", isOpen ? "rgba(74,44,14,0.92)" : "rgba(18,13,9,0.92)");
      v.badgeEl.textContent = isOpen ? "⇄" : "✕";
      v.badgeEl.setAttribute("fill", isOpen ? "#ffe8a4" : "#b8a68a");
      v.rootEl.setAttribute("aria-label", `Torneira entre pipa ${v.a + 1} e pipa ${v.b + 1} — ${isOpen ? "aberta" : "fechada"}`);
    });
  }

  function toggleValve(e) {
    if (won) return;
    const prevDepths = curDepths.slice();
    openMask ^= (1 << e);
    const opening = Boolean(openMask & (1 << e));
    moves++;

    if (opening) {
      curDepths = applyOpenValves(curDepths, puzzle.areas, puzzle.bases, puzzle.pipes, openMask);
      foley.waterSplash();
      // Spawn visual flow surge pulses along pipes that changed levels
      const v = valveGeom[e];
      const deltaA = curDepths[v.a] - prevDepths[v.a];
      if (Math.abs(deltaA) > 0.05) {
        for (let k = 0; k < 6; k++) {
          pipeFlows.push({
            e,
            dir: deltaA < 0 ? 1 : -1, // 1 = left->right, -1 = right->left
            t: -k * 0.12,
            life: 1.0
          });
        }
      }
    } else {
      foley.bronzeClink(0.92);
    }

    if (prefersReducedMotion()) {
      visDepths = curDepths.slice();
      syncBarrelVisuals();
      drawCanvas(0);
    }
    syncValveVisuals();
    evaluateState(opening, e);
  }

  function evaluateState(justOpened, valveIdx) {
    let matchedCount = 0;
    for (let i = 0; i < puzzle.n; i++) {
      if (Math.abs(curDepths[i] - puzzle.targets[i]) <= EPS) matchedCount++;
    }
    $("pip-stat").textContent = `Na marca: ${matchedCount}/${puzzle.n} · Toques: ${moves}`;
    CORE.setPuzzleStats("pipas", { touches: moves, hints: hintsShown });

    if (matchedCount === puzzle.n) {
      won = true;
      markSolved("pipas");
      setStatus("pip-status", "ok", "Todas as pipas estabilizaram exatamente na marca riscada na madeira!");
      renderVictory(
        "pip-victory",
        "pipas",
        "Pipas Niveladas na Marca!",
        `Em ${moves} ${moves === 1 ? "toque" : "toques"}, você equalizou os vasos comunicantes respeitando a largura e a altura de cada pipa até o vinho parar em todas as marcas.`,
        resetPuzzle,
        { touches: moves, hints: hintsShown }
      );
      return;
    }

    if (justOpened != null) {
      const v = valveGeom[valveIdx];
      if (justOpened) {
        setStatus("pip-status", "info", `Torneira ${v.a + 1}–${v.b + 1} aberta: o vinho se equilibra na mesma altura. Toque de novo para fechar e travar o nível.`);
      } else {
        setStatus("pip-status", "info", `Torneira ${v.a + 1}–${v.b + 1} fechada. ${matchedCount} de ${puzzle.n} pipas na marca.`);
      }
    } else {
      setStatus("pip-status", "info", "Toque numa torneira para abrir ou fechar a passagem. Pipa larga muda pouco; pipa estreita muda muito.");
    }
  }

  function drawCanvas(dt) {
    ctx.clearRect(0, 0, 960, 620);
    elapsed += dt;

    // 1. Soft candle flicker light pools on top wall
    const flk = 0.88 + 0.08 * Math.sin(elapsed * 6.5) + 0.04 * Math.sin(elapsed * 13.1);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    [130, 480, 830].forEach((sx, idx) => {
      const f = flk + Math.sin(elapsed * 8.2 + idx * 2) * 0.05;
      const g = ctx.createRadialGradient(sx, 108, 4, sx, 108, 86 * f);
      g.addColorStop(0, `rgba(255,214,120,${(0.22 * f).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(232,140,46,${(0.08 * f).toFixed(3)})`);
      g.addColorStop(1, "rgba(200,90,20,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, 108, 86 * f, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // 2. Smooth wine bubbles rising inside each sight-glass
    for (const bb of bubbles) {
      const b = barrelGeom[bb.barrel];
      if (!b) continue;
      const d = visDepths[bb.barrel] || 0;
      if (d < 0.6) continue;
      if (!prefersReducedMotion()) {
        bb.u += bb.speed * dt;
        if (bb.u > 1) bb.u -= 1;
      }
      const hPx = d * b.unitPx;
      const bx = b.cx + bb.off * 0.55;
      const by = b.innerBot - bb.u * (hPx - 6);
      const alpha = Math.sin(bb.u * Math.PI) * 0.48;
      ctx.fillStyle = `rgba(255,190,200,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(bx, by, bb.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Animated glowing wine-flow beads surging through active connecting pipes
    for (let i = pipeFlows.length - 1; i >= 0; i--) {
      const pf = pipeFlows[i];
      pf.t += dt * 1.45;
      if (pf.t > 1) {
        pipeFlows.splice(i, 1);
        continue;
      }
      if (pf.t < 0) continue;
      const v = valveGeom[pf.e];
      if (!v) continue;
      const frac = pf.dir === 1 ? pf.t : 1 - pf.t;
      const px = v.x1 + (v.x2 - v.x1) * frac;
      const py = v.ya + (v.yb - v.ya) * frac;
      const a = Math.sin(pf.t * Math.PI) * 0.85;
      ctx.fillStyle = `rgba(255,148,168,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function tick(ts) {
    if (!tabActive) { rafId = 0; return; }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    // Smooth slow communicating-vessels liquid motion (~0.8s settle)
    let dirty = false;
    for (let i = 0; i < curDepths.length; i++) {
      const diff = curDepths[i] - visDepths[i];
      if (Math.abs(diff) > 0.005) {
        visDepths[i] += diff * Math.min(1, dt * 4.8);
        dirty = true;
      } else if (visDepths[i] !== curDepths[i]) {
        visDepths[i] = curDepths[i];
        dirty = true;
      }
    }
    if (dirty) syncBarrelVisuals();
    drawCanvas(dt);

    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (prefersReducedMotion()) {
      visDepths = curDepths.slice();
      syncBarrelVisuals();
      drawCanvas(0);
      return;
    }
    if (!rafId && tabActive) {
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  function stopLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  /* ==================== LIFECYCLE & CONTROLS ==================== */
  function applyConfig(cfg, playSound = false) {
    activeCfg = cfg;
    puzzle = generatePipasConfig(cfg.seed, cfg.nivel);
    curDepths = puzzle.initDepths.slice();
    visDepths = puzzle.initDepths.slice();
    openMask = 0;
    moves = 0;
    won = false;
    hintsShown = cfg.dica ? 1 : 0;
    pipeFlows.length = 0;

    computeLayout(puzzle);
    buildScene();
    syncBarrelVisuals();
    syncValveVisuals();

    const vBox = $("pip-victory");
    if (vBox) { vBox.hidden = true; vBox.replaceChildren(); }
    renderHints("pip-hints", "pip-hint", puzzle.hints, hintsShown);
    evaluateState(null, -1);
    if (playSound) foley.waterSplash();
    if (prefersReducedMotion()) drawCanvas(0);
  }

  function resetPuzzle() {
    applyConfig(activeCfg, true);
  }

  const btnRefill = $("pip-refill");
  if (btnRefill) btnRefill.addEventListener("click", resetPuzzle);

  const btnHint = $("pip-hint");
  if (btnHint) {
    btnHint.addEventListener("click", () => {
      if (hintsShown >= puzzle.hints.length) return;
      hintsShown++;
      foley.paperLift();
      // Dynamic Hint 3 checks current state live via solver!
      const liveHints = puzzle.hints.slice();
      if (hintsShown === 3 && !won) {
        const livePath = solvePipasBFS(curDepths, puzzle.targets, puzzle.areas, puzzle.bases, puzzle.pipes, openMask, 2400);
        if (livePath && livePath.length > 0) {
          const e = livePath[0];
          const isOpen = Boolean(openMask & (1 << e));
          liveHints[2] = `${isOpen ? "Feche" : "Abra"} agora a torneira entre as pipas ${e + 1} e ${e + 2} (faltam ${livePath.length} ${livePath.length === 1 ? "passo" : "passos"}).`;
        } else {
          liveHints[2] = `Deste estado atual não dá mais para alcançar todas as marcas. Toque em "Encher de novo" e comece abrindo a torneira entre as pipas ${puzzle.hints[2].match(/\d+ e \d+/)?.[0] || "1 e 2"}.`;
        }
      }
      renderHints("pip-hints", "pip-hint", liveHints, hintsShown);
    });
  }

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__.pipas = (seed, nivel) => {
      const g = generatePipasConfig(seed, nivel);
      const path = solvePipasBFS(g.initDepths, g.targets, g.areas, g.bases, g.pipes, 0, 3200);
      return {
        ok: Boolean(path && path.length >= 2 && g.hints.length === 3),
        sig: `${g.n}|${g.areas.join(",")}|${g.bases.join(",")}|${path ? path.length : -1}`
      };
    };
  }

  registerConfigHook("pipas", cfg => applyConfig(cfg, false));
  applyConfig(getConfig("pipas"), false);

  registerTabHook("pipas", isActive => {
    tabActive = isActive;
    if (isActive) startLoop();
    else stopLoop();
  });
})();
