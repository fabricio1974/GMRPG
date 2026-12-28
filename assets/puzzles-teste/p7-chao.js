/* Puzzle 7 — O Chão que Estala (Masmorras · Peso & Estrutura)
 * Astrolábio-grade museum diorama: heavy weathered-oak & riveted-iron framed
 * sunken crypt chasm corridor (bg-chao-corredor.jpg) with real travertine
 * limestone flagstones (pat-stone) showing 4 unmistakable integrity stages,
 * monumental oak-and-bronze double crypt gate, sculpted 3D tabletop medallions
 * (Guia 1, Guarda 2, iron-bound oak Carga chest & sled-plank), Fólio do
 * Explorador wax seals & hammered-bronze console, and automatic portrait
 * vertical corridor orientation on Android 360x780 (>= 44px tiles!).
 */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook, registerConfigHook, getConfig, mulberry32, hashSeed } = CORE;

  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => Boolean(reducedMotionMQ && reducedMotionMQ.matches);

  // Tile cracks -> max load capacity: 0 cracks = 4, 1 = 3, 2 = 2, 3 = 1, 4+ = collapsed (0)
  const capOf = cracks => Math.max(0, 4 - cracks);

  /* ==================== CORRIDOR PATH & WEAR SOLVER ==================== */
  function findGridPath(cracksGrid, rows, cols, needHead, needTail = 0) {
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

  function solveChao(grid, rows, cols, nivel) {
    const wear = nivel === 3;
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
          c++;
          path.push([r, c]);
          used.add(`${r},${c}`);
          continue;
        }
        const pickM = moves[Math.floor(rng() * moves.length)];
        r = pickM[0]; c = pickM[1];
        path.push([r, c]);
        used.add(`${r},${c}`);
      }
      return path;
    }

    for (let attempt = 0; attempt < 200; attempt++) {
      const grid = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => {
          const u = rng();
          if (u < 0.14) return 4;
          if (u < 0.54) return 3;
          if (u < 0.86) return 2;
          return 1;
        })
      );

      const startA = Math.floor(rng() * rows);
      const pathA = buildWindingPath(startA);
      pathA.forEach(([r, c], idx) => {
        grid[r][c] = (idx % 2 === 1 || rng() < 0.58) ? 1 : 0;
      });
      if (pathA.length >= 4) {
        grid[pathA[1][0]][pathA[1][1]] = 1;
        grid[pathA[Math.floor(pathA.length / 2)][0]][pathA[Math.floor(pathA.length / 2)][1]] = 1;
      }

      const startB = (startA + 1 + Math.floor(rng() * (rows - 1))) % rows;
      const pathB = buildWindingPath(startB);
      pathB.forEach(([r, c]) => {
        if (grid[r][c] > 2) grid[r][c] = 2;
      });

      let hasTrivialRow = false;
      for (let r = 0; r < rows; r++) {
        if (grid[r].every(cr => capOf(cr) >= 3)) hasTrivialRow = true;
      }
      if (hasTrivialRow && attempt < 150) continue;

      const sol = solveChao(grid, rows, cols, nivel);
      if (!sol) continue;

      const firstStep = sol.pCargo[0];
      const hints = [
        "Leia o número esculpido em cada laje: 4 = firme (intacta); 3 = leve trinca; 2 = trincada; 1 = prestes a ruir.",
        hasPlank
          ? `A carga pesa ${cargoWeight} e quebra qualquer laje se for levada direto. Com a Tábua ligada e o Guia (peso 1), a carga se divide (2 na laje dele + 2 na laje anterior), somando só 3 onde ele pisa.${wearOnExit ? " Lembre-se: cada laje perde −1 de resistência ao sair dela!" : ""}`
          : "O Guarda (peso 2) com a Carga (peso 2) soma 4 e quebra lajes de limite 3. Deixe o Guia (peso 1) levar a Carga (total 3) pelas lajes de 3 ou 4!",
        `Leve o Guia com a Carga${hasPlank ? " na tábua" : ""} começando pela laje da faixa ${firstStep[0] + 1} logo junto à Entrada, seguindo pelas lajes de 3 e 4 até a porta.`
      ];

      return { rows, cols, grid, hasPlank, wearOnExit, cargoWeight, hints };
    }

    const grid = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => (r === 1 ? 1 : r === 2 ? 2 : 3))
    );
    return {
      rows, cols, grid, hasPlank, wearOnExit, cargoWeight,
      hints: [
        "O número esculpido em cada laje mostra exatamente quanto peso ela suporta (4 a 1).",
        hasPlank ? "Use a Tábua com o Guia (peso 1) para repartir a carga (4 → 2 + 2)." : "O Guia (peso 1) levando a Carga (2) soma apenas 3.",
        "Comece entrando pela segunda faixa junto à Entrada."
      ]
    };
  }

  // Register test harness BEFORE DOM check so headless 1,500-seed verification always succeeds!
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

  const svg = $("chao-svg");
  const canvas = $("chao-canvas");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

  /* ==================== STATE & GEOMETRY ==================== */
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
  let elapsed = 0;
  const dustPuffs = [];

  // Orientation-aware viewport: Landscape 900x646 (Desktop flush with Fólio!) vs Portrait 540x680 (Android 360x780)
  let portrait = false;
  let VW = 900;
  let VH = 646;
  let G = { x0: 124, y0: 96, tileW: 82, tileH: 80, rows: 5, cols: 8, entSize: 82, doorSize: 82 };

  const computeIsPortrait = () => window.innerWidth <= 540;

  function syncViewportDims() {
    portrait = computeIsPortrait();
    VW = portrait ? 540 : 900;
    VH = portrait ? 724 : 646;
    svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    if (canvas.width !== VW) canvas.width = VW;
    if (canvas.height !== VH) canvas.height = VH;
  }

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

  // Maps logical (r, c) into exact SVG coordinates for BOTH Landscape (Entrada Left -> Porta Right)
  // AND Portrait Mobile (Entrada Top -> Porta Bottom, so 5 cols fit wide across 540px!)
  function tileRect(r, c) {
    if (!portrait) {
      return {
        x: G.x0 + c * G.tileW,
        y: G.y0 + r * G.tileH,
        w: G.tileW,
        h: G.tileH
      };
    } else {
      return {
        x: G.x0 + r * G.tileW,
        y: G.y0 + c * G.tileH,
        w: G.tileW,
        h: G.tileH
      };
    }
  }

  function cellCenter(r, c) {
    if (!portrait) {
      if (c < 0) return { x: G.x0 - G.entSize * 0.52, y: G.y0 + (r + 0.5) * G.tileH };
      if (c >= G.cols) return { x: G.x0 + G.cols * G.tileW + G.doorSize * 0.44, y: G.y0 + (r + 0.5) * G.tileH };
      return { x: G.x0 + (c + 0.5) * G.tileW, y: G.y0 + (r + 0.5) * G.tileH };
    } else {
      if (c < 0) return { x: G.x0 + (r + 0.5) * G.tileW, y: G.y0 - G.entSize * 0.42 };
      if (c >= G.cols) return { x: G.x0 + (r + 0.5) * G.tileW, y: G.y0 + G.cols * G.tileH + G.doorSize * 0.42 };
      return { x: G.x0 + (r + 0.5) * G.tileW, y: G.y0 + (c + 0.5) * G.tileH };
    }
  }

  function isNeighborStep(fromR, fromC, toR, toC) {
    if (fromC === -1 && toC === 0) return true;
    if (fromC === puzzle.cols - 1 && toC === puzzle.cols) return true;
    if (fromC === 0 && toC === -1) return true;
    if (fromC === puzzle.cols && toC === puzzle.cols - 1) return true;
    return Math.abs(fromR - toR) + Math.abs(fromC - toC) === 1;
  }

  // Exact preview: will moving selectedId to (toR, toC) overload the destination or trailing tile?
  function wouldOverloadStep(toR, toC) {
    const act = actors[selectedId];
    if (!act || toC < 0 || toC >= puzzle.cols) return false;
    const carrying = cargo.carrier === selectedId;
    const simActors = {
      leve: { ...actors.leve },
      forte: { ...actors.forte }
    };
    simActors[selectedId].r = toR;
    simActors[selectedId].c = toC;
    const simCargo = {
      r: carrying ? toR : cargo.r,
      c: carrying ? toC : cargo.c,
      carrier: cargo.carrier,
      plankTail: carrying && puzzle.hasPlank && plankMode ? { r: act.r, c: act.c } : (carrying ? null : cargo.plankTail)
    };
    const wMap = tileWeightMap(simActors, simCargo);
    for (const [k, load] of Object.entries(wMap)) {
      const [tr, tc] = k.split(",").map(Number);
      if (load > capOf(cracks[tr][tc])) return true;
    }
    return false;
  }

  function canToggleCargoFor(actId) {
    const act = actors[actId];
    if (!act) return false;
    if (cargo.carrier === actId) return true;
    return (act.c < 0 && cargo.c < 0) ||
      (act.c >= puzzle.cols && cargo.c >= puzzle.cols) ||
      (act.r === cargo.r && act.c === cargo.c) ||
      (Math.abs(act.r - cargo.r) + Math.abs(act.c - cargo.c) === 1 && act.c >= 0 && cargo.c >= 0);
  }

  function spawnDustCloud(x, y, count = 20) {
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
      cargo.carrier = null;
      cargo.plankTail = null;
      foley.stoneThud();
      setStatus("chao-status", "info", `${act.name} soltou a carga.`);
      renderScene();
      syncHud();
      return;
    }
    if (!canToggleCargoFor(selectedId)) {
      foley.stoneThud();
      setStatus("chao-status", "warn", `Aproxime ${act.name} da carga para pegá-la.`);
      return;
    }
    cargo.carrier = selectedId;
    cargo.r = act.r;
    cargo.c = act.c;
    cargo.plankTail = null;
    foley.bronzeClink(0.95);
    const modeTxt = plankMode && puzzle.hasPlank ? " sobre a tábua (2+2)" : "";
    setStatus("chao-status", "info", `${act.name} pegou a carga${modeTxt}. Toque numa laje iluminada para avançar.`);
    renderScene();
    syncHud();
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
      setStatus("chao-status", "warn", "Essa laje já desabou no abismo! Contorne o precipício.");
      return;
    }

    history.push(cloneState());
    if (history.length > 60) history.shift();

    const prevR = act.r, prevC = act.c;
    const carrying = cargo.carrier === selectedId;

    act.r = toR;
    act.c = toC;
    act.dusty = false;

    if (carrying) {
      cargo.r = toR;
      cargo.c = toC;
      if (puzzle.hasPlank && plankMode && toC >= 0 && toC < puzzle.cols) {
        cargo.plankTail = { r: prevR, c: prevC };
      } else {
        cargo.plankTail = null;
      }
      if (toC >= puzzle.cols) {
        cargo.plankTail = null;
        cargo.carrier = null;
      }
    }

    if (puzzle.wearOnExit && prevC >= 0 && prevC < puzzle.cols) {
      const tailStillThere = carrying && cargo.plankTail && cargo.plankTail.r === prevR && cargo.plankTail.c === prevC;
      if (!tailStillThere) {
        cracks[prevR][prevC] = Math.min(4, cracks[prevR][prevC] + 1);
      }
      const prevSnap = history[history.length - 1];
      const oldTail = prevSnap.cargo.plankTail;
      if (oldTail && oldTail.c >= 0 && oldTail.c < puzzle.cols &&
         !(cargo.plankTail && cargo.plankTail.r === oldTail.r && cargo.plankTail.c === oldTail.c)) {
        cracks[oldTail.r][oldTail.c] = Math.min(4, cracks[oldTail.r][oldTail.c] + 1);
      }
    }

    steps++;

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
      foley.stoneCrack();
      const pt = cellCenter(overloadedTile.r, overloadedTile.c);
      spawnDustCloud(pt.x, pt.y, 24);
      const before = history[history.length - 1];
      cracks = before.cracks.map(row => row.slice());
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
        `A laje estalou! Peso (${overloadedTile.load}) passou do limite (${overloadedTile.cap}). ${act.name} voltou à Entrada coberto de pó.`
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
      setStatus("chao-status", "ok", "Todos atravessaram o corredor com a carga até o portão de bronze!");
      renderVictory(
        "chao-victory",
        "chao",
        "Corredor Atravessado!",
        `Em ${steps} ${steps === 1 ? "passo" : "passos"}, o Guia, o Guarda e a Carga alcançaram juntos o portão de bronze sem romper o piso.`,
        resetPuzzle,
        { touches: steps, hints: hintsShown }
      );
    }
  }

  /* ==================== HELPER: SLOTTED BRASS SCREW RIVET ==================== */
  function addBrassRivet(parent, cx, cy, r = 3.8, angle = 30) {
    const g = sv("g", { transform: `translate(${cx.toFixed(1)}, ${cy.toFixed(1)})` }, parent);
    sv("circle", { cx: 0.7, cy: 1.0, r: r + 0.5, fill: "rgba(10,5,1,0.64)" }, g);
    sv("circle", { cx: 0, cy: 0, r, fill: "url(#chao-rivet-grad)", stroke: "#301906", "stroke-width": "0.9" }, g);
    const rad = (angle * Math.PI) / 180;
    const dx = Math.cos(rad) * (r * 0.7);
    const dy = Math.sin(rad) * (r * 0.7);
    sv("line", {
      x1: (-dx).toFixed(1), y1: (-dy).toFixed(1),
      x2: dx.toFixed(1), y2: dy.toFixed(1),
      stroke: "#2d1604", "stroke-width": "1.1", "stroke-linecap": "round"
    }, g);
  }

  /* ==================== SCULPTED ROCK FISSURES & WEIGHT PEBBLES ==================== */
  function drawCrackLines(parent, x, y, w, h, count, seedKey) {
    if (count <= 0) return;
    const rng = mulberry32(seedKey);
    const g = sv("g", { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round", "pointer-events": "none" }, parent);
    const jitter = s => (rng() - 0.5) * s;

    const buildFissure = (sx, sy, ex, ey) => {
      const pts = [[sx, sy]];
      const segs = 4;
      for (let k = 1; k < segs; k++) {
        const t = k / segs;
        pts.push([sx + (ex - sx) * t + jitter(13), sy + (ey - sy) * t + jitter(13)]);
      }
      pts.push([ex, ey]);
      return pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    };

    const specs = [
      [x + w * (0.14 + rng() * 0.14), y + 2, x + w * (0.58 + rng() * 0.22), y + h - 2],
      [x + w - 2, y + h * (0.14 + rng() * 0.16), x + 2, y + h * (0.64 + rng() * 0.2)],
      [x + w * (0.68 + rng() * 0.18), y + 2, x + w * (0.14 + rng() * 0.2), y + h - 2]
    ];

    const crackWidth = count >= 3 ? 3.8 : count === 2 ? 3.1 : 2.5;
    for (let i = 0; i < Math.min(3, count); i++) {
      const [sx, sy, ex, ey] = specs[i];
      const d = buildFissure(sx, sy, ex, ey);
      // Warm chipped limestone rim catchlight
      sv("path", { d, stroke: "#f0e2c2", "stroke-width": String(crackWidth + 1.4), opacity: "0.28", transform: "translate(1.2,1.2)" }, g);
      // Deep abyssal fracture
      sv("path", { d, stroke: "#100b07", "stroke-width": String(crackWidth), opacity: "0.95" }, g);
      // Subtle ember-crimson danger hairline on critical 1-cap slabs
      if (count >= 3 && i === 0) {
        sv("path", { d, stroke: "#c94c2e", "stroke-width": "1.1", opacity: "0.52" }, g);
      }
    }
  }

  function drawPebbles(parent, x, y, w, count, cap) {
    if (count <= 0) return;
    const g = sv("g", { "pointer-events": "none" }, parent);
    const startX = x + 10;
    const py = y + 10;
    for (let i = 0; i < count; i++) {
      const px = startX + i * 11;
      const over = i >= cap;
      sv("ellipse", { cx: px + 1, cy: py + 1.5, rx: 4.5, ry: 3.5, fill: "#070503", opacity: "0.6" }, g);
      sv("ellipse", {
        cx: px, cy: py, rx: 4.2, ry: 3.3,
        fill: over ? "#ee7350" : "#f5e6c4",
        stroke: "#291c10", "stroke-width": "1.1"
      }, g);
    }
  }

  /* ==================== FÓLIO DO EXPLORADOR & BRONZE CONSOLE ==================== */
  function syncHud() {
    const crossed = (actors.leve.c >= puzzle.cols ? 1 : 0) + (actors.forte.c >= puzzle.cols ? 1 : 0) + (cargo.c >= puzzle.cols ? 1 : 0);
    const stat = $("chao-stat");
    if (stat) stat.textContent = `Do outro lado: ${crossed}/3 · Passos: ${steps}`;
    CORE.setPuzzleStats("chao", { touches: steps, hints: hintsShown });

    const r2 = $("chao-rule-2");
    if (r2) {
      if (puzzle.wearOnExit) {
        r2.innerHTML = "<strong>II. Tábua &amp; Desgaste:</strong> A tábua reparte a carga (<strong>2+2</strong>) em 2 lajes. Sair de uma laje reduz sua força em <strong>−1</strong>.";
      } else if (puzzle.hasPlank) {
        r2.innerHTML = "<strong>II. Tábua de Carvalho:</strong> Com a tábua ativa, a carga de peso <strong>4</strong> se divide em <strong>2+2</strong> entre duas lajes vizinhas.";
      } else {
        r2.innerHTML = "<strong>II. Carga (peso 2):</strong> Escolha quem leva o baú para não exceder o número talhado nas lajes.";
      }
    }

    // Live step-load banner (concise single-line readout — zero wrapping shift!)
    const loadInfo = $("chao-load-info");
    if (loadInfo) {
      const act = actors[selectedId];
      const carrying = cargo.carrier === selectedId;
      if (carrying && puzzle.hasPlank && plankMode) {
        const front = act.weight + puzzle.cargoWeight / 2;
        const back = puzzle.cargoWeight / 2;
        loadInfo.textContent = `Ativo: ${act.name} + Tábua (${front} frente · ${back} atrás)`;
      } else if (carrying) {
        loadInfo.textContent = `Ativo: ${act.name} (${act.weight}) + Carga (${puzzle.cargoWeight}) = peso ${act.weight + puzzle.cargoWeight}`;
      } else {
        loadInfo.textContent = `Passo ativo: ${act.name} sozinho → peso ${act.weight}`;
      }
    }

    // 3 Embossed 3D Wax Seals (Guia, Guarda, Carga)
    const sealsBox = $("chao-seals");
    if (sealsBox) {
      sealsBox.replaceChildren();
      const items = [
        { id: "leve", label: "Guia · 1", num: "1", crossed: actors.leve.c >= puzzle.cols, clickable: true },
        { id: "cargo", label: `Carga · ${puzzle.cargoWeight}`, num: String(puzzle.cargoWeight), crossed: cargo.c >= puzzle.cols, clickable: false },
        { id: "forte", label: "Guarda · 2", num: "2", crossed: actors.forte.c >= puzzle.cols, clickable: true }
      ];
      items.forEach(it => {
        const cls = `chao-seal-btn${it.crossed ? " crossed" : ""}${selectedId === it.id ? " selected" : ""}`;
        const btn = h("button", {
          type: "button",
          class: cls,
          "aria-label": `${it.label} — ${it.crossed ? "atravessou" : "na cripta"}`,
          onclick: () => {
            if (won) return;
            if (it.clickable) {
              selectedId = it.id;
              foley.ratchetClick();
              setStatus("chao-status", "info", `${actors[it.id].name} (peso ${actors[it.id].weight}) selecionado. Toque numa laje vizinha iluminada.`);
              renderScene();
              syncHud();
            } else {
              toggleCarryForSelected();
            }
          }
        });
        const disc = h("div", { class: "chao-seal-disc" });
        disc.append(h("span", {}, it.num), h("span", { class: "seal-chk" }, "✓"));
        btn.append(disc, h("span", { class: "chao-seal-lbl" }, it.label));
        sealsBox.appendChild(btn);
      });
    }

    // Forged Bronze Command Console (Guia, Guarda, Carga, Tábua)
    const cmdGrid = $("chao-cmd-grid");
    if (cmdGrid) {
      cmdGrid.replaceChildren();
      const mkBtn = (cmdId, title, sub, active, disabled, onClick) => {
        const b = h("button", {
          type: "button",
          class: `chao-cmd-btn${active ? " active" : ""}`,
          "data-cmd": cmdId,
          "aria-pressed": String(Boolean(active)),
          onclick: onClick
        });
        if (disabled) b.disabled = true;
        b.append(h("span", { class: "cm-t" }, title), h("span", { class: "cm-s" }, sub));
        return b;
      };

      const act = actors[selectedId];
      const carrying = cargo.carrier === selectedId;
      const canCarry = canToggleCargoFor(selectedId) && cargo.c < puzzle.cols;

      cmdGrid.appendChild(mkBtn(
        "leve",
        "Guia · 1",
        actors.leve.c >= puzzle.cols ? "Na porta ✓" : (selectedId === "leve" ? "Ativo" : "Escolher"),
        selectedId === "leve",
        false,
        () => {
          if (won) return;
          selectedId = "leve";
          foley.ratchetClick();
          setStatus("chao-status", "info", "Guia (peso 1) selecionado. Toque numa laje vizinha iluminada.");
          renderScene();
          syncHud();
        }
      ));

      cmdGrid.appendChild(mkBtn(
        "forte",
        "Guarda · 2",
        actors.forte.c >= puzzle.cols ? "Na porta ✓" : (selectedId === "forte" ? "Ativo" : "Escolher"),
        selectedId === "forte",
        false,
        () => {
          if (won) return;
          selectedId = "forte";
          foley.ratchetClick();
          setStatus("chao-status", "info", "Guarda (peso 2) selecionado. Toque numa laje vizinha iluminada.");
          renderScene();
          syncHud();
        }
      ));

      cmdGrid.appendChild(mkBtn(
        "cargo",
        `Carga · ${puzzle.cargoWeight}`,
        cargo.c >= puzzle.cols ? "Na porta ✓" : (carrying ? "Soltar" : "Pegar"),
        carrying,
        !canCarry || won,
        () => toggleCarryForSelected()
      ));

      if (puzzle.hasPlank) {
        cmdGrid.appendChild(mkBtn(
          "plank",
          "Tábua 2+2",
          plankMode ? "Ligada ✓" : "Desligada",
          plankMode,
          won,
          () => {
            if (won) return;
            plankMode = !plankMode;
            foley.ratchetClick();
            setStatus("chao-status", "info", plankMode
              ? "Tábua ativada: ao carregar o baú no corredor, o peso (4) divide-se em 2+2 entre duas lajes."
              : "Tábua guardada: o baú inteiro recai sobre uma única laje.");
            renderScene();
            syncHud();
          }
        ));
      } else {
        cmdGrid.appendChild(mkBtn(
          "undo",
          "↶ Desfazer",
          history.length ? `${history.length} passo(s)` : "Início",
          false,
          !history.length || won,
          () => {
            if (!history.length || won) return;
            restoreState(history.pop());
            foley.paperLift();
            renderScene();
            syncHud();
            setStatus("chao-status", "info", "Último passo desfeito.");
          }
        ));
      }
    }
  }

  /* ==================== ASTROLÁBIO-GRADE CRYPT CORRIDOR SVG ==================== */
  function renderScene() {
    syncViewportDims();
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);
    const fw = portrait ? 16 : 20;

    // Inner diorama clip
    const clip = sv("clipPath", { id: "chao-inner-clip" }, defs);
    sv("rect", { x: fw, y: fw, width: VW - fw * 2, height: VH - fw * 2, rx: 2 }, clip);

    // Subtle atmospheric vignette over sunken chasm
    const vig = sv("radialGradient", { id: "chao-vig", cx: "50%", cy: "50%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#1c1208", "stop-opacity": "0.02" }, vig);
    sv("stop", { offset: "72%", "stop-color": "#0b0805", "stop-opacity": "0.28" }, vig);
    sv("stop", { offset: "100%", "stop-color": "#040302", "stop-opacity": "0.66" }, vig);

    // Top-left chiseled limestone directional sheen overlay
    const stoneBevel = sv("linearGradient", { id: "chao-stone-bevel", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff4d8", "stop-opacity": "0.24" }, stoneBevel);
    sv("stop", { offset: "48%", "stop-color": "#8c7250", "stop-opacity": "0.04" }, stoneBevel);
    sv("stop", { offset: "100%", "stop-color": "#140d06", "stop-opacity": "0.46" }, stoneBevel);

    // Bronze lighting glaze (shared with Astrolábio / Pipas)
    const bronzeLight = sv("linearGradient", { id: "chao-bronze-light", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2c6", "stop-opacity": "0.38" }, bronzeLight);
    sv("stop", { offset: "45%", "stop-color": "#a86c22", "stop-opacity": "0.08" }, bronzeLight);
    sv("stop", { offset: "100%", "stop-color": "#180c02", "stop-opacity": "0.58" }, bronzeLight);

    // Domed brass rivet gradient
    const rivetGrad = sv("radialGradient", { id: "chao-rivet-grad", cx: "32%", cy: "28%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2be" }, rivetGrad);
    sv("stop", { offset: "48%", "stop-color": "#c98b34" }, rivetGrad);
    sv("stop", { offset: "100%", "stop-color": "#502d08" }, rivetGrad);

    // Warm exit sanctuary light spilling from the Monumental Bronze Gate
    const exitGlow = sv("radialGradient", { id: "chao-exit-glow", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffdf8c", "stop-opacity": "0.58" }, exitGlow);
    sv("stop", { offset: "55%", "stop-color": "#e09230", "stop-opacity": "0.22" }, exitGlow);
    sv("stop", { offset: "100%", "stop-color": "#c06818", "stop-opacity": "0" }, exitGlow);

    // 1. PAINTED SUNKEN CRYPT CHASM BACKDROP (rotated 90° in Portrait Mobile so torch walls flank left & right!)
    const sceneG = sv("g", { "clip-path": "url(#chao-inner-clip)" }, svg);
    if (!portrait) {
      sv("image", {
        href: "./assets/puzzles-teste/bg-chao-corredor.jpg",
        x: fw - 4, y: fw - 4, width: VW - fw * 2 + 8, height: VH - fw * 2 + 8,
        preserveAspectRatio: "xMidYMid slice"
      }, sceneG);
    } else {
      sv("image", {
        href: "./assets/puzzles-teste/bg-chao-corredor.jpg",
        x: -VH / 2, y: -VW / 2, width: VH, height: VW,
        preserveAspectRatio: "xMidYMid slice",
        transform: `translate(${VW / 2},${VH / 2}) rotate(90)`
      }, sceneG);
    }
    sv("rect", { x: fw, y: fw, width: VW - fw * 2, height: VH - fw * 2, fill: "url(#chao-vig)" }, sceneG);

    // Compute generous orientation-aware grid geometry!
    if (!portrait) {
      const entSize = 90;
      const doorSize = 94;
      const availW = VW - fw * 2 - entSize - doorSize - 24;
      const availH = VH - fw * 2 - 122; // Leaves clean top/bottom view of lit torch walls & roots!
      const tileW = Math.floor(availW / puzzle.cols);
      const tileH = Math.floor(Math.min(tileW * 1.06, availH / puzzle.rows));
      const finalTile = Math.min(tileW, tileH);
      const gridW = finalTile * puzzle.cols;
      const gridH = finalTile * puzzle.rows;
      const x0 = Math.floor((VW - (gridW + entSize + doorSize + 14)) / 2) + entSize + 7;
      const y0 = Math.floor((VH - gridH) / 2);
      G = { x0, y0, tileW: finalTile, tileH: finalTile, rows: puzzle.rows, cols: puzzle.cols, entSize, doorSize };
    } else {
      // Portrait 540x724: near-square generous tiles (~84x70px -> ~51x43px real CSS pixels on 360px!)
      const entSize = 58;
      const doorSize = 60;
      const sideWallPad = 42;
      const availW = VW - fw * 2 - sideWallPad * 2;
      const availH = VH - fw * 2 - entSize - doorSize - 18;
      const tileW = Math.floor(availW / puzzle.rows);
      const tileH = Math.floor(availH / puzzle.cols);
      const gridW = tileW * puzzle.rows;
      const gridH = tileH * puzzle.cols;
      const x0 = Math.floor((VW - gridW) / 2);
      const y0 = Math.floor((VH - (gridH + entSize + doorSize + 10)) / 2) + entSize + 5;
      G = { x0, y0, tileW, tileH, rows: puzzle.rows, cols: puzzle.cols, entSize, doorSize };
    }

    const gridVisW = portrait ? G.tileW * puzzle.rows : G.tileW * puzzle.cols;
    const gridVisH = portrait ? G.tileH * puzzle.cols : G.tileH * puzzle.rows;

    // Helper: draw authentic carved staggered ashlar limestone masonry block threshold
    const drawAshlarSlab = (parent, x, y, w, h, strokeColor, warmLight = false) => {
      sv("rect", { x, y, width: w, height: h, rx: 4, fill: "url(#pat-stone)", stroke: strokeColor, "stroke-width": "2.4", filter: "url(#f-cast-shadow)" }, parent);
      sv("rect", { x, y, width: w, height: h, rx: 4, fill: warmLight ? "rgba(62,40,14,0.22)" : "rgba(38,28,16,0.34)" }, parent);
      // Staggered chiseled stone masonry courses
      if (h > w) {
        const rows = Math.max(4, Math.round(h / 72));
        const rh = h / rows;
        for (let i = 0; i < rows; i++) {
          const by = y + i * rh;
          if (i % 2 === 1) sv("rect", { x: x + 2, y: by, width: w - 4, height: rh, fill: "rgba(18,12,6,0.14)" }, parent);
          if (i > 0) {
            sv("line", { x1: x + 3, y1: by, x2: x + w - 3, y2: by, stroke: "#181109", "stroke-width": "1.8" }, parent);
            sv("line", { x1: x + 3, y1: by + 1.6, x2: x + w - 3, y2: by + 1.6, stroke: "rgba(255,238,200,0.24)", "stroke-width": "1" }, parent);
          }
          const vx = x + w * (i % 2 === 0 ? 0.42 : 0.64);
          sv("line", { x1: vx, y1: by + 1, x2: vx, y2: by + rh - 1, stroke: "rgba(20,14,8,0.52)", "stroke-width": "1.4" }, parent);
        }
      } else {
        const cols = Math.max(5, Math.round(w / 76));
        const cw = w / cols;
        for (let i = 0; i < cols; i++) {
          const bx = x + i * cw;
          if (i % 2 === 1) sv("rect", { x: bx, y: y + 2, width: cw, height: h - 4, fill: "rgba(18,12,6,0.14)" }, parent);
          if (i > 0) {
            sv("line", { x1: bx, y1: y + 3, x2: bx, y2: y + h - 3, stroke: "#181109", "stroke-width": "1.8" }, parent);
            sv("line", { x1: bx + 1.6, y1: y + 3, x2: bx + 1.6, y2: y + h - 3, stroke: "rgba(255,238,200,0.22)", "stroke-width": "1" }, parent);
          }
        }
      }
      sv("rect", { x, y, width: w, height: h, rx: 4, fill: "url(#chao-stone-bevel)", "pointer-events": "none" }, parent);
      // Top-left sunlit chiseled stone edge
      sv("path", {
        d: `M ${x + 4},${y + h - 5} L ${x + 4},${y + 4} L ${x + w - 5},${y + 4}`,
        fill: "none", stroke: "rgba(255,240,206,0.34)", "stroke-width": "1.4"
      }, parent);
    };

    // 2. ENTRADA THRESHOLD (Hewn staggered ashlar travertine stone platform + riveted bronze nameplate)
    const entG = sv("g", { cursor: "pointer", role: "button", tabindex: "0", "aria-label": "Soleira segura de Entrada" }, sceneG);
    const ex = portrait ? G.x0 : G.x0 - G.entSize - 6;
    const ey = portrait ? G.y0 - G.entSize - 6 : G.y0;
    const ew = portrait ? gridVisW : G.entSize;
    const eh = portrait ? G.entSize : gridVisH;

    drawAshlarSlab(entG, ex, ey, ew, eh, "#24190e", false);
    // Subtle weathered moss cushions on outer stone threshold corners
    sv("ellipse", { cx: ex + 12, cy: ey + eh - 10, rx: 10, ry: 5, fill: "#384b26", opacity: "0.7" }, entG);
    sv("ellipse", { cx: ex + 10, cy: ey + eh - 11, rx: 5, ry: 2.8, fill: "#627b44", opacity: "0.58" }, entG);

    // Riveted bronze ENTRADA nameplate
    const entLblX = ex + ew / 2;
    const entLblY = portrait ? ey + 10 : ey - 16;
    sv("rect", {
      x: entLblX - 42, y: entLblY - 10, width: 84, height: 20, rx: 3,
      fill: "url(#pat-bronze)", stroke: "#241204", "stroke-width": "1.5"
    }, entG);
    sv("rect", { x: entLblX - 42, y: entLblY - 10, width: 84, height: 20, rx: 3, fill: "url(#chao-bronze-light)" }, entG);
    addBrassRivet(entG, entLblX - 36, entLblY, 1.8, 25);
    addBrassRivet(entG, entLblX + 36, entLblY, 1.8, -25);
    sv("text", {
      x: entLblX, y: entLblY + 4.5, "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif", "font-size": "11.5", "font-weight": "700",
      "letter-spacing": "0.08em", fill: "#1f0f03"
    }, entG).textContent = "ENTRADA";

    entG.addEventListener("click", () => {
      const act = actors[selectedId];
      if (act && act.c === 0) tryMoveSelected(act.r, -1);
    });

    // 3. MONUMENTAL OAK-AND-BRONZE DOUBLE GATE (PORTA — carved stone threshold + rich oak doors + golden sanctuary light!)
    const doorG = sv("g", { cursor: "pointer", role: "button", tabindex: "0", "aria-label": "Portão de bronze (chegada)" }, sceneG);
    const dx = portrait ? G.x0 : G.x0 + gridVisW + 6;
    const dy = portrait ? G.y0 + gridVisH + 6 : G.y0;
    const dw = portrait ? gridVisW : G.doorSize;
    const dh = portrait ? G.doorSize : gridVisH;

    drawAshlarSlab(doorG, dx, dy, dw, dh, "#a87a36", true);

    if (!portrait) {
      // Rich warm golden sanctuary light beam spilling from the parted double gate across the stone threshold!
      sv("polygon", {
        points: `${dx + dw - 30},${dy + dh * 0.36} ${dx + 4},${dy + dh * 0.14} ${dx + 4},${dy + dh * 0.86} ${dx + dw - 30},${dy + dh * 0.64}`,
        fill: "url(#chao-exit-glow)", opacity: "0.78"
      }, doorG);
      sv("ellipse", { cx: dx + dw - 28, cy: dy + dh / 2, rx: 56, ry: dh * 0.44, fill: "url(#chao-exit-glow)" }, doorG);
      // Heavy carved stone portal jambs top & bottom
      sv("rect", { x: dx + dw - 36, y: dy + 2, width: 34, height: 14, rx: 2, fill: "url(#pat-stone)", stroke: "#22170d", "stroke-width": "1.6" }, doorG);
      sv("rect", { x: dx + dw - 36, y: dy + dh - 16, width: 34, height: 14, rx: 2, fill: "url(#pat-stone)", stroke: "#22170d", "stroke-width": "1.6" }, doorG);
      // Heavy double oak-and-bronze gate leaves mounted on right portal
      const gx = dx + dw - 32;
      sv("rect", { x: gx, y: dy + 14, width: 30, height: dh - 28, rx: 3, fill: "url(#pat-oak)", stroke: "#e3b360", "stroke-width": "2" }, doorG);
      sv("rect", { x: gx, y: dy + 14, width: 30, height: dh - 28, rx: 3, fill: "rgba(25,12,4,0.22)" }, doorG);
      // 4 Hammered-bronze horizontal gate straps with slotted brass rivets
      [0.14, 0.38, 0.62, 0.86].forEach(fr => {
        const sy = dy + 14 + (dh - 28) * fr;
        sv("rect", { x: gx + 1, y: sy - 5.5, width: 28, height: 11, fill: "url(#pat-bronze)", stroke: "#261204", "stroke-width": "1.1" }, doorG);
        sv("rect", { x: gx + 1, y: sy - 5.5, width: 28, height: 11, fill: "url(#chao-bronze-light)" }, doorG);
        addBrassRivet(doorG, gx + 8, sy, 2.2, 18);
        addBrassRivet(doorG, gx + 21, sy, 2.2, -25);
      });
      // Luminous golden central parting seam between the two gate doors
      sv("line", { x1: gx - 2, y1: dy + dh / 2, x2: gx + 31, y2: dy + dh / 2, stroke: "#fff0b6", "stroke-width": "4", filter: "url(#f-gold-glow)" }, doorG);
      // Sculpted bronze ring-knockers mounted on boss plates
      [dy + dh / 2 - 30, dy + dh / 2 + 30].forEach(ky => {
        sv("circle", { cx: gx + 10, cy: ky, r: 5.5, fill: "url(#pat-bronze)", stroke: "#241103", "stroke-width": "1.2" }, doorG);
        sv("circle", { cx: gx + 7, cy: ky, r: 8, fill: "none", stroke: "#ffe49e", "stroke-width": "2.6" }, doorG);
      });
    } else {
      sv("ellipse", { cx: dx + dw / 2, cy: dy + dh - 20, rx: dw * 0.44, ry: 40, fill: "url(#chao-exit-glow)" }, doorG);
      const gy = dy + dh - 24;
      sv("rect", { x: dx + 10, y: gy, width: dw - 20, height: 22, rx: 3, fill: "url(#pat-oak)", stroke: "#e3b360", "stroke-width": "2" }, doorG);
      [0.16, 0.38, 0.62, 0.84].forEach(fr => {
        const sx = dx + 10 + (dw - 20) * fr;
        sv("rect", { x: sx - 5.5, y: gy + 1, width: 11, height: 20, fill: "url(#pat-bronze)", stroke: "#261204", "stroke-width": "1.1" }, doorG);
        sv("rect", { x: sx - 5.5, y: gy + 1, width: 11, height: 20, fill: "url(#chao-bronze-light)" }, doorG);
        addBrassRivet(doorG, sx, gy + 11, 2.0, 20);
      });
      sv("line", { x1: dx + dw / 2, y1: gy - 2, x2: dx + dw / 2, y2: gy + 23, stroke: "#fff0b6", "stroke-width": "3.8", filter: "url(#f-gold-glow)" }, doorG);
    }

    // Riveted bronze PORTA nameplate
    const pLblX = dx + dw / 2;
    const pLblY = portrait ? dy + dh - 12 : dy - 16;
    sv("rect", {
      x: pLblX - 38, y: pLblY - 10, width: 76, height: 20, rx: 3,
      fill: "url(#pat-bronze)", stroke: "#241204", "stroke-width": "1.5"
    }, doorG);
    sv("rect", { x: pLblX - 38, y: pLblY - 10, width: 76, height: 20, rx: 3, fill: "url(#chao-bronze-light)" }, doorG);
    addBrassRivet(doorG, pLblX - 32, pLblY, 1.8, 25);
    addBrassRivet(doorG, pLblX + 32, pLblY, 1.8, -25);
    sv("text", {
      x: pLblX, y: pLblY + 4.5, "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif", "font-size": "11.5", "font-weight": "700",
      "letter-spacing": "0.08em", fill: "#1f0f03"
    }, doorG).textContent = "PORTA";

    doorG.addEventListener("click", () => {
      const act = actors[selectedId];
      if (act && act.c === puzzle.cols - 1) tryMoveSelected(act.r, puzzle.cols);
    });

    // 4. TRAVERTINE LIMESTONE FLAGSTONE GRID (4 unmistakable structural stages + large carved capacity numerals!)
    const wMap = tileWeightMap();
    const selAct = actors[selectedId];
    const gridLayer = sv("g", { id: "chao-grid-layer" }, sceneG);

    // Distinct structural integrity surface glazes & seal trims for 4 -> 3 -> 2 -> 1
    const stageStyle = {
      4: { tint: "rgba(255,244,218,0.12)", rim: "#b59d78", badgeFill: "#2a2014", badgeStroke: "#ecd298", numFill: "#fff4d2" },
      3: { tint: "rgba(92,62,28,0.22)",    rim: "#8b7250", badgeFill: "#2a1e12", badgeStroke: "#d4b072", numFill: "#f6e0b0" },
      2: { tint: "rgba(68,38,16,0.42)",    rim: "#6b5034", badgeFill: "#29180d", badgeStroke: "#c48d46", numFill: "#f0c57e" },
      1: { tint: "rgba(44,16,10,0.62)",    rim: "#7a3624", badgeFill: "#2c110b", badgeStroke: "#e06e4d", numFill: "#ffbfa8" }
    };

    for (let r = 0; r < puzzle.rows; r++) {
      for (let c = 0; c < puzzle.cols; c++) {
        const rect = tileRect(r, c);
        const tx = rect.x, ty = rect.y, tw = rect.w, th = rect.h;
        const cr = cracks[r][c];
        const cap = capOf(cr);
        const load = wMap[`${r},${c}`] || 0;
        const reachable = !won && selAct && isNeighborStep(selAct.r, selAct.c, r, c) && cr < 4;
        const danger = reachable && wouldOverloadStep(r, c);
        const tRng = mulberry32(r * 97 + c * 43 + activeCfg.seed);

        const tg = sv("g", {
          "data-rc": `${r}-${c}`,
          cursor: reachable ? "pointer" : "default",
          role: "button",
          tabindex: reachable ? "0" : "-1",
          "aria-label": cr >= 4
            ? `Laje desabada`
            : `Laje: aguenta ${cap}, peso atual ${load}${danger ? " — perigo de desabar!" : ""}`
        }, gridLayer);

        if (cr >= 4) {
          // Dramatic real collapsed chasm hole with jagged fractured limestone rim shards, pit shadow & fallen rubble!
          sv("rect", { x: tx + 2.5, y: ty + 2.5, width: tw - 5, height: th - 5, rx: 4, fill: "#050302", stroke: "#261d14", "stroke-width": "1.5" }, tg);
          // Deep abyssal inner shadow ring
          sv("ellipse", { cx: tx + tw / 2, cy: ty + th / 2, rx: tw * 0.36, ry: th * 0.34, fill: "#010101" }, tg);
          // Jagged shattered travertine edge fragments clinging to all 4 broken sides
          const shards = [
            `${tx + 2.5},${ty + 2.5} ${tx + tw * 0.44},${ty + 2.5} ${tx + tw * 0.32},${ty + th * 0.24} ${tx + tw * 0.16},${ty + th * 0.32} ${tx + 2.5},${ty + th * 0.46}`,
            `${tx + tw - 2.5},${ty + 2.5} ${tx + tw * 0.72},${ty + 2.5} ${tx + tw * 0.82},${ty + th * 0.22} ${tx + tw - 2.5},${ty + th * 0.34}`,
            `${tx + tw - 2.5},${ty + th - 2.5} ${tx + tw * 0.56},${ty + th - 2.5} ${tx + tw * 0.68},${ty + th * 0.72} ${tx + tw * 0.84},${ty + th * 0.64} ${tx + tw - 2.5},${ty + th * 0.52}`,
            `${tx + 2.5},${ty + th - 2.5} ${tx + tw * 0.30},${ty + th - 2.5} ${tx + tw * 0.18},${ty + th * 0.76} ${tx + 2.5},${ty + th * 0.68}`
          ];
          shards.forEach(pts => {
            sv("polygon", { points: pts, fill: "url(#pat-stone)", stroke: "#181008", "stroke-width": "1.4" }, tg);
            sv("polygon", { points: pts, fill: "rgba(32,20,10,0.44)" }, tg);
          });
          // Fallen broken rubble blocks in the chasm depth
          for (let rk = 0; rk < 4; rk++) {
            const rx = tx + 18 + tRng() * (tw - 36);
            const ry = ty + 18 + tRng() * (th - 36);
            sv("polygon", {
              points: `${rx - 7},${ry - 3} ${rx + 5},${ry - 6} ${rx + 8},${ry + 4} ${rx - 4},${ry + 6}`,
              fill: rk % 2 === 0 ? "#2c2218" : "#1f1811", stroke: "#0c0805", "stroke-width": "1"
            }, tg);
          }
          // Gnarled creeping root spanning the dark chasm
          sv("path", {
            d: `M ${tx + 5},${ty + th * 0.26} Q ${tx + tw * 0.48},${ty + th * 0.48} ${tx + tw - 6},${ty + th * 0.78}`,
            fill: "none", stroke: "#4a341e", "stroke-width": "3.4", "stroke-linecap": "round"
          }, tg);
          sv("path", {
            d: `M ${tx + 5},${ty + th * 0.26} Q ${tx + tw * 0.48},${ty + th * 0.48} ${tx + tw - 6},${ty + th * 0.78}`,
            fill: "none", stroke: "rgba(210,168,110,0.22)", "stroke-width": "1", "stroke-linecap": "round"
          }, tg);
          continue;
        }

        const st = stageStyle[cap] || stageStyle[1];

        // Deep abyssal drop shadow beneath suspended flagstone
        sv("rect", { x: tx + 5, y: ty + 6, width: tw - 6, height: th - 6, rx: 4, fill: "#050302", opacity: "0.76" }, tg);

        // Real painted travertine limestone surface (url(#pat-stone))
        sv("rect", {
          x: tx + 2.5, y: ty + 2.5, width: tw - 5, height: th - 5, rx: 4,
          fill: "url(#pat-stone)"
        }, tg);
        // Structural integrity weathering tint (4 bright intact -> 1 dark fractured!)
        sv("rect", {
          x: tx + 2.5, y: ty + 2.5, width: tw - 5, height: th - 5, rx: 4,
          fill: st.tint
        }, tg);
        // Directional 3D chiseled stone bevel sheen
        sv("rect", {
          x: tx + 2.5, y: ty + 2.5, width: tw - 5, height: th - 5, rx: 4,
          fill: "url(#chao-stone-bevel)",
          stroke: reachable ? (danger ? "#e85d44" : "#ffe496") : st.rim,
          "stroke-width": reachable ? "2.6" : "1.5"
        }, tg);

        // Chiseled sunlit top-left edge & dark bottom-right under-bevel
        sv("path", {
          d: `M ${tx + 5.5},${ty + th - 7} L ${tx + 5.5},${ty + 5.5} L ${tx + tw - 7},${ty + 5.5}`,
          fill: "none", stroke: "#fff2d0", "stroke-width": "1.3", opacity: cap >= 3 ? "0.42" : "0.22"
        }, tg);
        sv("path", {
          d: `M ${tx + tw - 5.5},${ty + 7} L ${tx + tw - 5.5},${ty + th - 5.5} L ${tx + 7},${ty + th - 5.5}`,
          fill: "none", stroke: "#18110a", "stroke-width": "2.2", opacity: "0.72"
        }, tg);

        // Organic damp moss cushion on select cracked stones
        if ((r * 7 + c * 13) % 5 === 0) {
          sv("ellipse", { cx: tx + 13, cy: ty + th - 11, rx: 8.5, ry: 5, fill: "#384b26", opacity: "0.72" }, tg);
          sv("ellipse", { cx: tx + 11, cy: ty + th - 12, rx: 4.5, ry: 2.6, fill: "#627b44", opacity: "0.62" }, tg);
        }

        // Sculpted jagged limestone fractures matching exact crack count (0..3)
        drawCrackLines(tg, tx + 3, ty + 3, tw - 6, th - 6, cr, r * 31 + c * 17 + activeCfg.seed);

        // Painterly torchlight brass corner-brackets + warm amber rim glow (ZERO web CAD dashed boxes!)
        if (reachable) {
          const brkCol = danger ? "#f06e50" : "#ffea9e";
          const glowFill = danger ? "rgba(218,62,42,0.18)" : "rgba(255,214,108,0.16)";
          sv("rect", {
            x: tx + 4, y: ty + 4, width: tw - 8, height: th - 8, rx: 3,
            fill: glowFill, stroke: brkCol, "stroke-width": "1.4", opacity: "0.92"
          }, tg);
          // 4 delicate sculpted brass L-corner brackets inside the flagstone corners
          const bLen = 10;
          const xL = tx + 6.5, xR = tx + tw - 6.5, yT = ty + 6.5, yB = ty + th - 6.5;
          sv("path", {
            d: `M ${xL},${yT + bLen} L ${xL},${yT} L ${xL + bLen},${yT} ` +
               `M ${xR - bLen},${yT} L ${xR},${yT} L ${xR},${yT + bLen} ` +
               `M ${xR},${yB - bLen} L ${xR},${yB} L ${xR - bLen},${yB} ` +
               `M ${xL + bLen},${yB} L ${xL},${yB} L ${xL},${yB - bLen}`,
            fill: "none", stroke: brkCol, "stroke-width": "2.2", "stroke-linecap": "round", "stroke-linejoin": "round"
          }, tg);
        }

        // LARGE, PERFECTLY CIRCULAR CARVED CAPACITY MEDALLION (moves cleanly to bottom-right corner when occupied!)
        const occupied = load > 0;
        const badgeR = occupied ? 10.5 : (portrait ? 16 : 16);
        const bx = occupied ? (tx + tw - 14) : (tx + tw / 2);
        const by = occupied ? (ty + th - 14) : (ty + th / 2);
        sv("circle", {
          cx: bx, cy: by, r: badgeR,
          fill: st.badgeFill, stroke: st.badgeStroke, "stroke-width": "1.6",
          opacity: occupied ? "0.9" : "0.94"
        }, tg);
        sv("text", {
          x: bx, y: by + (occupied ? 4.4 : 7.2), "text-anchor": "middle",
          "font-family": "Marcellus, Georgia, serif",
          "font-size": occupied ? "13" : "20.5",
          "font-weight": "700",
          fill: st.numFill
        }, tg).textContent = String(cap);

        // Limestone weight pebbles on top rim of occupied tile
        drawPebbles(tg, tx + 2, ty + 2, tw - 4, load, cap);

        if (reachable) {
          tg.addEventListener("click", () => tryMoveSelected(r, c));
          tg.addEventListener("keydown", ev => {
            if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); tryMoveSelected(r, c); }
          });
        }
      }
    }

    // 5. REAL COOPERED OAK SLED-PLANK (bridging 2 adjacent tiles with iron end bands & 2+2 load badges!)
    const piecesLayer = sv("g", { id: "chao-pieces-layer" }, sceneG);
    if (cargo.plankTail && cargo.c >= 0 && cargo.c < puzzle.cols) {
      const p1 = cellCenter(cargo.r, cargo.c);
      const p2 = cellCenter(cargo.plankTail.r, cargo.plankTail.c);
      const ang = Math.atan2(p1.y - p2.y, p1.x - p2.x) * 180 / Math.PI;
      const len = Math.hypot(p1.x - p2.x, p1.y - p2.y) + 26;
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const pl = sv("g", {
        transform: `translate(${mx.toFixed(1)},${my.toFixed(1)}) rotate(${ang.toFixed(1)})`,
        "pointer-events": "none", filter: "url(#f-cast-shadow)"
      }, piecesLayer);
      sv("rect", { x: -len / 2, y: -13, width: len, height: 26, rx: 4, fill: "url(#pat-oak)", stroke: "#1f0f04", "stroke-width": "2" }, pl);
      sv("rect", { x: -len / 2, y: -13, width: len, height: 26, rx: 4, fill: "url(#chao-bronze-light)", opacity: "0.45" }, pl);
      // Forged iron straps at both ends of oak plank
      [-len / 2 + 12, len / 2 - 12].forEach(bx => {
        sv("rect", { x: bx - 4, y: -13, width: 8, height: 26, fill: "#2e2924", stroke: "#120e0a", "stroke-width": "1.1" }, pl);
        addBrassRivet(pl, bx, 0, 2.2, 20);
      });
    }

    // 6. SCULPTED IRON-BOUND OAK CARGO CHEST (centered cleanly on trailing half of plank when Tábua active — ZERO overlap!)
    const drawCargo = () => {
      const usingPlankInCorridor = Boolean(cargo.plankTail && cargo.c >= 0 && cargo.c < puzzle.cols);
      const pt = usingPlankInCorridor
        ? cellCenter(cargo.plankTail.r, cargo.plankTail.c)
        : cellCenter(cargo.r, cargo.c);
      const offsetX = (!usingPlankInCorridor && cargo.carrier) ? 16 : 0;
      const offsetY = (!usingPlankInCorridor && cargo.carrier) ? 10 : 0;
      const cx = pt.x + offsetX;
      const cy = pt.y + offsetY;
      const cg = sv("g", {
        transform: `translate(${cx.toFixed(1)},${cy.toFixed(1)})`,
        cursor: "pointer", role: "button", tabindex: "0",
        "aria-label": `Carga (peso ${puzzle.cargoWeight})${cargo.carrier ? ` carregada por ${actors[cargo.carrier].name}` : " — toque para pegar"}`
      }, piecesLayer);

      sv("circle", { cx: 0, cy: 0, r: 28, fill: "transparent" }, cg);
      const boxG = sv("g", { filter: "url(#f-cast-shadow)" }, cg);
      sv("rect", {
        x: -18, y: -14, width: 36, height: 28, rx: 4,
        fill: "url(#pat-oak)",
        stroke: cargo.carrier ? "#ffe89e" : "#221004",
        "stroke-width": cargo.carrier ? "2.4" : "1.9"
      }, boxG);
      // Forged dark-iron chest straps + corner brackets
      sv("rect", { x: -12, y: -14, width: 4.5, height: 28, fill: "#2c2620", stroke: "#120e0a", "stroke-width": "0.9" }, boxG);
      sv("rect", { x: 7.5, y: -14, width: 4.5, height: 28, fill: "#2c2620", stroke: "#120e0a", "stroke-width": "0.9" }, boxG);
      sv("line", { x1: -18, y1: -3, x2: 18, y2: -3, stroke: "#140a03", "stroke-width": "1.6" }, boxG);
      // Hammered-bronze weight medallion clasp
      sv("circle", { cx: 0, cy: 1, r: 10, fill: "url(#pat-bronze)", stroke: "#221004", "stroke-width": "1.4" }, boxG);
      sv("circle", { cx: 0, cy: 1, r: 10, fill: "url(#chao-bronze-light)" }, boxG);
      sv("text", {
        x: 0, y: 5.5, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "14", "font-weight": "700", fill: "#1e0e03"
      }, boxG).textContent = String(puzzle.cargoWeight);

      cg.addEventListener("click", ev => {
        ev.stopPropagation();
        const mover = actors[selectedId];
        if (!won && mover && cargo.c >= puzzle.cols && mover.c === puzzle.cols - 1) {
          tryMoveSelected(mover.r, puzzle.cols);
          return;
        }
        toggleCarryForSelected();
      });
      cg.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); toggleCarryForSelected(); }
      });
    };

    // 7. SCULPTED 3D TABLETOP EXPLORER MEDALLIONS (Guia 1 verdigris-emerald scout + Guarda 2 hammered-bronze shield!)
    const drawActor = act => {
      const pt = cellCenter(act.r, act.c);
      const sharing = actors.leve.r === actors.forte.r && actors.leve.c === actors.forte.c;
      const usingPlank = Boolean(cargo.carrier === act.id && cargo.plankTail && cargo.c >= 0 && cargo.c < puzzle.cols);
      const offX = sharing ? (act.id === "leve" ? -16 : 16) : (cargo.carrier === act.id && !usingPlank ? -13 : 0);
      const offY = sharing ? (act.id === "leve" ? -6 : 6) : (cargo.carrier === act.id && !usingPlank ? -6 : 0);
      const ax = pt.x + offX;
      const ay = pt.y + offY;
      const isSel = selectedId === act.id;

      const ag = sv("g", {
        transform: `translate(${ax.toFixed(1)},${ay.toFixed(1)})`,
        cursor: "pointer", role: "button", tabindex: "0",
        "aria-label": `${act.name} (peso ${act.weight})${isSel ? " selecionado" : ""}`
      }, piecesLayer);

      sv("circle", { cx: 0, cy: 0, r: 30, fill: "transparent" }, ag);

      if (isSel) {
        sv("circle", {
          cx: 0, cy: 0, r: 24,
          fill: "rgba(255,212,110,0.2)", stroke: "#ffe89c", "stroke-width": "2.4",
          filter: "url(#f-gold-glow)"
        }, ag);
      }

      const tokG = sv("g", { filter: "url(#f-cast-shadow)" }, ag);

      if (act.id === "leve") {
        // Verdigris-and-bronze carved lantern scout medallion
        sv("circle", {
          cx: 0, cy: 0, r: 20,
          fill: "url(#pat-verdigris)", stroke: isSel ? "#fff2be" : "#d9aa58", "stroke-width": "2.4"
        }, tokG);
        sv("circle", { cx: 0, cy: 0, r: 20, fill: "url(#chao-bronze-light)", opacity: "0.55" }, tokG);
        sv("circle", { cx: 0, cy: 0, r: 14.5, fill: "#132c26", stroke: "#8ce0c4", "stroke-width": "1.2" }, tokG);
        // Tiny golden lantern diamond crest at top
        sv("polygon", { points: "0,-17 3.5,-13.5 0,-10 -3.5,-13.5", fill: "#ffea9c", stroke: "#180d03", "stroke-width": "0.8" }, tokG);
      } else {
        // Hammered antique bronze hoplite shield medallion with 4 rim rivets
        sv("circle", {
          cx: 0, cy: 0, r: 21,
          fill: "url(#pat-bronze)", stroke: isSel ? "#fff2be" : "#2b1605", "stroke-width": "2.4"
        }, tokG);
        sv("circle", { cx: 0, cy: 0, r: 21, fill: "url(#chao-bronze-light)" }, tokG);
        sv("circle", { cx: 0, cy: 0, r: 14.5, fill: "#2e1708", stroke: "#f0c678", "stroke-width": "1.3" }, tokG);
        [0, 90, 180, 270].forEach(a => {
          const rad = (a * Math.PI) / 180;
          addBrassRivet(tokG, Math.cos(rad) * 17.5, Math.sin(rad) * 17.5, 1.8, a);
        });
      }

      if (act.dusty) {
        [[-8, -7], [7, -5], [-6, 8], [9, 6]].forEach(([dx, dy]) => {
          sv("circle", { cx: dx, cy: dy, r: 2.2, fill: "#f2e8d4", opacity: "0.85" }, tokG);
        });
      }

      sv("text", {
        x: 0, y: 6, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "17.5", "font-weight": "700",
        fill: "#fff4d4"
      }, tokG).textContent = String(act.weight);

      // Clean dark pill name tag underneath on Desktop (keeps portrait clean!)
      if (!portrait) {
        sv("rect", { x: -24, y: 21, width: 48, height: 15, rx: 3, fill: "rgba(18,12,7,0.86)", stroke: isSel ? "#f0c678" : "#6c4e24", "stroke-width": "1" }, ag);
        sv("text", {
          x: 0, y: 31.8, "text-anchor": "middle",
          "font-family": "Marcellus, Georgia, serif", "font-size": "10.5", "font-weight": "700",
          fill: isSel ? "#ffebb0" : "#e3d2b0"
        }, ag).textContent = act.name;
      }

      ag.addEventListener("click", ev => {
        ev.stopPropagation();
        // Quem já chegou não pode bloquear o toque no portão: o selecionado entra
        const mover = actors[selectedId];
        if (!won && mover && mover.id !== act.id && act.c >= puzzle.cols && mover.c === puzzle.cols - 1) {
          tryMoveSelected(mover.r, puzzle.cols);
          return;
        }
        selectedId = act.id;
        foley.ratchetClick();
        setStatus("chao-status", "info", `${act.name} (peso ${act.weight}) selecionado. Toque numa laje vizinha iluminada ou na Carga.`);
        renderScene();
        syncHud();
      });
      ag.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault(); ev.stopPropagation();
          selectedId = act.id;
          foley.ratchetClick();
          renderScene();
          syncHud();
        }
      });
    };

    drawCargo();
    drawActor(actors.leve);
    drawActor(actors.forte);

    // 8. HEAVY WEATHERED-OAK & RIVETED-IRON MUSEUM SHADOWBOX FRAME (identical family to Astrolábio & Pipas!)
    const frameG = sv("g", { id: "chao-museum-frame", "pointer-events": "none" }, svg);
    [
      { x: 0, y: 0, w: VW, h: fw },
      { x: 0, y: VH - fw, w: VW, h: fw },
      { x: 0, y: fw, w: fw, h: VH - fw * 2 },
      { x: VW - fw, y: fw, w: fw, h: VH - fw * 2 }
    ].forEach(fr => {
      sv("rect", { x: fr.x, y: fr.y, width: fr.w, height: fr.h, fill: "url(#pat-oak)" }, frameG);
      sv("rect", { x: fr.x, y: fr.y, width: fr.w, height: fr.h, fill: "rgba(32,18,7,0.36)" }, frameG);
    });
    sv("rect", { x: 1, y: 1, width: VW - 2, height: VH - 2, fill: "none", stroke: "#8a5c2a", "stroke-width": "2" }, frameG);
    sv("rect", { x: fw, y: fw, width: VW - fw * 2, height: VH - fw * 2, fill: "none", stroke: "#0b0602", "stroke-width": "3.2" }, frameG);
    sv("rect", { x: fw - 2, y: fw - 2, width: VW - fw * 2 + 4, height: VH - fw * 2 + 4, fill: "none", stroke: "rgba(232,184,110,0.3)", "stroke-width": "1.1" }, frameG);

    // 4 Corner forged iron brackets with slotted brass screws
    const cLen = portrait ? 48 : 60;
    [
      { x: 0, y: 0, sx: 1, sy: 1 },
      { x: VW, y: 0, sx: -1, sy: 1 },
      { x: 0, y: VH, sx: 1, sy: -1 },
      { x: VW, y: VH, sx: -1, sy: -1 }
    ].forEach(c => {
      const cg = sv("g", { transform: `translate(${c.x}, ${c.y}) scale(${c.sx}, ${c.sy})` }, frameG);
      sv("path", {
        d: `M 0,0 L ${cLen},0 L ${cLen},${fw} L ${fw},${fw} L ${fw},${cLen} L 0,${cLen} Z`,
        fill: "#26211c", stroke: "#0d0a08", "stroke-width": "1.5"
      }, cg);
      sv("path", {
        d: `M 2,2 L ${cLen - 2},2 L ${cLen - 2},${fw - 2} L ${fw - 2},${fw - 2} L ${fw - 2},${cLen - 2} L 2,${cLen - 2} Z`,
        fill: "url(#pat-bronze)", opacity: "0.34"
      }, cg);
      addBrassRivet(cg, fw * 0.5, fw * 0.5, portrait ? 3.2 : 3.6, 35);
      addBrassRivet(cg, cLen - 14, fw * 0.5, portrait ? 2.8 : 3.2, -20);
      addBrassRivet(cg, fw * 0.5, cLen - 14, portrait ? 2.8 : 3.2, 65);
    });
  }

  /* ==================== CANVAS2D TORCH FLICKER & STONE DUST PARTICLES ==================== */
  function drawCanvas(dt) {
    ctx.clearRect(0, 0, VW, VH);
    elapsed += dt;

    // 1. Subtle warm torch brazier flicker pools aligned to the 4 painted sconces in bg-chao-corredor.jpg
    const flk = 0.88 + 0.08 * Math.sin(elapsed * 6.4) + 0.04 * Math.sin(elapsed * 13.2);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const torches = !portrait
      ? [[262, 66], [638, 66], [262, VH - 66], [638, VH - 66]]
      : [[58, 198], [VW - 58, 198], [58, VH - 198], [VW - 58, VH - 198]];
    torches.forEach(([tx, ty], idx) => {
      const f = flk + Math.sin(elapsed * 7.6 + idx * 1.9) * 0.05;
      const g = ctx.createRadialGradient(tx, ty, 3, tx, ty, 66 * f);
      g.addColorStop(0, `rgba(255,220,132,${(0.24 * f).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(232,142,42,${(0.09 * f).toFixed(3)})`);
      g.addColorStop(1, "rgba(196,86,18,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(tx, ty, 66 * f, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // 2. Dust puffs from cracked/collapsing tiles
    for (let i = dustPuffs.length - 1; i >= 0; i--) {
      const p = dustPuffs[i];
      p.age += dt;
      if (p.age >= p.life) { dustPuffs.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      const frac = p.age / p.life;
      const a = (1 - frac) * 0.65;
      const rad = p.r * (0.7 + frac * 1.4);
      const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, rad);
      g.addColorStop(0, `rgba(232,216,188,${a.toFixed(3)})`);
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
    drawCanvas(dt);
    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (prefersReducedMotion()) { drawCanvas(0); return; }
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
        ? "Leve o grupo e o baú (na tábua) até o portão sem romper as lajes. Cada laje perde −1 de força ao sair dela."
        : puzzle.hasPlank
          ? "Leve o grupo e o baú até o portão sem romper as lajes. A tábua divide o peso da carga (2+2) entre duas lajes."
          : "Leve o grupo e o baú até o portão sem romper as lajes. O número talhado mostra quanto peso cada laje aguenta.";
    }

    const vBox = $("chao-victory");
    if (vBox) { vBox.hidden = true; vBox.replaceChildren(); }
    renderHints("chao-hints", "chao-hint", puzzle.hints, hintsShown);
    renderScene();
    syncHud();
    setStatus("chao-status", "info", "Escolha Guia ou Guarda, pegue a Carga e toque numa laje vizinha iluminada para atravessar.");
    if (playSound) foley.stoneThud();
    if (prefersReducedMotion()) drawCanvas(0);
  }

  function resetPuzzle() {
    applyConfig(activeCfg, true);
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

  window.addEventListener("resize", () => {
    if (!puzzle) return;
    if (computeIsPortrait() !== portrait) {
      renderScene();
    }
  });

  registerConfigHook("chao", cfg => applyConfig(cfg, false));
  applyConfig(getConfig("chao"), false);

  registerTabHook("chao", isActive => {
    tabActive = isActive;
    if (isActive) {
      if (computeIsPortrait() !== portrait) renderScene();
      startLoop();
    } else {
      stopLoop();
    }
  });
})();
