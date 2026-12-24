/* Puzzle 8 — A Tampa Presa (Masmorras · Trilhos & Deslizamento)
 * Top-down 6x6 carved stone vault chamber with brass-ringed Tampa and slotted
 * granite locking blocks sliding strictly along their visible stone tracks.
 * Exact multi-source BFS solver guarantees exact minimum moves per level
 * (8 / 14 / 22), revealed ONLY on victory, plus live BFS Hint 3 & Undo.
 */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerConfigHook, getConfig, mulberry32, hashSeed } = CORE;

  const svg = $("tam-svg");
  if (!svg) return;

  const N = 6;
  const TARGET_MIN = { 1: 8, 2: 14, 3: 22 };

  /* ==================== EXACT 6x6 SLIDING-BLOCK SOLVER ==================== */
  // Each block: { id, r, c, len, horiz, isTampa }
  // State vector = array of positions `pos[i]` (col if horiz else row).
  function encodePos(pos) {
    let s = "";
    for (let i = 0; i < pos.length; i++) s += String.fromCharCode(48 + pos[i]);
    return s;
  }

  function fillOcc(blocks, pos, grid) {
    grid.fill(-1);
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const p = pos[i];
      if (b.horiz) {
        const base = b.r * N;
        for (let k = 0; k < b.len; k++) grid[base + p + k] = i;
      } else {
        for (let k = 0; k < b.len; k++) grid[(p + k) * N + b.c] = i;
      }
    }
  }

  // Forward BFS from current `startPos` to ANY goal state where Tampa reaches col 4 (exit edge).
  // Returns { minMoves, firstMove: { id, toPos } } or null.
  function solveTampaForward(blocks, startPos, maxNodes = 40000) {
    if (startPos[0] === 4) return { minMoves: 0, firstMove: null };
    const startKey = encodePos(startPos);
    const dist = new Map([[startKey, 0]]);
    const firstMoveMap = new Map([[startKey, null]]);
    const queue = [startPos.slice()];
    const keys = [startKey];
    const grid = new Int8Array(N * N);
    let qi = 0;

    while (qi < queue.length && dist.size < maxNodes) {
      const cur = queue[qi];
      const curKey = keys[qi++];
      const d = dist.get(curKey);
      const fMove = firstMoveMap.get(curKey);
      fillOcc(blocks, cur, grid);

      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        const p = cur[i];
        const pre = curKey.slice(0, i);
        const post = curKey.slice(i + 1);

        // Slide backward (-1, -2, ...)
        for (let np = p - 1; np >= 0; np--) {
          if (grid[b.horiz ? (b.r * N + np) : (np * N + b.c)] !== -1) break;
          const nk = pre + String.fromCharCode(48 + np) + post;
          if (!dist.has(nk)) {
            const fm = fMove || { id: i, toPos: np };
            if (i === 0 && np === 4) return { minMoves: d + 1, firstMove: fm };
            const next = cur.slice();
            next[i] = np;
            dist.set(nk, d + 1);
            firstMoveMap.set(nk, fm);
            queue.push(next);
            keys.push(nk);
          }
        }

        // Slide forward (+1, +2, ...)
        for (let np = p + 1; np + b.len <= N; np++) {
          const lead = np + b.len - 1;
          if (grid[b.horiz ? (b.r * N + lead) : (lead * N + b.c)] !== -1) break;
          const nk = pre + String.fromCharCode(48 + np) + post;
          if (!dist.has(nk)) {
            const fm = fMove || { id: i, toPos: np };
            if (i === 0 && np === 4) return { minMoves: d + 1, firstMove: fm };
            const next = cur.slice();
            next[i] = np;
            dist.set(nk, d + 1);
            firstMoveMap.set(nk, fm);
            queue.push(next);
            keys.push(nk);
          }
        }
      }
    }
    return null;
  }

  // Exact Multi-Source Backward BFS on the full connected component of a block layout.
  // Finds ALL reachable states whose TRUE shortest distance to ANY solved state (pos[0]===4)
  // equals `exactTargetMoves`!
  function findExactDistanceStates(blocks, seedPos, exactTargetMoves, maxNodes = 18000) {
    // Pass 1: explore connected component from seedPos to collect ALL goal states (pos[0] === 4)
    const comp = new Map();
    const startKey = encodePos(seedPos);
    comp.set(startKey, seedPos.slice());
    const q1 = [seedPos.slice()];
    const goals = [];
    const grid = new Int8Array(N * N);
    let qi = 0;

    while (qi < q1.length && comp.size < maxNodes) {
      const cur = q1[qi++];
      if (cur[0] === 4) goals.push(cur);
      fillOcc(blocks, cur, grid);
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        const p = cur[i];
        for (let np = p - 1; np >= 0; np--) {
          if (grid[b.horiz ? (b.r * N + np) : (np * N + b.c)] !== -1) break;
          const next = cur.slice(); next[i] = np;
          const nk = encodePos(next);
          if (!comp.has(nk)) { comp.set(nk, next); q1.push(next); }
        }
        for (let np = p + 1; np + b.len <= N; np++) {
          const lead = np + b.len - 1;
          if (grid[b.horiz ? (b.r * N + lead) : (lead * N + b.c)] !== -1) break;
          const next = cur.slice(); next[i] = np;
          const nk = encodePos(next);
          if (!comp.has(nk)) { comp.set(nk, next); q1.push(next); }
        }
      }
    }
    if (comp.size >= maxNodes || !goals.length) return [];

    // Pass 2: multi-source BFS outward from ALL goal states simultaneously (distance = true exact minimum!)
    const dist = new Map();
    const q2 = [];
    for (const g of goals) {
      const gk = encodePos(g);
      if (!dist.has(gk)) { dist.set(gk, 0); q2.push(g); }
    }
    const matches = [];
    qi = 0;
    while (qi < q2.length) {
      const cur = q2[qi++];
      const d = dist.get(encodePos(cur));
      if (d === exactTargetMoves && cur[0] <= 2) {
        matches.push(cur);
        if (matches.length >= 24) break;
      }
      if (d >= exactTargetMoves) continue;
      fillOcc(blocks, cur, grid);
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        const p = cur[i];
        for (let np = p - 1; np >= 0; np--) {
          if (grid[b.horiz ? (b.r * N + np) : (np * N + b.c)] !== -1) break;
          const next = cur.slice(); next[i] = np;
          const nk = encodePos(next);
          if (!dist.has(nk)) { dist.set(nk, d + 1); q2.push(next); }
        }
        for (let np = p + 1; np + b.len <= N; np++) {
          const lead = np + b.len - 1;
          if (grid[b.horiz ? (b.r * N + lead) : (lead * N + b.c)] !== -1) break;
          const next = cur.slice(); next[i] = np;
          const nk = encodePos(next);
          if (!dist.has(nk)) { dist.set(nk, d + 1); q2.push(next); }
        }
      }
    }
    return matches;
  }

  /* ==================== HIGH-DEPTH SKELETON POOL + SEEDED GENERATION ==================== */
  // Verified tight interlocking 6x6 stone-track vaults (small BFS components <= 3000 states -> < 3ms on Android!
  // Every skeleton + its vertical flip yields dozens of distinct exact-8, exact-14, and exact-22 states!).
  // Format: [horiz(1/0), r, c, len] (index 0 is always Tampa at row 2, len 2).
  const SKELETONS = [
    // Vault A (sz=604, maxD=24, c8=15, c14=9, c22=27)
    [[1,2,4,2],[1,4,0,3],[1,5,2,2],[1,4,3,2],[1,1,1,2],[1,5,4,2],[0,0,5,2],[0,0,4,2],[0,1,0,2],[1,5,0,2],[0,3,5,2],[0,0,3,2],[1,0,1,2],[0,2,2,2]],
    // Vault B (sz=1668, maxD=22, c8=164, c14=16, c22=7)
    [[1,2,4,2],[0,3,0,2],[1,0,0,2],[1,5,4,2],[0,1,3,2],[0,3,4,2],[1,0,3,3],[1,1,0,2],[1,4,2,2],[1,5,0,2],[1,3,1,2],[1,5,2,2],[0,1,2,2],[0,3,5,2]],
    // Vault C (sz=2965, maxD=24, c8=15, c14=39, c22=133)
    [[1,2,4,2],[1,3,3,3],[0,1,1,2],[0,3,2,2],[0,1,3,2],[0,4,5,2],[1,4,0,2],[1,0,3,3],[0,0,2,2],[0,4,4,2]]
  ];

  // Runtime cache of solver-computed distance buckets per (skelIdx, flipV) — zero hardcoded solutions!
  const skelBucketCache = new Map();

  function getSkeletonStatesForMoves(skelIdx, flipV, exactTargetMoves) {
    const cacheKey = `${skelIdx}:${flipV ? 1 : 0}`;
    if (!skelBucketCache.has(cacheKey)) {
      const built = buildBlocksFromRaw(SKELETONS[skelIdx], flipV);
      // Compute full exact multi-source BFS distance map once
      const blocks = built.blocks;
      const seedPos = built.pos;
      const comp = new Map([[encodePos(seedPos), seedPos.slice()]]);
      const q1 = [seedPos.slice()];
      const goals = [];
      const grid = new Int8Array(N * N);
      for (let qi = 0; qi < q1.length; qi++) {
        const cur = q1[qi];
        if (cur[0] === 4) goals.push(cur);
        fillOcc(blocks, cur, grid);
        for (let i = 0; i < blocks.length; i++) {
          const b = blocks[i], p = cur[i];
          for (let np = p - 1; np >= 0; np--) {
            if (grid[b.horiz ? (b.r * N + np) : (np * N + b.c)] !== -1) break;
            const nx = cur.slice(); nx[i] = np;
            const nk = encodePos(nx);
            if (!comp.has(nk)) { comp.set(nk, nx); q1.push(nx); }
          }
          for (let np = p + 1; np + b.len <= N; np++) {
            const lead = np + b.len - 1;
            if (grid[b.horiz ? (b.r * N + lead) : (lead * N + b.c)] !== -1) break;
            const nx = cur.slice(); nx[i] = np;
            const nk = encodePos(nx);
            if (!comp.has(nk)) { comp.set(nk, nx); q1.push(nx); }
          }
        }
      }
      const dist = new Map();
      const stepBack = new Map();
      const q2 = [];
      for (const g of goals) {
        const gk = encodePos(g);
        if (!dist.has(gk)) { dist.set(gk, 0); stepBack.set(gk, null); q2.push(g); }
      }
      const buckets = { 8: [], 14: [], 22: [] };
      for (let qi = 0; qi < q2.length; qi++) {
        const cur = q2[qi];
        const ck = encodePos(cur);
        const d = dist.get(ck);
        if (buckets[d] && cur[0] <= 2) buckets[d].push({ pos: cur, firstMove: stepBack.get(ck) });
        fillOcc(blocks, cur, grid);
        for (let i = 0; i < blocks.length; i++) {
          const b = blocks[i], p = cur[i];
          const pre = ck.slice(0, i), post = ck.slice(i + 1);
          for (let np = p - 1; np >= 0; np--) {
            if (grid[b.horiz ? (b.r * N + np) : (np * N + b.c)] !== -1) break;
            const nk = pre + String.fromCharCode(48 + np) + post;
            if (!dist.has(nk)) {
              const nx = cur.slice(); nx[i] = np;
              dist.set(nk, d + 1);
              stepBack.set(nk, { id: i, toPos: p });
              q2.push(nx);
            }
          }
          for (let np = p + 1; np + b.len <= N; np++) {
            const lead = np + b.len - 1;
            if (grid[b.horiz ? (b.r * N + lead) : (lead * N + b.c)] !== -1) break;
            const nk = pre + String.fromCharCode(48 + np) + post;
            if (!dist.has(nk)) {
              const nx = cur.slice(); nx[i] = np;
              dist.set(nk, d + 1);
              stepBack.set(nk, { id: i, toPos: p });
              q2.push(nx);
            }
          }
        }
      }
      skelBucketCache.set(cacheKey, { blocks, buckets });
    }
    const entry = skelBucketCache.get(cacheKey);
    return { blocks: entry.blocks, states: entry.buckets[exactTargetMoves] || [] };
  }

  // Validate non-overlapping block placement
  function buildBlocksFromRaw(raw, flipV) {
    const grid = new Int8Array(N * N).fill(-1);
    const blocks = [];
    const pos = [];
    for (let i = 0; i < raw.length; i++) {
      const [hFlag, r0, c0, len] = raw[i];
      const horiz = hFlag === 1;
      let r = r0, c = c0;
      if (flipV) {
        r = horiz ? (N - 1 - r0) : (N - len - r0);
      }
      // Shift row if Tampa moved to row 3 under vertical flip (still valid exit on right edge at tampa.r!)
      let ok = true;
      for (let k = 0; k < len; k++) {
        const cr = horiz ? r : r + k;
        const cc = horiz ? c + k : c;
        if (cr < 0 || cr >= N || cc < 0 || cc >= N || grid[cr * N + cc] !== -1) { ok = false; break; }
      }
      if (!ok) return null;
      for (let k = 0; k < len; k++) {
        const cr = horiz ? r : r + k;
        const cc = horiz ? c + k : c;
        grid[cr * N + cc] = i;
      }
      blocks.push({ id: i, r, c, len, horiz, isTampa: i === 0 });
      pos.push(horiz ? c : r);
    }
    return { blocks, pos };
  }

  function makeRandomLayout(rng, count) {
    const grid = new Int8Array(N * N).fill(-1);
    const raw = [[1, 2, 4, 2]];
    grid[2 * N + 4] = 0; grid[2 * N + 5] = 0;

    for (let tries = 0; tries < 180 && raw.length < count; tries++) {
      const horiz = rng() < 0.48;
      const len = rng() < 0.72 ? 2 : 3;
      let r, c;
      if (horiz) {
        r = Math.floor(rng() * N);
        if (r === 2) continue; // never block Tampa's own row horizontally
        c = Math.floor(rng() * (N - len + 1));
      } else {
        r = Math.floor(rng() * (N - len + 1));
        c = Math.floor(rng() * N);
      }
      let free = true;
      for (let k = 0; k < len; k++) {
        const cr = horiz ? r : r + k;
        const cc = horiz ? c + k : c;
        if (grid[cr * N + cc] !== -1) { free = false; break; }
      }
      if (!free) continue;
      const id = raw.length;
      for (let k = 0; k < len; k++) {
        const cr = horiz ? r : r + k;
        const cc = horiz ? c + k : c;
        grid[cr * N + cc] = id;
      }
      raw.push([horiz ? 1 : 0, r, c, len]);
    }
    return raw;
  }

  function generateTampaConfig(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `tampa:n${nivel}`));
    const targetMoves = TARGET_MIN[nivel] || 14;
    const pick = arr => arr[Math.floor(rng() * arr.length)];

    // Stage A: Fast procedural random interlocking layouts for Level 1 (8 moves)
    if (nivel === 1) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const raw = makeRandomLayout(rng, 10);
        const flipV = rng() < 0.5;
        const built = buildBlocksFromRaw(raw, flipV);
        if (!built) continue;
        const states = findExactDistanceStates(built.blocks, built.pos, targetMoves, 900);
        if (states.length > 0) {
          const initPos = pick(states);
          const check = solveTampaForward(built.blocks, initPos, 4000);
          if (check && check.minMoves === targetMoves) {
            return finalizeTampa(built.blocks, initPos, targetMoves, check.firstMove);
          }
        }
      }
    }

    // Stage B: Exact multi-source BFS over our verified tight high-depth stone vaults (with vertical reflection)
    const skelIdx = Math.floor(rng() * SKELETONS.length);
    const flipV = rng() < 0.5;
    const { blocks, states } = getSkeletonStatesForMoves(skelIdx, flipV, targetMoves);
    if (states.length > 0) {
      const chosen = pick(states);
      return finalizeTampa(blocks, chosen.pos, targetMoves, chosen.firstMove);
    }

    // Fallback scan across all verified vaults (always hits)
    for (let si = 0; si < SKELETONS.length; si++) {
      const { blocks: b, states: st } = getSkeletonStatesForMoves(si, false, targetMoves);
      if (st.length > 0) {
        const chosen = st[seed % st.length];
        return finalizeTampa(b, chosen.pos, targetMoves, chosen.firstMove);
      }
    }
    return null;
  }

  function finalizeTampa(blocks, initPos, minMoves, firstMove) {
    const tampaRow = blocks[0].r + 1;
    const hints = [
      `Observe os blocos verticais que atravessam a linha ${tampaRow} à frente da Tampa de pedra: eles precisam recuar para o alto ou para baixo antes de liberar a saída.`,
      "Cada bloco só corre no sentido dos sulcos gravados nele. Quando um bloco trava, procure qual peça perpendicular bloqueia a ponta do trilho dele.",
      firstMove
        ? describeMoveHint(blocks, initPos, firstMove)
        : "Abra espaço para os blocos verticais à direita da Tampa e depois puxe-a até a borda."
    ];
    return { blocks, initPos, minMoves, hints };
  }

  function describeMoveHint(blocks, curPos, fm) {
    const b = blocks[fm.id];
    const from = curPos[fm.id];
    const delta = fm.toPos - from;
    const dist = Math.abs(delta);
    const label = b.isTampa ? "a Tampa de pedra" : `o bloco ${String.fromCharCode(64 + fm.id)}`;
    const dirTxt = b.horiz
      ? (delta > 0 ? "para a direita" : "para a esquerda")
      : (delta > 0 ? "para baixo" : "para cima");
    return `Deslize ${label} ${dist} ${dist === 1 ? "casa" : "casas"} ${dirTxt}.`;
  }

  /* ==================== STATE & SVG RENDERING ==================== */
  const CELL = 94;
  const X0 = 88;
  const Y0 = 80;

  let activeCfg = { seed: 4821, nivel: 2, dica: 0 };
  let puzzle = null;
  let curPos = [];
  let history = [];
  let moves = 0;
  let selectedId = null;
  let hintsShown = 0;
  let won = false;
  let drag = null;

  function clientToSvg(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 380, y: 360 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  function getSlideRange(id) {
    const grid = new Int8Array(N * N);
    fillOcc(puzzle.blocks, curPos, grid);
    const b = puzzle.blocks[id];
    const p = curPos[id];
    let minP = p, maxP = p;
    for (let np = p - 1; np >= 0; np--) {
      if (grid[b.horiz ? (b.r * N + np) : (np * N + b.c)] !== -1) break;
      minP = np;
    }
    for (let np = p + 1; np + b.len <= N; np++) {
      const lead = np + b.len - 1;
      if (grid[b.horiz ? (b.r * N + lead) : (lead * N + b.c)] !== -1) break;
      maxP = np;
    }
    return { minP, maxP };
  }

  function commitSlide(id, newPos) {
    if (won || newPos === curPos[id]) return;
    history.push(curPos.slice());
    if (history.length > 80) history.shift();
    curPos[id] = newPos;
    moves++;
    selectedId = null;
    foley.stoneGrind();
    renderBoard();
    syncHud();
    if (curPos[0] === 4) {
      won = true;
      markSolved("tampa");
      const diffTxt = moves === puzzle.minMoves
        ? "Você acertou o mínimo exato!"
        : `Mínimo possível neste arranjo: ${puzzle.minMoves} movimentos.`;
      setStatus("tam-status", "ok", `A Tampa de pedra deslizou até a borda! ${diffTxt}`);
      renderVictory(
        "tam-victory",
        "tampa",
        "Tampa Destravada!",
        `Você liberou a passagem em ${moves} ${moves === 1 ? "movimento" : "movimentos"}.\nMínimo possível para esta seed: ${puzzle.minMoves} movimentos.`,
        resetPuzzle,
        { touches: moves, hints: hintsShown }
      );
    } else {
      setStatus("tam-status", "info", "Bloco movido pelo trilho. Continue abrindo caminho para a Tampa de pedra.");
    }
  }

  function syncHud() {
    $("tam-stat").textContent = `Movimentos: ${moves}`;
    CORE.setPuzzleStats("tampa", { touches: moves, hints: hintsShown });
  }

  function renderBoard() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);

    const pitGrad = sv("linearGradient", { id: "tam-pit", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#1e1a16" }, pitGrad);
    sv("stop", { offset: "100%", "stop-color": "#0e0c0a" }, pitGrad);

    // Carved mineral stone texture filter (kills flat UI wireframe rectangles!)
    const stoneFlt = sv("filter", { id: "tam-stone-grain", x: "0%", y: "0%", width: "100%", height: "100%" }, defs);
    sv("feTurbulence", { type: "fractalNoise", baseFrequency: "0.085", numOctaves: "4", seed: "31", result: "n" }, stoneFlt);
    sv("feColorMatrix", { type: "matrix", values: "0 0 0 0 0.14  0 0 0 0 0.11  0 0 0 0 0.08  0 0 0 0.36 0", in: "n", result: "c" }, stoneFlt);
    sv("feComposite", { in: "c", in2: "SourceGraphic", operator: "atop", result: "o" }, stoneFlt);
    const sfMerge = sv("feMerge", {}, stoneFlt);
    sv("feMergeNode", { in: "SourceGraphic" }, sfMerge);
    sv("feMergeNode", { in: "o" }, sfMerge);

    const blockStone = sv("linearGradient", { id: "tam-block", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#a89578" }, blockStone);
    sv("stop", { offset: "48%", "stop-color": "#7b6b54" }, blockStone);
    sv("stop", { offset: "100%", "stop-color": "#453b2d" }, blockStone);

    const blockDark = sv("linearGradient", { id: "tam-block-v", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#878277" }, blockDark);
    sv("stop", { offset: "52%", "stop-color": "#5e5a51" }, blockDark);
    sv("stop", { offset: "100%", "stop-color": "#34312b" }, blockDark);

    const tampaShade = sv("linearGradient", { id: "tam-hero", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0bf", "stop-opacity": "0.35" }, tampaShade);
    sv("stop", { offset: "45%", "stop-color": "#c98e3a", "stop-opacity": "0.14" }, tampaShade);
    sv("stop", { offset: "100%", "stop-color": "#2b1605", "stop-opacity": "0.52" }, tampaShade);

    const brassRing = sv("linearGradient", { id: "tam-brass", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2c2" }, brassRing);
    sv("stop", { offset: "48%", "stop-color": "#d49a43" }, brassRing);
    sv("stop", { offset: "100%", "stop-color": "#613a10" }, brassRing);

    // 1. Carved Stone Vault Surround
    sv("image", {
      href: "./assets/puzzles-teste/camara-espelhos.jpg",
      x: 0, y: 0, width: 760, height: 720,
      preserveAspectRatio: "xMidYMid slice"
    }, svg);
    sv("rect", { x: 0, y: 0, width: 760, height: 720, fill: "rgba(12,13,12,0.52)" }, svg);

    // Outer heavy carved stone vault wall with a PHYSICAL OPEN PASSAGE carved through the right wall at Tampa's exit row!
    const exitRow = puzzle.blocks[0].r;
    const ey = Y0 + exitRow * CELL;
    const wallT = 26;
    const fx0 = X0 - wallT, fy0 = Y0 - wallT;
    const fx1 = X0 + N * CELL + wallT, fy1 = Y0 + N * CELL + wallT;
    // Open-C polygon breaking right frame wall physically for the exit chute!
    const frameD = [
      `M ${fx0},${fy0} L ${fx1},${fy0} L ${fx1},${ey + 2} L ${X0 + N * CELL},${ey + 2}`,
      `L ${X0 + N * CELL},${Y0} L ${X0},${Y0} L ${X0},${Y0 + N * CELL} L ${X0 + N * CELL},${Y0 + N * CELL}`,
      `L ${X0 + N * CELL},${ey + CELL - 2} L ${fx1},${ey + CELL - 2} L ${fx1},${fy1} L ${fx0},${fy1} Z`
    ].join(" ");
    sv("path", { d: frameD, fill: "#4a4135", stroke: "#18130e", "stroke-width": "2.6", filter: "url(#tam-stone-grain)" }, svg);
    // Sunlit inner rim bevel along vault wall
    sv("path", { d: frameD, fill: "none", stroke: "#b8a280", "stroke-width": "1.2", opacity: "0.38" }, svg);

    // Recessed 6x6 stone chamber floor
    sv("rect", {
      x: X0, y: Y0, width: N * CELL, height: N * CELL, rx: 3,
      fill: "url(#tam-pit)", stroke: "#0a0806", "stroke-width": "2.4"
    }, svg);

    // Physical carved descending passage opening beyond the broken right wall (NO floating black box!)
    sv("rect", {
      x: X0 + N * CELL - 2, y: ey + 2, width: 102, height: CELL - 4,
      fill: "#120f0c", stroke: "#8f6930", "stroke-width": "2"
    }, svg);
    // Carved descending limestone steps leading out of the vault passage + brass guide rails
    for (let st = 0; st < 4; st++) {
      const sx = X0 + N * CELL + 12 + st * 22;
      sv("rect", { x: sx, y: ey + 8, width: 18, height: CELL - 16, rx: 1.5, fill: `rgba(116,102,82,${(0.45 - st * 0.08).toFixed(2)})`, stroke: "#0a0806", "stroke-width": "1.2" }, svg);
    }
    sv("line", { x1: X0 + N * CELL, y1: ey + 14, x2: X0 + N * CELL + 94, y2: ey + 14, stroke: "#d9a452", "stroke-width": "2.2", opacity: "0.75" }, svg);
    sv("line", { x1: X0 + N * CELL, y1: ey + CELL - 14, x2: X0 + N * CELL + 94, y2: ey + CELL - 14, stroke: "#d9a452", "stroke-width": "2.2", opacity: "0.75" }, svg);
    sv("path", {
      d: `M ${X0 + N * CELL + 34},${ey + 30} L ${X0 + N * CELL + 54},${ey + CELL / 2} L ${X0 + N * CELL + 34},${ey + CELL - 30}`,
      fill: "none", stroke: "#f5d080", "stroke-width": "3", "stroke-linecap": "round", "stroke-linejoin": "round"
    }, svg);

    // Recessed floor stone tiles
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        sv("rect", {
          x: X0 + c * CELL + 2, y: Y0 + r * CELL + 2, width: CELL - 4, height: CELL - 4, rx: 3,
          fill: r === exitRow ? "rgba(196,144,64,0.09)" : "rgba(255,244,220,0.025)",
          stroke: "rgba(220,196,156,0.10)", "stroke-width": "1"
        }, svg);
      }
    }

    // Deeply chiseled recessed stone slide-track channels carved into pit floor!
    const tracksLayer = sv("g", { "pointer-events": "none" }, svg);
    puzzle.blocks.forEach(b => {
      if (b.horiz) {
        const cy = Y0 + (b.r + 0.5) * CELL;
        sv("line", { x1: X0 + 10, y1: cy, x2: X0 + N * CELL - 10, y2: cy, stroke: "#060504", "stroke-width": b.isTampa ? "12" : "8", "stroke-linecap": "round" }, tracksLayer);
        sv("line", { x1: X0 + 12, y1: cy, x2: X0 + N * CELL - 12, y2: cy, stroke: b.isTampa ? "#c99242" : "#3b342a", "stroke-width": b.isTampa ? "3" : "2", "stroke-linecap": "round", opacity: "0.75" }, tracksLayer);
      } else {
        const cx = X0 + (b.c + 0.5) * CELL;
        sv("line", { x1: cx, y1: Y0 + 10, x2: cx, y2: Y0 + N * CELL - 10, stroke: "#060504", "stroke-width": "8", "stroke-linecap": "round" }, tracksLayer);
        sv("line", { x1: cx, y1: Y0 + 12, x2: cx, y2: Y0 + N * CELL - 12, stroke: "#3b342a", "stroke-width": "2", "stroke-linecap": "round", opacity: "0.75" }, tracksLayer);
      }
    });

    // Tap-to-move destination pads when a block is selected!
    const padsLayer = sv("g", { id: "tam-pads-layer" }, svg);
    if (selectedId != null && !won) {
      const b = puzzle.blocks[selectedId];
      const { minP, maxP } = getSlideRange(selectedId);
      const cur = curPos[selectedId];
      for (let np = minP; np <= maxP; np++) {
        if (np === cur) continue;
        const targetR = b.horiz ? b.r : (np < cur ? np : np + b.len - 1);
        const targetC = b.horiz ? (np < cur ? np : np + b.len - 1) : b.c;
        const pad = sv("g", { cursor: "pointer", role: "button", tabindex: "0", "aria-label": `Mover bloco para casa ${np + 1}` }, padsLayer);
        sv("rect", {
          x: X0 + targetC * CELL + 6, y: Y0 + targetR * CELL + 6,
          width: CELL - 12, height: CELL - 12, rx: 6,
          fill: "rgba(244,200,104,0.22)", stroke: "#fae09c", "stroke-width": "2.2", "stroke-dasharray": "6 4"
        }, pad);
        sv("circle", { cx: X0 + (targetC + 0.5) * CELL, cy: Y0 + (targetR + 0.5) * CELL, r: 8, fill: "#fae09c", opacity: "0.82" }, pad);
        pad.addEventListener("click", () => commitSlide(selectedId, np));
        pad.addEventListener("keydown", ev => {
          if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); commitSlide(selectedId, np); }
        });
      }
    }

    // 2. Sculpted Carved Stone Masonry Blocks + Hammered-Bronze Ringed Tampa
    const blocksLayer = sv("g", { id: "tam-blocks-layer" }, svg);
    puzzle.blocks.forEach((b, idx) => {
      const p = curPos[idx];
      const bx = X0 + (b.horiz ? p : b.c) * CELL + 5;
      const by = Y0 + (b.horiz ? b.r : p) * CELL + 5;
      const bw = (b.horiz ? b.len : 1) * CELL - 10;
      const bh = (b.horiz ? 1 : b.len) * CELL - 10;
      const isSel = selectedId === idx;

      const bg = sv("g", {
        class: "tam-block",
        "data-id": idx,
        transform: `translate(${bx},${by})`,
        cursor: won ? "default" : (b.horiz ? "ew-resize" : "ns-resize"),
        tabindex: "0",
        role: "button",
        "aria-label": b.isTampa
          ? "Tampa de pedra (desliza na horizontal até a saída)"
          : `Bloco ${String.fromCharCode(64 + idx)} (${b.horiz ? "trilho horizontal" : "trilho vertical"})`
      }, blocksLayer);

      // Deep grounded cast shadow onto sunken track floor
      sv("rect", { x: 6, y: 8, width: bw, height: bh, rx: 6, fill: "#040302", opacity: "0.74" }, bg);

      if (b.isTampa) {
        // Hammered-bronze & carved marble hero vault lid
        sv("rect", { x: 0, y: 0, width: bw, height: bh, rx: 6, fill: "url(#pat-bronze)", stroke: isSel ? "#fff6cc" : "#f0c878", "stroke-width": isSel ? "3.4" : "2.4" }, bg);
        sv("rect", { x: 0, y: 0, width: bw, height: bh, rx: 6, fill: "url(#tam-hero)", "pointer-events": "none" }, bg);
        sv("path", { d: `M 5,${bh - 6} L 5,5 L ${bw - 6},5`, fill: "none", stroke: "#fff4cf", "stroke-width": "1.8", opacity: "0.65" }, bg);
        // Inner carved stone plaque + central engraved medallion
        sv("rect", { x: 10, y: 10, width: bw - 20, height: bh - 20, rx: 4, fill: "rgba(32,18,6,0.42)", stroke: "#f0c678", "stroke-width": "1.4" }, bg);
        // Heavy 3D sculpted forged brass pull-rings on both ends!
        [34, bw - 34].forEach(rx => {
          sv("circle", { cx: rx + 2, cy: bh / 2 + 3, r: 15, fill: "none", stroke: "#0e0702", "stroke-width": "6", opacity: "0.6" }, bg);
          sv("circle", { cx: rx, cy: bh / 2, r: 14, fill: "none", stroke: "#2b1605", "stroke-width": "6.5" }, bg);
          sv("circle", { cx: rx, cy: bh / 2, r: 14, fill: "none", stroke: "url(#tam-brass)", "stroke-width": "3.8" }, bg);
          sv("circle", { cx: rx, cy: bh / 2 - 13, r: 5.5, fill: "url(#tam-brass)", stroke: "#2b1605", "stroke-width": "1.4" }, bg);
        });
        sv("text", {
          x: bw / 2, y: bh / 2 + 6, "text-anchor": "middle",
          "font-family": "Marcellus, Georgia, serif", "font-size": "17", "font-weight": "700",
          fill: "#fff4d2", stroke: "#2b1605", "stroke-width": "0.8", "paint-order": "stroke", "letter-spacing": "0.1em"
        }, bg).textContent = "TAMPA";
      } else {
        // Heavy weathered carved stone slab with mineral grain & strong 3D chamfered bevels!
        sv("rect", {
          x: 0, y: 0, width: bw, height: bh, rx: 5,
          fill: b.horiz ? "url(#tam-block)" : "url(#tam-block-v)",
          stroke: isSel ? "#fff2bf" : "#1c1712",
          "stroke-width": isSel ? "3.2" : "2.2",
          filter: "url(#tam-stone-grain)"
        }, bg);
        // Strong 3D top-left sunlit stone bevel & bottom-right shadow bevel
        sv("path", { d: `M 4,${bh - 5} L 4,4 L ${bw - 5},4`, fill: "none", stroke: "#ede0c8", "stroke-width": "2.2", opacity: "0.42" }, bg);
        sv("path", { d: `M ${bw - 4},6 L ${bw - 4},${bh - 4} L 6,${bh - 4}`, fill: "none", stroke: "#18130e", "stroke-width": "3.2", opacity: "0.75" }, bg);
        // Carved ashlar stone joints across long blocks
        for (let seg = 1; seg < b.len; seg++) {
          if (b.horiz) {
            const sx = seg * CELL - 5;
            sv("line", { x1: sx, y1: 6, x2: sx, y2: bh - 6, stroke: "#1b1610", "stroke-width": "1.6", opacity: "0.52" }, bg);
          } else {
            const sy = seg * CELL - 5;
            sv("line", { x1: 6, y1: sy, x2: bw - 6, y2: sy, stroke: "#1b1610", "stroke-width": "1.6", opacity: "0.52" }, bg);
          }
        }
        // Deeply chiseled directional bronze-inlaid slide grooves + bold arrowheads (NO flat wireframe arrows!)
        if (b.horiz) {
          sv("rect", { x: 26, y: bh * 0.5 - 5, width: bw - 52, height: 10, rx: 3, fill: "#231c14", stroke: "#b89660", "stroke-width": "0.9", opacity: "0.78" }, bg);
          sv("polygon", { points: `11,${bh / 2} 22,${bh / 2 - 8} 22,${bh / 2 + 8}`, fill: "#d9b472", stroke: "#1f170f", "stroke-width": "1.1", opacity: "0.85" }, bg);
          sv("polygon", { points: `${bw - 11},${bh / 2} ${bw - 22},${bh / 2 - 8} ${bw - 22},${bh / 2 + 8}`, fill: "#d9b472", stroke: "#1f170f", "stroke-width": "1.1", opacity: "0.85" }, bg);
        } else {
          sv("rect", { x: bw * 0.5 - 5, y: 26, width: 10, height: bh - 52, rx: 3, fill: "#1e1a15", stroke: "#9e8e74", "stroke-width": "0.9", opacity: "0.78" }, bg);
          sv("polygon", { points: `${bw / 2},11 ${bw / 2 - 8},22 ${bw / 2 + 8},22`, fill: "#c9bba2", stroke: "#1c1813", "stroke-width": "1.1", opacity: "0.85" }, bg);
          sv("polygon", { points: `${bw / 2},${bh - 11} ${bw / 2 - 8},${bh - 22} ${bw / 2 + 8},${bh - 22}`, fill: "#c9bba2", stroke: "#1c1813", "stroke-width": "1.1", opacity: "0.85" }, bg);
        }
        // Discreet carved mason mark in top-left corner (for Hint 3 reference, zero big spreadsheet letters!)
        sv("text", {
          x: 15, y: 20, "text-anchor": "middle",
          "font-family": "Marcellus, Georgia, serif", "font-size": "12", "font-weight": "700",
          fill: "#efe2c8", opacity: "0.55"
        }, bg).textContent = String.fromCharCode(64 + idx);
      }

      bg.addEventListener("pointerdown", e => onBlockPointerDown(e, idx, bg));
      bg.addEventListener("keydown", e => {
        if (won) return;
        const { minP, maxP } = getSlideRange(idx);
        if (b.horiz && e.key === "ArrowLeft" && curPos[idx] > minP) { e.preventDefault(); commitSlide(idx, curPos[idx] - 1); }
        else if (b.horiz && e.key === "ArrowRight" && curPos[idx] < maxP) { e.preventDefault(); commitSlide(idx, curPos[idx] + 1); }
        else if (!b.horiz && e.key === "ArrowUp" && curPos[idx] > minP) { e.preventDefault(); commitSlide(idx, curPos[idx] - 1); }
        else if (!b.horiz && e.key === "ArrowDown" && curPos[idx] < maxP) { e.preventDefault(); commitSlide(idx, curPos[idx] + 1); }
        else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectedId = selectedId === idx ? null : idx;
          renderBoard();
        }
      });
    });
  }

  /* ==================== DIRECT POINTER DRAG + TAP-TO-MOVE ==================== */
  function onBlockPointerDown(e, id, el) {
    if (won) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    const pt = clientToSvg(e.clientX, e.clientY);
    const { minP, maxP } = getSlideRange(id);
    drag = {
      pointerId: e.pointerId,
      id,
      el,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startSvgX: pt.x,
      startSvgY: pt.y,
      origPos: curPos[id],
      curFloatPos: curPos[id],
      minP,
      maxP,
      moved: false
    };
    try { svg.setPointerCapture(e.pointerId); } catch {}
  }

  svg.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
    if (dist > 6) drag.moved = true;
    if (!drag.moved) return;

    const pt = clientToSvg(e.clientX, e.clientY);
    const b = puzzle.blocks[drag.id];
    const deltaCells = b.horiz
      ? (pt.x - drag.startSvgX) / CELL
      : (pt.y - drag.startSvgY) / CELL;
    const clamped = Math.max(drag.minP, Math.min(drag.maxP, drag.origPos + deltaCells));
    drag.curFloatPos = clamped;
    const tx = X0 + (b.horiz ? clamped : b.c) * CELL + 5;
    const ty = Y0 + (b.horiz ? b.r : clamped) * CELL + 5;
    drag.el.setAttribute("transform", `translate(${tx.toFixed(1)},${ty.toFixed(1)})`);
  });

  function finishDrag(e, cancelled) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    try { svg.releasePointerCapture(e.pointerId); } catch {}

    if (cancelled) { renderBoard(); return; }

    if (!d.moved) {
      // Tap mode: select block & show glowing slide-target pads!
      if (d.minP === d.maxP) {
        foley.stoneThud();
        setStatus("tam-status", "warn", "Esse bloco está travado por outros blocos no momento.");
        selectedId = null;
      } else {
        selectedId = selectedId === d.id ? null : d.id;
        foley.ratchetClick();
        if (selectedId != null) {
          setStatus("tam-status", "info", "Bloco selecionado — toque numa casa iluminada no trilho para deslizar.");
        }
      }
      renderBoard();
      return;
    }

    const snapped = Math.max(d.minP, Math.min(d.maxP, Math.round(d.curFloatPos)));
    if (snapped !== d.origPos) {
      commitSlide(d.id, snapped);
    } else {
      renderBoard();
    }
  }

  svg.addEventListener("pointerup", e => finishDrag(e, false));
  svg.addEventListener("pointercancel", e => finishDrag(e, true));

  /* ==================== LIFECYCLE & CONTROLS ==================== */
  function applyConfig(cfg, playSound = false) {
    activeCfg = cfg;
    puzzle = generateTampaConfig(cfg.seed, cfg.nivel);
    curPos = puzzle.initPos.slice();
    history = [];
    moves = 0;
    selectedId = null;
    won = false;
    hintsShown = cfg.dica ? 1 : 0;

    const vBox = $("tam-victory");
    if (vBox) { vBox.hidden = true; vBox.replaceChildren(); }
    renderHints("tam-hints", "tam-hint", puzzle.hints, hintsShown);
    renderBoard();
    syncHud();
    setStatus("tam-status", "info", "Arraste um bloco pelo trilho — ou toque no bloco e depois na casa livre onde deseja pará-lo.");
    if (playSound) foley.stoneGrind();
  }

  function resetPuzzle() {
    applyConfig(activeCfg, true);
  }

  const btnUndo = $("tam-undo");
  if (btnUndo) {
    btnUndo.addEventListener("click", () => {
      if (!history.length || won) return;
      curPos = history.pop();
      moves = Math.max(0, moves - 1);
      selectedId = null;
      foley.stoneGrind();
      renderBoard();
      syncHud();
      setStatus("tam-status", "info", "Último movimento desfeito.");
    });
  }

  const btnHint = $("tam-hint");
  if (btnHint) {
    btnHint.addEventListener("click", () => {
      if (hintsShown >= puzzle.hints.length) return;
      hintsShown++;
      foley.paperLift();
      const liveHints = puzzle.hints.slice();
      if (hintsShown === 3 && !won) {
        const live = solveTampaForward(puzzle.blocks, curPos);
        if (live && live.firstMove) {
          liveHints[2] = describeMoveHint(puzzle.blocks, curPos, live.firstMove);
        }
      }
      renderHints("tam-hints", "tam-hint", liveHints, hintsShown);
    });
  }

  const btnReset = $("tam-reset");
  if (btnReset) btnReset.addEventListener("click", resetPuzzle);

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__.tampa = (seed, nivel) => {
      const g = generateTampaConfig(seed, nivel);
      if (!g) return { ok: false, sig: "null" };
      const check = solveTampaForward(g.blocks, g.initPos);
      const want = TARGET_MIN[nivel];
      return {
        ok: Boolean(check && check.minMoves === want && g.hints.length === 3),
        sig: `min=${check ? check.minMoves : -1}|blocks=${g.blocks.length}`
      };
    };
  }

  registerConfigHook("tampa", cfg => applyConfig(cfg, false));
  applyConfig(getConfig("tampa"), false);
})();
