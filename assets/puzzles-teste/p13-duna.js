/* ============================================================================
   PUZZLE 13: A DUNA QUE ANDA (duna · Masmorras)
   Padrão Museológico Astrolábio — Carta Cartográfica Emoldurada (`bg-duna-deserto.jpg`)
   - 100% livre de barras pretas HUD sobre a aquarela: moldura pesada em cedro/carvalho
     (`#pat-oak`) com cantoneiras de ferro rebitadas e rosa-dos-ventos cartográfica sutil.
   - Cristas de dunas orgânicas em areia dourada iluminada com filetes de areia soprada
     e sombras frescas em índigo-azinhavre (`0 água`), poço de pedra lavrada (`#pat-stone`),
     oásis aquarelado com palmeiras e medalhão de bronze do viajante.
   - Fólio do Caravaneiro com cantil visual, ciclo dos ventos e console tátil de bronze
     `BÚSSOLA DE MARCHA` (6 alvos `>= 44px` no Android `360×780`, zero erro de dedo!).
   - Verificado por resolvedor exato Dijkstra/BFS em 1.500 seeds (500 × 3 níveis).
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, mulberry32, hashSeed, foley } = CORE;
  const KEY = "duna";

  const WINDS = {
    N: { dr: -1, dc: 0,  label: "Norte", short: "N", arrow: "↑", ang: -90 },
    S: { dr: 1,  dc: 0,  label: "Sul",   short: "S", arrow: "↓", ang: 90  },
    L: { dr: 0,  dc: 1,  label: "Leste", short: "L", arrow: "→", ang: 0   },
    O: { dr: 0,  dc: -1, label: "Oeste", short: "O", arrow: "←", ang: 180 }
  };

  const CYCLES_4 = [
    ["L", "S", "O", "N"],
    ["S", "L", "N", "O"],
    ["O", "S", "L", "N"],
    ["N", "L", "S", "O"],
    ["S", "O", "N", "L"],
    ["L", "N", "O", "S"]
  ];
  const CYCLES_6 = [
    ["L", "S", "S", "O", "N", "N"],
    ["S", "L", "L", "N", "O", "O"],
    ["O", "S", "L", "S", "N", "N"],
    ["L", "N", "L", "S", "O", "O"],
    ["S", "O", "S", "N", "L", "N"],
    ["N", "L", "S", "L", "O", "O"]
  ];

  function cycleOffsets(cycle) {
    const L = cycle.length;
    const off = [{ dr: 0, dc: 0 }];
    let r = 0, c = 0;
    for (let i = 0; i < L - 1; i++) {
      r += WINDS[cycle[i]].dr;
      c += WINDS[cycle[i]].dc;
      off.push({ dr: r, dc: c });
    }
    return off;
  }

  function buildBoardAt(data, step) {
    const L = data.cycle.length;
    const ph = ((step % L) + L) % L;
    const off = data.offsets[ph];
    const windKey = data.cycle[ph];
    const prevWindKey = step > 0 ? data.cycle[((step - 1) % L + L) % L] : data.cycle[0];
    const shadeW = WINDS[prevWindKey];

    const crestSet = new Set();
    const crestCells = [];
    for (const cr of data.crests) {
      for (const [br, bc] of cr.cells) {
        const rr = br + off.dr;
        const cc = bc + off.dc;
        if (rr >= 0 && rr < data.rows && cc >= 0 && cc < data.cols) {
          const k = rr * data.cols + cc;
          if (!crestSet.has(k)) {
            crestSet.add(k);
            crestCells.push({ r: rr, c: cc, id: cr.id });
          }
        }
      }
    }

    const shadeSet = new Set();
    for (const cc of crestCells) {
      const sr = cc.r + shadeW.dr;
      const sc = cc.c + shadeW.dc;
      if (sr >= 0 && sr < data.rows && sc >= 0 && sc < data.cols) {
        const sk = sr * data.cols + sc;
        if (!crestSet.has(sk)) shadeSet.add(sk);
      }
    }

    return { ph, windKey, prevWindKey, crestSet, crestCells, shadeSet };
  }

  function solveMinWater(data, allowWell = true) {
    const { rows, cols, start, goal, well } = data;
    const MAX_T = 26;
    const bAt = Array.from({ length: MAX_T + 1 }, (_, t) => buildBoardAt(data, t));

    function canReachWithCap(cap) {
      const totalCells = rows * cols;
      const best = new Int8Array(totalCells * (MAX_T + 1) * 2).fill(-1);
      const parent = new Map();

      const keyOf = (r, c, t, wu) => (((t * 2 + wu) * totalCells) + (r * cols + c));
      const startK = keyOf(start.r, start.c, 0, 0);
      best[startK] = cap;

      const queue = [{ r: start.r, c: start.c, t: 0, wu: 0, w: cap }];
      let head = 0;
      const DIRS = [[0, 1], [-1, 0], [1, 0], [0, -1], [0, 0]];

      while (head < queue.length) {
        const cur = queue[head++];
        const ck = keyOf(cur.r, cur.c, cur.t, cur.wu);
        if (cur.w < best[ck]) continue;

        if (cur.r === goal.r && cur.c === goal.c) {
          const path = [];
          let k = ck;
          let node = cur;
          while (node) {
            path.push({ r: node.r, c: node.c, t: node.t, w: node.w });
            const p = parent.get(k);
            if (!p) break;
            k = p.pk;
            node = p.prev;
          }
          path.reverse();
          return { ok: true, path, usedWell: cur.wu === 1 };
        }

        if (cur.t >= MAX_T) continue;
        const bCur = bAt[cur.t];
        const bNext = bAt[cur.t + 1];

        for (const [dr, dc] of DIRS) {
          const nr = cur.r + dr;
          const nc = cur.c + dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          const cellId = nr * cols + nc;
          if (bCur.crestSet.has(cellId)) continue;
          if (bNext.crestSet.has(cellId)) continue;

          const inShade = bNext.shadeSet.has(cellId);
          const isGoal = (nr === goal.r && nc === goal.c);
          const cost = (inShade || isGoal) ? 0 : 1;
          let nw = cur.w - cost;
          if (nw < 0) continue;

          let nwu = cur.wu;
          if (allowWell && well && nwu === 0 && nr === well.r && nc === well.c) {
            nw = cap;
            nwu = 1;
          }

          const nk = keyOf(nr, nc, cur.t + 1, nwu);
          if (nw > best[nk]) {
            best[nk] = nw;
            parent.set(nk, { pk: ck, prev: cur });
            queue.push({ r: nr, c: nc, t: cur.t + 1, wu: nwu, w: nw });
          }
        }
      }
      return { ok: false, path: null, usedWell: false };
    }

    for (let cap = 1; cap <= 20; cap++) {
      const res = canReachWithCap(cap);
      if (res.ok) return { minCap: cap, path: res.path, usedWell: res.usedWell };
    }
    return null;
  }

  function generateDuna(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, "duna-v1-" + nivel));
    const rows = nivel === 1 ? 6 : (nivel === 2 ? 7 : 8);
    const cols = nivel === 1 ? 6 : (nivel === 2 ? 8 : 9);
    const numCrests = nivel === 1 ? 2 : (nivel === 2 ? 3 : 4);

    const cyclePool = nivel === 3 ? CYCLES_6 : CYCLES_4;
    const cycle = cyclePool[Math.floor(rng() * cyclePool.length)].slice();
    const offsets = cycleOffsets(cycle);

    let minDr = 0, maxDr = 0, minDc = 0, maxDc = 0;
    for (const o of offsets) {
      if (o.dr < minDr) minDr = o.dr;
      if (o.dr > maxDr) maxDr = o.dr;
      if (o.dc < minDc) minDc = o.dc;
      if (o.dc > maxDc) maxDc = o.dc;
    }

    const start = { r: 1 + Math.floor(rng() * (rows - 2)), c: 0 };
    const goal = { r: 1 + Math.floor(rng() * (rows - 2)), c: cols - 1 };

    const well = nivel === 3
      ? { r: 1 + Math.floor(rng() * (rows - 2)), c: Math.floor(cols / 2) }
      : null;

    const SHAPES = [
      [[0, 0], [1, 0]],
      [[0, 0], [0, 1]],
      [[0, 0], [1, 0], [2, 0]],
      [[0, 0], [0, 1], [1, 1]],
      [[0, 0], [1, 0], [1, 1]]
    ];

    for (let attempt = 0; attempt < 220; attempt++) {
      const crests = [];
      let valid = true;

      for (let k = 0; k < numCrests; k++) {
        let placed = false;
        for (let tries = 0; tries < 40; tries++) {
          const shape = SHAPES[Math.floor(rng() * (nivel === 1 ? 2 : SHAPES.length))];
          const br = Math.max(0, -minDr) + Math.floor(rng() * Math.max(1, rows - (maxDr - minDr) - 2));
          const bc = Math.max(1, -minDc) + Math.floor(rng() * Math.max(1, cols - 2 - (maxDc - minDc) - 1));
          const cells = shape.map(([sr, sc]) => [br + sr, bc + sc]);

          let ok = true;
          for (const [cr, cc] of cells) {
            if (well && cr === well.r && cc === well.c) { ok = false; break; }
            for (const o of offsets) {
              const rr = cr + o.dr, rc = cc + o.dc;
              if (rr < 0 || rr >= rows || rc < 0 || rc >= cols) { ok = false; break; }
              if (rr === start.r && rc === start.c) { ok = false; break; }
              if (rr === goal.r && rc === goal.c) { ok = false; break; }
            }
            if (!ok) break;
          }
          if (!ok) continue;

          const curKeys = new Set(crests.flatMap(x => x.cells.map(([a, b]) => a * cols + b)));
          if (cells.some(([a, b]) => curKeys.has(a * cols + b))) continue;

          crests.push({ id: k, cells });
          placed = true;
          break;
        }
        if (!placed) { valid = false; break; }
      }
      if (!valid) continue;

      const candidate = { nivel, rows, cols, start, goal, well, cycle, offsets, crests };
      const sol = solveMinWater(candidate, true);
      if (!sol || !sol.path || sol.path.length < cols) continue;

      let maxWater = sol.minCap + (nivel === 1 ? 2 : 1);
      if (nivel === 3) {
        const noWell = solveMinWater(candidate, false);
        if (noWell && noWell.minCap <= sol.minCap + 1 && attempt < 120) continue;
        maxWater = Math.min(sol.minCap + 1, noWell ? Math.max(sol.minCap, noWell.minCap - 1) : sol.minCap + 1);
      }

      candidate.maxWater = Math.max(3, maxWater);
      candidate.solution = sol.path;
      return candidate;
    }

    const crests = [];
    for (let k = 0; k < numCrests; k++) {
      const bc = Math.min(cols - 3, Math.max(1, 1 + k * Math.floor((cols - 2) / numCrests)));
      const br = Math.min(rows - 3, Math.max(1, 1 + (k % 2) * 2));
      crests.push({ id: k, cells: [[br, bc], [br + 1, bc]] });
    }
    const fallback = { nivel, rows, cols, start, goal, well, cycle: CYCLES_4[0], offsets: cycleOffsets(CYCLES_4[0]), crests };
    const sol = solveMinWater(fallback, true);
    fallback.maxWater = sol ? Math.max(4, sol.minCap + 2) : cols + 3;
    fallback.solution = sol ? sol.path : [];
    return fallback;
  }

  // Register headless seed test harness BEFORE DOM checks!
  window.__PUZZLE_TEST_HARNESS__ = window.__PUZZLE_TEST_HARNESS__ || {};
  window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
    const p = generateDuna(seed, nivel);
    const check = solveMinWater(p, true);
    const ok = !!(check && check.minCap <= p.maxWater && check.path && check.path.length >= 2);
    const sig = `${p.rows}x${p.cols}|${p.start.r}->${p.goal.r}|${p.cycle.join("")}|${p.crests.map(c => c.cells[0].join(".")).join(",")}|W${p.maxWater}`;
    return { ok, sig };
  };

  // ==================== INTERACTIVE RUNTIME ====================
  const svg = $("dun-svg");
  const statEl = $("dun-stat");
  const briefEl = $("dun-brief");
  const windBarEl = $("dun-wind-bar");
  const dropsEl = $("dun-drops");
  const waterLblEl = $("dun-water-lbl");
  const wellPillEl = $("dun-well-pill");
  const compassEl = $("dun-compass");
  const hintBtn = $("dun-hint");
  const resetBtn = $("dun-reset");
  const vicEl = $("dun-victory");

  if (!svg) return;

  let cfg = CORE.getConfig(KEY);
  let P = null;
  let pos = { r: 0, c: 0 };
  let step = 0;
  let water = 0;
  let wellUsed = false;
  let history = [];
  let won = false;
  let burials = 0;
  let touches = 0;
  let hintCount = 0;
  let buryFlash = false;
  let flashTimer = null;

  function solveFromCurrent() {
    const { rows, cols, goal, well } = P;
    const MAX_EXTRA = 24;
    const totalCells = rows * cols;
    const best = new Int8Array(totalCells * (MAX_EXTRA + 1) * 2).fill(-1);
    const parent = new Map();
    const keyOf = (r, c, dt, wu) => (((dt * 2 + wu) * totalCells) + (r * cols + c));
    const sk = keyOf(pos.r, pos.c, 0, wellUsed ? 1 : 0);
    best[sk] = water;
    const q = [{ r: pos.r, c: pos.c, dt: 0, wu: wellUsed ? 1 : 0, w: water }];
    let head = 0;
    const DIRS = [[0, 1], [-1, 0], [1, 0], [0, -1], [0, 0]];

    while (head < q.length) {
      const cur = q[head++];
      const ck = keyOf(cur.r, cur.c, cur.dt, cur.wu);
      if (cur.w < best[ck]) continue;
      if (cur.r === goal.r && cur.c === goal.c) {
        const path = [];
        let k = ck, node = cur;
        while (node) {
          path.push(node);
          const p = parent.get(k);
          if (!p) break;
          k = p.pk; node = p.prev;
        }
        path.reverse();
        return path;
      }
      if (cur.dt >= MAX_EXTRA) continue;
      const bCur = buildBoardAt(P, step + cur.dt);
      const bNext = buildBoardAt(P, step + cur.dt + 1);
      for (const [dr, dc] of DIRS) {
        const nr = cur.r + dr, nc = cur.c + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const cid = nr * cols + nc;
        if (bCur.crestSet.has(cid) || bNext.crestSet.has(cid)) continue;
        const isGoal = nr === goal.r && nc === goal.c;
        const cost = (bNext.shadeSet.has(cid) || isGoal) ? 0 : 1;
        let nw = cur.w - cost;
        if (nw < 0) continue;
        let nwu = cur.wu;
        if (well && nwu === 0 && nr === well.r && nc === well.c) { nw = P.maxWater; nwu = 1; }
        const nk = keyOf(nr, nc, cur.dt + 1, nwu);
        if (nw > best[nk]) {
          best[nk] = nw;
          parent.set(nk, { pk: ck, prev: cur });
          q.push({ r: nr, c: nc, dt: cur.dt + 1, wu: nwu, w: nw });
        }
      }
    }
    return null;
  }

  function getHints() {
    const L = P.cycle.length;
    const w1 = WINDS[P.cycle[step % L]];
    const w2 = WINDS[P.cycle[(step + 1) % L]];
    const msgs = [
      `Atrás de cada crista (lado íngreme) forma-se sombra fresca azul-ardósia: pisar ou esperar na sombra gasta 0 água, enquanto areia ao sol gasta 1.`,
      `Os próximos dois ventos são ${w1.label} (${w1.arrow}) e depois ${w2.label} (${w2.arrow}). O ciclo repete a cada ${L} passos.` + (P.well ? " O poço de pedra reabastece o cantil uma vez." : "")
    ];

    const live = solveFromCurrent();
    if (live && live.length >= 2) {
      const nxt = live[1];
      const dr = nxt.r - pos.r, dc = nxt.c - pos.c;
      const dirTxt = dr === 0 && dc === 0 ? "Esperar 1 turno na casa atual"
        : dr === -1 ? "ir 1 casa para o Norte (↑)"
        : dr === 1 ? "ir 1 casa para o Sul (↓)"
        : dc === 1 ? "ir 1 casa para o Leste (→)"
        : "ir 1 casa para o Oeste (←)";
      msgs.push(`Passo certo agora: ${dirTxt} (faltam ${live.length - 1} passos até o oásis).`);
    } else {
      msgs.push("Sem água suficiente daqui: use Voltar ou Reiniciar e aproveite as sombras atrás das cristas.");
    }
    return msgs;
  }

  // Heavy Weathered-Oak & Riveted-Iron Museum Shadowbox Frame (matching Astrolábio / #6–#12)
  function drawMuseumFrame(parent, W, H, FR) {
    const fg = sv("g", {}, parent);
    const rails = [
      `M 0 0 L ${W} 0 L ${W - FR} ${FR} L ${FR} ${FR} Z`,
      `M 0 ${H} L ${W} ${H} L ${W - FR} ${H - FR} L ${FR} ${H - FR} Z`,
      `M 0 0 L ${FR} ${FR} L ${FR} ${H - FR} L 0 ${H} Z`,
      `M ${W} 0 L ${W - FR} ${FR} L ${W - FR} ${H - FR} L ${W} ${H} Z`
    ];
    rails.forEach((d, idx) => {
      sv("path", { d, fill: "url(#pat-oak)", stroke: "#180f07", "stroke-width": "1.6" }, fg);
      sv("path", { d, fill: idx === 0 ? "rgba(255,214,148,0.14)" : idx === 1 ? "rgba(8,4,2,0.46)" : idx === 2 ? "rgba(255,210,145,0.08)" : "rgba(8,4,2,0.34)" }, fg);
    });
    sv("rect", { x: 1, y: 1, width: W - 2, height: H - 2, fill: "none", stroke: "#5c3d1e", "stroke-width": "2" }, fg);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2, fill: "none", stroke: "#28180a", "stroke-width": "3.2" }, fg);
    sv("rect", { x: FR - 2.5, y: FR - 2.5, width: W - FR * 2 + 5, height: H - FR * 2 + 5, fill: "none", stroke: "rgba(218,174,104,0.38)", "stroke-width": "1.2" }, fg);

    const corners = [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]];
    corners.forEach(([cx, cy, sx, sy]) => {
      const cg = sv("g", { transform: `translate(${cx},${cy}) scale(${sx},${sy})` }, fg);
      sv("path", {
        d: "M 0 0 L 54 0 L 54 22 L 22 22 L 22 54 L 0 54 Z",
        fill: "url(#dn-iron)", stroke: "#14100c", "stroke-width": "1.5"
      }, cg);
      sv("path", {
        d: "M 2 2 L 52 2 L 52 20 L 20 20 L 20 52 L 2 52 Z",
        fill: "none", stroke: "rgba(216,184,132,0.3)", "stroke-width": "1.1"
      }, cg);
      [[11, 11], [41, 11], [11, 41]].forEach(([rx, ry]) => {
        sv("circle", { cx: rx + 1, cy: ry + 1.2, r: 3.9, fill: "rgba(0,0,0,0.62)" }, cg);
        sv("circle", { cx: rx, cy: ry, r: 3.6, fill: "url(#dn-gold)", stroke: "#281909", "stroke-width": "1.1" }, cg);
        sv("circle", { cx: rx - 1, cy: ry - 1, r: 1.1, fill: "#fff2c6", opacity: "0.75" }, cg);
      });
    });
  }

  function renderSVG() {
    svg.replaceChildren();
    const W = 860, H = 640, FR = 24;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const defs = sv("defs", {}, svg);
    const cp = sv("clipPath", { id: "dn-inner-clip" }, defs);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2 }, cp);

    const gGold = sv("linearGradient", { id: "dn-gold", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0b5" }, gGold);
    sv("stop", { offset: "52%", "stop-color": "#d49c42" }, gGold);
    sv("stop", { offset: "100%", "stop-color": "#744b12" }, gGold);

    const gIron = sv("linearGradient", { id: "dn-iron", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#6c6359" }, gIron);
    sv("stop", { offset: "50%", "stop-color": "#3a342d" }, gIron);
    sv("stop", { offset: "100%", "stop-color": "#181512" }, gIron);

    const gWater = sv("radialGradient", { id: "dn-water", cx: "40%", cy: "36%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#94f2ef" }, gWater);
    sv("stop", { offset: "55%", "stop-color": "#2f8c96" }, gWater);
    sv("stop", { offset: "100%", "stop-color": "#144854" }, gWater);

    // Soft painterly Gaussian blur filter for organic wind-swept shadows & dune foot shading
    const fSoft = sv("filter", { id: "dn-soft", x: "-25%", y: "-25%", width: "150%", height: "150%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "2.8" }, fSoft);

    // Rich sunlit golden desert dune windward slope
    const gWindward = sv("linearGradient", { id: "dn-windward", x1: "0%", y1: "50%", x2: "100%", y2: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#d49a48", "stop-opacity": "0.14" }, gWindward);
    sv("stop", { offset: "38%", "stop-color": "#e9bc6c", "stop-opacity": "0.86" }, gWindward);
    sv("stop", { offset: "86%", "stop-color": "#f8db96", "stop-opacity": "0.98" }, gWindward);
    sv("stop", { offset: "100%", "stop-color": "#fff4d0", "stop-opacity": "1" }, gWindward);

    // Deep warm burnt-umber leeward slip-face
    const gLeeward = sv("linearGradient", { id: "dn-leeward", x1: "0%", y1: "50%", x2: "100%", y2: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#5e2e0c", "stop-opacity": "0.94" }, gLeeward);
    sv("stop", { offset: "58%", "stop-color": "#8c4b1a", "stop-opacity": "0.78" }, gLeeward);
    sv("stop", { offset: "100%", "stop-color": "#a8662a", "stop-opacity": "0.14" }, gLeeward);

    // Cool indigo-verdigris refuge shade pool (`0 água`)
    const gShade = sv("linearGradient", { id: "dn-shade", x1: "0%", y1: "50%", x2: "100%", y2: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#14344c", "stop-opacity": "0.66" }, gShade);
    sv("stop", { offset: "62%", "stop-color": "#1e4b64", "stop-opacity": "0.46" }, gShade);
    sv("stop", { offset: "100%", "stop-color": "#2c5f78", "stop-opacity": "0.08" }, gShade);

    const gOasis = sv("radialGradient", { id: "dn-oasis", cx: "50%", cy: "50%", r: "54%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(116,226,184,0.44)" }, gOasis);
    sv("stop", { offset: "65%", "stop-color": "rgba(38,128,96,0.28)" }, gOasis);
    sv("stop", { offset: "100%", "stop-color": "rgba(38,128,96,0)" }, gOasis);

    const gVig = sv("radialGradient", { id: "dn-vig", cx: "50%", cy: "50%", r: "68%" }, defs);
    sv("stop", { offset: "64%", "stop-color": "rgba(42,24,8,0)" }, gVig);
    sv("stop", { offset: "100%", "stop-color": "rgba(32,18,6,0.34)" }, gVig);

    // 1. 100% LIBERATED Painted Overhead Desert Cartography Backdrop (`bg-duna-deserto.jpg`) — ZERO black HUD bars!
    const scene = sv("g", { "clip-path": "url(#dn-inner-clip)" }, svg);
    sv("image", {
      href: "./assets/puzzles-teste/bg-duna-deserto.jpg",
      x: FR - 16, y: FR - 12, width: W - FR * 2 + 32, height: H - FR * 2 + 24,
      preserveAspectRatio: "xMidYMid slice"
    }, scene);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2, fill: "url(#dn-vig)" }, scene);

    const board = buildBoardAt(P, step);
    const nextBoard = buildBoardAt(P, step + 1);
    const L = P.cycle.length;
    const wNow = WINDS[P.cycle[step % L]];
    const shadeW = WINDS[board.prevWindKey];

    // 2. Generous Cartographic Survey Grid (fills ~90% of framed watercolor map!)
    const padX = FR + 24;
    const padY = FR + 20;
    const availW = W - padX * 2;
    const availH = H - padY * 2;
    const cell = Math.floor(Math.min(availW / P.cols, availH / P.rows));
    const gridW = cell * P.cols;
    const gridH = cell * P.rows;
    const ox = Math.floor((W - gridW) / 2);
    const oy = Math.floor((H - gridH) / 2);

    // Double-ruled antique cartographic neatline border
    sv("rect", {
      x: ox - 7, y: oy - 7, width: gridW + 14, height: gridH + 14, rx: 4,
      fill: "rgba(96,60,22,0.06)", stroke: "rgba(104,64,22,0.68)", "stroke-width": "2"
    }, scene);
    sv("rect", {
      x: ox - 2, y: oy - 2, width: gridW + 4, height: gridH + 4, rx: 2,
      fill: "none", stroke: "rgba(104,64,22,0.34)", "stroke-width": "1"
    }, scene);

    // Delicate sepia cartographic survey lines
    for (let r = 0; r <= P.rows; r++) {
      sv("line", { x1: ox, y1: oy + r * cell, x2: ox + gridW, y2: oy + r * cell, stroke: "rgba(110,68,24,0.24)", "stroke-width": 1 }, scene);
    }
    for (let c = 0; c <= P.cols; c++) {
      sv("line", { x1: ox + c * cell, y1: oy, x2: ox + c * cell, y2: oy + gridH, stroke: "rgba(110,68,24,0.24)", "stroke-width": 1 }, scene);
    }

    // Subtle diegetic antique compass rose inked directly onto the top-right sand margin (shows current wind direction!)
    const rcX = ox + gridW - 26, rcY = oy + 26;
    const roseG = sv("g", { transform: `translate(${rcX},${rcY})`, opacity: "0.78", style: "pointer-events:none" }, scene);
    sv("circle", { cx: 0, cy: 0, r: 20, fill: "rgba(242,224,186,0.48)", stroke: "#6e4418", "stroke-width": "1.3" }, roseG);
    sv("circle", { cx: 0, cy: 0, r: 15, fill: "none", stroke: "rgba(110,68,24,0.35)", "stroke-width": "0.9", "stroke-dasharray": "2 2" }, roseG);
    const needleG = sv("g", { transform: `rotate(${wNow.ang})` }, roseG);
    sv("polygon", { points: "15,0 -5,-4.5 -2,0 -5,4.5", fill: "#9c321c", stroke: "#2b1408", "stroke-width": "0.8" }, needleG);
    sv("circle", { cx: 0, cy: 0, r: 2.3, fill: "#f4d284", stroke: "#3b2308", "stroke-width": "0.8" }, needleG);

    // Dotted sepia journey trail behind the caravan (last 6 steps)
    if (history.length > 0) {
      const pts = history.slice(-6).map(s => `${ox + s.c * cell + cell / 2},${oy + s.r * cell + cell / 2}`);
      pts.push(`${ox + pos.c * cell + cell / 2},${oy + pos.r * cell + cell / 2}`);
      sv("polyline", {
        points: pts.join(" "),
        fill: "none", stroke: "rgba(92,50,18,0.52)", "stroke-width": "2.4",
        "stroke-dasharray": "3 6", "stroke-linecap": "round", "stroke-linejoin": "round"
      }, scene);
    }

    // Pass 1: Soft Painterly Feathered Cool Indigo-Verdigris Leeward Refuge Shadows (`0 água`)
    for (let r = 0; r < P.rows; r++) {
      for (let c = 0; c < P.cols; c++) {
        const cid = r * P.cols + c;
        if (!board.shadeSet.has(cid) || board.crestSet.has(cid)) continue;
        const x = ox + c * cell, y = oy + r * cell;
        const cx0 = x + cell / 2, cy0 = y + cell / 2;
        const sg = sv("g", { transform: `translate(${cx0},${cy0}) rotate(${shadeW.ang})` }, scene);
        const hw = cell / 2, hh = cell / 2;
        sv("path", {
          d: `M${-hw - 4},${-hh + 2} C${-hw * 0.1},${-hh - 1} ${hw * 0.72},${-hh * 0.78} ${hw - 2},0 C${hw * 0.72},${hh * 0.78} ${-hw * 0.1},${hh + 1} ${-hw - 4},${hh - 2} Z`,
          fill: "url(#dn-shade)",
          filter: "url(#dn-soft)"
        }, sg);
        // Clean embossed "0" refuge mark (zero noisy black box!)
        if (!(r === P.goal.r && c === P.goal.c) && !(P.well && r === P.well.r && c === P.well.c)) {
          const bx = x + cell - 13, by = y + 14;
          sv("circle", { cx: bx, cy: by, r: 9.5, fill: "rgba(18,46,66,0.72)", stroke: "rgba(168,228,246,0.68)", "stroke-width": "1.1" }, scene);
          sv("text", {
            x: bx, y: by + 3.6, "text-anchor": "middle",
            fill: "#e2f8ff", "font-family": "Marcellus,Georgia,serif",
            "font-size": "11", "font-weight": "700"
          }, scene).textContent = "0";
        }
      }
    }

    // Pass 2: Sculpted Organic Sand Dune Ridges, Carved Stone Well, Watercolor Oasis Sanctuary, Drift Cues & Reachable Steps
    for (let r = 0; r < P.rows; r++) {
      for (let c = 0; c < P.cols; c++) {
        const x = ox + c * cell;
        const y = oy + r * cell;
        const cid = r * P.cols + c;
        const isCrest = board.crestSet.has(cid);
        const isGoal = r === P.goal.r && c === P.goal.c;
        const isWell = !!(P.well && r === P.well.r && c === P.well.c);
        const isParty = r === pos.r && c === pos.c;
        const dist = Math.abs(r - pos.r) + Math.abs(c - pos.c);
        const isAdj = !won && dist === 1 && !isCrest;
        const willBeBuried = nextBoard.crestSet.has(cid);
        const nextIsShade = nextBoard.shadeSet.has(cid);

        const gCell = sv("g", {}, scene);

        // Subtle wind-drift sepia chevrons on empty sand cells where a crest will slide next turn
        if (willBeBuried && !isCrest && !isGoal) {
          const mx = x + cell / 2, my = y + cell / 2;
          const wg = sv("g", { transform: `translate(${mx},${my}) rotate(${wNow.ang})`, opacity: "0.72" }, gCell);
          sv("path", {
            d: "M-9,-7 L0,0 L-9,7 M1,-7 L10,0 L1,7",
            fill: "none", stroke: "#8a3e10", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round"
          }, wg);
        }

        // Carved Limestone Desert Well (`#pat-stone`) with wooden windlass & crystal water (Nível 3)
        if (isWell && !isCrest) {
          const wx = x + cell / 2, wy = y + cell / 2 - 4;
          const wr = cell * 0.37;
          // Soft oasis reeds around well stones
          for (const [tx, ty] of [[-wr * 0.96, 5], [wr * 0.96, 4], [-wr * 0.72, -wr * 0.72], [wr * 0.75, -wr * 0.68]]) {
            sv("circle", { cx: wx + tx, cy: wy + ty, r: 4.2, fill: "#386e42", stroke: "#1d3d22", "stroke-width": "0.9" }, gCell);
          }
          // Cast shadow + textured limestone ring
          sv("circle", { cx: wx + 2, cy: wy + 3.5, r: wr + 1, fill: "rgba(38,20,6,0.44)" }, gCell);
          sv("circle", { cx: wx, cy: wy, r: wr, fill: "url(#pat-stone)", stroke: "#483724", "stroke-width": "2" }, gCell);
          // Radial masonry joint lines
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4;
            sv("line", {
              x1: wx + Math.cos(a) * (wr * 0.66), y1: wy + Math.sin(a) * (wr * 0.66),
              x2: wx + Math.cos(a) * wr, y2: wy + Math.sin(a) * wr,
              stroke: "rgba(56,40,22,0.58)", "stroke-width": "1.2"
            }, gCell);
          }
          sv("circle", { cx: wx, cy: wy, r: wr * 0.66, fill: wellUsed ? "#3a3228" : "url(#dn-water)", stroke: "#261b12", "stroke-width": "1.4" }, gCell);
          if (!wellUsed) {
            sv("path", { d: `M${wx - 7},${wy - 3} Q${wx},${wy - 7} ${wx + 7},${wy - 3}`, fill: "none", stroke: "#dcfcff", "stroke-width": "1.5", "stroke-linecap": "round" }, gCell);
          }
          // Miniature oak windlass cross-beam across wellhead
          sv("rect", { x: wx - wr * 0.92, y: wy - 2.2, width: wr * 1.84, height: 4.4, rx: 1.5, fill: "url(#pat-oak)", stroke: "#2b1908", "stroke-width": "0.9" }, gCell);
          // Engraved brass rim plate
          sv("rect", { x: wx - 23, y: y + cell - 16, width: 46, height: 15, rx: 3, fill: "url(#pat-bronze)", stroke: "#281708", "stroke-width": "1.1" }, gCell);
          sv("rect", { x: wx - 21.5, y: y + cell - 14.5, width: 43, height: 12, rx: 2, fill: wellUsed ? "rgba(32,26,20,0.88)" : "rgba(16,44,44,0.88)" }, gCell);
          sv("text", {
            x: wx, y: y + cell - 5.2, "text-anchor": "middle",
            fill: wellUsed ? "#bfb096" : "#d8fbff", "font-family": "Marcellus,Georgia,serif", "font-size": "9.8", "font-weight": "700"
          }, gCell).textContent = wellUsed ? "SECO" : "POÇO";
        }

        // Goal: Lush Painted Oasis Sanctuary with Palm Fronds & Golden Glow (ZERO highway green box!)
        if (isGoal) {
          const gx = x + cell / 2, gy = y + cell / 2 - 4;
          sv("circle", { cx: gx, cy: gy + 2, r: cell * 0.56, fill: "url(#dn-oasis)" }, gCell);
          // Shimmering oasis spring pool
          sv("ellipse", { cx: gx, cy: gy + 7, rx: cell * 0.36, ry: cell * 0.22, fill: "url(#dn-water)", stroke: "#28584a", "stroke-width": "1.5" }, gCell);
          sv("path", { d: `M${gx - 9},${gy + 5} Q${gx},${gy + 2} ${gx + 9},${gy + 5}`, fill: "none", stroke: "#d4fffa", "stroke-width": "1.3", "stroke-linecap": "round" }, gCell);
          // Graceful watercolor palm trunk & emerald canopy fronds
          sv("path", { d: `M${gx - 6},${gy + 8} Q${gx - 10},${gy - 4} ${gx - 3},${gy - 13}`, fill: "none", stroke: "#6c441c", "stroke-width": "3.4", "stroke-linecap": "round" }, gCell);
          sv("path", { d: `M${gx + 8},${gy + 9} Q${gx + 11},${gy - 2} ${gx + 5},${gy - 11}`, fill: "none", stroke: "#6c441c", "stroke-width": "3", "stroke-linecap": "round" }, gCell);
          const fronds = [
            `M${gx - 3},${gy - 13} Q${gx - 15},${gy - 19} ${gx - 20},${gy - 9}`,
            `M${gx - 3},${gy - 13} Q${gx - 8},${gy - 23} ${gx + 3},${gy - 20}`,
            `M${gx - 3},${gy - 13} Q${gx + 8},${gy - 18} ${gx + 13},${gy - 10}`,
            `M${gx + 5},${gy - 11} Q${gx + 16},${gy - 17} ${gx + 21},${gy - 7}`,
            `M${gx + 5},${gy - 11} Q${gx + 10},${gy - 21} ${gx - 1},${gy - 18}`
          ];
          fronds.forEach(d => {
            sv("path", { d, fill: "none", stroke: "#1f5a38", "stroke-width": "3.2", "stroke-linecap": "round" }, gCell);
            sv("path", { d, fill: "none", stroke: "#58b074", "stroke-width": "1.5", "stroke-linecap": "round" }, gCell);
          });
          // Riveted antique brass nameplate `SAÍDA`
          sv("rect", { x: gx - 24, y: y + cell - 16, width: 48, height: 16, rx: 3, fill: "url(#pat-bronze)", stroke: "#281708", "stroke-width": "1.2" }, gCell);
          sv("rect", { x: gx - 22.5, y: y + cell - 14.5, width: 45, height: 13, rx: 2, fill: "rgba(18,46,36,0.9)" }, gCell);
          sv("text", {
            x: gx, y: y + cell - 4.8, "text-anchor": "middle",
            fill: "#fff4cf", "font-family": "Marcellus,Georgia,serif", "font-size": "10.5", "font-weight": "700"
          }, gCell).textContent = "SAÍDA";
        }

        // Sculpted Seamless Painterly Barchan Sand Dune Ridge (connects smoothly along adjacent ridge cells!)
        if (isCrest) {
          const cx0 = x + cell / 2, cy0 = y + cell / 2;
          const hw = cell * 0.52, hh = cell * 0.52;
          // Check neighbors perpendicular to wind axis so multi-cell ridges flow seamlessly!
          const perpDr = -shadeW.dc, perpDc = shadeW.dr; // +y in rotated frame
          const hasPrevPerp = r - perpDr >= 0 && r - perpDr < P.rows && c - perpDc >= 0 && c - perpDc < P.cols && board.crestSet.has((r - perpDr) * P.cols + (c - perpDc));
          const hasNextPerp = r + perpDr >= 0 && r + perpDr < P.rows && c + perpDc >= 0 && c + perpDc < P.cols && board.crestSet.has((r + perpDr) * P.cols + (c + perpDc));
          const topY = hasPrevPerp ? -hh - 3 : -hh + 5;
          const botY = hasNextPerp ? hh + 3 : hh - 5;
          const dg = sv("g", { transform: `translate(${cx0},${cy0}) rotate(${shadeW.ang})` }, gCell);

          // Soft feathered ground contact shadow along leeward foot
          sv("path", {
            d: `M2,${topY} C${hw * 0.65},${topY * 0.4} ${hw * 0.65},${botY * 0.4} 2,${botY} L${hw + 1},${botY * 0.86} C${hw + 5},0 ${hw + 5},0 ${hw + 1},${topY * 0.86} Z`,
            fill: "rgba(44,22,6,0.34)",
            filter: "url(#dn-soft)"
          }, dg);

          // Organic windward sunlit sand mound melting softly into the desert floor
          sv("path", {
            d: `M${-hw + 1},${topY + 4} C${-hw * 0.35},${topY - 2} 1,${topY - 1} 5,${topY} C${hw * 0.42},0 ${hw * 0.42},0 5,${botY} C1,${botY + 1} ${-hw * 0.35},${botY + 2} ${-hw + 1},${botY - 4} C${-hw * 0.82},0 ${-hw * 0.82},0 ${-hw + 1},${topY + 4} Z`,
            fill: "url(#dn-windward)"
          }, dg);

          // Delicate hand-inked cartographic contour ripples on windward ramp
          sv("path", { d: `M${-hw * 0.56},${topY * 0.48} Q${-hw * 0.22},${topY * 0.36} -2,${topY * 0.42}`, fill: "none", stroke: "rgba(136,80,24,0.36)", "stroke-width": "1.2", "stroke-linecap": "round" }, dg);
          sv("path", { d: `M${-hw * 0.68},0 Q${-hw * 0.22},4 2,0`, fill: "none", stroke: "rgba(136,80,24,0.36)", "stroke-width": "1.2", "stroke-linecap": "round" }, dg);
          sv("path", { d: `M${-hw * 0.56},${botY * 0.48} Q${-hw * 0.22},${botY * 0.36} -2,${botY * 0.42}`, fill: "none", stroke: "rgba(136,80,24,0.36)", "stroke-width": "1.2", "stroke-linecap": "round" }, dg);

          // Steep shadowed leeward slip-face
          sv("path", {
            d: `M5,${topY} C${hw * 0.42},0 ${hw * 0.42},0 5,${botY} L${hw - 1},${botY * 0.84} C${hw * 1.04},0 ${hw * 1.04},0 ${hw - 1},${topY * 0.84} Z`,
            fill: "url(#dn-leeward)"
          }, dg);

          // Luminous sunlit ivory-gold crescent crest spine
          sv("path", {
            d: `M5,${topY + 1} C${hw * 0.42},0 ${hw * 0.42},0 5,${botY - 1}`,
            fill: "none", stroke: "#fff8de", "stroke-width": "2.8", "stroke-linecap": "round"
          }, dg);

          // Delicate wind-blown sand wisp streaming in wNow direction!
          const wg = sv("g", { transform: `translate(${cx0},${cy0}) rotate(${wNow.ang})`, opacity: "0.52" }, gCell);
          sv("path", {
            d: `M4,-8 Q14,-11 22,-7 M6,7 Q16,10 24,6`,
            fill: "none", stroke: "#fff2c6", "stroke-width": "1.3", "stroke-linecap": "round"
          }, wg);
        }

        // Sculpted Cartographic Brass Corner Brackets on Reachable Adjacent Cells (ZERO flat white boxes!)
        if (isAdj) {
          const pad = 4;
          const bLen = Math.max(9, Math.round(cell * 0.2));
          const col = nextIsShade || isGoal ? "#64ccb0" : "#d89c3a";
          const fillTint = nextIsShade || isGoal ? "rgba(34,116,96,0.22)" : "rgba(255,232,164,0.2)";
          sv("rect", { x: x + pad, y: y + pad, width: cell - pad * 2, height: cell - pad * 2, rx: 4, fill: fillTint }, gCell);
          const x1 = x + pad, y1 = y + pad, x2 = x + cell - pad, y2 = y + cell - pad;
          const cornersD = `M${x1},${y1 + bLen} L${x1},${y1} L${x1 + bLen},${y1} `
            + `M${x2 - bLen},${y1} L${x2},${y1} L${x2},${y1 + bLen} `
            + `M${x1},${y2 - bLen} L${x1},${y2} L${x1 + bLen},${y2} `
            + `M${x2 - bLen},${y2} L${x2},${y2} L${x2},${y2 - bLen}`;
          sv("path", { d: cornersD, fill: "none", stroke: col, "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, gCell);
        }

        if (!won && (isAdj || isParty || isCrest)) {
          const hit = sv("rect", {
            id: isAdj ? `dun-cell-${r}-${c}` : (isParty ? "dun-party-cell" : `dun-crest-${r}-${c}`),
            x, y, width: cell, height: cell,
            fill: "transparent",
            style: "cursor:pointer",
            role: "button",
            tabindex: isAdj || isParty ? "0" : "-1",
            "aria-label": isParty ? "Esperar 1 turno aqui" : (isCrest ? "Crista de duna bloqueada" : `Mover para linha ${r + 1}, coluna ${c + 1}`)
          }, gCell);
          hit.addEventListener("click", () => tryMove(r, c));
          hit.addEventListener("keydown", e => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tryMove(r, c); }
          });
        }
      }
    }

    // 3. Sculpted Bronze & Verdigris Wayfarer Medallion Token (with grounded desert shadow!)
    const px = ox + pos.c * cell + cell / 2;
    const py = oy + pos.r * cell + cell / 2;
    const tr = cell * 0.37;
    const pG = sv("g", { style: "pointer-events:none", filter: "url(#f-cast-shadow)" }, scene);
    sv("ellipse", { cx: px + 2, cy: py + tr * 0.78, rx: tr * 0.9, ry: tr * 0.34, fill: "rgba(32,16,4,0.5)" }, pG);
    sv("circle", { cx: px, cy: py, r: tr + 2, fill: "url(#pat-bronze)", stroke: "#281606", "stroke-width": "1.6" }, pG);
    sv("circle", {
      cx: px, cy: py, r: tr - 2.2,
      fill: buryFlash ? "#9e2d1c" : "url(#pat-verdigris)",
      stroke: buryFlash ? "#ffd4ba" : "#f5d384",
      "stroke-width": "1.5"
    }, pG);
    const sc = tr / 18;
    const nf = sv("g", { transform: `translate(${px},${py}) scale(${sc.toFixed(3)})` }, pG);
    sv("path", { d: "M-9,11 L-5,-5 Q0,-12 5,-5 L9,11 Q0,13 -9,11 Z", fill: "#e8b85c", stroke: "#3b2308", "stroke-width": "1.3" }, nf);
    sv("path", { d: "M-5,-5 Q0,-11 5,-5 Q0,-2 -5,-5 Z", fill: "#fff0c4", stroke: "#4a2c0c", "stroke-width": "1" }, nf);
    sv("line", { x1: 8, y1: -9, x2: 11, y2: 11, stroke: "#f0c874", "stroke-width": "2.1", "stroke-linecap": "round" }, nf);
    sv("circle", { cx: 8, cy: -10, r: 2.5, fill: "#fff7cc" }, nf);

    // 4. Outer Weathered-Oak & Riveted-Iron Shadowbox Frame
    drawMuseumFrame(svg, W, H, FR);
  }

  function renderFolioPanels() {
    // 1. Canteen Drops + Well Status Seal
    if (waterLblEl) waterLblEl.textContent = `Cantil ${water}/${P.maxWater}`;
    if (dropsEl) {
      dropsEl.replaceChildren();
      for (let d = 0; d < P.maxWater; d++) {
        const full = d < water;
        const dSvg = sv("svg", { viewBox: "0 0 14 18", class: "dun-drop", "aria-hidden": "true" });
        sv("path", {
          d: "M7,1 C12,7 12.5,16 7,16 C1.5,16 2,7 7,1 Z",
          fill: full ? "#2c98a4" : "rgba(72,48,22,0.18)",
          stroke: full ? "#124d58" : "rgba(104,72,34,0.45)",
          "stroke-width": "1.4"
        }, dSvg);
        if (full) {
          sv("ellipse", { cx: 5.2, cy: 10.5, rx: 1.4, ry: 2.4, fill: "rgba(214,252,255,0.68)", transform: "rotate(-15,5.2,10.5)" }, dSvg);
        }
        dropsEl.appendChild(dSvg);
      }
    }
    if (wellPillEl) {
      if (P.well) {
        wellPillEl.hidden = false;
        wellPillEl.className = "dun-well-pill" + (wellUsed ? " dry" : "");
        wellPillEl.textContent = wellUsed ? "Poço: Seco" : "Poço: Cheio";
      } else {
        wellPillEl.hidden = false;
        wellPillEl.className = "dun-well-pill dry";
        wellPillEl.textContent = `Passos: ${step}`;
      }
    }

    // 2. Cartographic Wind Cycle Strip
    if (windBarEl) {
      windBarEl.replaceChildren();
      const L = P.cycle.length;
      const curPh = step % L;
      const nxtPh = (step + 1) % L;
      windBarEl.appendChild(h("span", { class: "dun-cy-lbl" }, "Vento:"));
      const list = h("div", { class: "dun-cy-list" });
      P.cycle.forEach((wk, idx) => {
        const w = WINDS[wk];
        const cls = "dun-cy-pill" + (idx === curPh ? " now" : (idx === nxtPh ? " next" : ""));
        list.appendChild(h("span", { class: cls, title: w.label }, `${w.arrow}${w.short}`));
      });
      windBarEl.appendChild(list);
    }

    // 3. Tactile 3×2 Forged Bronze Compass Console (`BÚSSOLA DE MARCHA`)
    if (compassEl) {
      compassEl.replaceChildren();
      const bCur = buildBoardAt(P, step);
      const bNext = buildBoardAt(P, step + 1);

      const describeTarget = (dr, dc) => {
        const nr = pos.r + dr, nc = pos.c + dc;
        if (nr < 0 || nr >= P.rows || nc < 0 || nc >= P.cols) return { ok: false, sub: "Borda", cls: "" };
        const cid = nr * P.cols + nc;
        if (bCur.crestSet.has(cid)) return { ok: false, sub: "Crista", cls: "" };
        if (nr === P.goal.r && nc === P.goal.c) return { ok: true, sub: "Oásis · 0", cls: "goal" };
        if (P.well && !wellUsed && nr === P.well.r && nc === P.well.c) return { ok: true, sub: "Poço · Cheio", cls: "shade" };
        if (bNext.shadeSet.has(cid)) return { ok: true, sub: "Sombra · 0", cls: "shade" };
        return { ok: true, sub: "Sol · −1", cls: "" };
      };

      const nInfo = describeTarget(-1, 0);
      const wInfo = describeTarget(0, 0);
      const oInfo = describeTarget(0, -1);
      const sInfo = describeTarget(1, 0);
      const lInfo = describeTarget(0, 1);

      const buttons = [
        {
          id: "dun-undo",
          move: "undo",
          title: "↶ Voltar",
          sub: history.length ? `${history.length} ${history.length === 1 ? "passo" : "passos"}` : "Início",
          cls: "util",
          disabled: won || history.length === 0,
          fn: onUndo
        },
        {
          id: "dun-move-N",
          move: "N",
          title: "▲ Norte",
          sub: nInfo.sub,
          cls: nInfo.cls,
          disabled: won || !nInfo.ok,
          fn: () => tryMove(pos.r - 1, pos.c)
        },
        {
          id: "dun-wait",
          move: "wait",
          title: "⏳ Esperar",
          sub: wInfo.sub,
          cls: wInfo.cls || "util",
          disabled: won,
          fn: () => tryMove(pos.r, pos.c)
        },
        {
          id: "dun-move-O",
          move: "O",
          title: "◀ Oeste",
          sub: oInfo.sub,
          cls: oInfo.cls,
          disabled: won || !oInfo.ok,
          fn: () => tryMove(pos.r, pos.c - 1)
        },
        {
          id: "dun-move-S",
          move: "S",
          title: "▼ Sul",
          sub: sInfo.sub,
          cls: sInfo.cls,
          disabled: won || !sInfo.ok,
          fn: () => tryMove(pos.r + 1, pos.c)
        },
        {
          id: "dun-move-L",
          move: "L",
          title: "▶ Leste",
          sub: lInfo.sub,
          cls: lInfo.cls,
          disabled: won || !lInfo.ok,
          fn: () => tryMove(pos.r, pos.c + 1)
        }
      ];

      buttons.forEach(d => {
        const b = document.createElement("button");
        b.type = "button";
        b.id = d.id;
        b.dataset.move = d.move;
        b.className = "dun-dir-btn" + (d.cls ? " " + d.cls : "");
        b.disabled = !!d.disabled;
        const t1 = document.createElement("strong");
        t1.textContent = d.title;
        const t2 = document.createElement("small");
        t2.textContent = d.sub;
        b.append(t1, t2);
        b.addEventListener("click", d.fn);
        compassEl.appendChild(b);
      });
    }
  }

  function renderAll() {
    if (statEl) {
      statEl.textContent = `Água: ${water}/${P.maxWater} · Passos: ${step}` + (P.well ? (wellUsed ? " · Poço seco" : " · Poço cheio") : "");
    }
    renderSVG();
    renderFolioPanels();
    CORE.renderHints("dun-hints", "dun-hint", getHints(), hintCount);
  }

  function rewindThree(reason) {
    burials++;
    buryFlash = true;
    foley.stoneThud();
    setTimeout(() => foley.stoneGrind(), 70);
    const backSteps = Math.min(3, history.length);
    if (backSteps > 0) {
      const snap = history[history.length - backSteps];
      history = history.slice(0, history.length - backSteps);
      pos = { r: snap.r, c: snap.c };
      step = snap.step;
      water = snap.water;
      wellUsed = snap.wellUsed;
    } else {
      pos = { r: P.start.r, c: P.start.c };
      step = 0;
      water = P.maxWater;
      wellUsed = false;
    }
    CORE.setStatus("dun-status", "bad", `${reason} Voltamos ${Math.max(1, backSteps)} passo(s) na trilha.`);
    renderAll();
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { buryFlash = false; renderSVG(); }, 420);
  }

  function onUndo() {
    if (won || history.length === 0) return;
    const snap = history.pop();
    pos = { r: snap.r, c: snap.c };
    step = snap.step;
    water = snap.water;
    wellUsed = snap.wellUsed;
    foley.paperLift();
    CORE.setStatus("dun-status", "info", "Passo desfeito. Observe o ciclo do vento e trace nova rota.");
    renderAll();
  }

  function tryMove(nr, nc) {
    if (won) return;
    const dist = Math.abs(nr - pos.r) + Math.abs(nc - pos.c);
    if (dist > 1) return;

    const bCur = buildBoardAt(P, step);
    const cid = nr * P.cols + nc;
    if (bCur.crestSet.has(cid)) {
      foley.stoneThud();
      CORE.setStatus("dun-status", "warn", "Não se passa por cima da crista da duna! Contorne ou espere o vento empurrá-la.");
      return;
    }

    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
    history.push({ r: pos.r, c: pos.c, step, water, wellUsed });

    const nextStep = step + 1;
    const bNext = buildBoardAt(P, nextStep);

    if (bNext.crestSet.has(cid)) {
      rewindThree("A areia da duna em movimento cobriu o grupo!");
      return;
    }

    const isGoal = nr === P.goal.r && nc === P.goal.c;
    const inShade = bNext.shadeSet.has(cid);
    const cost = (inShade || isGoal) ? 0 : 1;
    let nextWater = water - cost;
    let nextWellUsed = wellUsed;
    let refilled = false;

    if (nextWater < 0) {
      history.pop();
      foley.stoneCrack();
      CORE.setStatus("dun-status", "bad", "A água do cantil acabou no sol! Use Voltar ou Reiniciar e aproveite a sombra atrás das cristas.");
      renderAll();
      return;
    }

    if (P.well && !nextWellUsed && nr === P.well.r && nc === P.well.c) {
      nextWater = P.maxWater;
      nextWellUsed = true;
      refilled = true;
    }

    pos = { r: nr, c: nc };
    step = nextStep;
    water = nextWater;
    wellUsed = nextWellUsed;

    if (isGoal) {
      won = true;
      foley.crystalChime();
      CORE.setStatus("dun-status", "ok", `Oásis alcançado em ${step} passos com ${water} de água sobrando no cantil!`);
      CORE.markSolved(KEY);
      CORE.renderVictory(
        "dun-victory",
        KEY,
        "Travessia das Dunas Concluída!",
        `Você cruzou o deserto em ${step} passo(s), sobrando ${water}/${P.maxWater} de água${burials ? ` (${burials} recuo(s) pela areia)` : " sem nenhum soterramento"}.`,
        () => resetPuzzle(),
        { touches, hints: hintCount, extraTag: `passos=${step}` }
      );
      renderAll();
      return;
    }

    if (refilled) {
      foley.waterSplash();
      CORE.setStatus("dun-status", "ok", `Poço alcançado! Cantil reabastecido (${water}/${P.maxWater}). Siga rumo ao oásis.`);
    } else if (inShade) {
      foley.paperLift();
      CORE.setStatus("dun-status", "info", `Refúgio na sombra atrás da crista — 0 água gasta! (${water}/${P.maxWater})`);
    } else if (water === 0) {
      foley.paperLift();
      CORE.setStatus("dun-status", "warn", `Cantil vazio (0/${P.maxWater})! Só é possível pisar em sombra (0 água), no poço ou no oásis.`);
    } else {
      foley.paperLift();
      const nw = WINDS[P.cycle[step % P.cycle.length]];
      CORE.setStatus("dun-status", "info", `Avanço sob o sol (−1 água · resta ${water}/${P.maxWater}). Próximo vento: ${nw.arrow} ${nw.label}.`);
    }
    renderAll();
  }

  function resetPuzzle() {
    cfg = CORE.getConfig(KEY);
    P = generateDuna(cfg.seed, cfg.nivel);
    pos = { r: P.start.r, c: P.start.c };
    step = 0;
    water = P.maxWater;
    wellUsed = false;
    history = [];
    won = false;
    burials = 0;
    touches = 0;
    hintCount = cfg.dica ? 1 : 0;
    buryFlash = false;
    if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }
    CORE.resetPuzzleStats(KEY);
    CORE.setPuzzleStats(KEY, { touches: 0, hints: hintCount });
    if (vicEl) vicEl.hidden = true;

    if (briefEl) {
      if (cfg.nivel === 1) {
        briefEl.textContent = "Atravesse o deserto até o oásis à direita antes de a água acabar. Cada passo empurra as cristas no sentido do vento; atrás delas há sombra (0 água).";
      } else if (cfg.nivel === 2) {
        briefEl.textContent = "Atravesse o deserto com mais cristas móveis. Leia o ciclo do vento e use a sombra atrás das cristas para poupar água.";
      } else {
        briefEl.textContent = "Atravesse o deserto até o oásis antes de a água acabar. Cada passo empurra as cristas no sentido do vento; use as sombras (0 água) e o poço central.";
      }
    }
    const r2 = $("dun-rule-2");
    if (r2) {
      r2.replaceChildren();
      const s2 = document.createElement("strong");
      s2.textContent = P.well ? "II. Sombra & Poço: " : "II. Sombra Fresca: ";
      r2.append(s2);
      r2.append(P.well
        ? "Parar na sombra atrás da crista gasta 0 água; o poço reabastece o cantil."
        : "Parar na sombra atrás da crista gasta 0 água; areia ao sol gasta 1.");
    }

    CORE.setStatus("dun-status", "info", "Toque numa casa vizinha iluminada ou na Bússola de Marcha para avançar. Evite o caminho das cristas!");
    renderAll();
  }

  hintBtn?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
      CORE.renderHints("dun-hints", "dun-hint", list, hintCount);
    }
  });
  resetBtn?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
})();
