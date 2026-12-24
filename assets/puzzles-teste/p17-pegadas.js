/* Puzzle 17 — As Pegadas (Improviso · Rastreio Forense)
 * Top-down ground patch with 3 (N1), 4 (N2), or 5 (N3) crossing footprint trails.
 * Supports 3 themes: lama, neve, areia.
 * Never depends on color alone: each trail has a unique boot sole shape + tread pattern
 * + symbol emblem. Exact topological-sort solver verifies unique passage order from
 * rendered crossings. Unmistakable forensic cues for: peso (deep rim), mancava (short-long
 * stride + scuff), voltou (turnaround double prints), costas (N3: deeper toe than heel).
 */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, foley, markSolved, setStatus, renderHints, renderVictory, registerConfigHook, getConfig, mulberry32, hashSeed } = CORE;

  const svg = $("peg-svg");
  const tableBox = $("peg-table");
  if (!svg || !tableBox) return;

  const THEMES = {
    lama: {
      kicker: "Improviso · Rastreio na Lama",
      brief: "Trecho de lama fresca visto de cima. Toque num cruzamento para abrir a lupa e descobrir quem passou por cima.",
      base0: "#7a5b3e", base1: "#5c422a", base2: "#3b2817",
      grain: "#997654", rimLight: "#bfa07c",
      depressFill: "#24160b", depressDeep: "#0e0703",
      treadHi: "#d4b48c",
      highlightStroke: "#ffe296"
    },
    neve: {
      kicker: "Improviso · Rastreio na Neve",
      brief: "Trecho de neve fofa visto de cima. Toque num cruzamento para abrir a lupa e ler a ordem das pegadas.",
      base0: "#dde6ef", base1: "#bcc9d7", base2: "#8fa2b8",
      grain: "#f4f8fc", rimLight: "#ffffff",
      depressFill: "#586f87", depressDeep: "#2c3f54",
      treadHi: "#e8f2fa",
      highlightStroke: "#b86b18"
    },
    areia: {
      kicker: "Improviso · Rastreio na Areia",
      brief: "Trecho de areia fina visto de cima. Toque num cruzamento para ampliar na lupa e deduzir ordem e marcas.",
      base0: "#d9b87c", base1: "#bc9659", base2: "#916f39",
      grain: "#eed6a6", rimLight: "#f8e6bd",
      depressFill: "#6b4d20", depressDeep: "#3d280b",
      treadHi: "#f3daa8",
      highlightStroke: "#244d5c"
    }
  };

  // 5 diegetic non-color boot sole types (warm antique parchment/bronze stakes — ZERO pastel neon!)
  const SOLE_TYPES = [
    { id: "lisa",     name: "Bota Lisa",    sym: "◆", stake: "#c99648" },
    { id: "cravos",   name: "Com Cravos",   sym: "❖", stake: "#7a9e8c" },
    { id: "tiras",    name: "De Tiras",     sym: "☰", stake: "#b86b42" },
    { id: "quadrada", name: "Bico Largo",   sym: "■", stake: "#7d889c" },
    { id: "espinha",  name: "Em Espinha",   sym: "❮", stake: "#9c7288" }
  ];

  const TRAIT_META = {
    "":        { label: "Pista...", short: "?" },
    peso:      { label: "Carregava peso", short: "Peso" },
    mancava:   { label: "Mancava", short: "Mancava" },
    voltou:    { label: "Voltou", short: "Voltou" },
    normal:    { label: "Passo firme", short: "Firme" },
    costas:    { label: "Andou de costas", short: "De costas" }
  };

  /* ==================== UNIQUE-ORDER TOPOLOGICAL SOLVER ==================== */
  // Verifies that directed edges (older -> newer) from rendered crossings uniquely
  // determine a single total ordering of all N trails!
  function verifyUniqueTopoOrder(n, edges) {
    const indeg = new Array(n).fill(0);
    const adj = Array.from({ length: n }, () => new Set());
    for (const [u, v] of edges) {
      if (u === v || adj[u].has(v)) continue;
      adj[u].add(v);
      indeg[v]++;
    }
    const order = [];
    for (let step = 0; step < n; step++) {
      const zeros = [];
      for (let i = 0; i < n; i++) {
        if (indeg[i] === 0 && !order.includes(i)) zeros.push(i);
      }
      if (zeros.length !== 1) return null; // Not uniquely determined!
      const u = zeros[0];
      order.push(u);
      for (const v of adj[u]) indeg[v]--;
    }
    return order;
  }

  /* ==================== GEOMETRY HELPERS ==================== */
  function lineIntersect(a1, a2, b1, b2) {
    const d = (a1.x - a2.x) * (b1.y - b2.y) - (a1.y - a2.y) * (b1.x - b2.x);
    if (Math.abs(d) < 1e-6) return null;
    const t = ((a1.x - b1.x) * (b1.y - b2.y) - (a1.y - b1.y) * (b1.x - b2.x)) / d;
    const u = -((a1.x - a2.x) * (a1.y - b1.y) - (a1.y - a2.y) * (a1.x - b1.x)) / d;
    if (t > 0.06 && t < 0.94 && u > 0.06 && u < 0.94) {
      return { x: a1.x + t * (a2.x - a1.x), y: a1.y + t * (a2.y - a1.y), t, u };
    }
    return null;
  }

  function extendLineToBox(p1, p2, minX, maxX, minY, maxY) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const ts = [];
    if (Math.abs(ux) > 1e-5) {
      ts.push((minX - p1.x) / ux, (maxX - p1.x) / ux);
    }
    if (Math.abs(uy) > 1e-5) {
      ts.push((minY - p1.y) / uy, (maxY - p1.y) / uy);
    }
    const pts = ts
      .map(t => ({ t, x: p1.x + ux * t, y: p1.y + uy * t }))
      .filter(p => p.x >= minX - 1 && p.x <= maxX + 1 && p.y >= minY - 1 && p.y <= maxY + 1)
      .sort((a, b) => a.t - b.t);
    if (pts.length < 2) return [p1, p2];
    return [pts[0], pts[pts.length - 1]];
  }

  /* ==================== SEEDED GENERATOR + TOPO VERIFIER ==================== */
  function generatePegadasConfig(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `pegadas:n${nivel}`));
    const n = nivel === 1 ? 3 : nivel === 2 ? 4 : 5;

    const traitsPool = nivel === 1
      ? ["peso", "mancava", "voltou"]
      : nivel === 2
        ? ["peso", "mancava", "voltou", "normal"]
        : ["peso", "mancava", "voltou", "costas", "normal"];

    // Shuffle soles, passage order (rank 0..n-1), and traits deterministically
    const shuffle = arr => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };

    const soles = shuffle(SOLE_TYPES).slice(0, n);
    const ranks = shuffle(Array.from({ length: n }, (_, i) => i)); // ranks[trailIdx] = 0..n-1 (0 = 1º)
    const traits = shuffle(traitsPool);

    // Build N-1 clean interior crossing anchors spaced left-to-right so rank k and rank k+1 ALWAYS intersect!
    const xPad = 165;
    const xStep = n > 2 ? (960 - 2 * xPad) / (n - 2) : 0;
    const anchors = [];
    for (let k = 0; k < n - 1; k++) {
      const ax = n === 3
        ? (k === 0 ? 310 : 650)
        : Math.round(xPad + k * xStep + (rng() - 0.5) * 26);
      const ay = Math.round((k % 2 === 0 ? 195 : 345) + (rng() - 0.5) * 44);
      anchors.push({ x: ax, y: ay });
    }

    // Build geometric line segment [start, end] for each rank r = 0..n-1
    // Rank 0 passes through anchors[0]; Rank r (1..n-2) connects anchors[r-1] and anchors[r];
    // Rank n-1 passes through anchors[n-2].
    const rankLines = new Array(n);
    for (let r = 0; r < n; r++) {
      let pA, pB;
      if (r === 0) {
        const a0 = anchors[0];
        const ang = (rng() < 0.5 ? -0.95 : 0.95) + (rng() - 0.5) * 0.25;
        pA = { x: a0.x - Math.cos(ang) * 140, y: a0.y - Math.sin(ang) * 140 };
        pB = { x: a0.x + Math.cos(ang) * 140, y: a0.y + Math.sin(ang) * 140 };
      } else if (r === n - 1) {
        const aLast = anchors[n - 2];
        const prevVec = { x: aLast.x - (anchors[n - 3]?.x ?? aLast.x - 120), y: aLast.y - (anchors[n - 3]?.y ?? aLast.y + 80) };
        const baseAng = Math.atan2(prevVec.y, prevVec.x);
        const ang = baseAng + (rng() < 0.5 ? 1.25 : -1.25);
        pA = { x: aLast.x - Math.cos(ang) * 140, y: aLast.y - Math.sin(ang) * 140 };
        pB = { x: aLast.x + Math.cos(ang) * 140, y: aLast.y + Math.sin(ang) * 140 };
      } else {
        pA = anchors[r - 1];
        pB = anchors[r];
      }
      const [s, e] = extendLineToBox(pA, pB, 42, 918, 42, 498);
      // Randomly flip travel direction for variety
      rankLines[r] = rng() < 0.5 ? { start: s, end: e } : { start: e, end: s };
    }

    const trails = Array.from({ length: n }, (_, i) => {
      const rank = ranks[i];
      const line = rankLines[rank];
      return {
        idx: i,
        sole: soles[i],
        rank, // 0 = 1º, 1 = 2º, ..., n-1 = Nº
        trait: traits[i],
        start: line.start,
        end: line.end
      };
    });

    // Compute ALL actual crossings between every pair of trails
    const crossings = [];
    const edges = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const hit = lineIntersect(trails[i].start, trails[i].end, trails[j].start, trails[j].end);
        if (hit) {
          const older = trails[i].rank < trails[j].rank ? i : j;
          const newer = trails[i].rank < trails[j].rank ? j : i;
          crossings.push({ x: hit.x, y: hit.y, older, newer });
          edges.push([older, newer]);
        }
      }
    }

    // Independent topological-sort verification!
    const solvedOrder = verifyUniqueTopoOrder(n, edges);
    if (!solvedOrder) return null;

    const firstTrail = trails[solvedOrder[0]];
    const heavyTrail = trails.find(t => t.trait === "peso");
    const hints = [
      "Toque em qualquer trilha no chão (ou na tabela abaixo) para destacá-la e observar os cruzamentos: a pegada inteira por cima sempre pertence a quem passou DEPOIS.",
      nivel === 3
        ? "Procure os sinais de cada pessoa: Peso = pegada mais funda com borda esmagada; Mancava = passos curto-longo alternados com arrasto; Voltou = fileira dupla em sentidos opostos; De costas = ponta funda e calcanhar raso."
        : "Procure os sinais de cada pessoa: Peso = pegada bem mais funda com borda grossa; Mancava = passos curto-longo alternados com arrasto; Voltou = pegadas indo e voltando lado a lado.",
      `A trilha "${firstTrail.sole.name}" (${firstTrail.sole.sym}) fica por baixo no cruzamento — ela foi a 1ª a passar.${heavyTrail ? ` E "${heavyTrail.sole.name}" (${heavyTrail.sole.sym}) tem as marcas mais fundas (Carregava peso).` : ""}`
    ];

    return { n, traitsPool, trails, crossings, hints };
  }

  /* ==================== STATE ==================== */
  let activeCfg = { seed: 4821, nivel: 2, dica: 0, tema: "lama" };
  let puzzle = null;
  let selectedTrail = -1;
  let loupeCrossingIdx = -1; // interactive 2.2x brass magnifying loupe centered on a crossing!
  let guesses = []; // [{ order: 0..n (0=unset), trait: "" }]
  let checks = 0;
  let hintsShown = 0;
  let won = false;

  /* ==================== HIGH-CONTRAST 3D RECESSED FOOTPRINT DRAWING (+35% SCALE!) ==================== */
  // Draws a single top-down footprint centered at (0,0), pointing toward +X (0 deg)
  function drawSinglePrint(parent, soleId, opts, theme) {
    const { side, deep, backwards, scale = 1.32 } = opts;
    const g = sv("g", { transform: `scale(${scale.toFixed(2)}, ${(side * scale).toFixed(2)})` }, parent);

    const fillMain = deep ? theme.depressDeep : theme.depressFill;
    const rimW = deep ? 5.6 : 3.0;

    // Displaced outer mud/snow/sand ridge lip (sunlit outer edge — physically interrupts & cuts any older print beneath!)
    if (soleId === "quadrada") {
      const d = "M -15,-6.2 L 13,-8.2 L 15.5,0 L 13,8.2 L -15,6.2 Q -18.5,0 -15,-6.2 Z";
      sv("path", { d, fill: theme.base1, stroke: theme.rimLight, "stroke-width": String(rimW), opacity: deep ? "0.95" : "0.86" }, g);
      sv("path", { d, fill: fillMain, stroke: "#0e0804", "stroke-width": deep ? "1.9" : "1.1" }, g);
      // Square heel divider + broad sole ridge
      sv("line", { x1: -4, y1: -6.2, x2: -4, y2: 6.2, stroke: theme.treadHi, "stroke-width": "2.4", opacity: "0.75" }, g);
      sv("rect", { x: 2, y: -4.2, width: 8, height: 8.4, rx: 1, fill: "none", stroke: theme.treadHi, "stroke-width": "1.2", opacity: "0.65" }, g);
    } else {
      const soleD = "M -14,-5.4 C -10,-6.8 -4,-4.6 1,-7.2 C 8.5,-8.8 15.5,-6 16.5,0 C 15.5,6.4 8.5,8.4 1,6.8 C -4,4.4 -10,6.4 -14,5.0 C -17.8,3.4 -17.8,-3.4 -14,-5.4 Z";
      // Solid raised rim backing completely occludes any older print underneath!
      sv("path", { d: soleD, fill: theme.base1, stroke: theme.rimLight, "stroke-width": String(rimW), opacity: deep ? "0.96" : "0.88" }, g);
      // Deep shaded footprint cavity
      sv("path", { d: soleD, fill: fillMain, stroke: "#0e0804", "stroke-width": deep ? "1.9" : "1.1" }, g);

      if (soleId === "cravos") {
        [[-11, -2.6], [-11, 2.6], [-6, 0], [3, -3.6], [3, 3.6], [9, -3.0], [9, 3.0], [12.8, 0]].forEach(([sx, sy]) => {
          sv("circle", { cx: sx, cy: sy, r: 1.65, fill: theme.treadHi, opacity: "0.92" }, g);
        });
      } else if (soleId === "tiras") {
        [-10, -5, 1, 6, 11].forEach(tx => {
          sv("line", { x1: tx, y1: -5.2, x2: tx, y2: 5.2, stroke: theme.treadHi, "stroke-width": "1.6", opacity: "0.85" }, g);
        });
      } else if (soleId === "espinha") {
        [-9, -3, 3, 9].forEach(tx => {
          sv("path", { d: `M ${tx - 2.2},-4.8 L ${tx + 2.8},0 L ${tx - 2.2},4.8`, fill: "none", stroke: theme.treadHi, "stroke-width": "1.65", opacity: "0.9" }, g);
        });
      } else {
        sv("ellipse", { cx: -2, cy: 0, rx: 5, ry: 2.5, fill: theme.base0, opacity: "0.45" }, g);
      }
    }

    // Level 3 "Andou de costas": toe (+X) sinks DARK & DEEP with pushed ridge while heel (-X) stays shallow!
    if (backwards) {
      sv("ellipse", { cx: 8.5, cy: 0, rx: 7.5, ry: 6.2, fill: theme.depressDeep, opacity: "0.88" }, g);
      sv("ellipse", { cx: -10.5, cy: 0, rx: 6.2, ry: 4.8, fill: theme.base0, opacity: "0.6" }, g);
      sv("path", { d: "M 14.5,-5.5 Q 20,0 14.5,5.5", fill: "none", stroke: theme.rimLight, "stroke-width": "2.8", opacity: "0.9" }, g);
    }
  }

  function buildScene() {
    svg.replaceChildren();
    const theme = THEMES[activeCfg.tema] || THEMES.lama;
    const defs = sv("defs", {}, svg);

    // Organic painterly soil / snow / sand terrain noise filter!
    const soilFlt = sv("filter", { id: "peg-soil-grain", x: "0%", y: "0%", width: "100%", height: "100%" }, defs);
    sv("feTurbulence", {
      type: "fractalNoise",
      baseFrequency: activeCfg.tema === "areia" ? "0.02 0.14" : "0.065",
      numOctaves: "4", seed: String(activeCfg.seed % 97 + 3), result: "n"
    }, soilFlt);
    sv("feColorMatrix", {
      type: "matrix",
      values: activeCfg.tema === "neve"
        ? "0 0 0 0 0.45  0 0 0 0 0.56  0 0 0 0 0.68  0 0 0 0.24 0"
        : "0 0 0 0 0.14  0 0 0 0 0.09  0 0 0 0 0.04  0 0 0 0.34 0",
      in: "n", result: "c"
    }, soilFlt);
    sv("feComposite", { in: "c", in2: "SourceGraphic", operator: "atop", result: "o" }, soilFlt);
    const sf = sv("feMerge", {}, soilFlt);
    sv("feMergeNode", { in: "SourceGraphic" }, sf);
    sv("feMergeNode", { in: "o" }, sf);

    const gBg = sv("radialGradient", { id: "peg-ground", cx: "48%", cy: "44%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": theme.base0 }, gBg);
    sv("stop", { offset: "62%", "stop-color": theme.base1 }, gBg);
    sv("stop", { offset: "100%", "stop-color": theme.base2 }, gBg);

    const vig = sv("radialGradient", { id: "peg-vig", cx: "50%", cy: "50%", r: "66%" }, defs);
    sv("stop", { offset: "60%", "stop-color": "#000000", "stop-opacity": "0" }, vig);
    sv("stop", { offset: "100%", "stop-color": "#080604", "stop-opacity": "0.48" }, vig);

    // Master world group (defined so our 2.2x brass magnifying loupe can cleanly <use> and zoom it!)
    const worldG = sv("g", { id: "peg-world-scene" }, svg);

    // 1. Rich Painterly Organic Terrain Patch
    sv("rect", { x: 0, y: 0, width: 960, height: 560, fill: "url(#peg-ground)", filter: "url(#peg-soil-grain)" }, worldG);

    const grRng = mulberry32(hashSeed(activeCfg.seed, `peg-tex:${activeCfg.tema}`));
    const texG = sv("g", { "pointer-events": "none" }, worldG);
    if (activeCfg.tema === "areia") {
      for (let y = 24; y < 540; y += 30) {
        sv("path", {
          d: `M 0,${y} Q 240,${y - 12 + grRng() * 24} 480,${y} T 960,${y}`,
          fill: "none", stroke: theme.rimLight, "stroke-width": "2.6", opacity: "0.34"
        }, texG);
      }
      for (let i = 0; i < 22; i++) {
        sv("circle", { cx: (grRng() * 940 + 10).toFixed(1), cy: (grRng() * 540 + 10).toFixed(1), r: (1.8 + grRng() * 3.2).toFixed(1), fill: "#694d22", opacity: "0.45" }, texG);
      }
    } else if (activeCfg.tema === "lama") {
      // Glossy rainwater mud sheen patches + scattered twigs & pebbles along margins
      for (let i = 0; i < 16; i++) {
        sv("ellipse", {
          cx: (grRng() * 900 + 30).toFixed(1), cy: (grRng() * 500 + 30).toFixed(1),
          rx: (18 + grRng() * 44).toFixed(1), ry: (9 + grRng() * 20).toFixed(1),
          fill: i % 3 === 0 ? "#8e7358" : "#2c1c0f", opacity: i % 3 === 0 ? "0.22" : "0.28"
        }, texG);
      }
      // Small dry autumn leaves & pebbles around border
      for (let i = 0; i < 18; i++) {
        const edgeX = i % 2 === 0 ? (18 + grRng() * 90) : (850 + grRng() * 90);
        const edgeY = 20 + grRng() * 520;
        sv("ellipse", {
          cx: edgeX.toFixed(1), cy: edgeY.toFixed(1),
          rx: (3 + grRng() * 5).toFixed(1), ry: (2 + grRng() * 3).toFixed(1),
          transform: `rotate(${Math.floor(grRng() * 180)} ${edgeX.toFixed(1)} ${edgeY.toFixed(1)})`,
          fill: i % 3 === 0 ? "#7c421d" : "#4a4338", opacity: "0.68"
        }, texG);
      }
    } else {
      // Alpine snow drifts & frost pebbles
      for (let i = 0; i < 14; i++) {
        sv("path", {
          d: `M ${(grRng() * 820).toFixed(1)},${(grRng() * 520 + 20).toFixed(1)} q 65,-16 130,0`,
          fill: "none", stroke: "#ffffff", "stroke-width": "3.2", opacity: "0.45", "stroke-linecap": "round"
        }, texG);
      }
      for (let i = 0; i < 16; i++) {
        sv("circle", { cx: (grRng() * 920 + 20).toFixed(1), cy: (grRng() * 520 + 20).toFixed(1), r: (2 + grRng() * 3.5).toFixed(1), fill: "#6e7e8f", opacity: "0.52" }, texG);
      }
    }

    // Background click clears highlight & closes loupe
    const bgHit = sv("rect", { x: 0, y: 0, width: 960, height: 560, fill: "transparent" }, worldG);
    bgHit.addEventListener("click", () => {
      selectedTrail = -1;
      loupeCrossingIdx = -1;
      buildScene();
      renderTable();
    });

    // 2. Render Trails in STRICT CHRONOLOGICAL ORDER (rank 0 bottom -> rank n-1 TOP!)
    const sortedTrails = puzzle.trails.slice().sort((a, b) => a.rank - b.rank);

    sortedTrails.forEach(tr => {
      const isSel = selectedTrail === tr.idx;
      const dimmed = selectedTrail >= 0 && !isSel;

      const tg = sv("g", {
        cursor: "pointer",
        opacity: dimmed ? "0.32" : "1",
        style: "transition: opacity 180ms ease"
      }, worldG);

      const dx = tr.end.x - tr.start.x;
      const dy = tr.end.y - tr.start.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const nx = -uy, ny = ux;
      const baseAngle = Math.atan2(dy, dx) * 180 / Math.PI;

      if (isSel) {
        sv("line", {
          x1: tr.start.x, y1: tr.start.y, x2: tr.end.x, y2: tr.end.y,
          stroke: theme.highlightStroke, "stroke-width": "2.8", "stroke-dasharray": "7 6", opacity: "0.8"
        }, tg);
      }

      // Generous invisible hit strip
      sv("line", {
        x1: tr.start.x, y1: tr.start.y, x2: tr.end.x, y2: tr.end.y,
        stroke: "transparent", "stroke-width": "52"
      }, tg);

      const isPeso = tr.trait === "peso";
      const isManc = tr.trait === "mancava";
      const isVolt = tr.trait === "voltou";
      const isCost = tr.trait === "costas";

      const myCrossings = puzzle.crossings.filter(c => c.older === tr.idx || c.newer === tr.idx);
      const printDistList = [];

      let d = 38;
      let stepIdx = 0;
      const maxD = isVolt ? len * 0.78 : len - 32;
      while (d < maxD) {
        printDistList.push({ d, stepIdx, dir: 1, latOff: isVolt ? -16 : 0 });
        d += isManc ? ((stepIdx % 2 === 0) ? 34 : 84) : 54;
        stepIdx++;
      }

      myCrossings.forEach(cr => {
        const proj = (cr.x - tr.start.x) * ux + (cr.y - tr.start.y) * uy;
        for (let k = printDistList.length - 1; k >= 0; k--) {
          if (Math.abs(printDistList[k].d - proj) < 28) printDistList.splice(k, 1);
        }
        printDistList.push({ d: proj, stepIdx: 0, dir: 1, latOff: 0, atCrossing: true, cx: cr.x, cy: cr.y });
      });

      if (isVolt) {
        for (let rd = maxD - 20; rd > 36; rd -= 54) {
          printDistList.push({ d: rd, stepIdx: stepIdx++, dir: -1, latOff: 18 });
        }
      }

      printDistList.forEach(p => {
        const side = (p.stepIdx % 2 === 0) ? 1 : -1;
        const footLat = p.atCrossing ? 0 : (side * 10 + p.latOff);
        const px = p.atCrossing ? p.cx : (tr.start.x + ux * p.d + nx * footLat);
        const py = p.atCrossing ? p.cy : (tr.start.y + uy * p.d + ny * footLat);

        let printDeg = baseAngle;
        if (p.dir === -1) printDeg += 180;
        if (isCost) printDeg += 180;

        if (isManc && p.stepIdx % 2 === 1 && !p.atCrossing) {
          sv("line", {
            x1: (px - ux * 28).toFixed(1), y1: (py - uy * 28).toFixed(1),
            x2: (px - ux * 10).toFixed(1), y2: (py - uy * 10).toFixed(1),
            stroke: theme.depressFill, "stroke-width": "6.5", "stroke-linecap": "round", opacity: "0.58"
          }, tg);
        }

        const pg = sv("g", { transform: `translate(${px.toFixed(1)},${py.toFixed(1)}) rotate(${printDeg.toFixed(1)})` }, tg);
        drawSinglePrint(pg, tr.sole.id, {
          side,
          deep: isPeso,
          backwards: isCost,
          scale: isPeso ? 1.52 : 1.32
        }, theme);
      });

      // Diegetic pinned antique-parchment / brass tracker stake near trail entry (ZERO neon rings!)
      const tagX = Math.max(46, Math.min(914, tr.start.x + ux * 20));
      const tagY = Math.max(38, Math.min(522, tr.start.y + uy * 20));
      const tagG = sv("g", { transform: `translate(${tagX.toFixed(1)},${tagY.toFixed(1)})` }, tg);
      // Cast shadow on ground
      sv("rect", { x: -20, y: -18, width: 42, height: 38, rx: 6, fill: "#080503", opacity: "0.55", transform: "translate(3,4)" }, tagG);
      // Parchment & hammered-bronze tracker tag
      sv("rect", {
        x: -20, y: -19, width: 40, height: 38, rx: 5,
        fill: isSel ? "#f6e4bc" : "#d9c296",
        stroke: isSel ? "#4a2406" : "#5e3c16",
        "stroke-width": isSel ? "3" : "2"
      }, tagG);
      // Small brass pinhead securing tag to soil
      sv("circle", { cx: 0, cy: -14, r: 3.4, fill: tr.sole.stake, stroke: "#2b1605", "stroke-width": "1" }, tagG);
      sv("text", {
        x: 0, y: 9, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "20", "font-weight": "700",
        fill: "#241406"
      }, tagG).textContent = tr.sole.sym;

      tg.addEventListener("click", ev => {
        ev.stopPropagation();
        selectedTrail = selectedTrail === tr.idx ? -1 : tr.idx;
        foley.ratchetClick();
        buildScene();
        renderTable();
      });
    });

    // Edge vignette over world scene
    sv("rect", { x: 0, y: 0, width: 960, height: 560, fill: "url(#peg-vig)", "pointer-events": "none" }, worldG);

    // 3. Interactive Crossing Inspection Reticles (tap any crossing to open 2.2x Brass Magnifying Loupe!)
    const overlayG = sv("g", { id: "peg-overlay" }, svg);
    puzzle.crossings.forEach((cr, cIdx) => {
      const cg = sv("g", {
        transform: `translate(${cr.x.toFixed(1)},${cr.y.toFixed(1)})`,
        cursor: "zoom-in",
        role: "button",
        tabindex: "0",
        "aria-label": `Ampliar cruzamento ${cIdx + 1} na lupa`
      }, overlayG);
      sv("circle", { cx: 0, cy: 0, r: 34, fill: "transparent" }, cg);
      sv("circle", {
        cx: 0, cy: 0, r: 26, fill: "none",
        stroke: theme.highlightStroke, "stroke-width": loupeCrossingIdx === cIdx ? "2.6" : "1.6",
        "stroke-dasharray": "5 5", opacity: loupeCrossingIdx === cIdx ? "0.95" : "0.62"
      }, cg);
      cg.addEventListener("click", ev => {
        ev.stopPropagation();
        loupeCrossingIdx = loupeCrossingIdx === cIdx ? -1 : cIdx;
        foley.crystalChime();
        buildScene();
      });
      cg.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault(); ev.stopPropagation();
          loupeCrossingIdx = loupeCrossingIdx === cIdx ? -1 : cIdx;
          buildScene();
        }
      });
    });

    // 4. Interactive 2.2x Antique-Brass Magnifying Loupe over selected crossing (or default top-most crossing if tapped!)
    if (loupeCrossingIdx >= 0 && puzzle.crossings[loupeCrossingIdx]) {
      const cr = puzzle.crossings[loupeCrossingIdx];
      const R = 82;
      const lx = Math.max(R + 18, Math.min(960 - R - 18, cr.x));
      const ly = Math.max(R + 18, Math.min(560 - R - 18, cr.y));
      const zoom = 2.2;

      const cp = sv("clipPath", { id: "peg-loupe-clip" }, defs);
      sv("circle", { cx: lx, cy: ly, r: R }, cp);

      const lg = sv("g", { cursor: "zoom-out" }, overlayG);
      // Heavy cast shadow of brass magnifying lens
      sv("circle", { cx: lx + 6, cy: ly + 9, r: R + 8, fill: "#050403", opacity: "0.62" }, lg);
      // Magnified clone of the ground scene centered on the crossing!
      const magWrap = sv("g", { "clip-path": "url(#peg-loupe-clip)" }, lg);
      sv("use", {
        href: "#peg-world-scene",
        transform: `translate(${(lx - cr.x * zoom).toFixed(1)}, ${(ly - cr.y * zoom).toFixed(1)}) scale(${zoom})`
      }, magWrap);
      // Subtle warm glass lens specular arc
      sv("path", {
        d: `M ${(lx - R * 0.65).toFixed(1)},${(ly - R * 0.35).toFixed(1)} A ${R * 0.78},${R * 0.78} 0 0 1 ${(lx + R * 0.25).toFixed(1)},${(ly - R * 0.72).toFixed(1)}`,
        fill: "none", stroke: "#ffffff", "stroke-width": "4", "stroke-linecap": "round", opacity: "0.35"
      }, lg);
      // Forged brass loupe bezel + handle stub
      sv("circle", { cx: lx, cy: ly, r: R + 5, fill: "none", stroke: "#2b1605", "stroke-width": "12" }, lg);
      sv("circle", { cx: lx, cy: ly, r: R + 5, fill: "none", stroke: "#d9a452", "stroke-width": "7" }, lg);
      sv("circle", { cx: lx, cy: ly, r: R + 1, fill: "none", stroke: "#fff0c4", "stroke-width": "1.6", opacity: "0.7" }, lg);

      lg.addEventListener("click", ev => {
        ev.stopPropagation();
        loupeCrossingIdx = -1;
        foley.ratchetClick();
        buildScene();
      });
    }
  }

  /* ==================== TRACKER PARCHMENT NOTEBOOK (#peg-table) ==================== */
  function renderTable() {
    tableBox.replaceChildren();
    const list = h("div", { style: "display:grid;gap:7px" });

    puzzle.trails.forEach(tr => {
      const g = guesses[tr.idx];
      const isSel = selectedTrail === tr.idx;

      const row = h("div", {
        style: [
          "display:grid",
          "grid-template-columns:minmax(0,1fr) auto auto",
          "gap:6px",
          "align-items:center",
          "padding:5px 7px",
          "border-radius:5px",
          `border:1.5px solid ${isSel ? "#5c3309" : "rgba(92,54,14,.32)"}`,
          `background:${isSel ? "rgba(156,102,36,.24)" : "rgba(255,248,232,.46)"}`
        ].join(";")
      });

      const idBtn = h("button", {
        type: "button",
        style: "min-height:44px;padding:4px 6px;justify-content:flex-start;text-align:left;background:transparent;border-color:transparent;box-shadow:none;font-size:14px;color:#271b0e",
        onclick: () => {
          selectedTrail = selectedTrail === tr.idx ? -1 : tr.idx;
          foley.ratchetClick();
          buildScene();
          renderTable();
        }
      });
      idBtn.append(
        h("span", { style: "display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:4px;background:#3a220a;color:#f6dca0;font-size:14px;margin-right:6px;flex-shrink:0" }, tr.sole.sym),
        h("span", { style: "font-family:Marcellus,Georgia,serif;color:#241406;font-weight:700;font-size:13.5px" }, tr.sole.name)
      );

      const ordBtn = h("button", {
        type: "button",
        style: `min-height:44px;min-width:60px;padding:4px 8px;font-family:Marcellus,Georgia,serif;font-size:13.5px;background:${g.order ? "#482908" : "#efe2c4"};color:${g.order ? "#fff2d0" : "#3a220a"};border:1.5px solid #6b4316;box-shadow:none`,
        "aria-label": `Ordem de passagem de ${tr.sole.name}`,
        onclick: () => {
          if (won) return;
          g.order = (g.order + 1) % (puzzle.n + 1);
          foley.waxStamp();
          renderTable();
          syncHud();
        }
      }, g.order ? `${g.order}º` : "Ordem");

      const traitOpts = ["", ...puzzle.traitsPool];
      const traitBtn = h("button", {
        type: "button",
        style: `min-height:44px;min-width:96px;padding:4px 8px;font-family:Marcellus,Georgia,serif;font-size:13px;background:${g.trait ? "#1d4a3f" : "#efe2c4"};color:${g.trait ? "#ecfff8" : "#3a220a"};border:1.5px solid ${g.trait ? "#2a6959" : "#6b4316"};box-shadow:none`,
        "aria-label": `Característica de ${tr.sole.name}`,
        onclick: () => {
          if (won) return;
          const nextIdx = (traitOpts.indexOf(g.trait) + 1) % traitOpts.length;
          g.trait = traitOpts[nextIdx];
          foley.bronzeClink(1.06);
          renderTable();
          syncHud();
        }
      }, TRAIT_META[g.trait]?.short || "Pista");

      row.append(idBtn, ordBtn, traitBtn);
      list.appendChild(row);
    });

    const tip = h("p", { style: "margin-top:8px;font-size:12.5px;color:#5c3d1b;font-style:italic" }, "Toque num cruzamento no chão para ampliar na lupa (2,2×).");
    tableBox.append(list, tip);
  }

  function syncHud() {
    const filled = guesses.filter(g => g.order > 0 && g.trait !== "").length;
    $("peg-stat").textContent = `Marcadas: ${filled}/${puzzle.n}`;
  }

  function checkAnswers() {
    if (won) return;
    checks++;
    const totalFields = puzzle.n * 2;
    let correctCount = 0;

    puzzle.trails.forEach(tr => {
      const g = guesses[tr.idx];
      if (g.order === tr.rank + 1) correctCount++;
      if (g.trait === tr.trait) correctCount++;
    });

    if (correctCount === totalFields) {
      won = true;
      markSolved("pegadas");
      setStatus("peg-status", "ok", "Todas as ordens de passagem e marcas estão certas! Rastreio completo.");
      const summary = puzzle.trails
        .slice()
        .sort((a, b) => a.rank - b.rank)
        .map(t => `${t.rank + 1}º ${t.sole.name} (${TRAIT_META[t.trait].label})`)
        .join(" · ");
      renderVictory(
        "peg-victory",
        "pegadas",
        "Rastro Decifrado!",
        `Você identificou corretamente a ordem exata e o comportamento de todas as ${puzzle.n} trilhas.\n${summary}.`,
        resetPuzzle,
        { hints: hintsShown }
      );
    } else {
      foley.stoneThud();
      // Master rule: tell ONLY how many answers are right, WITHOUT revealing which ones!
      setStatus(
        "peg-status",
        "warn",
        `${correctCount} de ${totalFields} respostas estão certas. Toque numa trilha no chão para conferir os cruzamentos e a forma das pegadas.`
      );
    }
  }

  /* ==================== LIFECYCLE & CONTROLS ==================== */
  function applyConfig(cfg, playSound = false) {
    activeCfg = cfg;
    puzzle = generatePegadasConfig(cfg.seed, cfg.nivel);
    selectedTrail = -1;
    loupeCrossingIdx = -1;
    guesses = Array.from({ length: puzzle.n }, () => ({ order: 0, trait: "" }));
    checks = 0;
    won = false;
    hintsShown = cfg.dica ? 1 : 0;

    const theme = THEMES[cfg.tema] || THEMES.lama;
    const kEl = $("peg-kicker");
    const bEl = $("peg-brief");
    if (kEl) kEl.textContent = theme.kicker;
    if (bEl) bEl.textContent = theme.brief;

    buildScene();
    renderTable();
    syncHud();

    const vBox = $("peg-victory");
    if (vBox) { vBox.hidden = true; vBox.replaceChildren(); }
    renderHints("peg-hints", "peg-hint", puzzle.hints, hintsShown);
    setStatus("peg-status", "info", "Toque numa trilha no chão para destacá-la. Depois marque a ordem (1º em diante) e a pista de cada uma.");
    if (playSound) foley.paperLift();
  }

  function resetPuzzle() {
    applyConfig(activeCfg, true);
  }

  const btnCheck = $("peg-check");
  if (btnCheck) btnCheck.addEventListener("click", checkAnswers);

  const btnClear = $("peg-clear");
  if (btnClear) {
    btnClear.addEventListener("click", () => {
      if (won) return;
      guesses.forEach(g => { g.order = 0; g.trait = ""; });
      foley.stoneGrind();
      renderTable();
      syncHud();
      setStatus("peg-status", "info", "Marcas limpas. Recomece observando qual pegada está por cima nos cruzamentos.");
    });
  }

  const btnHint = $("peg-hint");
  if (btnHint) {
    btnHint.addEventListener("click", () => {
      if (hintsShown >= puzzle.hints.length) return;
      hintsShown++;
      foley.paperLift();
      renderHints("peg-hints", "peg-hint", puzzle.hints, hintsShown);
    });
  }

  const btnReset = $("peg-reset");
  if (btnReset) btnReset.addEventListener("click", resetPuzzle);

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__.pegadas = (seed, nivel) => {
      const g = generatePegadasConfig(seed, nivel);
      if (!g) return { ok: false, sig: "null" };
      const edges = g.crossings.map(c => [c.older, c.newer]);
      const topo = verifyUniqueTopoOrder(g.n, edges);
      return {
        ok: Boolean(topo && topo.length === g.n && g.hints.length === 3),
        sig: `${g.n}|${topo ? topo.join(",") : "fail"}|cross=${g.crossings.length}`
      };
    };
  }

  registerConfigHook("pegadas", cfg => applyConfig(cfg, false));
  applyConfig(getConfig("pegadas"), false);
})();
