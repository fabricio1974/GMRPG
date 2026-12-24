/* Puzzle 7 — O Chão que Estala (Masmorras · Peso & Estrutura)
 * Top-down mossy cracked flagstone corridor with creeping roots and bronze door.
 * Cracks (0..3) directly show tile weight capacity (4..1). Pebbles beside each
 * occupied tile show summed load. Levels 2 & 3 introduce a wooden sled-plank
 * dividing cargo load across two adjacent tiles; Level 3 adds +1 crack after use.
 */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook, registerConfigHook, getConfig, mulberry32, hashSeed } = CORE;

  const svg = $("chao-svg");
  const canvas = $("chao-canvas");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => Boolean(reducedMotionMQ && reducedMotionMQ.matches);

  // Tile cracks -> max load capacity: 0 cracks = 4, 1 crack = 3, 2 cracks = 2, 3 cracks = 1, 4+ = collapsed (0)
  const capOf = cracks => Math.max(0, 4 - cracks);

  /* ==================== CORRIDOR PATH & WEAR SOLVER ==================== */
  // Finds shortest orthogonal path from entrance (col -1) to door (col cols)
  // for a unit needing `needHead` capacity on each tile it enters (and optionally `needTail` on previous tile).
  function findGridPath(cracksGrid, rows, cols, needHead, needTail = 0) {
    const startStates = [];
    const dist = new Map();
    const prev = new Map();
    const queue = [];

    for (let r = 0; r < rows; r++) {
      if (capOf(cracksGrid[r][0]) >= needHead) {
        const k = `${r},0`;
        dist.set(k, 1);
        prev.set(k, null);
        queue.push([r, 0]);
      }
    }

    const dirs = [[0, 1], [1, 0], [-1, 0], [0, -1]];
    let qi = 0;
    while (qi < queue.length) {
      const [r, c] = queue[qi++];
      if (c === cols - 1) {
        // Reconstruct path
        const path = [];
        let cur = `${r},${c}`;
        while (cur) {
          const [pr, pc] = cur.split(",").map(Number);
          path.push([pr, pc]);
          cur = prev.get(cur);
        }
        return path.reverse();
      }
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (capOf(cracksGrid[nr][nc]) < needHead) continue;
        if (needTail > 0 && capOf(cracksGrid[r][c]) < needTail) continue;
        const nk = `${nr},${nc}`;
        if (dist.has(nk)) continue;
        dist.set(nk, dist.get(`${r},${c}`) + 1);
        prev.set(nk, `${r},${c}`);
        queue.push([nr, nc]);
      }
    }
    return null;
  }

  // Independent full solver verifying that both explorers AND cargo can cross to the door!
  // On Level 3 (wear = true), simulates real +1 crack wear after first crossing!
  function solveChao(grid, rows, cols, nivel) {
    const wear = nivel === 3;
    // Crossing A: Leve (1) + Carga (2 on N1 -> total 3; or 4 on plank in N2/N3 -> front 1+2=3, back 2)
    // Crossing B: Forte (2) alone (needs >= 2)
    const testOrder = firstHeavy => {
      const g = grid.map(row => row.slice());
      if (firstHeavy) {
        const pHeavy = findGridPath(g, rows, cols, 2, 0);
        if (!pHeavy) return null;
        if (wear) for (const [r, c] of pHeavy) g[r][c] = Math.min(4, g[r][c] + 1);
        const pCargo = findGridPath(g, rows, cols, 3, nivel >= 2 ? 2 : 0);
        if (!pCargo) return null;
        return { first: "forte", pCargo, pHeavy };
      } else {
        const pCargo = findGridPath(g, rows, cols, 3, nivel >= 2 ? 2 : 0);
        if (!pCargo) return null;
        if (wear) {
          // Stepping off each tile adds +1 crack; plank trailing also exits each tile once!
          // In our rule, a tile wears by +1 once per crossing pass leaving it (so Leve+plank leaving a tile adds +1 crack).
          for (const [r, c] of pCargo) g[r][c] = Math.min(4, g[r][c] + 1);
        }
        const pHeavy = findGridPath(g, rows, cols, 2, 0);
        if (!pHeavy) return null;
        return { first: "leve", pCargo, pHeavy };
      }
    };

    return testOrder(false) || testOrder(true);
  }

  /* ==================== SEEDED CORRIDOR GENERATOR ==================== */
  function generateChaoConfig(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `chao:n${nivel}`));
    const rows = nivel === 1 ? 4 : 5;
    const cols = nivel === 1 ? 6 : nivel === 2 ? 7 : 8;
    const hasPlank = nivel >= 2;
    const wearOnExit = nivel === 3;
    const cargoWeight = hasPlank ? 4 : 2;

    function buildWindingPath(startRow) {
      const path = [[startRow, 0]];
      const used = new Set([`${startRow},0`]);
      let r = startRow, c = 0;
      let guard = 0;
      while (c < cols - 1 && guard++ < 80) {
        const moves = [];
        if (c + 1 < cols && !used.has(`${r},${c + 1}`)) moves.push([r, c + 1, 2]);
        if (r > 0 && !used.has(`${r - 1},${c}`)) moves.push([r - 1, c, 1]);
        if (r < rows - 1 && !used.has(`${r + 1},${c}`)) moves.push([r + 1, c, 1]);
        if (!moves.length) {
          // Step right unconditionally
          c++;
          path.push([r, c]);
          used.add(`${r},${c}`);
          continue;
        }
        // Bias slightly toward vertical weaves so path isn't a straight horizontal line
        const pickM = moves[Math.floor(rng() * moves.length)];
        r = pickM[0]; c = pickM[1];
        path.push([r, c]);
        used.add(`${r},${c}`);
      }
      return path;
    }

    for (let attempt = 0; attempt < 200; attempt++) {
      // Base grid filled mostly with weak/fragile tiles (2 or 3 cracks) + occasional collapsed root pit
      const grid = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => {
          const u = rng();
          if (u < 0.14) return 4; // root-cracked hole
          if (u < 0.54) return 3; // cap 1
          if (u < 0.86) return 2; // cap 2
          return 1;               // cap 3
        })
      );

      // Carve a genuine winding cargo path (cap 3 or 4, with at least two cap=3 tiles so Forte+Carga=4 can't brute force!)
      const startA = Math.floor(rng() * rows);
      const pathA = buildWindingPath(startA);
      pathA.forEach(([r, c], idx) => {
        grid[r][c] = (idx % 2 === 1 || rng() < 0.58) ? 1 : 0; // cap 3 or 4
      });
      // Guarantee at least 2 tiles along pathA are 1-crack (cap 3)
      if (pathA.length >= 4) {
        grid[pathA[1][0]][pathA[1][1]] = 1;
        grid[pathA[Math.floor(pathA.length / 2)][0]][pathA[Math.floor(pathA.length / 2)][1]] = 1;
      }

      // Carve a second corridor path for Forte (cap 2 or 3) starting on a different row
      const startB = (startA + 1 + Math.floor(rng() * (rows - 1))) % rows;
      const pathB = buildWindingPath(startB);
      pathB.forEach(([r, c]) => {
        if (grid[r][c] > 2) grid[r][c] = 2;
      });

      // Make sure there is NO trivial straight horizontal row of cap >= 3
      let hasTrivialRow = false;
      for (let r = 0; r < rows; r++) {
        if (grid[r].every(cr => capOf(cr) >= 3)) hasTrivialRow = true;
      }
      if (hasTrivialRow && attempt < 150) continue;

      const sol = solveChao(grid, rows, cols, nivel);
      if (!sol) continue;

      const firstStep = sol.pCargo[0];
      const hints = [
        "Conte as rachaduras de cada laje antes de pisar: 0 rachaduras = aguenta 4 pedrinhas; 1 = aguenta 3; 2 = aguenta 2; 3 = aguenta 1.",
        hasPlank
          ? `A carga pesa ${cargoWeight} e quebra qualquer laje se for carregada direto. Ative a tábua com o Guia (peso 1): a carga se divide (2 na laje dele + 2 na laje anterior), somando apenas 3 onde ele pisa.${wearOnExit ? " Lembre-se: cada laje ganha +1 rachadura ao sair dela!" : ""}`
          : "O Guarda (peso 2) com a Carga (peso 2) soma 4 e quebra lajes com 1 rachadura. Deixe o Guia (peso 1) levar a Carga (total 3) pelas lajes de até 1 rachadura!",
        `Leve o Guia com a Carga${hasPlank ? " na tábua" : ""} começando pela laje da linha ${firstStep[0] + 1}, coluna 1 (depois siga pelas lajes com 0 ou 1 rachadura até a porta).`
      ];

      return { rows, cols, grid, hasPlank, wearOnExit, cargoWeight, hints };
    }

    // Deterministic fallback
    const grid = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => (r === 1 ? 1 : r === 2 ? 2 : 3))
    );
    return {
      rows, cols, grid, hasPlank, wearOnExit, cargoWeight,
      hints: [
        "Menos rachaduras significa laje mais resistente (0 = 4, 1 = 3, 2 = 2, 3 = 1).",
        hasPlank ? "Use a tábua com o Guia (peso 1) para dividir o peso da carga (4 → 2 + 2)." : "O Guia (peso 1) levando a Carga (2) soma apenas 3.",
        "Comece entrando pela linha 2, coluna 1."
      ]
    };
  }

  /* ==================== STATE & INTERACTIVE MODEL ==================== */
  // Actors:
  // - leve:  { id:"leve",  name:"Guia",   weight:1, r:0, c:-1, carrying:false, dusty:false }
  // - forte: { id:"forte", name:"Guarda", weight:2, r:2, c:-1, carrying:false, dusty:false }
  // - cargo: { r:1, c:-1, carrier: null|"leve"|"forte", plankTail: null|{r,c} }
  // c === -1 means Entrada (left solid ledge); c === cols means Porta (right solid ledge).
  let activeCfg = { seed: 4821, nivel: 2, dica: 0 };
  let puzzle = null;
  let cracks = [];
  let actors = {};
  let cargo = {};
  let selectedId = "leve";
  let plankMode = false;
  let history = [];
  let steps = 0;
  let hintsShown = 0;
  let won = false;
  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  const dustPuffs = [];

  // Geometry metrics (recomputed on build)
  let G = { x0: 140, y0: 78, tileW: 112, tileH: 112, rows: 4, cols: 6 };

  function cloneState() {
    return {
      cracks: cracks.map(row => row.slice()),
      actors: {
        leve: { ...actors.leve },
        forte: { ...actors.forte }
      },
      cargo: {
        r: cargo.r, c: cargo.c, carrier: cargo.carrier,
        plankTail: cargo.plankTail ? { ...cargo.plankTail } : null
      },
      plankMode,
      selectedId,
      steps
    };
  }

  function restoreState(snap) {
    cracks = snap.cracks.map(row => row.slice());
    actors = { leve: { ...snap.actors.leve }, forte: { ...snap.actors.forte } };
    cargo = {
      r: snap.cargo.r, c: snap.cargo.c, carrier: snap.cargo.carrier,
      plankTail: snap.cargo.plankTail ? { ...snap.cargo.plankTail } : null
    };
    plankMode = snap.plankMode;
    selectedId = snap.selectedId;
    steps = snap.steps;
  }

  function tileWeightMap(testActors = actors, testCargo = cargo) {
    const map = {};
    const add = (r, c, w) => {
      if (c < 0 || c >= puzzle.cols) return;
      const k = `${r},${c}`;
      map[k] = (map[k] || 0) + w;
    };
    add(testActors.leve.r, testActors.leve.c, testActors.leve.weight);
    add(testActors.forte.r, testActors.forte.c, testActors.forte.weight);

    if (testCargo.c >= 0 && testCargo.c < puzzle.cols) {
      if (testCargo.plankTail) {
        const half = puzzle.cargoWeight / 2;
        add(testCargo.r, testCargo.c, half);
        if (testCargo.plankTail.c >= 0 && testCargo.plankTail.c < puzzle.cols) {
          add(testCargo.plankTail.r, testCargo.plankTail.c, half);
        }
      } else {
        add(testCargo.r, testCargo.c, puzzle.cargoWeight);
      }
    }
    return map;
  }

  function cellCenter(r, c) {
    if (c < 0) return { x: G.x0 - 66, y: G.y0 + (r + 0.5) * G.tileH };
    if (c >= G.cols) return { x: G.x0 + G.cols * G.tileW + 66, y: G.y0 + (r + 0.5) * G.tileH };
    return { x: G.x0 + (c + 0.5) * G.tileW, y: G.y0 + (r + 0.5) * G.tileH };
  }

  function isNeighborStep(fromR, fromC, toR, toC) {
    // From Entrance ledge (col -1), can step onto ANY row in col 0
    if (fromC === -1 && toC === 0) return true;
    // To Door ledge (col cols), can step from ANY row in col cols-1
    if (fromC === puzzle.cols - 1 && toC === puzzle.cols) return true;
    // Back to Entrance from col 0
    if (fromC === 0 && toC === -1) return true;
    // Back from Door to col cols-1
    if (fromC === puzzle.cols && toC === puzzle.cols - 1) return true;
    // Standard orthogonal step inside corridor
    return Math.abs(fromR - toR) + Math.abs(fromC - toC) === 1;
  }

  function spawnDustCloud(x, y, count = 18) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const sp = 28 + Math.random() * 68;
      dustPuffs.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 7 + Math.random() * 14,
        life: 0.75 + Math.random() * 0.45,
        age: 0
      });
    }
  }

  /* ==================== MOVE EXECUTION & COLLAPSE HANDLING ==================== */
  function toggleCarryForSelected() {
    if (won) return;
    const act = actors[selectedId];
    if (!act) return;
    if (cargo.carrier === selectedId) {
      // Put down cargo on current ledge/tile (if tile can hold it)
      cargo.carrier = null;
      cargo.plankTail = null;
      foley.stoneThud();
      setStatus("chao-status", "info", `${act.name} soltou a carga.`);
      renderScene();
      return;
    }
    // Can pick up if on same zone/tile or adjacent
    const sameZone = (act.c < 0 && cargo.c < 0) || (act.c >= puzzle.cols && cargo.c >= puzzle.cols) ||
      (act.r === cargo.r && act.c === cargo.c) ||
      (Math.abs(act.r - cargo.r) + Math.abs(act.c - cargo.c) === 1 && act.c >= 0 && cargo.c >= 0);
    if (!sameZone) {
      foley.stoneThud();
      setStatus("chao-status", "warn", `Aproxime ${act.name} da carga para pegá-la.`);
      return;
    }
    cargo.carrier = selectedId;
    cargo.r = act.r;
    cargo.c = act.c;
    cargo.plankTail = null;
    foley.bronzeClink(0.95);
    const modeTxt = plankMode && puzzle.hasPlank ? " sobre a tábua (peso dividido entre 2 lajes)" : "";
    setStatus("chao-status", "info", `${act.name} pegou a carga${modeTxt}. Toque numa laje vizinha para avançar.`);
    renderScene();
  }

  function tryMoveSelected(toR, toC) {
    if (won) return;
    const act = actors[selectedId];
    if (!act) return;

    if (!isNeighborStep(act.r, act.c, toR, toC)) {
      setStatus("chao-status", "info", `Toque numa laje vizinha a ${act.name} para dar um passo.`);
      return;
    }
    if (toC >= 0 && toC < puzzle.cols && cracks[toR][toC] >= 4) {
      foley.stoneThud();
      setStatus("chao-status", "warn", "Essa laje já desabou! Contorne o buraco.");
      return;
    }

    history.push(cloneState());
    if (history.length > 60) history.shift();

    const prevR = act.r, prevC = act.c;
    const carrying = cargo.carrier === selectedId;

    // Move actor
    act.r = toR;
    act.c = toC;
    act.dusty = false;

    if (carrying) {
      cargo.r = toR;
      cargo.c = toC;
      if (puzzle.hasPlank && plankMode && toC >= 0 && toC < puzzle.cols) {
        // Plank divides cargo weight across (toR, toC) and trailing (prevR, prevC)
        cargo.plankTail = { r: prevR, c: prevC };
      } else {
        cargo.plankTail = null;
      }
      if (toC >= puzzle.cols) {
        // Cargo reached the Bronze Door!
        cargo.plankTail = null;
        cargo.carrier = null;
      }
    }

    // Level 3: tile stepped OFF gains +1 crack (when actor exits a corridor tile)
    if (puzzle.wearOnExit && prevC >= 0 && prevC < puzzle.cols) {
      // If plank tail is still resting on prev tile, wear happens when plank tail leaves it;
      // otherwise apply wear immediately on exit!
      const tailStillThere = carrying && cargo.plankTail && cargo.plankTail.r === prevR && cargo.plankTail.c === prevC;
      if (!tailStillThere) {
        cracks[prevR][prevC] = Math.min(4, cracks[prevR][prevC] + 1);
      }
      // If plank tail just left an older tile, wear THAT tile!
      const prevSnap = history[history.length - 1];
      const oldTail = prevSnap.cargo.plankTail;
      if (oldTail && oldTail.c >= 0 && oldTail.c < puzzle.cols &&
         !(cargo.plankTail && cargo.plankTail.r === oldTail.r && cargo.plankTail.c === oldTail.c)) {
        cracks[oldTail.r][oldTail.c] = Math.min(4, cracks[oldTail.r][oldTail.c] + 1);
      }
    }

    steps++;

    // Check weight limit on EVERY occupied tile!
    const wMap = tileWeightMap();
    let overloadedTile = null;
    for (const [k, load] of Object.entries(wMap)) {
      const [tr, tc] = k.split(",").map(Number);
      if (load > capOf(cracks[tr][tc])) {
        overloadedTile = { r: tr, c: tc, load, cap: capOf(cracks[tr][tc]) };
        break;
      }
    }

    if (overloadedTile) {
      // Tile cracks & collapses in a puff of dust; explorer returns safely to Entrada covered in dust!
      foley.stoneCrack();
      const pt = cellCenter(overloadedTile.r, overloadedTile.c);
      spawnDustCloud(pt.x, pt.y, 22);
      // Restore cracks to before this failed step (never permanently soft-locks the corridor!)
      const before = history[history.length - 1];
      cracks = before.cracks.map(row => row.slice());
      // Return explorer (and cargo if carried) to Entrada covered in dust
      act.c = -1;
      act.r = selectedId === "leve" ? 0 : Math.min(puzzle.rows - 1, 2);
      act.dusty = true;
      if (carrying) {
        cargo.c = -1;
        cargo.r = act.r;
        cargo.plankTail = null;
      }
      setStatus(
        "chao-status",
        "warn",
        `A laje estalou! Peso (${overloadedTile.load}) passou do limite (${overloadedTile.cap}). ${act.name} voltou à entrada coberto de pó.`
      );
      renderScene();
      syncHud();
      return;
    }

    foley.stoneThud();
    renderScene();
    syncHud();
    checkVictory();
  }

  function checkVictory() {
    if (actors.leve.c >= puzzle.cols && actors.forte.c >= puzzle.cols && cargo.c >= puzzle.cols) {
      won = true;
      markSolved("chao");
      setStatus("chao-status", "ok", "Todos atravessaram o corredor com a carga até a porta de bronze!");
      renderVictory(
        "chao-victory",
        "chao",
        "Corredor Atravessado!",
        `Em ${steps} ${steps === 1 ? "passo" : "passos"}, o Guia, o Guarda e a Carga chegaram juntos à porta do outro lado sem romper o piso.`,
        resetPuzzle,
        { touches: steps, hints: hintsShown }
      );
    }
  }

  function syncHud() {
    const crossed = (actors.leve.c >= puzzle.cols ? 1 : 0) + (actors.forte.c >= puzzle.cols ? 1 : 0) + (cargo.c >= puzzle.cols ? 1 : 0);
    $("chao-stat").textContent = `Do outro lado: ${crossed}/3 · Passos: ${steps}`;
    CORE.setPuzzleStats("chao", { touches: steps, hints: hintsShown });

    const btnPlank = $("chao-plank");
    if (btnPlank) {
      btnPlank.hidden = !puzzle.hasPlank;
      btnPlank.textContent = plankMode ? "Tábua: ATIVA (divide carga 2+2)" : "Usar tábua (divide carga 2+2)";
      btnPlank.setAttribute("aria-pressed", String(plankMode));
    }
  }

  /* ==================== TOP-DOWN DUNGEON CORRIDOR SVG (HEAVY STONE & ROOTS) ==================== */
  function drawCrackLines(parent, x, y, w, h, count, seedKey) {
    if (count <= 0) return;
    const rng = mulberry32(seedKey);
    const g = sv("g", { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round", "pointer-events": "none" }, parent);

    // Organic jagged rock fractures unique per tile (NO repetitive stick-figure > < shapes!)
    const jitter = s => (rng() - 0.5) * s;
    const buildFissure = (sx, sy, ex, ey) => {
      const pts = [[sx, sy]];
      const segs = 4;
      for (let k = 1; k < segs; k++) {
        const t = k / segs;
        pts.push([sx + (ex - sx) * t + jitter(16), sy + (ey - sy) * t + jitter(16)]);
      }
      pts.push([ex, ey]);
      return pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    };

    const specs = [
      [x + w * (0.14 + rng() * 0.16), y + 2, x + w * (0.48 + rng() * 0.24), y + h - 2],
      [x + w - 2, y + h * (0.18 + rng() * 0.18), x + 2, y + h * (0.58 + rng() * 0.22)],
      [x + w * (0.64 + rng() * 0.2), y + 2, x + w * (0.12 + rng() * 0.24), y + h - 2]
    ];

    for (let i = 0; i < Math.min(3, count); i++) {
      const [sx, sy, ex, ey] = specs[i];
      const d = buildFissure(sx, sy, ex, ey);
      // Warm chipped edge highlight along fissure
      sv("path", { d, stroke: "#d9ccb4", "stroke-width": "4.2", opacity: "0.26", transform: "translate(1.2,1.2)" }, g);
      // Deep jagged limestone fracture
      sv("path", { d, stroke: "#14100b", "stroke-width": "3.0", opacity: "0.94" }, g);
      // Organic hairline side-splinter
      const mx = (sx + ex) * 0.5 + jitter(8);
      const my = (sy + ey) * 0.5 + jitter(8);
      sv("path", {
        d: `M ${mx.toFixed(1)},${my.toFixed(1)} l ${(jitter(22)).toFixed(1)},${(jitter(22)).toFixed(1)}`,
        stroke: "#1b1610", "stroke-width": "1.5", opacity: "0.78"
      }, g);
    }
  }

  function drawPebbles(parent, x, y, count, cap) {
    if (count <= 0) return;
    const g = sv("g", { "pointer-events": "none" }, parent);
    // Cluster of small rounded limestone pebbles on bottom-right rim showing exact summed weight
    for (let i = 0; i < count; i++) {
      const px = x + 11 + (i % 4) * 11;
      const py = y - 10 - Math.floor(i / 4) * 10;
      const over = i >= cap;
      sv("ellipse", {
        cx: px + 1, cy: py + 1.5, rx: 4.5, ry: 3.6,
        fill: "#090705", opacity: "0.55"
      }, g);
      sv("ellipse", {
        cx: px, cy: py, rx: 4.4, ry: 3.4,
        fill: over ? "#e87856" : "#efe1c2",
        stroke: "#2d2115", "stroke-width": "1.1"
      }, g);
    }
  }

  function renderScene() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);

    const stoneBg = sv("filter", { id: "chao-bg-grade" }, defs);
    sv("feColorMatrix", {
      type: "matrix",
      values: "0.48 0.06 0.02 0 -0.02  0.04 0.50 0.04 0 -0.02  0.02 0.05 0.42 0 -0.02  0 0 0 1 0"
    }, stoneBg);

    const tileGrad = sv("linearGradient", { id: "chao-tile", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#9a8b74" }, tileGrad);
    sv("stop", { offset: "48%", "stop-color": "#746755" }, tileGrad);
    sv("stop", { offset: "100%", "stop-color": "#4c4337" }, tileGrad);

    // Organic carved limestone mineral grain filter (kills flat plastic Post-it look!)
    const stoneGrain = sv("filter", { id: "chao-stone-grain", x: "0%", y: "0%", width: "100%", height: "100%" }, defs);
    sv("feTurbulence", { type: "fractalNoise", baseFrequency: "0.09", numOctaves: "4", seed: "19", result: "n" }, stoneGrain);
    sv("feColorMatrix", { type: "matrix", values: "0 0 0 0 0.15  0 0 0 0 0.12  0 0 0 0 0.08  0 0 0 0.34 0", in: "n", result: "c" }, stoneGrain);
    sv("feComposite", { in: "c", in2: "SourceGraphic", operator: "atop", result: "o" }, stoneGrain);
    const sm = sv("feMerge", {}, stoneGrain);
    sv("feMergeNode", { in: "SourceGraphic" }, sm);
    sv("feMergeNode", { in: "o" }, sm);

    const ledgeGrad = sv("linearGradient", { id: "chao-ledge", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#766a58" }, ledgeGrad);
    sv("stop", { offset: "50%", "stop-color": "#584f42" }, ledgeGrad);
    sv("stop", { offset: "100%", "stop-color": "#373128" }, ledgeGrad);

    const woodGrad = sv("linearGradient", { id: "chao-wood", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#c99252" }, woodGrad);
    sv("stop", { offset: "50%", "stop-color": "#8f5c28" }, woodGrad);
    sv("stop", { offset: "100%", "stop-color": "#593514" }, woodGrad);

    // 1. Dark Mossy Dungeon Floor Backdrop
    sv("image", {
      href: "./assets/puzzles-teste/camara-espelhos.jpg",
      x: 0, y: 0, width: 960, height: 660,
      preserveAspectRatio: "xMidYMid slice",
      filter: "url(#chao-bg-grade)"
    }, svg);
    sv("rect", { x: 0, y: 0, width: 960, height: 660, fill: "rgba(10,12,11,0.48)" }, svg);

    // Compute corridor tile geometry centered inside 960x660 (more generous vertical framing!)
    const availW = 668;
    const availH = 548;
    const tileSz = Math.floor(Math.min(availW / puzzle.cols, availH / puzzle.rows));
    const gridW = tileSz * puzzle.cols;
    const gridH = tileSz * puzzle.rows;
    const x0 = Math.floor((960 - gridW) / 2);
    const y0 = Math.floor((660 - gridH) / 2) + 8;
    G = { x0, y0, tileW: tileSz, tileH: tileSz, rows: puzzle.rows, cols: puzzle.cols };

    // Creeping dungeon roots framing top & bottom masonry borders
    const rootG = sv("g", { fill: "none", stroke: "#3b2c1d", "stroke-linecap": "round", opacity: "0.88" }, svg);
    sv("path", { d: `M 40,22 Q 220,48 380,26 T 760,40 T 930,18`, "stroke-width": "7.5" }, rootG);
    sv("path", { d: `M 70,642 Q 280,612 520,634 T 890,620`, "stroke-width": "8.5" }, rootG);
    sv("path", { d: `M 210,36 Q 230,68 204,90`, "stroke-width": "3.6" }, rootG);
    sv("path", { d: `M 690,624 Q 665,592 708,572`, "stroke-width": "3.8" }, rootG);

    // 2. Left Hewn Stone Entrance Ledge & Right Heavy Forged-Bronze Door Threshold
    const entG = sv("g", { cursor: "pointer", role: "button", tabindex: "0", "aria-label": "Entrada segura à esquerda" }, svg);
    sv("rect", { x: x0 - 126, y: y0, width: 118, height: gridH, rx: 5, fill: "url(#chao-ledge)", stroke: "#201a13", "stroke-width": "2.6", filter: "url(#chao-stone-grain)" }, entG);
    // Carved masonry course seams across Entrada slab
    for (let sy = y0 + 96; sy < y0 + gridH - 20; sy += 96) {
      sv("line", { x1: x0 - 124, y1: sy, x2: x0 - 10, y2: sy, stroke: "#1b1610", "stroke-width": "1.6", opacity: "0.6" }, entG);
    }
    sv("text", {
      x: x0 - 67, y: y0 - 12, "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif", "font-size": "17", "font-weight": "700", fill: "#ead5aa"
    }, entG).textContent = "ENTRADA";
    entG.addEventListener("click", () => {
      const act = actors[selectedId];
      if (act && act.c === 0) tryMoveSelected(act.r, -1);
    });

    // Physical oak-and-iron Sled Plank resting visually on Entrance ledge (Levels 2 & 3 — clickable!)
    if (puzzle.hasPlank) {
      const plBtn = sv("g", {
        transform: `translate(${x0 - 67}, ${y0 + gridH - 44})`,
        cursor: "pointer", role: "button", tabindex: "0",
        "aria-label": plankMode ? "Tábua ativada — divide carga 2+2" : "Ativar tábua de madeira"
      }, svg);
      sv("rect", { x: -46, y: -18, width: 92, height: 34, rx: 5, fill: "#0a0704", opacity: "0.55", transform: "translate(2,3)" }, plBtn);
      sv("rect", {
        x: -46, y: -18, width: 92, height: 34, rx: 5,
        fill: "url(#chao-wood)",
        stroke: plankMode ? "#ffe49e" : "#2b1708",
        "stroke-width": plankMode ? "2.6" : "1.8"
      }, plBtn);
      // Forged iron straps on plank ends
      [-34, 34].forEach(bx => {
        sv("rect", { x: bx - 4, y: -18, width: 8, height: 34, fill: "#383430", stroke: "#14110e", "stroke-width": "1" }, plBtn);
      });
      sv("text", {
        x: 0, y: 4, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "13.5", "font-weight": "700",
        fill: plankMode ? "#fff6d6" : "#ead6b2"
      }, plBtn).textContent = plankMode ? "Tábua ✓" : "Tábua";
      plBtn.addEventListener("click", ev => {
        ev.stopPropagation();
        if (won) return;
        plankMode = !plankMode;
        foley.ratchetClick();
        syncHud();
        renderScene();
      });
    }

    const doorG = sv("g", { cursor: "pointer", role: "button", tabindex: "0", "aria-label": "Porta de bronze à direita (chegada)" }, svg);
    sv("rect", { x: x0 + gridW + 8, y: y0, width: 118, height: gridH, rx: 5, fill: "url(#chao-ledge)", stroke: "#8f6930", "stroke-width": "2.6", filter: "url(#chao-stone-grain)" }, doorG);
    for (let sy = y0 + 96; sy < y0 + gridH - 20; sy += 96) {
      sv("line", { x1: x0 + gridW + 10, y1: sy, x2: x0 + gridW + 96, y2: sy, stroke: "#1b1610", "stroke-width": "1.6", opacity: "0.6" }, doorG);
    }
    // Heavy sculpted bronze double-door leaf with forged iron rivets & brass pull-ring!
    const doorX = x0 + gridW + 98;
    sv("rect", { x: doorX, y: y0 + 10, width: 26, height: gridH - 20, rx: 3, fill: "url(#pat-bronze)", stroke: "#f0c678", "stroke-width": "1.8" }, doorG);
    sv("line", { x1: doorX, y1: y0 + gridH / 2, x2: doorX + 26, y2: y0 + gridH / 2, stroke: "#2b1605", "stroke-width": "3" }, doorG);
    [y0 + 36, y0 + gridH / 2 - 22, y0 + gridH / 2 + 22, y0 + gridH - 36].forEach(ry => {
      sv("circle", { cx: doorX + 13, cy: ry, r: 3, fill: "#ffe29c", stroke: "#2b1605", "stroke-width": "1" }, doorG);
    });
    sv("circle", { cx: doorX + 9, cy: y0 + gridH / 2 - 44, r: 7, fill: "none", stroke: "#ffe29c", "stroke-width": "2.4" }, doorG);
    sv("circle", { cx: doorX + 9, cy: y0 + gridH / 2 + 44, r: 7, fill: "none", stroke: "#ffe29c", "stroke-width": "2.4" }, doorG);
    sv("text", {
      x: x0 + gridW + 67, y: y0 - 12, "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif", "font-size": "17", "font-weight": "700", fill: "#f6d488"
    }, doorG).textContent = "PORTA";
    doorG.addEventListener("click", () => {
      const act = actors[selectedId];
      if (act && act.c === puzzle.cols - 1) tryMoveSelected(act.r, puzzle.cols);
    });

    // 3. Corridor Flagstone Grid (textured limestone, broken rubble pits, bold chiseled capacity numerals!)
    const wMap = tileWeightMap();
    const selAct = actors[selectedId];
    const gridLayer = sv("g", { id: "chao-grid-layer" }, svg);

    for (let r = 0; r < puzzle.rows; r++) {
      for (let c = 0; c < puzzle.cols; c++) {
        const tx = x0 + c * tileSz;
        const ty = y0 + r * tileSz;
        const cr = cracks[r][c];
        const cap = capOf(cr);
        const load = wMap[`${r},${c}`] || 0;
        const reachable = !won && selAct && isNeighborStep(selAct.r, selAct.c, r, c) && cr < 4;
        const tRng = mulberry32(r * 97 + c * 43 + activeCfg.seed);

        const tg = sv("g", {
          cursor: reachable ? "pointer" : "default",
          role: "button",
          tabindex: reachable ? "0" : "-1",
          "aria-label": cr >= 4
            ? `Laje linha ${r + 1}, coluna ${c + 1} desabada`
            : `Laje linha ${r + 1}, coluna ${c + 1}: ${cr} rachaduras (aguenta ${cap}), peso atual ${load}`
        }, gridLayer);

        if (cr >= 4) {
          // Real collapsed chasm sinkhole with jagged broken stone rim, dark rubble chunks & gnarled roots!
          sv("rect", { x: tx + 2, y: ty + 2, width: tileSz - 4, height: tileSz - 4, rx: 4, fill: "#070605", stroke: "#28221b", "stroke-width": "2" }, tg);
          // Jagged shattered stone lip fragments clinging to pit rim
          sv("polygon", {
            points: `${tx + 3},${ty + 3} ${tx + 26},${ty + 3} ${tx + 17},${ty + 18} ${tx + 3},${ty + 24}`,
            fill: "#5c5244", stroke: "#18140f", "stroke-width": "1.2"
          }, tg);
          sv("polygon", {
            points: `${tx + tileSz - 3},${ty + tileSz - 3} ${tx + tileSz - 28},${ty + tileSz - 3} ${tx + tileSz - 16},${ty + tileSz - 20} ${tx + tileSz - 3},${ty + tileSz - 26}`,
            fill: "#4a4136", stroke: "#18140f", "stroke-width": "1.2"
          }, tg);
          // Fallen rubble chunks in the dark pit
          for (let rk = 0; rk < 4; rk++) {
            const rx = tx + 20 + tRng() * (tileSz - 40);
            const ry = ty + 20 + tRng() * (tileSz - 40);
            sv("polygon", {
              points: `${rx - 7},${ry - 3} ${rx + 5},${ry - 6} ${rx + 8},${ry + 4} ${rx - 4},${ry + 6}`,
              fill: rk % 2 === 0 ? "#2e2821" : "#221d17", stroke: "#120f0c", "stroke-width": "1"
            }, tg);
          }
          // Gnarled root crossing chasm
          sv("path", {
            d: `M ${tx + 6},${ty + 18} Q ${tx + tileSz * 0.45},${ty + tileSz * 0.4} ${tx + tileSz - 8},${ty + tileSz - 14}`,
            fill: "none", stroke: "#473522", "stroke-width": "3.6", "stroke-linecap": "round"
          }, tg);
          continue;
        }

        // Recessed shadow bed under flagstone
        sv("rect", { x: tx + 4, y: ty + 5, width: tileSz - 6, height: tileSz - 6, rx: 4, fill: "#070605", opacity: "0.7" }, tg);

        // Carved weathered limestone flagstone with procedural mineral grain!
        sv("rect", {
          x: tx + 3, y: ty + 3, width: tileSz - 6, height: tileSz - 6, rx: 4,
          fill: "url(#chao-tile)",
          stroke: reachable ? "#f5d080" : "#241e17",
          "stroke-width": reachable ? "2.6" : "1.8",
          filter: "url(#chao-stone-grain)"
        }, tg);
        // Sunlit top-left chiseled bevel & dark bottom-right shadow bevel
        sv("path", {
          d: `M ${tx + 6},${ty + tileSz - 8} L ${tx + 6},${ty + 6} L ${tx + tileSz - 8},${ty + 6}`,
          fill: "none", stroke: "#e8dcc4", "stroke-width": "1.5", opacity: "0.34"
        }, tg);
        sv("path", {
          d: `M ${tx + tileSz - 6},${ty + 8} L ${tx + tileSz - 6},${ty + tileSz - 6} L ${tx + 8},${ty + tileSz - 6}`,
          fill: "none", stroke: "#201a13", "stroke-width": "2.2", opacity: "0.65"
        }, tg);

        // Moss tufts on damp stones
        if ((r * 7 + c * 13) % 4 === 0) {
          sv("ellipse", { cx: tx + 14, cy: ty + tileSz - 14, rx: 10, ry: 6, fill: "#3e522e", opacity: "0.68" }, tg);
          sv("ellipse", { cx: tx + 12, cy: ty + tileSz - 15, rx: 5, ry: 3.2, fill: "#627a48", opacity: "0.62" }, tg);
        }

        // Unique organic jagged fractures matching exact crack count (0, 1, 2, or 3)
        drawCrackLines(tg, tx + 3, ty + 3, tileSz - 6, tileSz - 6, cr, r * 31 + c * 17 + activeCfg.seed);

        // Reachable warm amber frame
        if (reachable) {
          sv("rect", {
            x: tx + 6, y: ty + 6, width: tileSz - 12, height: tileSz - 12, rx: 3,
            fill: "rgba(245,204,116,0.12)", stroke: "#fae09c", "stroke-width": "1.4", "stroke-dasharray": "5 5"
          }, tg);
        }

        // Bold chiseled capacity seal in top-left corner (100% crisp & readable even at 360px portrait!)
        sv("circle", {
          cx: tx + 18, cy: ty + 18, r: 11.5,
          fill: "rgba(26,21,15,0.72)", stroke: "rgba(232,212,175,0.45)", "stroke-width": "1.1"
        }, tg);
        sv("text", {
          x: tx + 18, y: ty + 23.5, "text-anchor": "middle",
          "font-family": "Marcellus, Georgia, serif", "font-size": "15.5", "font-weight": "700",
          fill: "#f7e8c6"
        }, tg).textContent = String(cap);

        // Pebbles beside occupied tile showing current summed weight
        drawPebbles(tg, tx + 3, ty + tileSz - 3, load, cap);

        if (reachable) {
          tg.addEventListener("click", () => tryMoveSelected(r, c));
          tg.addEventListener("keydown", ev => {
            if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); tryMoveSelected(r, c); }
          });
        }
      }
    }

    // 4. Wooden Sled Plank (when active & cargo is inside corridor spanning 2 tiles)
    const piecesLayer = sv("g", { id: "chao-pieces-layer" }, svg);
    if (cargo.plankTail && cargo.c >= 0 && cargo.c < puzzle.cols) {
      const p1 = cellCenter(cargo.r, cargo.c);
      const p2 = cellCenter(cargo.plankTail.r, cargo.plankTail.c);
      const ang = Math.atan2(p1.y - p2.y, p1.x - p2.x) * 180 / Math.PI;
      const len = Math.hypot(p1.x - p2.x, p1.y - p2.y) + 28;
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const pl = sv("g", { transform: `translate(${mx.toFixed(1)},${my.toFixed(1)}) rotate(${ang.toFixed(1)})`, "pointer-events": "none" }, piecesLayer);
      sv("rect", { x: -len / 2, y: -15, width: len, height: 30, rx: 4, fill: "url(#chao-wood)", stroke: "#291607", "stroke-width": "2" }, pl);
      sv("line", { x1: -len / 2 + 6, y1: -5, x2: len / 2 - 6, y2: -5, stroke: "#4a2a0e", "stroke-width": "1.1", opacity: "0.6" }, pl);
      sv("line", { x1: -len / 2 + 6, y1: 5, x2: len / 2 - 6, y2: 5, stroke: "#4a2a0e", "stroke-width": "1.1", opacity: "0.6" }, pl);
    }

    // 5. Render Cargo Crate (tapping picks up or drops it!)
    const drawCargo = () => {
      const pt = cellCenter(cargo.r, cargo.c);
      const offsetX = cargo.carrier ? 20 : 0;
      const offsetY = cargo.carrier ? 14 : (cargo.c < 0 ? 0 : 0);
      const cx = pt.x + offsetX;
      const cy = pt.y + offsetY;
      const cg = sv("g", {
        transform: `translate(${cx.toFixed(1)},${cy.toFixed(1)})`,
        cursor: "pointer",
        role: "button",
        tabindex: "0",
        "aria-label": `Carga (peso ${puzzle.cargoWeight})${cargo.carrier ? ` carregada por ${actors[cargo.carrier].name}` : " — toque para pegar"}`
      }, piecesLayer);

      sv("rect", { x: -20, y: -16, width: 40, height: 34, rx: 4, fill: "#0a0705", opacity: "0.52", transform: "translate(3,4)" }, cg);
      sv("rect", {
        x: -20, y: -16, width: 40, height: 34, rx: 4,
        fill: "url(#chao-wood)",
        stroke: cargo.carrier ? "#ffe099" : "#291607",
        "stroke-width": cargo.carrier ? "2.4" : "1.9"
      }, cg);
      // Crossed iron straps on cargo crate
      sv("line", { x1: -18, y1: -14, x2: 18, y2: 16, stroke: "#2c241c", "stroke-width": "2.4" }, cg);
      sv("line", { x1: 18, y1: -14, x2: -18, y2: 16, stroke: "#2c241c", "stroke-width": "2.4" }, cg);
      sv("circle", { cx: 0, cy: 1, r: 10.5, fill: "#281709", stroke: "#e5b865", "stroke-width": "1.2" }, cg);
      sv("text", {
        x: 0, y: 5.5, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "13.5", "font-weight": "700", fill: "#ffebbc"
      }, cg).textContent = String(puzzle.cargoWeight);

      cg.addEventListener("click", ev => { ev.stopPropagation(); toggleCarryForSelected(); });
      cg.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); toggleCarryForSelected(); }
      });
    };

    // 6. Render Explorer Tokens (Leve=1 & Forte=2 with distinct shapes + symbols!)
    const drawActor = act => {
      const pt = cellCenter(act.r, act.c);
      const sharing = actors.leve.r === actors.forte.r && actors.leve.c === actors.forte.c;
      const offX = sharing ? (act.id === "leve" ? -18 : 18) : (cargo.carrier === act.id ? -12 : 0);
      const offY = sharing ? (act.id === "leve" ? -10 : 10) : 0;
      const ax = pt.x + offX;
      const ay = pt.y + offY;
      const isSel = selectedId === act.id;

      const ag = sv("g", {
        transform: `translate(${ax.toFixed(1)},${ay.toFixed(1)})`,
        cursor: "pointer",
        role: "button",
        tabindex: "0",
        "aria-label": `${act.name} (peso ${act.weight})${isSel ? " selecionado" : ""}`
      }, piecesLayer);

      // Generous invisible touch target
      sv("circle", { cx: 0, cy: 0, r: 34, fill: "transparent" }, ag);

      if (isSel) {
        sv("circle", {
          cx: 0, cy: 0, r: 27, fill: "rgba(246,204,114,0.16)",
          stroke: "#fae09e", "stroke-width": "2.4", "stroke-dasharray": "5 4"
        }, ag);
      }

      // Drop shadow
      sv("ellipse", { cx: 2, cy: 5, rx: 20, ry: 18, fill: "#060504", opacity: "0.55" }, ag);

      if (act.id === "leve") {
        // Sleek hooded scout medallion (diamond/cloak silhouette)
        sv("polygon", {
          points: "0,-23 20,0 0,23 -20,0",
          fill: "#2f6b5b", stroke: isSel ? "#fff0be" : "#c9b38c", "stroke-width": "2.2"
        }, ag);
        sv("circle", { cx: 0, cy: 0, r: 11.5, fill: "#183931", stroke: "#8de0c8", "stroke-width": "1.2" }, ag);
      } else {
        // Broad armored guard octagonal bronze shield silhouette
        sv("polygon", {
          points: "-12,-22 12,-22 22,-12 22,12 12,22 -12,22 -22,12 -22,-12",
          fill: "#854a24", stroke: isSel ? "#fff0be" : "#e3b366", "stroke-width": "2.2"
        }, ag);
        sv("circle", { cx: 0, cy: 0, r: 12.5, fill: "#3b200d", stroke: "#f0c678", "stroke-width": "1.2" }, ag);
      }

      // Dusty chalk speckles if recently returned from a collapsed tile!
      if (act.dusty) {
        [[-8, -7], [7, -5], [-6, 8], [9, 6]].forEach(([dx, dy]) => {
          sv("circle", { cx: dx, cy: dy, r: 2.2, fill: "#ece2d0", opacity: "0.85" }, ag);
        });
      }

      // Weight number clearly engraved inside token
      sv("text", {
        x: 0, y: 5.5, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "16", "font-weight": "700", fill: "#fff3d1"
      }, ag).textContent = String(act.weight);

      // Tiny name ribbon underneath
      sv("text", {
        x: 0, y: 34, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "11.5", "font-weight": "700",
        fill: isSel ? "#ffe8a6" : "#dfd1b5"
      }, ag).textContent = act.name;

      ag.addEventListener("click", ev => {
        ev.stopPropagation();
        selectedId = act.id;
        foley.ratchetClick();
        setStatus("chao-status", "info", `${act.name} (peso ${act.weight}) selecionado. Toque numa laje vizinha ou na Carga para pegá-la.`);
        renderScene();
      });
      ag.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault(); ev.stopPropagation();
          selectedId = act.id;
          foley.ratchetClick();
          renderScene();
        }
      });
    };

    drawCargo();
    drawActor(actors.leve);
    drawActor(actors.forte);
  }

  /* ==================== CANVAS2D DUST COLLAPSE PARTICLES ==================== */
  function drawCanvas(dt) {
    ctx.clearRect(0, 0, 960, 660);
    for (let i = dustPuffs.length - 1; i >= 0; i--) {
      const p = dustPuffs[i];
      p.age += dt;
      if (p.age >= p.life) { dustPuffs.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      const frac = p.age / p.life;
      const a = (1 - frac) * 0.62;
      const rad = p.r * (0.7 + frac * 1.4);
      const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, rad);
      g.addColorStop(0, `rgba(225,212,188,${a.toFixed(3)})`);
      g.addColorStop(1, "rgba(180,165,140,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function tick(ts) {
    if (!tabActive) { rafId = 0; return; }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    if (dustPuffs.length > 0) drawCanvas(dt);
    else ctx.clearRect(0, 0, 960, 660);
    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (prefersReducedMotion()) { ctx.clearRect(0, 0, 960, 660); return; }
    if (!rafId && tabActive) { lastTs = 0; rafId = requestAnimationFrame(tick); }
  }
  function stopLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  /* ==================== LIFECYCLE & CONTROLS ==================== */
  function applyConfig(cfg, playSound = false) {
    activeCfg = cfg;
    puzzle = generateChaoConfig(cfg.seed, cfg.nivel);
    cracks = puzzle.grid.map(row => row.slice());
    actors = {
      leve:  { id: "leve",  name: "Guia",   weight: 1, r: 0, c: -1, dusty: false },
      forte: { id: "forte", name: "Guarda", weight: 2, r: Math.min(puzzle.rows - 1, 2), c: -1, dusty: false }
    };
    cargo = { r: 1, c: -1, carrier: null, plankTail: null };
    selectedId = "leve";
    plankMode = puzzle.hasPlank;
    history = [];
    steps = 0;
    won = false;
    hintsShown = cfg.dica ? 1 : 0;
    dustPuffs.length = 0;

    const brief = $("chao-brief");
    if (brief) {
      brief.textContent = puzzle.wearOnExit
        ? "Leve o grupo e a carga (na tábua) até a porta sem quebrar as lajes. Cada laje ganha +1 rachadura ao sair dela."
        : puzzle.hasPlank
          ? "Leve o grupo e a carga até a porta sem quebrar as lajes. A tábua divide o peso da carga entre duas lajes."
          : "Leve o grupo e a carga até a porta do outro lado sem quebrar as lajes. Menos rachaduras significa laje mais forte.";
    }

    const vBox = $("chao-victory");
    if (vBox) { vBox.hidden = true; vBox.replaceChildren(); }
    renderHints("chao-hints", "chao-hint", puzzle.hints, hintsShown);
    renderScene();
    syncHud();
    setStatus("chao-status", "info", "Toque no Guia ou no Guarda, depois toque na Carga para pegá-la e avance pelas lajes vizinhas.");
    if (playSound) foley.stoneThud();
  }

  function resetPuzzle() {
    applyConfig(activeCfg, true);
  }

  const btnPlank = $("chao-plank");
  if (btnPlank) {
    btnPlank.addEventListener("click", () => {
      if (!puzzle || !puzzle.hasPlank || won) return;
      plankMode = !plankMode;
      foley.ratchetClick();
      syncHud();
      setStatus("chao-status", "info", plankMode
        ? "Tábua ativada: ao carregar a carga no corredor, o peso dela (4) se divide em 2 + 2 entre duas lajes."
        : "Tábua guardada: a carga fica inteira sobre uma única laje.");
    });
  }

  const btnUndo = $("chao-undo");
  if (btnUndo) {
    btnUndo.addEventListener("click", () => {
      if (!history.length || won) return;
      restoreState(history.pop());
      foley.paperLift();
      renderScene();
      syncHud();
      setStatus("chao-status", "info", "Último passo desfeito.");
    });
  }

  const btnHint = $("chao-hint");
  if (btnHint) {
    btnHint.addEventListener("click", () => {
      if (hintsShown >= puzzle.hints.length) return;
      hintsShown++;
      foley.paperLift();
      renderHints("chao-hints", "chao-hint", puzzle.hints, hintsShown);
    });
  }

  const btnReset = $("chao-reset");
  if (btnReset) btnReset.addEventListener("click", resetPuzzle);

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__.chao = (seed, nivel) => {
      const g = generateChaoConfig(seed, nivel);
      const sol = solveChao(g.grid, g.rows, g.cols, nivel);
      return {
        ok: Boolean(sol && sol.pCargo && sol.pHeavy && g.hints.length === 3),
        sig: `${g.rows}x${g.cols}|${sol ? sol.pCargo.length + "+" + sol.pHeavy.length : "fail"}`
      };
    };
  }

  registerConfigHook("chao", cfg => applyConfig(cfg, false));
  applyConfig(getConfig("chao"), false);

  registerTabHook("chao", isActive => {
    tabActive = isActive;
    if (isActive) startLoop();
    else stopLoop();
  });
})();
