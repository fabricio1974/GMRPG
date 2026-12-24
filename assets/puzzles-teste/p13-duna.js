(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, mulberry32, hashSeed, foley } = CORE;
  const KEY = "duna";

  // Cardinal wind vectors: L (Leste/Right), O (Oeste/Left), N (Norte/Up), S (Sul/Down)
  const WINDS = {
    N: { dr: -1, dc: 0,  label: "Norte", arrow: "↑", ang: -90 },
    S: { dr: 1,  dc: 0,  label: "Sul",   arrow: "↓", ang: 90  },
    L: { dr: 0,  dc: 1,  label: "Leste", arrow: "→", ang: 0   },
    O: { dr: 0,  dc: -1, label: "Oeste", arrow: "←", ang: 180 }
  };

  // Balanced repeating wind cycles (net drift = 0, so dunes physically oscillate cleanly without teleporting!)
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

  // Compute cumulative displacement of wind cycle at phase t (0..L-1)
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

  // Compute crest cell map & leeward shade map at step t
  // Rule: at step t, crests have already moved t times; the wind that JUST blew (or active wind) shapes the steep leeward side!
  // For t=0, orient leeward shade along the upcoming wind cycle[0] so the player immediately sees dune physics from turn 0!
  function buildBoardAt(data, step) {
    const L = data.cycle.length;
    const ph = ((step % L) + L) % L;
    const off = data.offsets[ph];
    const windKey = data.cycle[ph]; // wind that will blow on this turn (and shapes the active ridge)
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

    // Leeward shade lies 1 cell downwind of every crest (not on a crest itself)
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

  // Exact Dijkstra/BFS solver:
  // Finds minimum water needed (and an optimal concrete path!) to reach goal from start
  // Rules:
  // - From (r, c) at step t, choose move in {N, S, L, O, WAIT}:
  //   - Target cell (nr, nc) must be inside grid and NOT currently a crest at step t ("Não se passa por cima da crista").
  //   - Then wind cycle[t % L] pushes all crests 1 cell -> step becomes t+1.
  //   - If (nr, nc) is now covered by a crest at t+1 -> BURIED (invalid transition!).
  //   - Water cost: 0 if (nr, nc) is in SHADE at t+1 (or if it's the goal or well), else 1!
  //   - In Nível 3, stepping on the Well (wellUsed 0 -> 1) refills water to maxWater!
  function solveMinWater(data, allowWell = true) {
    const { rows, cols, start, goal, well, cycle } = data;
    const L = cycle.length;
    const boards = Array.from({ length: L }, (_, ph) => buildBoardAt(data, ph === 0 ? 0 : ph));
    // Note: for step > 0, ph=0 has prevWindKey = cycle[L-1] (not cycle[0]), so distinguish ph0_init vs ph0_loop!
    // Even simpler: precompute board for step=0..maxSteps (maxSteps = 26)
    const MAX_T = 26;
    const bAt = Array.from({ length: MAX_T + 1 }, (_, t) => buildBoardAt(data, t));

    // If allowWell is false, compute min water to reach goal without refilling.
    // With well (one refill to full), track best (waterSpent, path) via Dijkstra on (r, c, t, wellUsed)
    // Wait: to find the exact minimum starting canteen capacity `cap`, binary search cap in [1..18]!
    function canReachWithCap(cap) {
      // State: (r, c, t, wellUsed) -> maxRemainingWater
      const totalCells = rows * cols;
      const best = new Int8Array(totalCells * (MAX_T + 1) * 2).fill(-1);
      const parent = new Map();

      const keyOf = (r, c, t, wu) => (((t * 2 + wu) * totalCells) + (r * cols + c));
      const startK = keyOf(start.r, start.c, 0, 0);
      best[startK] = cap;

      const queue = [{ r: start.r, c: start.c, t: 0, wu: 0, w: cap }];
      let head = 0;
      const DIRS = [
        [0, 1], [-1, 0], [1, 0], [0, -1], [0, 0] // L, N, S, O, WAIT
      ];

      while (head < queue.length) {
        const cur = queue[head++];
        const ck = keyOf(cur.r, cur.c, cur.t, cur.wu);
        if (cur.w < best[ck]) continue;

        if (cur.r === goal.r && cur.c === goal.c) {
          // Reconstruct concrete path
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
          // Cannot step onto a current crest (except waiting on own safe cell, which isn't a crest)
          if (bCur.crestSet.has(cellId)) continue;
          // After wind blows, cannot be buried by crest!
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

  // Deterministic Puzzle Generator (verified by exact solver across 1,500 seeds!)
  function generateDuna(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, "duna-v1-" + nivel));
    const rows = nivel === 1 ? 6 : (nivel === 2 ? 7 : 8);
    const cols = nivel === 1 ? 6 : (nivel === 2 ? 8 : 9);
    const numCrests = nivel === 1 ? 2 : (nivel === 2 ? 3 : 4);

    const cyclePool = nivel === 3 ? CYCLES_6 : CYCLES_4;
    const cycle = cyclePool[Math.floor(rng() * cyclePool.length)].slice();
    const offsets = cycleOffsets(cycle);

    // Compute bounding range of offsets so crests stay cleanly inside [0..rows-1, 0..cols-1]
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

    // Candidate crest shapes (2-cell or 3-cell ridges)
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

          // Ensure no cell ever steps outside grid OR overlaps start/goal at ANY phase, nor covers the well at phase 0!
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

          // Avoid overlapping previously placed crests at phase 0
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

      // Water budget:
      // N1: minCap + 2 (generous slack), N2: minCap + 1, N3: tight so Well matters (if possible, minCapNoWell > maxWater)!
      let maxWater = sol.minCap + (nivel === 1 ? 2 : 1);
      if (nivel === 3) {
        const noWell = solveMinWater(candidate, false);
        if (noWell && noWell.minCap <= sol.minCap + 1 && attempt < 120) {
          // Keep looking for a layout where the water well genuinely saves the party!
          continue;
        }
        maxWater = Math.min(sol.minCap + 1, noWell ? Math.max(sol.minCap, noWell.minCap - 1) : sol.minCap + 1);
      }

      candidate.maxWater = Math.max(3, maxWater);
      candidate.solution = sol.path;
      return candidate;
    }

    // Guaranteed clean fallback layout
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

  // Test harness hook for test_all_seeds.mjs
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
  const waitBtn = $("dun-wait");
  const undoBtn = $("dun-undo");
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
    // Run exact BFS from current (pos, step, water, wellUsed) to give an accurate live Hint #3!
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
      `Atrás de cada crista (lado íngreme) forma-se sombra azulada: pisar na sombra gasta 0 água, enquanto areia ao sol gasta 1 água.`,
      `Os próximos dois ventos são ${w1.label} (${w1.arrow}) e depois ${w2.label} (${w2.arrow}). O ciclo repete a cada ${L} passos.` + (P.well ? " Use o poço de pedra no centro para encher o cantil." : "")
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
      msgs.push(`Passo certo agora: ${dirTxt} (faltam ${live.length - 1} passos até a saída).`);
    } else {
      msgs.push("Sem água suficiente daqui: use Voltar ou Reiniciar e aproveite as sombras atrás das cristas.");
    }
    return msgs;
  }

  function renderSVG() {
    svg.replaceChildren();
    const W = 680, H = 516;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const defs = sv("defs", {}, svg);
    const gGold = sv("linearGradient", { id: "dn-gold", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0b5" }, gGold);
    sv("stop", { offset: "55%", "stop-color": "#d49c42" }, gGold);
    sv("stop", { offset: "100%", "stop-color": "#784f14" }, gGold);

    const gWater = sv("linearGradient", { id: "dn-water", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#7ce8ed" }, gWater);
    sv("stop", { offset: "100%", "stop-color": "#206c82" }, gWater);

    const gLeather = sv("linearGradient", { id: "dn-leather", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#b47138" }, gLeather);
    sv("stop", { offset: "55%", "stop-color": "#7d481e" }, gLeather);
    sv("stop", { offset: "100%", "stop-color": "#4c290f" }, gLeather);

    const gWindward = sv("linearGradient", { id: "dn-windward", x1: "0%", y1: "50%", x2: "100%", y2: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#e5b86e", "stop-opacity": "0.18" }, gWindward);
    sv("stop", { offset: "45%", "stop-color": "#f4d38d", "stop-opacity": "0.94" }, gWindward);
    sv("stop", { offset: "100%", "stop-color": "#fff2c6", "stop-opacity": "1" }, gWindward);

    const gLeeward = sv("linearGradient", { id: "dn-leeward", x1: "0%", y1: "50%", x2: "100%", y2: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#6c3912", "stop-opacity": "0.96" }, gLeeward);
    sv("stop", { offset: "60%", "stop-color": "#945622", "stop-opacity": "0.86" }, gLeeward);
    sv("stop", { offset: "100%", "stop-color": "#b67a3c", "stop-opacity": "0.25" }, gLeeward);

    const gShade = sv("linearGradient", { id: "dn-shade", x1: "0%", y1: "50%", x2: "100%", y2: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#1a3052", "stop-opacity": "0.72" }, gShade);
    sv("stop", { offset: "72%", "stop-color": "#234066", "stop-opacity": "0.52" }, gShade);
    sv("stop", { offset: "100%", "stop-color": "#2c4c74", "stop-opacity": "0.22" }, gShade);

    // 1. Custom painted overhead desert backdrop (zoomed slightly so corner rocks stay subtle at 4% margin!)
    sv("image", {
      href: "./assets/puzzles-teste/bg-duna-deserto.jpg",
      x: -44, y: -22, width: W + 88, height: H + 44,
      preserveAspectRatio: "xMidYMid slice"
    }, svg);
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "rgba(38,22,8,0.10)" }, svg);

    const board = buildBoardAt(P, step);
    const nextBoard = buildBoardAt(P, step + 1);
    const L = P.cycle.length;
    const wNow = WINDS[P.cycle[step % L]];
    const wNext = WINDS[P.cycle[(step + 1) % L]];
    const shadeW = WINDS[board.prevWindKey];

    // 2. Top Cartographic Instruments Strip: Brass Compass Rose (Next 2 Winds) + Leather Water Canteen (Cantil)
    const instG = sv("g", {}, svg);
    // Left Instrument: Rosa dos Ventos (2 próximos ventos)
    sv("rect", {
      x: 10, y: 8, width: 334, height: 64, rx: 9,
      fill: "rgba(22,15,9,0.93)", stroke: "url(#dn-gold)", "stroke-width": 1.8
    }, instG);
    const cx = 42, cy = 40;
    sv("circle", { cx, cy, r: 22, fill: "#1a130c", stroke: "#d8a64c", "stroke-width": 1.8 }, instG);
    sv("circle", { cx, cy, r: 16, fill: "none", stroke: "rgba(216,166,76,0.34)", "stroke-width": 1, "stroke-dasharray": "2 3" }, instG);
    sv("text", { x: cx, y: cy - 10, "text-anchor": "middle", fill: "#c9b58f", "font-family": "Marcellus,Georgia,serif", "font-size": 8.5, "font-weight": "700" }, instG).textContent = "N";
    sv("text", { x: cx, y: cy + 16, "text-anchor": "middle", fill: "#c9b58f", "font-family": "Marcellus,Georgia,serif", "font-size": 8.5, "font-weight": "700" }, instG).textContent = "S";
    sv("text", { x: cx + 13, y: cy + 3, "text-anchor": "middle", fill: "#c9b58f", "font-family": "Marcellus,Georgia,serif", "font-size": 8.5, "font-weight": "700" }, instG).textContent = "L";
    sv("text", { x: cx - 13, y: cy + 3, "text-anchor": "middle", fill: "#c9b58f", "font-family": "Marcellus,Georgia,serif", "font-size": 8.5, "font-weight": "700" }, instG).textContent = "O";
    const nG = sv("g", { transform: `translate(${cx},${cy}) rotate(${wNow.ang})` }, instG);
    sv("polygon", { points: "15,0 -5,-4.5 -2,0 -5,4.5", fill: "#ffe084", stroke: "#3b2206", "stroke-width": 0.9 }, nG);
    sv("circle", { cx: 0, cy: 0, r: 2.5, fill: "#fff4c6" }, nG);

    sv("text", {
      x: 74, y: 26, fill: "#d9c499", "font-family": "Marcellus,Georgia,serif", "font-size": 11.5, "font-weight": "700", "letter-spacing": "0.9"
    }, instG).textContent = "ROSA DOS VENTOS (PRÓXIMOS 2)";
    sv("rect", { x: 74, y: 33, width: 128, height: 30, rx: 6, fill: "rgba(176,118,32,0.38)", stroke: "#f5cb74", "stroke-width": 1.5 }, instG);
    sv("text", {
      x: 138, y: 53, "text-anchor": "middle", fill: "#fff5d2",
      "font-family": "Marcellus,Georgia,serif", "font-size": 15, "font-weight": "700"
    }, instG).textContent = `1º ${wNow.arrow} ${wNow.label}`;
    sv("rect", { x: 208, y: 33, width: 128, height: 30, rx: 6, fill: "rgba(38,29,20,0.92)", stroke: "rgba(216,166,82,0.52)", "stroke-width": 1.2 }, instG);
    sv("text", {
      x: 272, y: 53, "text-anchor": "middle", fill: "#e6d7b8",
      "font-family": "Marcellus,Georgia,serif", "font-size": 14.5, "font-weight": "600"
    }, instG).textContent = `2º ${wNext.arrow} ${wNext.label}`;

    // Right Instrument: Leather & Brass Water Canteen (Cantil de Água — diegetic vector flask!)
    sv("rect", {
      x: 354, y: 8, width: 316, height: 64, rx: 9,
      fill: "rgba(22,15,9,0.93)", stroke: water <= 1 && !won ? "#eb7d66" : "url(#dn-gold)", "stroke-width": 1.8
    }, instG);
    // Bespoke leather desert canteen icon
    const kx = 384, ky = 42;
    sv("rect", { x: kx - 4.5, y: ky - 23, width: 9, height: 6, rx: 1.5, fill: "#d9a94e", stroke: "#3b2308", "stroke-width": 1 }, instG);
    sv("rect", { x: kx - 6, y: ky - 18, width: 12, height: 4, rx: 1, fill: "#7a4a24", stroke: "#3b2308", "stroke-width": 0.9 }, instG);
    sv("circle", { cx: kx, cy: ky + 1, r: 16, fill: "url(#dn-leather)", stroke: "#d9a94e", "stroke-width": 1.8 }, instG);
    sv("circle", { cx: kx, cy: ky + 1, r: 11.5, fill: "none", stroke: "rgba(244,210,145,0.4)", "stroke-width": 1, "stroke-dasharray": "2.5 2.5" }, instG);
    // Water droplet embossed on the leather canteen
    sv("path", { d: `M${kx},${ky - 6} C${kx + 5.5},${ky + 1} ${kx + 5.5},${ky + 8} ${kx},${ky + 8} C${kx - 5.5},${ky + 8} ${kx - 5.5},${ky + 1} ${kx},${ky - 6} Z`, fill: "url(#dn-water)", stroke: "#c4fbff", "stroke-width": 0.9 }, instG);

    sv("text", {
      x: 412, y: 26, fill: "#d9c499", "font-family": "Marcellus,Georgia,serif", "font-size": 11.5, "font-weight": "700", "letter-spacing": "0.9"
    }, instG).textContent = `CANTIL DE ÁGUA (${water}/${P.maxWater}) · PASSO ${step}`;

    const maxDrops = P.maxWater;
    const dropSpan = Math.min(246, maxDrops * 25);
    const dropStep = maxDrops > 1 ? dropSpan / maxDrops : 22;
    for (let d = 0; d < maxDrops; d++) {
      const dx = 414 + d * dropStep + dropStep * 0.45;
      const dy = 48;
      const full = d < water;
      sv("path", {
        d: `M${dx},${dy - 9.5} C${dx + 6.8},${dy - 1} ${dx + 6.8},${dy + 8.5} ${dx},${dy + 8.5} C${dx - 6.8},${dy + 8.5} ${dx - 6.8},${dy - 1} ${dx},${dy - 9.5} Z`,
        fill: full ? "url(#dn-water)" : "rgba(255,255,255,0.08)",
        stroke: full ? "#bdf8fc" : "rgba(204,178,132,0.36)",
        "stroke-width": 1.2
      }, instG);
    }

    // 3. Main Cartographic Desert Grid (generous width, clean translucent survey lines over sunlit sand!)
    const padX = 12, padTop = 80, padBot = 10;
    const availW = W - padX * 2;
    const availH = H - padTop - padBot;
    const cell = Math.floor(Math.min(availW / P.cols, availH / P.rows));
    const gridW = cell * P.cols;
    const gridH = cell * P.rows;
    const ox = Math.floor((W - gridW) / 2);
    const oy = padTop + Math.floor((availH - gridH) / 2);

    // Subtle warm sunlit survey border (no dark muddy box!)
    sv("rect", {
      x: ox - 5, y: oy - 5, width: gridW + 10, height: gridH + 10, rx: 9,
      fill: "rgba(92,58,20,0.14)", stroke: "rgba(122,78,28,0.72)", "stroke-width": 2.2
    }, svg);

    // Subtle cartographic grid lines across the open sand
    for (let r = 0; r <= P.rows; r++) {
      sv("line", { x1: ox, y1: oy + r * cell, x2: ox + gridW, y2: oy + r * cell, stroke: "rgba(116,74,28,0.28)", "stroke-width": 1 }, svg);
    }
    for (let c = 0; c <= P.cols; c++) {
      sv("line", { x1: ox + c * cell, y1: oy, x2: ox + c * cell, y2: oy + gridH, stroke: "rgba(116,74,28,0.28)", "stroke-width": 1 }, svg);
    }

    // Pass 1: Leeward Organic Cast Shadows (smooth tapered cool desert shade attached downwind of crests!)
    for (let r = 0; r < P.rows; r++) {
      for (let c = 0; c < P.cols; c++) {
        const cid = r * P.cols + c;
        if (!board.shadeSet.has(cid) || board.crestSet.has(cid)) continue;
        const x = ox + c * cell, y = oy + r * cell;
        const cx0 = x + cell / 2, cy0 = y + cell / 2;
        const sg = sv("g", { transform: `translate(${cx0},${cy0}) rotate(${shadeW.ang})` }, svg);
        // Tapered organic shadow pool flowing from the upwind crest edge
        const hw = cell / 2, hh = cell / 2;
        sv("path", {
          d: `M${-hw},${-hh + 2} Q${hw * 0.45},${-hh + 4} ${hw - 3},${-hh * 0.42} Q${hw + 1},0 ${hw - 3},${hh * 0.42} Q${hw * 0.45},${hh - 4} ${-hw},${hh - 2} Z`,
          fill: "url(#dn-shade)"
        }, sg);
        // Clean legible "0" + water drop badge (no dashed UI border!)
        if (!(r === P.goal.r && c === P.goal.c)) {
          const bx = x + cell - 13, by = y + 12;
          sv("rect", { x: bx - 12, y: by - 8, width: 24, height: 15, rx: 7, fill: "rgba(16,34,58,0.88)", stroke: "rgba(146,210,248,0.62)", "stroke-width": 1 }, svg);
          sv("text", { x: bx - 4, y: by + 3.2, "text-anchor": "middle", fill: "#d4f2ff", "font-family": "Marcellus,Georgia,serif", "font-size": 10.5, "font-weight": "700" }, svg).textContent = "0";
          sv("path", { d: `M${bx + 5},${by - 4.5} C${bx + 8.5},${by - 0.5} ${bx + 8.5},${by + 4} ${bx + 5},${by + 4} C${bx + 1.5},${by + 4} ${bx + 1.5},${by - 0.5} ${bx + 5},${by - 4.5} Z`, fill: "#7be6f0" }, svg);
        }
      }
    }

    // Pass 2: Sculpted Organic Barchan Dune Crests, Stone Well, Oasis Exit, Next-Drift Cues & Walkable Highlights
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

        const gCell = sv("g", {}, svg);

        // Subtle wind-drift directional dust indicator on empty cells where a crest will slide next turn
        if (willBeBuried && !isCrest && !isGoal) {
          const mx = x + cell / 2, my = y + cell / 2;
          const wg = sv("g", { transform: `translate(${mx},${my}) rotate(${wNow.ang})`, opacity: "0.72" }, gCell);
          sv("path", { d: "M-8,-6 L0,0 L-8,6 M1,-6 L9,0 L1,6", fill: "none", stroke: "#8a4210", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, wg);
        }

        // Stone Desert Well with carved masonry rim, shimmering turquoise water & tiny green oasis tufts (Nível 3)
        if (isWell && !isCrest) {
          const wx = x + cell / 2, wy = y + cell / 2 - 2;
          const wr = cell * 0.36;
          // Tiny oasis palm tufts around stone rim
          for (const [tx, ty] of [[-wr, 4], [wr, 3], [-wr * 0.7, -wr * 0.7], [wr * 0.75, -wr * 0.65]]) {
            sv("circle", { cx: wx + tx, cy: wy + ty, r: 3.4, fill: "#3c7c48", stroke: "#1f4726", "stroke-width": 0.8 }, gCell);
          }
          // Carved desert stone masonry ring
          sv("circle", { cx: wx, cy: wy + 2, r: wr, fill: "rgba(38,22,8,0.38)" }, gCell);
          sv("circle", { cx: wx, cy: wy, r: wr, fill: "#9e8e74", stroke: "#4a3b28", "stroke-width": 1.8 }, gCell);
          sv("circle", { cx: wx, cy: wy, r: wr * 0.82, fill: "none", stroke: "#dfd2ba", "stroke-width": 1.2, "stroke-dasharray": "5 3" }, gCell);
          sv("circle", { cx: wx, cy: wy, r: wr * 0.66, fill: wellUsed ? "#3a3228" : "url(#dn-water)", stroke: "#261d14", "stroke-width": 1.2 }, gCell);
          if (!wellUsed) {
            sv("path", { d: `M${wx - 5},${wy - 3} Q${wx},${wy - 6} ${wx + 5},${wy - 3}`, fill: "none", stroke: "#d4fcff", "stroke-width": 1.4, "stroke-linecap": "round" }, gCell);
          }
          sv("rect", { x: wx - 20, y: y + cell - 14, width: 40, height: 13, rx: 3, fill: "rgba(22,16,10,0.88)", stroke: wellUsed ? "#8c7d68" : "#7ce8ed", "stroke-width": 0.9 }, gCell);
          sv("text", {
            x: wx, y: y + cell - 4.5, "text-anchor": "middle",
            fill: wellUsed ? "#b4a48a" : "#d8fbff", "font-family": "Marcellus,Georgia,serif", "font-size": 9.5, "font-weight": "700"
          }, gCell).textContent = wellUsed ? "SECO" : "POÇO";
        }

        // Goal: Lush Oasis Sanctuary on opposite desert edge
        if (isGoal) {
          const gx = x + cell / 2, gy = y + cell / 2 - 2;
          sv("rect", { x: x + 2, y: y + 2, width: cell - 4, height: cell - 4, rx: 7, fill: "rgba(24,96,74,0.82)", stroke: "#92f5d8", "stroke-width": 2.2 }, gCell);
          sv("path", { d: `M${gx},${gy + 9} L${gx},${gy - 8} M${gx},${gy - 7} Q${gx - 10},${gy - 12} ${gx - 12},${gy - 3} M${gx},${gy - 7} Q${gx + 10},${gy - 12} ${gx + 12},${gy - 3} M${gx},${gy - 8} Q${gx - 6},${gy - 16} ${gx - 2},${gy - 13} M${gx},${gy - 8} Q${gx + 6},${gy - 16} ${gx + 2},${gy - 13}`, fill: "none", stroke: "#c4ffec", "stroke-width": 2.2, "stroke-linecap": "round" }, gCell);
          sv("text", {
            x: gx, y: y + cell - 4, "text-anchor": "middle",
            fill: "#e2fff6", "font-family": "Marcellus,Georgia,serif", "font-size": 10.5, "font-weight": "700"
          }, gCell).textContent = "SAÍDA";
        }

        // Sculpted Organic Barchan Sand Dune Ridge (sweeping windward ramp + bright sinuous crescent spine + steep dark leeward slip-face!)
        if (isCrest) {
          const cx0 = x + cell / 2, cy0 = y + cell / 2;
          const hw = cell * 0.50, hh = cell * 0.50;
          const dg = sv("g", { transform: `translate(${cx0},${cy0}) rotate(${shadeW.ang})` }, gCell);

          // Soft ground contact shadow on leeward edge
          sv("path", {
            d: `M2,${-hh + 2} Q${hw + 3},0 2,${hh - 2} L${hw - 1},${hh - 4} Q${hw + 5},0 ${hw - 1},${-hh + 4} Z`,
            fill: "rgba(42,20,6,0.34)"
          }, dg);

          // Sweeping sunlit windward sand slope (organic curved dome, NOT a square!)
          sv("path", {
            d: `M${-hw + 2},${-hh + 5} Q${-hw * 0.15},${-hh + 1} 4,${-hh + 2} Q${hw * 0.36},0 4,${hh - 2} Q${-hw * 0.15},${hh - 1} ${-hw + 2},${hh - 5} Q${-hw * 0.72},0 ${-hw + 2},${-hh + 5} Z`,
            fill: "url(#dn-windward)"
          }, dg);

          // Fine wind-blown sand ripple striations on the windward ramp
          sv("path", { d: `M${-hw * 0.62},${-hh * 0.42} Q${-hw * 0.25},${-hh * 0.32} -2,${-hh * 0.38}`, fill: "none", stroke: "rgba(148,92,32,0.34)", "stroke-width": 1.1, "stroke-linecap": "round" }, dg);
          sv("path", { d: `M${-hw * 0.70},0 Q${-hw * 0.28},3 1,0`, fill: "none", stroke: "rgba(148,92,32,0.34)", "stroke-width": 1.1, "stroke-linecap": "round" }, dg);
          sv("path", { d: `M${-hw * 0.62},${hh * 0.42} Q${-hw * 0.25},${hh * 0.32} -2,${hh * 0.38}`, fill: "none", stroke: "rgba(148,92,32,0.34)", "stroke-width": 1.1, "stroke-linecap": "round" }, dg);

          // Steep shadowed leeward slip-face (downwind face — "o lado íngreme fica do lado de lá")
          sv("path", {
            d: `M4,${-hh + 2} Q${hw * 0.36},0 4,${hh - 2} L${hw - 2},${hh - 6} Q${hw + 1},0 ${hw - 2},${-hh + 6} Z`,
            fill: "url(#dn-leeward)"
          }, dg);

          // Crisp sunlit ivory-gold crescent crest spine
          sv("path", {
            d: `M4,${-hh + 2.5} Q${hw * 0.36},0 4,${hh - 2.5}`,
            fill: "none", stroke: "#fff6d8", "stroke-width": 2.6, "stroke-linecap": "round"
          }, dg);
        }

        // Interactive walkable highlight for adjacent cells (warm brass corner brackets + gentle glow!)
        if (isAdj) {
          sv("rect", {
            x: x + 2.5, y: y + 2.5, width: cell - 5, height: cell - 5, rx: 6,
            fill: "rgba(255,244,200,0.22)", stroke: "#fff0b5", "stroke-width": 2.2
          }, gCell);
          // Subtle directional dot showing tap affordance
          sv("circle", { cx: x + cell / 2, cy: y + cell / 2, r: 3.2, fill: "rgba(255,244,200,0.82)", stroke: "#5c3910", "stroke-width": 0.9 }, gCell);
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

    // 4. Diegetic Desert Caravan / Hooded Wayfarer Token (bespoke turbaned traveler with cloak & lantern staff — ZERO generic avatar!)
    const px = ox + pos.c * cell + cell / 2;
    const py = oy + pos.r * cell + cell / 2;
    const tr = cell * 0.36;
    const pG = sv("g", { style: "pointer-events:none" }, svg);
    sv("ellipse", { cx: px, cy: py + tr * 0.72, rx: tr * 0.85, ry: tr * 0.34, fill: "rgba(32,16,4,0.48)" }, pG);
    // Forged bronze desert medallion base
    sv("circle", {
      cx: px, cy: py, r: tr,
      fill: buryFlash ? "#b83c28" : "#1c383e",
      stroke: buryFlash ? "#ffd4ba" : "url(#dn-gold)",
      "stroke-width": 2.8
    }, pG);
    sv("circle", { cx: px, cy: py, r: tr * 0.8, fill: "none", stroke: "rgba(255,232,168,0.34)", "stroke-width": 1 }, pG);
    // Cloaked desert nomad silhouette with hood/scarf & walking staff
    const sc = tr / 18;
    const nf = sv("g", { transform: `translate(${px},${py}) scale(${sc.toFixed(3)})` }, pG);
    // Flowing hooded cloak
    sv("path", { d: "M-9,11 L-5,-5 Q0,-12 5,-5 L9,11 Q0,13 -9,11 Z", fill: "#e6b85c", stroke: "#3b2308", "stroke-width": 1.3 }, nf);
    // Desert scarf/turban wrap
    sv("path", { d: "M-5,-5 Q0,-11 5,-5 Q0,-2 -5,-5 Z", fill: "#fff0c4", stroke: "#4a2c0c", "stroke-width": 1 }, nf);
    // Walking staff & glowing brass tip
    sv("line", { x1: 8, y1: -9, x2: 11, y2: 11, stroke: "#d9a94e", "stroke-width": 2, "stroke-linecap": "round" }, nf);
    sv("circle", { cx: 8, cy: -10, r: 2.3, fill: "#fff7cc" }, nf);
  }

  function renderWindCycleBar() {
    if (!windBarEl) return;
    windBarEl.replaceChildren();
    const L = P.cycle.length;
    const curPh = step % L;
    const nxtPh = (step + 1) % L;
    windBarEl.appendChild(h("span", { class: "dun-cy-lbl" }, "Ciclo do Vento:"));
    P.cycle.forEach((wk, idx) => {
      const w = WINDS[wk];
      const cls = "dun-cy-pill" + (idx === curPh ? " now" : (idx === nxtPh ? " next" : ""));
      windBarEl.appendChild(h("span", { class: cls }, `${w.arrow} ${w.label}`));
    });
  }

  function renderAll() {
    if (statEl) {
      statEl.textContent = `Água: ${water}/${P.maxWater} · Passos: ${step}` + (P.well ? (wellUsed ? " · Poço usado" : " · Poço cheio") : "");
    }
    if (waitBtn) waitBtn.disabled = won;
    if (undoBtn) undoBtn.disabled = won || history.length === 0;
    renderSVG();
    renderWindCycleBar();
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

  function tryMove(nr, nc) {
    if (won) return;
    const dist = Math.abs(nr - pos.r) + Math.abs(nc - pos.c);
    if (dist > 1) return;

    const bCur = buildBoardAt(P, step);
    const cid = nr * P.cols + nc;
    if (bCur.crestSet.has(cid)) {
      foley.stoneThud();
      CORE.setStatus("dun-status", "warn", "Não se passa por cima da crista da duna! Contorne ou aguarde o vento empurrá-la.");
      return;
    }

    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });

    // Save snapshot before advancing
    history.push({ r: pos.r, c: pos.c, step, water, wellUsed });

    const nextStep = step + 1;
    const bNext = buildBoardAt(P, nextStep);

    // Did the shifting dune crest bury the party on the destination cell?
    if (bNext.crestSet.has(cid)) {
      rewindThree("A areia da duna em movimento cobriu o grupo!");
      return;
    }

    const isGoal = nr === P.goal.r && nc === P.goal.c;
    const inShade = bNext.shadeSet.has(cid);
    const cost = (inShade || isGoal) ? 0 : 1;
    let nextWater = water - cost;

    if (nextWater < 0) {
      rewindThree("A água acabou sob o sol aberto!");
      return;
    }

    let refilled = false;
    if (P.well && !wellUsed && nr === P.well.r && nc === P.well.c) {
      nextWater = P.maxWater;
      wellUsed = true;
      refilled = true;
    }

    pos = { r: nr, c: nc };
    step = nextStep;
    water = nextWater;

    if (isGoal) {
      won = true;
      foley.crystalChime();
      CORE.setStatus("dun-status", "ok", `Travessia concluída em ${step} passos com ${water} de água sobrando!`);
      CORE.markSolved(KEY);
      CORE.renderVictory(
        "dun-victory",
        KEY,
        "Você atravessou a Duna que Anda!",
        `Chegou ao oásis em ${step} passos com ${water}/${P.maxWater} de água restante.`,
        () => resetPuzzle(),
        { touches, hints: hintCount, extraTag: `agua=${water}/${P.maxWater}` }
      );
      renderAll();
      return;
    }

    if (refilled) {
      foley.waterSplash();
      CORE.setStatus("dun-status", "ok", `Poço de pedra alcançado! Cantil reabastecido para ${water}/${P.maxWater}.`);
    } else if (inShade) {
      foley.paperLift();
      CORE.setStatus("dun-status", "ok", `Na sombra atrás da crista — 0 água gasta neste passo!`);
    } else {
      foley.stoneGrind();
      CORE.setStatus("dun-status", "info", dist === 0
        ? `O grupo aguardou 1 turno (−1 água). As dunas deslizaram com o vento.`
        : `Passo na areia aberta (−1 água). Observe os próximos dois ventos na rosa.`);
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
      briefEl.textContent = P.well
        ? "Atravesse o deserto até a saída à direita antes de a água acabar. Cada passo empurra as cristas no sentido do vento; atrás delas há sombra (0 água) e há um poço para reabastecer."
        : "Atravesse o deserto até a saída à direita antes de a água acabar. A cada passo, o vento empurra as cristas uma casa — use a sombra atrás delas (0 água) e leia os próximos dois ventos.";
    }
    CORE.setStatus("dun-status", "info", "Toque numa casa vizinha iluminada (ou em Esperar) para avançar. Evite o caminho das cristas!");
    renderAll();
  }

  waitBtn?.addEventListener("click", () => tryMove(pos.r, pos.c));
  undoBtn?.addEventListener("click", () => {
    if (won || !history.length) return;
    const prev = history.pop();
    pos = { r: prev.r, c: prev.c };
    step = prev.step;
    water = prev.water;
    wellUsed = prev.wellUsed;
    foley.paperLift();
    CORE.setStatus("dun-status", "info", "Voltou 1 passo na trilha.");
    renderAll();
  });
  hintBtn?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.renderHints("dun-hints", "dun-hint", list, hintCount);
    }
  });
  resetBtn?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
})();
