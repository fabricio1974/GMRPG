(() => {
  "use strict";

  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook, registerConfigHook, getConfig, hashSeed } = CORE;

  const svg = $("esp-svg");
  const canvas = $("esp-canvas");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

  /* =========================================================================
     SEEDED OPTICAL CHAMBER GENERATOR & EXACT 2^M SOLVER (7 x 5 Grid)
     ========================================================================= */
  const COLS = 7;
  const ROWS = 5;
  const X0 = 92;
  const Y0 = 80;
  const CW = (960 - 184) / COLS;
  const CH = (720 - 160) / ROWS;

  const cx = x => X0 + (x + 0.5) * CW;
  const cy = y => Y0 + (y + 0.5) * CH;
  const keyOf = (x, y) => `${x},${y}`;

  let activeCfg = { seed: 4821, nivel: 2, dica: 0 };
  let EMITTER_Y = 2;
  let PILLARS = new Set(["2,2", "1,0", "4,1", "4,3", "6,2", "0,4"]);
  let SPLITTER = { x: 3, y: 2, type: "/" };
  let TARGETS = [{ x: 5, y: 1 }, { x: 5, y: 4 }];
  let TARGET_KEYS = new Set(TARGETS.map(t => keyOf(t.x, t.y)));
  let MIRROR_COORDS = [[1, 2], [1, 4], [3, 4], [3, 0], [5, 0], [5, 2]];
  let INIT_STATE = {};
  let HINTS = [];

  function reflectDir(dx, dy, type) {
    return type === "/" ? [-dy, -dx] : [dy, dx];
  }

  function traceStatic(emitterY, splitter, targetKeys, pillars, state) {
    const litTargets = new Set();
    const hitMirrors = new Set();
    const visited = new Set();
    const spKey = keyOf(splitter.x, splitter.y);
    const queue = [{ x: 0, y: emitterY, dx: 1, dy: 0 }];
    let splitterLit = false;

    while (queue.length > 0) {
      let { x, y, dx, dy } = queue.shift();
      while (x >= 0 && x < COLS && y >= 0 && y < ROWS) {
        const vk = `${x},${y},${dx},${dy}`;
        if (visited.has(vk)) break;
        visited.add(vk);
        const k = keyOf(x, y);
        if (pillars.has(k)) break;
        if (targetKeys.has(k)) { litTargets.add(k); break; }
        if (k === spKey) {
          splitterLit = true;
          queue.push({ x: x + dx, y: y + dy, dx, dy });
          const [rdx, rdy] = reflectDir(dx, dy, splitter.type);
          queue.push({ x: x + rdx, y: y + rdy, dx: rdx, dy: rdy });
          break;
        }
        if (state[k]) {
          hitMirrors.add(k);
          const [ndx, ndy] = reflectDir(dx, dy, state[k]);
          queue.push({ x: x + ndx, y: y + ndy, dx: ndx, dy: ndy });
          break;
        }
        x += dx;
        y += dy;
      }
    }
    return { litTargets, hitMirrors, splitterLit };
  }

  function solveChamber(emitterY, splitter, targets, pillars, mirrorCoords) {
    const m = mirrorCoords.length;
    const keys = mirrorCoords.map(([x, y]) => keyOf(x, y));
    const tKeys = new Set(targets.map(t => keyOf(t.x, t.y)));
    const sols = [];
    const total = 1 << m;
    for (let mask = 0; mask < total; mask++) {
      const st = {};
      for (let i = 0; i < m; i++) st[keys[i]] = (mask & (1 << i)) ? "/" : "\\";
      const res = traceStatic(emitterY, splitter, tKeys, pillars, st);
      if (res.litTargets.size === targets.length && res.hitMirrors.size === m) {
        sols.push(st);
        if (sols.length > 2) break;
      }
    }
    return sols;
  }

  function generateEspelhosConfig(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `espelhos:n${nivel}`));
    const targetMirrors = nivel === 1 ? 4 : nivel === 2 ? 5 : 6;
    const preTarget = nivel === 1 ? 1 : 2;

    const pick = arr => arr[Math.floor(rng() * arr.length)];

    function walkRay(sx, sy, dx, dy, turns, occupied, beamCells) {
      let x = sx, y = sy, cdx = dx, cdy = dy;
      const placed = [];
      const visitedSeg = new Set();

      for (let t = 0; t < turns; t++) {
        const cands = [];
        let tx = x + cdx, ty = y + cdy;
        const stepPath = [];
        while (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS) {
          const k = keyOf(tx, ty);
          if (occupied.has(k)) break;
          if (!beamCells.has(k) && !visitedSeg.has(k)) {
            cands.push({ x: tx, y: ty, path: stepPath.slice() });
          }
          stepPath.push(k);
          tx += cdx;
          ty += cdy;
        }
        if (!cands.length) return null;
        const ch = pick(cands);
        ch.path.forEach(pk => visitedSeg.add(pk));
        const mType = rng() < 0.5 ? "/" : "\\";
        const [ndx, ndy] = reflectDir(cdx, cdy, mType);
        placed.push({ x: ch.x, y: ch.y, type: mType });
        occupied.add(keyOf(ch.x, ch.y));
        x = ch.x; y = ch.y; cdx = ndx; cdy = ndy;
      }

      // Final endpoint along (cdx, cdy)
      const ends = [];
      let tx = x + cdx, ty = y + cdy;
      const stepPath = [];
      while (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS) {
        const k = keyOf(tx, ty);
        if (occupied.has(k)) break;
        if (!beamCells.has(k) && !visitedSeg.has(k)) {
          ends.push({ x: tx, y: ty, path: stepPath.slice() });
        }
        stepPath.push(k);
        tx += cdx;
        ty += cdy;
      }
      if (!ends.length) return null;
      const end = pick(ends);
      end.path.forEach(pk => visitedSeg.add(pk));
      visitedSeg.forEach(pk => beamCells.add(pk));
      occupied.add(keyOf(end.x, end.y));
      return { placed, end, dx: cdx, dy: cdy };
    }

    for (let attempt = 0; attempt < 900; attempt++) {
      const emitterY = pick([1, 2, 3]);
      const occupied = new Set([keyOf(0, emitterY)]);
      const beamCells = new Set([keyOf(0, emitterY)]);

      const pre = walkRay(0, emitterY, 1, 0, preTarget, occupied, beamCells);
      if (!pre) continue;
      const sp = { x: pre.end.x, y: pre.end.y, type: rng() < 0.5 ? "/" : "\\" };
      if (sp.x < 1 || sp.x > COLS - 2) continue;

      const rem = targetMirrors - pre.placed.length;
      const b1Turns = Math.floor(rem / 2);
      const b2Turns = rem - b1Turns;

      const b1 = walkRay(sp.x, sp.y, pre.dx, pre.dy, b1Turns, occupied, beamCells);
      if (!b1) continue;
      const [rdx, rdy] = reflectDir(pre.dx, pre.dy, sp.type);
      const b2 = walkRay(sp.x, sp.y, rdx, rdy, b2Turns, occupied, beamCells);
      if (!b2) continue;

      const targets = [{ x: b1.end.x, y: b1.end.y }, { x: b2.end.x, y: b2.end.y }];
      const allMirrors = [...pre.placed, ...b1.placed, ...b2.placed];
      const mirrorCoords = allMirrors.map(m => [m.x, m.y]);

      // Build pillars on empty non-beam cells (prefer blocking straight path ahead of first mirror)
      const pillars = new Set();
      const firstM = pre.placed[0];
      const aheadKey = keyOf(firstM.x + 1, emitterY);
      if (firstM.x + 1 < COLS && !occupied.has(aheadKey) && !beamCells.has(aheadKey)) {
        pillars.add(aheadKey);
      }
      const emptyCells = [];
      for (let gx = 0; gx < COLS; gx++) {
        for (let gy = 0; gy < ROWS; gy++) {
          const k = keyOf(gx, gy);
          if (!occupied.has(k) && !beamCells.has(k) && !pillars.has(k)) emptyCells.push(k);
        }
      }
      for (let i = emptyCells.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [emptyCells[i], emptyCells[j]] = [emptyCells[j], emptyCells[i]];
      }
      const wantPillars = nivel === 1 ? 4 : nivel === 2 ? 5 : 6;
      for (const ek of emptyCells) {
        if (pillars.size >= wantPillars) break;
        pillars.add(ek);
      }

      const sols = solveChamber(emitterY, sp, targets, pillars, mirrorCoords);
      if (sols.length !== 1) continue;
      const solState = sols[0];

      // Scramble initial mirror state deterministically (never starts solved)
      const initState = { ...solState };
      const keys = mirrorCoords.map(([x, y]) => keyOf(x, y));
      const flipCount = Math.max(2, Math.min(keys.length, Math.ceil(keys.length * 0.7)));
      // Always flip first mirror so player immediately engages with beam entry
      initState[keys[0]] = initState[keys[0]] === "/" ? "\\" : "/";
      const rest = keys.slice(1);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      for (let i = 0; i < flipCount - 1 && i < rest.length; i++) {
        initState[rest[i]] = initState[rest[i]] === "/" ? "\\" : "/";
      }
      const initCheck = traceStatic(emitterY, sp, new Set(targets.map(t => keyOf(t.x, t.y))), pillars, initState);
      if (initCheck.litTargets.size >= 2) {
        // Flip one more mirror to guarantee unsolved start
        const extra = rest[flipCount - 1] || keys[0];
        initState[extra] = initState[extra] === "/" ? "\\" : "/";
      }

      const fKey = keys[0];
      const [fx, fy] = mirrorCoords[0];
      const fDir = solState[fKey] === "/" ? "diagonal (/)" : "diagonal (\\)";
      const [s2x, s2y] = mirrorCoords[1] || mirrorCoords[0];
      const s2Key = keys[1] || fKey;
      const s2Dir = solState[s2Key] === "/" ? "diagonal (/)" : "diagonal (\\)";

      const hints = [
        `Acompanhe o feixe desde a fresta na linha ${emitterY + 1} até o primeiro espelho em (col ${fx + 1}, lin ${fy + 1}): gire-o para desviar dos pilares em direção ao prisma de quartzo.`,
        `O prisma de quartzo em (col ${sp.x + 1}, lin ${sp.y + 1}) divide o feixe em dois: um ramo segue reto e o outro dobra 90° na face (${sp.type}) do cristal.`,
        `Ajuste o espelho (col ${fx + 1}, lin ${fy + 1}) em ${fDir} e o espelho (col ${s2x + 1}, lin ${s2y + 1}) em ${s2Dir}; todos os ${keys.length} espelhos da câmara entram no caminho da luz.`
      ];

      return { emitterY, splitter: sp, targets, pillars, mirrorCoords, initState, hints };
    }

    // Rock-solid fallback (classic unique-solution chamber, vertically flippable by seed)
    const flipV = (seed % 2) === 1;
    const fy = y => flipV ? (ROWS - 1 - y) : y;
    const fType = t => flipV ? (t === "/" ? "\\" : "/") : t;
    const sp = { x: 3, y: fy(2), type: fType("/") };
    const targets = [{ x: 5, y: fy(1) }, { x: 5, y: fy(4) }];
    const pillars = new Set([[2,2],[1,0],[4,1],[4,3],[6,2],[0,4]].map(([x,y]) => keyOf(x, fy(y))));
    const mirrorCoords = [[1,2],[1,4],[3,4],[3,0],[5,0],[5,2]].map(([x,y]) => [x, fy(y)]);
    const initPairs = [["1,2","/"],["1,4","/"],["3,4","\\"],["3,0","\\"],["5,0","/"],["5,2","/"]];
    const initState = {};
    initPairs.forEach(([k, t]) => {
      const [x, y] = k.split(",").map(Number);
      initState[keyOf(x, fy(y))] = fType(t);
    });
    return {
      emitterY: fy(2),
      splitter: sp,
      targets,
      pillars,
      mirrorCoords,
      initState,
      hints: [
        "O pilar logo adiante impede o feixe de seguir reto. Gire o primeiro espelho para contornar a coluna até o prisma central.",
        "Ao entrar no prisma de quartzo, o feixe se divide em dois ramos perpendiculares que alcançam os dois lados da câmara.",
        "Gire os espelhos na coluna 2 primeiro para conduzir a luz ao prisma central; todos os 6 espelhos participam da solução."
      ]
    };
  }

  const reducedMotionQuery = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => Boolean(reducedMotionQuery && reducedMotionQuery.matches);

  /* =========================================================================
     STATE
     ========================================================================= */
  let mirrors = { ...INIT_STATE };
  let moves = 0;
  let hintsShown = 0;
  let won = false;
  let prevSplitterLit = false;
  let prevLitTargets = new Set();

  let trace = {
    segments: [],
    bounces: [],
    pillarHits: [],
    wallHits: [],
    litTargets: new Set(),
    hitMirrors: new Set(),
    splitterLit: false
  };

  // Persistent SVG element references (never recreate full SVG on click)
  const mirrorRefs = {};   // key -> { group, rotor, litEdge, curDeg, fromDeg, toDeg, animStart, animDur }
  const brazierRefs = {};  // key -> { litGroup, rimGlow }
  const pillarRefs = {};   // key -> { hitGlow }
  let prismLitGroup = null;
  let beamSvgGroup = null;

  // Canvas2D animation & atmospheric particle state
  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  const ripples = [];      // { x, y, t, dur, maxR, color }
  const embers = [];       // per-brazier ember particles
  const smokeWisps = [];   // subtle wisps on unlit braziers
  const dustMotes = [];    // 36 drifting dust motes across chamber

  /* =========================================================================
     SEEDED NOISE HELPER (deterministic stone weathering & dust init)
     ========================================================================= */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function initParticles() {
    const rnd = mulberry32(314159);
    dustMotes.length = 0;
    for (let i = 0; i < 36; i++) {
      dustMotes.push({
        x: X0 + 14 + rnd() * (COLS * CW - 28),
        y: Y0 + 14 + rnd() * (ROWS * CH - 28),
        vx: (rnd() - 0.5) * 6.5,
        vy: (rnd() - 0.5) * 5.2,
        r: 1.0 + rnd() * 1.45,
        phase: rnd() * Math.PI * 2,
        speed: 0.7 + rnd() * 1.3
      });
    }

    embers.length = 0;
    TARGETS.forEach((t, ti) => {
      const k = keyOf(t.x, t.y);
      const bx = cx(t.x);
      const by = cy(t.y);
      for (let i = 0; i < 18; i++) {
        embers.push(resetEmber({ targetKey: k, bx, by }, rnd, true, ti));
      }
    });

    smokeWisps.length = 0;
    TARGETS.forEach(t => {
      const k = keyOf(t.x, t.y);
      const bx = cx(t.x);
      const by = cy(t.y);
      for (let i = 0; i < 5; i++) {
        smokeWisps.push({
          targetKey: k,
          bx,
          by,
          age: rnd() * 4.2,
          life: 3.4 + rnd() * 1.8,
          drift: (rnd() - 0.5) * 14,
          phase: rnd() * Math.PI * 2,
          size: 8 + rnd() * 7
        });
      }
    });
  }

  function resetEmber(e, rndFn, stagger = false) {
    const r = rndFn || Math.random;
    const ang = r() * Math.PI * 2;
    const dist = r() * 14;
    e.x = e.bx + Math.cos(ang) * dist;
    e.y = e.by + Math.sin(ang) * dist;
    e.vx = (r() - 0.5) * 20;
    e.vy = -(16 + r() * 28);
    e.life = 0.75 + r() * 1.05;
    e.age = stagger ? r() * e.life : 0;
    e.size = 1.2 + r() * 1.9;
    e.sway = (r() - 0.5) * 24;
    e.phase = r() * Math.PI * 2;
    return e;
  }

  /* =========================================================================
     OPTICAL RAY TRACER (Preserves Exact Mathematical Invariants)
     ========================================================================= */
  function reflect(dx, dy, type) {
    // Screen coords: +x right, +y down
    // "/" runs bottom-left to top-right => (dx, dy) -> (-dy, -dx)
    // "\" runs top-left to bottom-right => (dx, dy) -> (dy, dx)
    return type === "/" ? [-dy, -dx] : [dy, dx];
  }

  function traceBeams(state) {
    const segments = [];
    const bounces = [];
    const pillarHits = [];
    const wallHits = [];
    const litTargets = new Set();
    const hitMirrors = new Set();
    let splitterLit = false;

    const visited = new Set();
    const splitterKey = keyOf(SPLITTER.x, SPLITTER.y);

    // Emitter enters (0, EMITTER_Y) from left sandstone wall slit moving (+1, 0)
    const queue = [{
      x: 0,
      y: EMITTER_Y,
      dx: 1,
      dy: 0,
      fromX: X0 - 18,
      fromY: cy(EMITTER_Y),
      isSplit: false
    }];

    while (queue.length > 0) {
      const ray = queue.shift();
      let { x, y, dx, dy, fromX, fromY, isSplit } = ray;

      while (true) {
        if (x < 0 || x >= COLS || y < 0 || y >= ROWS) {
          let ex = fromX;
          let ey = fromY;
          if (x < 0) { ex = X0; ey = cy(y); }
          else if (x >= COLS) { ex = X0 + COLS * CW; ey = cy(y); }
          else if (y < 0) { ex = cx(x); ey = Y0; }
          else if (y >= ROWS) { ex = cx(x); ey = Y0 + ROWS * CH; }
          segments.push({ x1: fromX, y1: fromY, x2: ex, y2: ey, dx, dy, isSplit });
          wallHits.push({ px: ex, py: ey, dx, dy });
          break;
        }

        const visitKey = `${x},${y},${dx},${dy}`;
        if (visited.has(visitKey)) break;
        visited.add(visitKey);

        const k = keyOf(x, y);

        if (PILLARS.has(k)) {
          // Stop cleanly on the struck stone face of the carved pillar
          const ex = cx(x) - dx * 34;
          const ey = cy(y) - dy * 34;
          segments.push({ x1: fromX, y1: fromY, x2: ex, y2: ey, dx, dy, isSplit });
          pillarHits.push({ key: k, x, y, px: ex, py: ey, dx, dy });
          break;
        }

        if (TARGET_KEYS.has(k)) {
          const ex = cx(x);
          const ey = cy(y);
          segments.push({ x1: fromX, y1: fromY, x2: ex, y2: ey, dx, dy, isSplit });
          litTargets.add(k);
          break;
        }

        if (k === splitterKey) {
          const px = cx(x);
          const py = cy(y);
          segments.push({ x1: fromX, y1: fromY, x2: px, y2: py, dx, dy, isSplit });
          splitterLit = true;

          // Straight-through branch
          queue.push({
            x: x + dx,
            y: y + dy,
            dx,
            dy,
            fromX: px,
            fromY: py,
            isSplit: true
          });

          // 90-degree reflected branch via "/"
          const [rdx, rdy] = reflect(dx, dy, SPLITTER.type);
          queue.push({
            x: x + rdx,
            y: y + rdy,
            dx: rdx,
            dy: rdy,
            fromX: px,
            fromY: py,
            isSplit: true
          });
          break;
        }

        if (state[k]) {
          const px = cx(x);
          const py = cy(y);
          segments.push({ x1: fromX, y1: fromY, x2: px, y2: py, dx, dy, isSplit });
          hitMirrors.add(k);
          bounces.push({ key: k, px, py, type: state[k] });

          const [ndx, ndy] = reflect(dx, dy, state[k]);
          queue.push({
            x: x + ndx,
            y: y + ndy,
            dx: ndx,
            dy: ndy,
            fromX: px,
            fromY: py,
            isSplit
          });
          break;
        }

        // Empty flagstone cell: continue cleanly along same segment
        x += dx;
        y += dy;
      }
    }

    return { segments, bounces, pillarHits, wallHits, litTargets, hitMirrors, splitterLit };
  }

  /* =========================================================================
     BUILD MUSEUM-GRADE SVG ARCHITECTURE (BUILT ONCE)
     ========================================================================= */
  function buildDefs(defs) {
    // Embedded CSS for subtle hover/focus and lit state transitions
    const style = sv("style", {}, defs);
    style.textContent = `
      .esp-mirror-hit { cursor: pointer; outline: none; }
      .esp-mirror-hit .esp-hover-ring { opacity: 0; transition: opacity 160ms ease; }
      .esp-mirror-hit:hover .esp-hover-ring,
      .esp-mirror-hit:focus-visible .esp-hover-ring { opacity: 1; }
      .esp-mirror-hit:focus-visible .esp-focus-ring { opacity: 1; }
      .esp-focus-ring { opacity: 0; transition: opacity 140ms ease; }
      .esp-lit-fade { transition: opacity 280ms ease; }
      .esp-pillar-hit { transition: opacity 220ms ease; }
      @media (prefers-reduced-motion: reduce) {
        .esp-mirror-hit .esp-hover-ring,
        .esp-lit-fade,
        .esp-pillar-hit { transition: none !important; }
      }
    `;

    // Chamber subtle edge chiaroscuro vignette
    const vig = sv("radialGradient", { id: "esp-vignette", cx: "50%", cy: "50%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#060a0c", "stop-opacity": "0" }, vig);
    sv("stop", { offset: "72%", "stop-color": "#060a0c", "stop-opacity": "0.14" }, vig);
    sv("stop", { offset: "100%", "stop-color": "#040709", "stop-opacity": "0.46" }, vig);

    // Sandstone pillar gradients matched to camara-espelhos.jpg
    const stAbacus = sv("linearGradient", { id: "esp-stone-abacus", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#dfd0b1" }, stAbacus);
    sv("stop", { offset: "52%", "stop-color": "#bea881" }, stAbacus);
    sv("stop", { offset: "100%", "stop-color": "#7f6a4b" }, stAbacus);

    const stBlock = sv("linearGradient", { id: "esp-stone-block", x1: "8%", y1: "4%", x2: "92%", y2: "96%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#e9dcc0" }, stBlock);
    sv("stop", { offset: "45%", "stop-color": "#cbb792" }, stBlock);
    sv("stop", { offset: "84%", "stop-color": "#9b8563" }, stBlock);
    sv("stop", { offset: "100%", "stop-color": "#786448" }, stBlock);

    const stFracture = sv("linearGradient", { id: "esp-stone-fracture", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#b49e79" }, stFracture);
    sv("stop", { offset: "100%", "stop-color": "#6f5c41" }, stFracture);

    // Mirror bronze socket well & polished silver blade
    const sockWell = sv("radialGradient", { id: "esp-socket-well", cx: "50%", cy: "50%", r: "52%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#0b1113" }, sockWell);
    sv("stop", { offset: "68%", "stop-color": "#162124" }, sockWell);
    sv("stop", { offset: "92%", "stop-color": "#263638" }, sockWell);
    sv("stop", { offset: "100%", "stop-color": "#090d0e" }, sockWell);

    const silverBlade = sv("linearGradient", { id: "esp-silver-blade", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffffff" }, silverBlade);
    sv("stop", { offset: "24%", "stop-color": "#d5e4ec" }, silverBlade);
    sv("stop", { offset: "52%", "stop-color": "#f7fcff" }, silverBlade);
    sv("stop", { offset: "78%", "stop-color": "#8fa6b5" }, silverBlade);
    sv("stop", { offset: "100%", "stop-color": "#dceaf0" }, silverBlade);

    const brassStud = sv("radialGradient", { id: "esp-brass-stud", cx: "34%", cy: "30%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2c6" }, brassStud);
    sv("stop", { offset: "45%", "stop-color": "#d89f48" }, brassStud);
    sv("stop", { offset: "85%", "stop-color": "#7b4e18" }, brassStud);
    sv("stop", { offset: "100%", "stop-color": "#452909" }, brassStud);

    // Quartz prism gradients
    const qBody = sv("radialGradient", { id: "esp-quartz-body", cx: "36%", cy: "32%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#d9fff8", "stop-opacity": "0.94" }, qBody);
    sv("stop", { offset: "42%", "stop-color": "#6fd2c7", "stop-opacity": "0.86" }, qBody);
    sv("stop", { offset: "82%", "stop-color": "#277d78", "stop-opacity": "0.9" }, qBody);
    sv("stop", { offset: "100%", "stop-color": "#114343", "stop-opacity": "0.94" }, qBody);

    const qLit = sv("radialGradient", { id: "esp-quartz-lit", cx: "50%", cy: "50%", r: "56%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffffff", "stop-opacity": "0.96" }, qLit);
    sv("stop", { offset: "38%", "stop-color": "#fff1bd", "stop-opacity": "0.85" }, qLit);
    sv("stop", { offset: "74%", "stop-color": "#7ff5e3", "stop-opacity": "0.62" }, qLit);
    sv("stop", { offset: "100%", "stop-color": "#47d7ca", "stop-opacity": "0" }, qLit);

    // Brazier warm-ash bed, charred cedar logs & incandescent coals
    const ashGrad = sv("radialGradient", { id: "esp-brazier-ash", cx: "44%", cy: "40%", r: "62%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#54473d" }, ashGrad);
    sv("stop", { offset: "52%", "stop-color": "#372d26" }, ashGrad);
    sv("stop", { offset: "86%", "stop-color": "#231b16" }, ashGrad);
    sv("stop", { offset: "100%", "stop-color": "#15100d" }, ashGrad);

    const cedarLog = sv("linearGradient", { id: "esp-cedar-log", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#7a6b5b" }, cedarLog);
    sv("stop", { offset: "26%", "stop-color": "#564335" }, cedarLog);
    sv("stop", { offset: "68%", "stop-color": "#3c2e24" }, cedarLog);
    sv("stop", { offset: "100%", "stop-color": "#211812" }, cedarLog);

    const coalsLit = sv("radialGradient", { id: "esp-coals-lit", cx: "50%", cy: "50%", r: "54%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fffce6" }, coalsLit);
    sv("stop", { offset: "34%", "stop-color": "#ffd261" }, coalsLit);
    sv("stop", { offset: "68%", "stop-color": "#ea6418" }, coalsLit);
    sv("stop", { offset: "100%", "stop-color": "#6e1a05" }, coalsLit);

    // Sun aperture warm cone gradient
    const apCone = sv("linearGradient", { id: "esp-ap-cone", x1: "0%", y1: "50%", x2: "100%", y2: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff5c8", "stop-opacity": "0.82" }, apCone);
    sv("stop", { offset: "35%", "stop-color": "#f6ba4d", "stop-opacity": "0.34" }, apCone);
    sv("stop", { offset: "100%", "stop-color": "#e39524", "stop-opacity": "0" }, apCone);

    const apSlit = sv("linearGradient", { id: "esp-ap-slit", x1: "0%", y1: "50%", x2: "100%", y2: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffbc47" }, apSlit);
    sv("stop", { offset: "55%", "stop-color": "#fff4cc" }, apSlit);
    sv("stop", { offset: "100%", "stop-color": "#ffffff" }, apSlit);

    // Soft cast shadow filter for carved pillars & heavy bronze bowls
    const shFlt = sv("filter", { id: "esp-heavy-shadow", x: "-30%", y: "-30%", width: "170%", height: "170%" }, defs);
    sv("feDropShadow", { dx: "7", dy: "10", stdDeviation: "6", "flood-color": "#05090b", "flood-opacity": "0.68" }, shFlt);

    const crystalGlow = sv("filter", { id: "esp-crystal-glow", x: "-55%", y: "-55%", width: "210%", height: "210%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "6", result: "b" }, crystalGlow);
    const cm = sv("feMerge", {}, crystalGlow);
    sv("feMergeNode", { in: "b" }, cm);
    sv("feMergeNode", { in: "SourceGraphic" }, cm);
  }

  function buildGridHairlines(parent) {
    const g = sv("g", { id: "esp-grid-inlay", "pointer-events": "none" }, parent);
    const right = X0 + COLS * CW;
    const bottom = Y0 + ROWS * CH;

    // Subtle chiseled floor border framing the optical arena
    sv("rect", {
      x: X0, y: Y0, width: COLS * CW, height: ROWS * CH,
      fill: "none", stroke: "#ead9b7", "stroke-width": "1", opacity: "0.09"
    }, g);

    // Ultra-faint mortar inlay hairlines (opacity 0.08 so painted flagstones remain the star)
    for (let c = 1; c < COLS; c++) {
      const x = (X0 + c * CW).toFixed(2);
      sv("line", { x1: x, y1: Y0, x2: x, y2: bottom, stroke: "#efe0bf", "stroke-width": "1", opacity: "0.08" }, g);
    }
    for (let r = 1; r < ROWS; r++) {
      const y = (Y0 + r * CH).toFixed(2);
      sv("line", { x1: X0, y1: y, x2: right, y2: y, stroke: "#efe0bf", "stroke-width": "1", opacity: "0.08" }, g);
    }

    // Tiny chiseled brass inlay dots at interior grid intersections
    for (let c = 1; c < COLS; c++) {
      for (let r = 1; r < ROWS; r++) {
        sv("circle", {
          cx: (X0 + c * CW).toFixed(2),
          cy: (Y0 + r * CH).toFixed(2),
          r: "1.5",
          fill: "#e8c47e",
          opacity: "0.14"
        }, g);
      }
    }
  }

  function buildSunAperture(parent) {
    const ay = cy(EMITTER_Y);
    const g = sv("g", { id: "esp-sun-aperture", "pointer-events": "none" }, parent);

    // Warm light cone pouring from left wall slit into (0, 2)
    sv("polygon", {
      points: `86,${ay - 15} 188,${ay - 44} 188,${ay + 44} 86,${ay + 15}`,
      fill: "url(#esp-ap-cone)"
    }, g);

    // Carved dark stone embrasure recessed into left sandstone wall
    sv("path", {
      d: `M 28,${ay - 44} L 88,${ay - 36} L 93,${ay - 22} L 93,${ay + 22} L 88,${ay + 36} L 28,${ay + 44} Z`,
      fill: "#1b140d",
      stroke: "#2d2115",
      "stroke-width": "2"
    }, g);

    // Sculpted hammered-bronze sunburst housing
    const frame = sv("g", { filter: "url(#f-cast-shadow)" }, g);
    sv("path", {
      d: `M 34,${ay - 38} L 84,${ay - 30} L 91,${ay - 16} L 91,${ay + 16} L 84,${ay + 30} L 34,${ay + 38} C 28,${ay + 20} 28,${ay - 20} 34,${ay - 38} Z`,
      fill: "url(#pat-bronze)",
      stroke: "#f0c677",
      "stroke-width": "1.6",
      filter: "url(#f-bronze-bevel)"
    }, frame);

    // Recessed inner hammered rim & sunburst rays carved into the bronze casing
    sv("path", {
      d: `M 42,${ay - 28} L 81,${ay - 21} L 85,${ay - 12} L 85,${ay + 12} L 81,${ay + 21} L 42,${ay + 28} Z`,
      fill: "#26180a",
      "fill-opacity": "0.62",
      stroke: "#c99242",
      "stroke-width": "1"
    }, g);

    const rayAngles = [-42, -24, -10, 10, 24, 42];
    rayAngles.forEach(deg => {
      const rad = (deg * Math.PI) / 180;
      const x1 = 44 + Math.cos(rad) * 14;
      const y1 = ay + Math.sin(rad) * 14;
      const x2 = 44 + Math.cos(rad) * 34;
      const y2 = ay + Math.sin(rad) * 34;
      sv("line", {
        x1: x1.toFixed(1), y1: y1.toFixed(1),
        x2: x2.toFixed(1), y2: y2.toFixed(1),
        stroke: "#f6cf80", "stroke-width": "1.3", opacity: "0.7"
      }, g);
    });

    // Bronze corner rivets on the sun casing
    [[42, ay - 30], [42, ay + 30], [79, ay - 24], [79, ay + 24]].forEach(([rx, ry]) => {
      sv("circle", { cx: rx, cy: ry, r: "2.4", fill: "url(#esp-brass-stud)", stroke: "#2b1906", "stroke-width": "0.7" }, g);
    });

    // Glowing solar slit aperture
    sv("path", {
      d: `M 52,${ay - 7} L 87,${ay - 11} L 92,${ay - 7} L 92,${ay + 7} L 87,${ay + 11} L 52,${ay + 7} Z`,
      fill: "url(#esp-ap-slit)",
      filter: "url(#f-gold-glow)"
    }, g);
    sv("line", {
      x1: "58", y1: ay, x2: "93", y2: ay,
      stroke: "#ffffff", "stroke-width": "3.2", "stroke-linecap": "round"
    }, g);
  }

  // 6 distinct handcrafted square limestone masonry pillar variants (zero dial/circular cues)
  const PILLAR_VARIANTS = [
    {
      // Variant 0: Solid weathered plinth with chipped NE corner & diagonal split fissure
      outer: "M -35,-36 L 24,-36 L 34,-24 L 36,34 L 31,37 L -34,36 L -37,30 L -36,-32 Z",
      inner: "M -26,-27 L 18,-27 L 26,-17 L 27,25 L -26,26 Z",
      ledge: "M -26,-6 L -4,-4 L 4,-16 L 18,-15 L 25,-2",
      cracks: [
        "M -35,-10 L -21,-6 L -12,-14 L 2,-9 L 11,-17",
        "M 14,26 L 19,15 L 28,11 L 35,14",
        "M -14,25 L -9,14 L -2,9"
      ],
      chips: [
        "M 24,-36 L 34,-24 L 26,-22 L 19,-29 Z",
        "M -36,16 L -28,19 L -31,28 L -36,26 Z"
      ],
      moss: null
    },
    {
      // Variant 1: Ruined temple block with stepped broken SW corner & dark-olive moss tufts
      outer: "M -36,-34 L 33,-36 L 37,-29 L 35,35 L -20,36 L -35,23 L -36,-30 Z",
      inner: "M -27,-25 L 25,-26 L 26,24 L -15,25 L -26,14 Z",
      ledge: "M -26,14 L -15,25 M 6,-25 L 8,-7 L 25,-5",
      cracks: [
        "M -34,-18 L -19,-14 L -11,-21 L -2,-17",
        "M 4,24 L 9,10 L 18,4 L 34,2",
        "M -18,4 L -7,1 L 1,7"
      ],
      chips: [
        "M -35,23 L -20,36 L -17,27 L -28,17 Z",
        "M 27,-35 L 36,-29 L 29,-24 Z"
      ],
      moss: [
        { cx: -24, cy: 19, rx: 8.5, ry: 5.5, rot: 35 },
        { cx: -16, cy: 25, rx: 6.2, ry: 4.0, rot: -15 },
        { cx: -28, cy: 11, rx: 4.5, ry: 3.2, rot: 20 }
      ]
    },
    {
      // Variant 2: Heavy split limestone masonry block with two-course ashlar seam
      outer: "M -34,-36 L 35,-35 L 36,28 L 28,36 L -33,36 L -36,29 L -36,-28 Z",
      inner: "M -25,-26 L 26,-26 L 26,22 L 20,27 L -25,26 Z",
      ledge: "M -25,2 L 26,4 M -4,-26 L -3,3",
      cracks: [
        "M -35,3 L -24,2 L -13,7 L 4,3 L 18,8 L 35,6",
        "M -6,-35 L -4,-23 L -8,-11",
        "M 11,26 L 14,16 L 21,13"
      ],
      chips: [
        "M 28,36 L 36,28 L 27,25 L 22,31 Z",
        "M -36,-28 L -28,-35 L -25,-28 Z"
      ],
      moss: null
    },
    {
      // Variant 3: Fractured monolithic column base with recessed broken top shelf
      outer: "M -36,-32 L -27,-36 L 34,-35 L 36,33 L 30,36 L -35,35 L -37,-25 Z",
      inner: "M -25,-26 L 25,-25 L 27,25 L -26,24 Z",
      ledge: "M -25,-12 L 2,-10 L 9,8 L 26,10",
      cracks: [
        "M -22,-35 L -17,-22 L -9,-15 L 4,-11",
        "M 35,-12 L 22,-8 L 15,-14 L 8,-7",
        "M -26,12 L -13,8 L -4,17 L 3,25"
      ],
      chips: [
        "M -36,-32 L -27,-36 L -24,-28 L -32,-24 Z",
        "M 15,35 L 26,35 L 22,29 Z"
      ],
      moss: null
    },
    {
      // Variant 4: Ancient weathered altar-stone block with chipped SE corner & creeping moss
      outer: "M -35,-35 L 34,-35 L 36,-28 L 35,19 L 21,36 L -34,35 L -36,-29 Z",
      inner: "M -26,-26 L 25,-26 L 25,14 L 14,26 L -25,25 Z",
      ledge: "M -11,-26 L -13,-4 L -25,2 M 25,14 L 14,26",
      cracks: [
        "M 10,-35 L 6,-21 L 13,-10 L 25,-6",
        "M -34,8 L -21,6 L -12,13 L -15,24",
        "M -5,-12 L 5,-7 L 11,4"
      ],
      chips: [
        "M 35,19 L 21,36 L 17,27 L 27,16 Z",
        "M -35,-14 L -29,-11 L -32,-4 Z"
      ],
      moss: [
        { cx: 19, cy: -22, rx: 7.5, ry: 4.8, rot: -32 },
        { cx: 25, cy: -14, rx: 5.4, ry: 3.6, rot: 22 },
        { cx: 11, cy: -26, rx: 4.6, ry: 2.8, rot: -10 }
      ]
    },
    {
      // Variant 5: Hewn rectangular sanctuary pier with transverse chisel scar & corner spall
      outer: "M -34,-36 L 35,-34 L 36,34 L -26,36 L -36,26 L -36,-30 Z",
      inner: "M -25,-26 L 26,-25 L 26,25 L -20,26 L -26,18 Z",
      ledge: "M -25,-15 L 11,-14 L 14,25",
      cracks: [
        "M -35,-16 L -21,-13 L -10,-19 L 3,-14 L 16,-22",
        "M 14,6 L 23,11 L 35,9",
        "M -11,26 L -6,15 L 4,11"
      ],
      chips: [
        "M -36,26 L -26,36 L -22,28 L -30,21 Z",
        "M 25,-34 L 35,-34 L 31,-26 Z"
      ],
      moss: null
    }
  ];

  function buildPillar(parent, key, gx, gy, index) {
    const px = cx(gx);
    const py = cy(gy);
    const v = PILLAR_VARIANTS[index % PILLAR_VARIANTS.length];
    const rnd = mulberry32(9101 + index * 419);
    const g = sv("g", { transform: `translate(${px.toFixed(2)}, ${py.toFixed(2)})`, "pointer-events": "none" }, parent);

    // Grounded angular cast shadow onto dark Aegean slate flagstones
    sv("path", {
      d: "M -30,-26 L 36,-26 L 46,-15 L 46,45 L -16,45 L -32,32 Z",
      fill: "#05090b",
      opacity: "0.56"
    }, g);

    // Outer weathered square limestone plinth base
    const body = sv("g", { filter: "url(#esp-heavy-shadow)" }, g);
    sv("path", {
      d: v.outer,
      fill: "url(#esp-stone-abacus)",
      stroke: "#2b2116",
      "stroke-width": "2.1",
      "stroke-linejoin": "round"
    }, body);

    // Outer plinth bevel highlight (NW) & deep shadow edge (SE)
    sv("path", {
      d: "M -32,30 L -32,-32 L 30,-32",
      fill: "none",
      stroke: "#f0e3c9",
      "stroke-width": "1.2",
      opacity: "0.48"
    }, g);
    sv("path", {
      d: "M 32,-28 L 32,32 L -28,32",
      fill: "none",
      stroke: "#483723",
      "stroke-width": "2.2",
      opacity: "0.72"
    }, g);

    // Chipped spall facets along outer corners
    for (const chipD of v.chips) {
      sv("path", {
        d: chipD,
        fill: "url(#esp-stone-fracture)",
        stroke: "#342718",
        "stroke-width": "1.1",
        "stroke-linejoin": "round"
      }, g);
    }

    // Raised solid chiseled square masonry top surface (NO circles or dial spokes!)
    sv("path", {
      d: v.inner,
      fill: "url(#esp-stone-block)",
      stroke: "#362819",
      "stroke-width": "1.7",
      "stroke-linejoin": "round"
    }, g);

    // Inner stone top lit bevel (top-left) and recessed face shadow (bottom-right)
    sv("path", {
      d: "M -23,21 L -23,-23 L 21,-23",
      fill: "none",
      stroke: "#f5ebd5",
      "stroke-width": "1.1",
      opacity: "0.56"
    }, g);
    sv("path", {
      d: "M 24,-20 L 24,23 L -20,23",
      fill: "none",
      stroke: "#5c4830",
      "stroke-width": "1.6",
      opacity: "0.65"
    }, g);

    // Stepped fracture / ashlar masonry seam across top block
    sv("path", {
      d: v.ledge,
      fill: "none",
      stroke: "#56432c",
      "stroke-width": "1.3",
      "stroke-linecap": "round",
      opacity: "0.58"
    }, g);
    sv("path", {
      d: v.ledge,
      transform: "translate(1.1, 1.1)",
      fill: "none",
      stroke: "#efe2c8",
      "stroke-width": "0.9",
      "stroke-linecap": "round",
      opacity: "0.38"
    }, g);

    // Rough chiseled limestone pitting & tool-dress flecks (unique per pillar)
    for (let i = 0; i < 12; i++) {
      const fx = -21 + rnd() * 42;
      const fy = -21 + rnd() * 42;
      const fw = 1.6 + rnd() * 3.4;
      const fh = 1.0 + rnd() * 1.9;
      sv("rect", {
        x: fx.toFixed(1),
        y: fy.toFixed(1),
        width: fw.toFixed(1),
        height: fh.toFixed(1),
        rx: "0.6",
        transform: `rotate(${Math.floor(rnd() * 40 - 20)} ${fx.toFixed(1)} ${fy.toFixed(1)})`,
        fill: i % 3 === 0 ? "#f2e6cf" : "#6c593e",
        opacity: i % 3 === 0 ? "0.34" : "0.32"
      }, g);
    }

    // Distinct hand-inked organic stone crack paths
    for (let i = 0; i < v.cracks.length; i++) {
      sv("path", {
        d: v.cracks[i],
        fill: "none",
        stroke: "#2f2316",
        "stroke-width": i === 0 ? "1.35" : "1.05",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: i === 0 ? "0.74" : "0.56"
      }, g);
    }

    // Subtle dark-olive Aegean moss tufts on selected pillars
    if (v.moss) {
      const mossG = sv("g", { opacity: "0.86" }, g);
      for (const m of v.moss) {
        sv("ellipse", {
          cx: m.cx, cy: m.cy, rx: m.rx, ry: m.ry,
          transform: `rotate(${m.rot} ${m.cx} ${m.cy})`,
          fill: "#3d4c2f",
          stroke: "#26301d",
          "stroke-width": "0.7"
        }, mossG);
        sv("ellipse", {
          cx: (m.cx - 1.4).toFixed(1), cy: (m.cy - 1.1).toFixed(1),
          rx: (m.rx * 0.56).toFixed(1), ry: (m.ry * 0.52).toFixed(1),
          transform: `rotate(${m.rot} ${m.cx} ${m.cy})`,
          fill: "#64764c",
          opacity: "0.78"
        }, mossG);
      }
    }

    // Subtle warm square rim highlight that illuminates when struck by a sunbeam
    const hitGlow = sv("path", {
      d: v.outer,
      fill: "none",
      stroke: "#ffcf6d",
      "stroke-width": "2.6",
      "stroke-linejoin": "round",
      opacity: "0",
      class: "esp-pillar-hit",
      filter: "url(#f-gold-glow)"
    }, g);

    pillarRefs[key] = { hitGlow };
  }

  function buildQuartzSplitter(parent) {
    const px = cx(SPLITTER.x);
    const py = cy(SPLITTER.y);
    const g = sv("g", { id: "esp-splitter", transform: `translate(${px.toFixed(2)}, ${py.toFixed(2)})`, "pointer-events": "none" }, parent);

    // Floor shadow beneath bezel
    sv("circle", { cx: "4", cy: "7", r: "42", fill: "#04080a", opacity: "0.58" }, g);

    // Engraved octagonal hammered-bronze floor bezel
    const octPts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i * 45 + 22.5) * Math.PI / 180;
      octPts.push(`${(Math.cos(a) * 41).toFixed(1)},${(Math.sin(a) * 41).toFixed(1)}`);
    }
    sv("polygon", {
      points: octPts.join(" "),
      fill: "url(#pat-bronze)",
      stroke: "#e9bc6c",
      "stroke-width": "1.7",
      filter: "url(#f-bronze-bevel)"
    }, g);

    // Recessed verdigris groove & 8 miniature brass rivets
    sv("circle", { cx: "0", cy: "0", r: "34", fill: "url(#pat-verdigris)", stroke: "#281b0c", "stroke-width": "1.6" }, g);
    sv("circle", { cx: "0", cy: "0", r: "29.5", fill: "#0c1f22", stroke: "#c49243", "stroke-width": "1.2" }, g);

    for (let i = 0; i < 8; i++) {
      const a = (i * 45 + 22.5) * Math.PI / 180;
      sv("circle", {
        cx: (Math.cos(a) * 36.8).toFixed(1),
        cy: (Math.sin(a) * 36.8).toFixed(1),
        r: "2.1",
        fill: "url(#esp-brass-stud)",
        stroke: "#261708",
        "stroke-width": "0.6"
      }, g);
    }

    // Subtle engraved optical cue notches on N/S/E/W of bezel (splitting cross)
    [[0, -35, 0, -40], [0, 35, 0, 40], [-35, 0, -40, 0], [35, 0, 40, 0]].forEach(([x1, y1, x2, y2]) => {
      sv("line", { x1, y1, x2, y2, stroke: "#f3d18d", "stroke-width": "1.8", opacity: "0.75" }, g);
    });

    // Faceted hexagonal aquamarine-quartz crystal
    const hexOuter = [];
    const hexInner = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * 60 - 30) * Math.PI / 180;
      hexOuter.push([Math.cos(a) * 28, Math.sin(a) * 28]);
      hexInner.push([Math.cos(a) * 14.5, Math.sin(a) * 14.5]);
    }

    sv("polygon", {
      points: hexOuter.map(p => p.map(v => v.toFixed(1)).join(",")).join(" "),
      fill: "url(#esp-quartz-body)",
      stroke: "#b8fff4",
      "stroke-width": "1.5"
    }, g);

    // Individual faceted crown bevels with varying specular alpha
    const facetAlphas = [0.28, 0.08, 0.04, 0.16, 0.22, 0.36];
    const facetFills = ["#e8fffb", "#0e3b3a", "#092c2d", "#5fd7cb", "#b8fff3", "#ffffff"];
    for (let i = 0; i < 6; i++) {
      const ni = (i + 1) % 6;
      sv("polygon", {
        points: [
          hexOuter[i].map(v => v.toFixed(1)).join(","),
          hexOuter[ni].map(v => v.toFixed(1)).join(","),
          hexInner[ni].map(v => v.toFixed(1)).join(","),
          hexInner[i].map(v => v.toFixed(1)).join(",")
        ].join(" "),
        fill: facetFills[i],
        opacity: facetAlphas[i],
        stroke: "#c8fff7",
        "stroke-opacity": "0.38",
        "stroke-width": "0.8"
      }, g);
    }

    // Central hexagonal crystal table facet
    sv("polygon", {
      points: hexInner.map(p => p.map(v => v.toFixed(1)).join(",")).join(" "),
      fill: "#d9fff9",
      "fill-opacity": "0.24",
      stroke: "#e3fffc",
      "stroke-width": "0.9",
      "stroke-opacity": "0.62"
    }, g);

    // Prominent diagonal silvered cleavage plane ("/" or "\") inside the crystal
    const cSign = SPLITTER.type === "/" ? 1 : -1;
    sv("line", {
      x1: "-21", y1: String(21 * cSign), x2: "21", y2: String(-21 * cSign),
      stroke: "#103a3b", "stroke-width": "4.6", "stroke-linecap": "round", opacity: "0.7"
    }, g);
    sv("line", {
      x1: "-20", y1: String(20 * cSign), x2: "20", y2: String(-20 * cSign),
      stroke: "#e9fffb", "stroke-width": "2.4", "stroke-linecap": "round", opacity: "0.95"
    }, g);
    sv("line", {
      x1: "-17", y1: String(17 * cSign), x2: "17", y2: String(-17 * cSign),
      stroke: "#ffffff", "stroke-width": "1", "stroke-linecap": "round"
    }, g);

    // Four tiny bronze claw prongs clasping the crystal
    [45, 135, 225, 315].forEach(deg => {
      const rad = (deg * Math.PI) / 180;
      const x1 = Math.cos(rad) * 24;
      const y1 = Math.sin(rad) * 24;
      const x2 = Math.cos(rad) * 32;
      const y2 = Math.sin(rad) * 32;
      sv("line", {
        x1: x1.toFixed(1), y1: y1.toFixed(1),
        x2: x2.toFixed(1), y2: y2.toFixed(1),
        stroke: "#e4b25c", "stroke-width": "3.4", "stroke-linecap": "round"
      }, g);
    });

    // Lit state cyan-gold luminescence overlay (toggled smoothly when hit)
    prismLitGroup = sv("g", { class: "esp-lit-fade", opacity: "0" }, g);
    sv("polygon", {
      points: hexOuter.map(p => p.map(v => v.toFixed(1)).join(",")).join(" "),
      fill: "url(#esp-quartz-lit)",
      filter: "url(#esp-crystal-glow)"
    }, prismLitGroup);
    sv("line", {
      x1: "-22", y1: "22", x2: "22", y2: "-22",
      stroke: "#fff7d2", "stroke-width": "3.6", "stroke-linecap": "round",
      filter: "url(#esp-crystal-glow)"
    }, prismLitGroup);
  }

  function buildBrazier(parent, tx, ty, idx) {
    const k = keyOf(tx, ty);
    const px = cx(tx);
    const py = cy(ty);
    const g = sv("g", { transform: `translate(${px.toFixed(2)}, ${py.toFixed(2)})`, "pointer-events": "none" }, parent);

    // Grounded cast shadow & recessed circular hearth stone ring
    sv("circle", { cx: "5", cy: "8", r: "42", fill: "#04080a", opacity: "0.62" }, g);
    sv("circle", {
      cx: "0", cy: "0", r: "41",
      fill: "#202a2f",
      stroke: "#584a36",
      "stroke-width": "1.6",
      opacity: "0.85"
    }, g);

    // 4 sculpted bronze scroll handles/lugs at N/S/E/W
    const bowlWrap = sv("g", { filter: "url(#esp-heavy-shadow)" }, g);
    [0, 90, 180, 270].forEach(deg => {
      const lug = sv("g", { transform: `rotate(${deg})` }, bowlWrap);
      sv("path", {
        d: "M -7,-35 C -8,-43 8,-43 7,-35 L 5,-31 L -5,-31 Z",
        fill: "url(#pat-bronze)",
        stroke: "#dfb060",
        "stroke-width": "1.2"
      }, lug);
      sv("circle", { cx: "0", cy: "-38.5", r: "2.1", fill: "#1a1410" }, lug);
    });

    // Ornate hammered-bronze solar bowl outer rim
    sv("circle", {
      cx: "0", cy: "0", r: "36",
      fill: "url(#pat-bronze)",
      stroke: "#f2ca7d",
      "stroke-width": "1.9",
      filter: "url(#f-bronze-bevel)"
    }, bowlWrap);

    // Engraved 12-ray sunburst relief around the hammered-bronze bowl lip
    sv("circle", { cx: "0", cy: "0", r: "33.5", fill: "none", stroke: "#3c2308", "stroke-width": "1.1", opacity: "0.75" }, g);
    sv("circle", { cx: "0", cy: "0", r: "27.2", fill: "none", stroke: "#f0c678", "stroke-width": "1.1", opacity: "0.7" }, g);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const aL = a - 0.13;
      const aR = a + 0.13;
      const p1 = `${(Math.cos(aL) * 26.8).toFixed(1)},${(Math.sin(aL) * 26.8).toFixed(1)}`;
      const pTip = `${(Math.cos(a) * 35.0).toFixed(1)},${(Math.sin(a) * 35.0).toFixed(1)}`;
      const p2 = `${(Math.cos(aR) * 26.8).toFixed(1)},${(Math.sin(aR) * 26.8).toFixed(1)}`;
      sv("polygon", {
        points: `${p1} ${pTip} ${p2}`,
        fill: i % 2 === 0 ? "#e7b964" : "#c7913e",
        stroke: "#3c2308",
        "stroke-width": "0.85",
        opacity: i % 2 === 0 ? "0.92" : "0.74"
      }, g);
      // Tiny hammered highlight ridge along each solar ray
      sv("line", {
        x1: (Math.cos(a) * 27.6).toFixed(1),
        y1: (Math.sin(a) * 27.6).toFixed(1),
        x2: (Math.cos(a) * 33.6).toFixed(1),
        y2: (Math.sin(a) * 33.6).toFixed(1),
        stroke: "#fff0c4",
        "stroke-width": "0.9",
        opacity: "0.7"
      }, g);
    }

    // Inner recessed bronze basin lip & warm gray-umber ash bed (readable hearth, NOT a black void!)
    sv("circle", {
      cx: "0", cy: "0", r: "25.5",
      fill: "url(#esp-brazier-ash)",
      stroke: "#8a5c24",
      "stroke-width": "2.1"
    }, g);
    sv("circle", {
      cx: "0", cy: "0", r: "23.6",
      fill: "none",
      stroke: "#1c140e",
      "stroke-width": "1.6",
      opacity: "0.75"
    }, g);

    // Pale warm ash dust pockets across the bottom of the hearth bowl
    const rnd = mulberry32(4400 + idx * 197);
    for (let i = 0; i < 6; i++) {
      const a = rnd() * Math.PI * 2;
      const dist = 4 + rnd() * 12;
      sv("ellipse", {
        cx: (Math.cos(a) * dist).toFixed(1),
        cy: (Math.sin(a) * dist).toFixed(1),
        rx: (4.5 + rnd() * 4.5).toFixed(1),
        ry: (3.0 + rnd() * 3.0).toFixed(1),
        fill: "#7a6b5b",
        opacity: "0.26"
      }, g);
    }

    // Charcoal chunks nestled around the hearth bed with warm ash-dusted top facets
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rnd() * 0.45;
      const dist = 10 + rnd() * 9;
      const cxC = Math.cos(a) * dist;
      const cyC = Math.sin(a) * dist;
      const rx = 2.8 + rnd() * 2.6;
      const ry = 2.0 + rnd() * 1.9;
      const rot = Math.floor(rnd() * 180);
      sv("ellipse", {
        cx: cxC.toFixed(1),
        cy: cyC.toFixed(1),
        rx: rx.toFixed(1),
        ry: ry.toFixed(1),
        transform: `rotate(${rot} ${cxC.toFixed(1)} ${cyC.toFixed(1)})`,
        fill: i % 2 === 0 ? "#524034" : "#3c2e24",
        stroke: "#18110c",
        "stroke-width": "0.9"
      }, g);
      sv("ellipse", {
        cx: (cxC - 0.8).toFixed(1),
        cy: (cyC - 0.8).toFixed(1),
        rx: (rx * 0.52).toFixed(1),
        ry: (ry * 0.42).toFixed(1),
        transform: `rotate(${rot} ${cxC.toFixed(1)} ${cyC.toFixed(1)})`,
        fill: "#7a6b5b",
        opacity: "0.58"
      }, g);
    }

    // Crisply readable crossed charred cedar logs stacked in the unlit brazier
    const logStack = sv("g", { transform: `rotate(${idx === 0 ? 12 : -18})` }, g);
    const logs = [
      { x: -17.5, y: -3.4, w: 35, h: 6.8, rot: -34 },
      { x: -17.5, y: -3.4, w: 35, h: 6.8, rot: 36 },
      { x: -15.0, y: -3.0, w: 30, h: 6.0, rot: 88 }
    ];
    for (const lg of logs) {
      const lgG = sv("g", { transform: `rotate(${lg.rot})` }, logStack);
      // Cast shadow of log onto ash bed
      sv("rect", {
        x: (lg.x + 1.2).toFixed(1),
        y: (lg.y + 1.8).toFixed(1),
        width: lg.w,
        height: lg.h,
        rx: "2.8",
        fill: "#110c09",
        opacity: "0.6"
      }, lgG);
      // Charred cedar log body
      sv("rect", {
        x: lg.x,
        y: lg.y,
        width: lg.w,
        height: lg.h,
        rx: "2.6",
        fill: "url(#esp-cedar-log)",
        stroke: "#1c140e",
        "stroke-width": "1.1"
      }, lgG);
      // Ash-dusted bark grain highlights along top of log
      sv("line", {
        x1: (lg.x + 3.5).toFixed(1),
        y1: (lg.y + 1.8).toFixed(1),
        x2: (lg.x + lg.w - 4.5).toFixed(1),
        y2: (lg.y + 1.8).toFixed(1),
        stroke: "#988774",
        "stroke-width": "1.0",
        "stroke-linecap": "round",
        opacity: "0.72"
      }, lgG);
      sv("line", {
        x1: (lg.x + 7).toFixed(1),
        y1: (lg.y + lg.h - 2.1).toFixed(1),
        x2: (lg.x + lg.w - 8).toFixed(1),
        y2: (lg.y + lg.h - 2.1).toFixed(1),
        stroke: "#261b14",
        "stroke-width": "0.9",
        "stroke-linecap": "round",
        opacity: "0.8"
      }, lgG);
      // Cut charred end-grain caps at both ends of the cedar log
      [lg.x + 1.8, lg.x + lg.w - 1.8].forEach(ex => {
        sv("ellipse", {
          cx: ex.toFixed(1),
          cy: "0",
          rx: "1.9",
          ry: (lg.h * 0.44).toFixed(1),
          fill: "#6e5a48",
          stroke: "#251a12",
          "stroke-width": "0.8"
        }, lgG);
      });
    }

    // Lit incandescent coals & radiant rim overlay
    const litGroup = sv("g", { class: "esp-lit-fade", opacity: "0" }, g);
    sv("circle", {
      cx: "0", cy: "0", r: "25",
      fill: "url(#esp-coals-lit)",
      filter: "url(#f-gold-glow)"
    }, litGroup);
    // Glowing cracked coal silhouettes over incandescent heart
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      const dist = 9 + (i % 2) * 5;
      sv("ellipse", {
        cx: (Math.cos(a) * dist).toFixed(1),
        cy: (Math.sin(a) * dist).toFixed(1),
        rx: "3.4",
        ry: "2.2",
        fill: "#4a1204",
        opacity: "0.65"
      }, litGroup);
    }
    sv("circle", { cx: "0", cy: "0", r: "11", fill: "#fffbe2", opacity: "0.9", filter: "url(#f-gold-glow)" }, litGroup);
    const rimGlow = sv("circle", {
      cx: "0", cy: "0", r: "34.5",
      fill: "none",
      stroke: "#ffcf70",
      "stroke-width": "2.4",
      opacity: "0.88",
      filter: "url(#f-gold-glow)"
    }, litGroup);

    brazierRefs[k] = { litGroup, rimGlow };
  }

  function buildMirrorSocket(parent, gx, gy) {
    const k = keyOf(gx, gy);
    const px = cx(gx);
    const py = cy(gy);
    const initType = mirrors[k];
    const initDeg = initType === "/" ? -45 : 45;

    const group = sv("g", {
      class: "esp-mirror-hit",
      transform: `translate(${px.toFixed(2)}, ${py.toFixed(2)})`,
      role: "button",
      tabindex: "0",
      "data-key": k
    }, parent);

    // Generous 136px viewBox hit target (>= 44px even on 360px mobile!)
    sv("circle", { cx: "0", cy: "0", r: "68", fill: "transparent" }, group);

    // Recessed floor-socket shadow ring
    sv("circle", { cx: "2", cy: "4", r: "39", fill: "#05090b", opacity: "0.6" }, group);

    // Outer patinated bronze floor flange
    sv("circle", {
      cx: "0", cy: "0", r: "37.5",
      fill: "url(#pat-bronze)",
      stroke: "#d5a356",
      "stroke-width": "1.4",
      filter: "url(#f-bronze-bevel)"
    }, group);

    // 45-degree calibration tick notches carved into bronze socket flange
    [45, 135, 225, 315].forEach(deg => {
      const rad = (deg * Math.PI) / 180;
      sv("line", {
        x1: (Math.cos(rad) * 28.5).toFixed(1),
        y1: (Math.sin(rad) * 28.5).toFixed(1),
        x2: (Math.cos(rad) * 35.5).toFixed(1),
        y2: (Math.sin(rad) * 35.5).toFixed(1),
        stroke: "#f6d289",
        "stroke-width": "2",
        "stroke-linecap": "round",
        opacity: "0.85"
      }, group);
    });
    // Cardinal tiny rivets
    [0, 90, 180, 270].forEach(deg => {
      const rad = (deg * Math.PI) / 180;
      sv("circle", {
        cx: (Math.cos(rad) * 32.5).toFixed(1),
        cy: (Math.sin(rad) * 32.5).toFixed(1),
        r: "1.9",
        fill: "url(#esp-brass-stud)",
        stroke: "#281706",
        "stroke-width": "0.6"
      }, group);
    });

    // Inner oxidized verdigris track groove & dark recessed socket well
    sv("circle", {
      cx: "0", cy: "0", r: "28",
      fill: "url(#pat-verdigris)",
      stroke: "#21160a",
      "stroke-width": "1.6"
    }, group);
    sv("circle", {
      cx: "0", cy: "0", r: "22.5",
      fill: "url(#esp-socket-well)",
      stroke: "#466863",
      "stroke-width": "1",
      opacity: "0.95"
    }, group);

    // Subtle golden hover & keyboard focus halo rings
    sv("circle", {
      class: "esp-hover-ring",
      cx: "0", cy: "0", r: "40.5",
      fill: "none",
      stroke: "#f5cb78",
      "stroke-width": "2",
      "stroke-dasharray": "7 5"
    }, group);
    sv("circle", {
      class: "esp-focus-ring",
      cx: "0", cy: "0", r: "44.5",
      fill: "none",
      stroke: "#ffe6a6",
      "stroke-width": "2.4"
    }, group);

    // ROTATING MIRROR ASSEMBLY (preserved across clicks, smoothly rotated -45 <-> +45)
    const rotor = sv("g", { transform: `rotate(${initDeg})` }, group);

    // Cast drop shadow under mirror housing
    sv("rect", {
      x: "-35", y: "-4", width: "70", height: "13", rx: "4",
      fill: "#040709", opacity: "0.58"
    }, rotor);

    // Sculpted beveled bronze mirror housing / spine
    sv("rect", {
      x: "-36", y: "-7.5", width: "72", height: "15", rx: "4.5",
      fill: "url(#pat-bronze)",
      stroke: "#ecc071",
      "stroke-width": "1.4",
      filter: "url(#f-bronze-bevel)"
    }, rotor);

    // Engraved dark bronze groove along housing
    sv("rect", {
      x: "-31", y: "-5", width: "62", height: "10", rx: "2.5",
      fill: "#26180a", opacity: "0.62"
    }, rotor);

    // Gleaming polished-silver double-sided reflecting blade
    sv("rect", {
      x: "-31.5", y: "-3.1", width: "63", height: "6.2", rx: "1.6",
      fill: "url(#esp-silver-blade)",
      stroke: "#ffffff",
      "stroke-width": "0.8"
    }, rotor);

    // Crisp central specular silver filament
    sv("line", {
      x1: "-28", y1: "0", x2: "28", y2: "0",
      stroke: "#ffffff", "stroke-width": "1.4", opacity: "0.95"
    }, rotor);

    // Ornate bronze end-clamps gripping the silver blade
    [-33.5, 28.5].forEach(ex => {
      sv("rect", {
        x: ex, y: "-8.5", width: "5", height: "17", rx: "2",
        fill: "url(#esp-brass-stud)",
        stroke: "#2d1a07",
        "stroke-width": "1"
      }, rotor);
    });

    // Illuminated gold-white specular highlight along blade when struck by sunbeam
    const litEdge = sv("rect", {
      x: "-31.5", y: "-3.6", width: "63", height: "7.2", rx: "2",
      fill: "#fff4ca",
      opacity: "0",
      class: "esp-lit-fade",
      filter: "url(#f-gold-glow)"
    }, rotor);

    // Central raised hammered-brass pivot cap & stud
    sv("circle", {
      cx: "0", cy: "0", r: "8.2",
      fill: "url(#esp-brass-stud)",
      stroke: "#2b1907",
      "stroke-width": "1.4"
    }, rotor);
    sv("circle", {
      cx: "0", cy: "0", r: "4.2",
      fill: "#f7d48c",
      stroke: "#6a4112",
      "stroke-width": "0.9"
    }, rotor);
    sv("circle", { cx: "-1.5", cy: "-1.5", r: "1.4", fill: "#fffbe6", opacity: "0.9" }, rotor);

    mirrorRefs[k] = {
      group,
      rotor,
      litEdge,
      gx,
      gy,
      curDeg: initDeg,
      fromDeg: initDeg,
      toDeg: initDeg,
      animStart: 0,
      animDur: 160
    };

    // Click / tap handler
    group.addEventListener("click", () => toggleMirror(k));

    // Full keyboard accessibility (Enter/Space to rotate, Arrow keys to navigate sockets)
    group.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggleMirror(k);
        return;
      }
      const dirMap = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1]
      };
      const d = dirMap[e.key];
      if (!d) return;
      e.preventDefault();
      let best = null;
      let bestScore = Infinity;
      for (const [mx, my] of MIRROR_COORDS) {
        const mk = keyOf(mx, my);
        if (mk === k) continue;
        const vx = mx - gx;
        const vy = my - gy;
        const dot = vx * d[0] + vy * d[1];
        if (dot <= 0) continue;
        const perp = Math.abs(vx * d[1] - vy * d[0]);
        const score = dot + perp * 2.5;
        if (score < bestScore) {
          bestScore = score;
          best = mk;
        }
      }
      if (best && mirrorRefs[best]) mirrorRefs[best].group.focus();
    });
  }

  function buildScene() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);
    buildDefs(defs);

    // Layer 1: Painted dark Aegean slate temple chamber
    const bgLayer = sv("g", { id: "esp-bg-layer" }, svg);
    sv("image", {
      href: "./assets/puzzles-teste/camara-espelhos.jpg",
      x: "0", y: "0", width: "960", height: "720",
      preserveAspectRatio: "xMidYMid slice"
    }, bgLayer);
    sv("rect", { x: "0", y: "0", width: "960", height: "720", fill: "url(#esp-vignette)", "pointer-events": "none" }, bgLayer);
    buildGridHairlines(bgLayer);

    // Layer 2: Sun Aperture on left wall
    buildSunAperture(svg);

    // Layer 3: Architectural Fixtures (Pillars, Quartz Prism, Solar Braziers)
    const fixtures = sv("g", { id: "esp-fixtures-layer" }, svg);
    let pIdx = 0;
    for (const pk of PILLARS) {
      const [px, py] = pk.split(",").map(Number);
      buildPillar(fixtures, pk, px, py, pIdx++);
    }
    buildQuartzSplitter(fixtures);
    TARGETS.forEach((t, i) => buildBrazier(fixtures, t.x, t.y, i));

    // Layer 4: Crisp SVG Optical Beam Core (works seamlessly with Canvas2D screen bloom)
    beamSvgGroup = sv("g", { id: "esp-beam-svg-layer", "pointer-events": "none" }, svg);

    // Layer 5: 6 Rotatable Bronze Floor-Socket Mirrors (kept on top for crisp hit-testing)
    const mirrorsLayer = sv("g", { id: "esp-mirrors-layer" }, svg);
    for (const [mx, my] of MIRROR_COORDS) {
      buildMirrorSocket(mirrorsLayer, mx, my);
    }
  }

  /* =========================================================================
     INTERACTION & STATE UPDATES (ZERO SVG RECREATION)
     ========================================================================= */
  function updateMirrorAria(k) {
    const ref = mirrorRefs[k];
    if (!ref) return;
    const type = mirrors[k];
    const orientDesc = type === "/" ? "diagonal ascendente (/)" : "diagonal descendente (\\)";
    ref.group.setAttribute(
      "aria-label",
      `Espelho de bronze na coluna ${ref.gx + 1}, linha ${ref.gy + 1}, inclinação ${orientDesc}. Toque ou pressione Enter para girar 90 graus.`
    );
  }

  function updateSvgDynamicState() {
    // 1. Update crisp SVG optical beam core
    beamSvgGroup.replaceChildren();
    for (const seg of trace.segments) {
      // Subtle floor warm tint stroke
      sv("line", {
        x1: seg.x1.toFixed(1), y1: seg.y1.toFixed(1),
        x2: seg.x2.toFixed(1), y2: seg.y2.toFixed(1),
        stroke: seg.isSplit ? "#ffd97d" : "#f6be52",
        "stroke-width": "7",
        "stroke-linecap": "round",
        opacity: "0.28"
      }, beamSvgGroup);
      // Crisp bright golden filament
      sv("line", {
        x1: seg.x1.toFixed(1), y1: seg.y1.toFixed(1),
        x2: seg.x2.toFixed(1), y2: seg.y2.toFixed(1),
        stroke: "#fff7dc",
        "stroke-width": "2.2",
        "stroke-linecap": "round",
        opacity: "0.86"
      }, beamSvgGroup);
    }

    // 2. Update prism lit state
    if (prismLitGroup) {
      prismLitGroup.setAttribute("opacity", trace.splitterLit ? "1" : "0");
    }

    // 3. Update braziers lit state
    for (const [k, ref] of Object.entries(brazierRefs)) {
      ref.litGroup.setAttribute("opacity", trace.litTargets.has(k) ? "1" : "0");
    }

    // 4. Update pillar struck-by-light rim highlight
    const hitPillarKeys = new Set(trace.pillarHits.map(h => h.key));
    for (const [k, ref] of Object.entries(pillarRefs)) {
      ref.hitGlow.setAttribute("opacity", hitPillarKeys.has(k) ? "0.42" : "0");
    }

    // 5. Update mirror lit specular glint & ARIA labels
    for (const [k, ref] of Object.entries(mirrorRefs)) {
      ref.litEdge.setAttribute("opacity", trace.hitMirrors.has(k) ? "0.65" : "0");
      updateMirrorAria(k);
    }
  }

  function updateHudAndStatus(isInitial = false) {
    const litCount = trace.litTargets.size;
    $("esp-stat").textContent = `Braseiros: ${litCount}/2 · Toques: ${moves}`;

    if (litCount === TARGETS.length) {
      setStatus(
        "esp-status",
        "ok",
        "Os dois braseiros solares ardem ao mesmo tempo! A luz dividida despertou o mecanismo oculto da câmara."
      );
      if (!won) {
        won = true;
        markSolved("espelhos");
        spawnVictoryWave();
        renderVictory(
          "esp-victory",
          "espelhos",
          "Braseiros Solares Acesos!",
          `Em ${moves} ${moves === 1 ? "toque" : "toques"}, você guiou o raio solar em torno das colunas, dividiu-o no prisma de quartzo e acendeu simultaneamente os dois braseiros de bronze.\nAs engrenagens sob o piso de ardósia cedem com um estalo grave, revelando a passagem adiante.`,
          resetPuzzle
        );
      }
      return;
    }

    if (isInitial) {
      setStatus(
        "esp-status",
        "info",
        "O feixe solar entra pela fresta à esquerda, mas um pilar bloqueia o caminho. Gire os espelhos até o prisma central."
      );
    } else if (litCount === 1) {
      setStatus(
        "esp-status",
        "ok",
        "Um braseiro solar já está aceso! Ajuste o outro ramo da luz para acender o segundo braseiro ao mesmo tempo."
      );
    } else if (trace.splitterLit) {
      setStatus(
        "esp-status",
        "info",
        "O prisma de quartzo brilhou e dividiu o feixe em dois! Agora guie ambos os raios até os braseiros de bronze à direita."
      );
    } else if (trace.pillarHits.some(h => h.key === "1,0")) {
      setStatus(
        "esp-status",
        "info",
        "O primeiro espelho joga o feixe direto contra o pilar ao norte. Gire-o para conduzir a luz pelo corredor sul."
      );
    } else {
      setStatus(
        "esp-status",
        "info",
        "A luz percorre a câmara, mas ainda não alcança o prisma de quartzo no centro. Continue girando os espelhos de bronze."
      );
    }
  }

  function recompute(isInitial = false) {
    trace = traceBeams(mirrors);
    updateSvgDynamicState();

    if (!isInitial) {
      if (trace.splitterLit && !prevSplitterLit) {
        foley.crystalChime();
        ripples.push({
          x: cx(SPLITTER.x),
          y: cy(SPLITTER.y),
          t: 0,
          dur: 0.62,
          maxR: 88,
          color: "cyan"
        });
      }
      let ignitedAny = false;
      for (const t of TARGETS) {
        const tk = keyOf(t.x, t.y);
        if (trace.litTargets.has(tk) && !prevLitTargets.has(tk)) {
          ignitedAny = true;
          ripples.push({
            x: cx(t.x),
            y: cy(t.y),
            t: 0,
            dur: 0.65,
            maxR: 96,
            color: "fire"
          });
        }
      }
      if (ignitedAny) foley.fireWhoosh();
    }

    prevSplitterLit = trace.splitterLit;
    prevLitTargets = new Set(trace.litTargets);

    updateHudAndStatus(isInitial);

    // Ensure static frame updates immediately when reduced-motion is on
    if (prefersReducedMotion()) {
      renderCanvas(0.016);
    }
  }

  function spawnVictoryWave() {
    ripples.push({ x: cx(SPLITTER.x), y: cy(SPLITTER.y), t: 0, dur: 1.15, maxR: 320, color: "gold" });
    TARGETS.forEach(t => {
      ripples.push({ x: cx(t.x), y: cy(t.y), t: 0, dur: 1.05, maxR: 250, color: "fire" });
    });
  }

  function animateMirrorAngle(k, targetDeg) {
    const ref = mirrorRefs[k];
    if (!ref) return;
    if (prefersReducedMotion()) {
      ref.curDeg = targetDeg;
      ref.fromDeg = targetDeg;
      ref.toDeg = targetDeg;
      ref.animStart = 0;
      ref.rotor.setAttribute("transform", `rotate(${targetDeg})`);
      return;
    }
    ref.fromDeg = ref.curDeg;
    ref.toDeg = targetDeg;
    ref.animStart = performance.now();
    ref.animDur = 160;
  }

  function toggleMirror(k) {
    mirrors[k] = mirrors[k] === "/" ? "\\" : "/";
    moves++;
    foley.stoneGrind();

    const targetDeg = mirrors[k] === "/" ? -45 : 45;
    animateMirrorAngle(k, targetDeg);

    const ref = mirrorRefs[k];
    if (ref) {
      ripples.push({
        x: cx(ref.gx),
        y: cy(ref.gy),
        t: 0,
        dur: 0.44,
        maxR: 72,
        color: "gold"
      });
    }

    recompute(false);
  }

  function applyConfig(cfg, playSound = false) {
    activeCfg = cfg;
    const gen = generateEspelhosConfig(cfg.seed, cfg.nivel);
    EMITTER_Y = gen.emitterY;
    SPLITTER = gen.splitter;
    TARGETS = gen.targets;
    TARGET_KEYS = new Set(TARGETS.map(t => keyOf(t.x, t.y)));
    PILLARS = gen.pillars;
    MIRROR_COORDS = gen.mirrorCoords;
    INIT_STATE = gen.initState;
    HINTS = gen.hints;

    mirrors = { ...INIT_STATE };
    moves = 0;
    hintsShown = cfg.dica ? 1 : 0;
    won = false;
    prevSplitterLit = false;
    prevLitTargets = new Set();
    ripples.length = 0;

    for (const k of Object.keys(mirrorRefs)) delete mirrorRefs[k];
    for (const k of Object.keys(brazierRefs)) delete brazierRefs[k];
    for (const k of Object.keys(pillarRefs)) delete pillarRefs[k];

    initParticles();
    buildScene();
    const vBox = $("esp-victory");
    if (vBox) { vBox.hidden = true; vBox.replaceChildren(); }
    renderHints("esp-hints", "esp-hint", HINTS, hintsShown);
    if (playSound) foley.stoneThud();
    recompute(true);
  }

  function resetPuzzle() {
    applyConfig(activeCfg, true);
  }

  /* =========================================================================
     CANVAS 2D VOLUMETRIC LIGHTING, CAUSTICS, DUST MOTES & FIRELIGHT
     ========================================================================= */
  function distToSegment(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = vx * vx + vy * vy;
    if (lenSq < 0.001) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * vx + (py - y1) * vy) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
  }

  function stepMirrorAnimations(now) {
    for (const ref of Object.values(mirrorRefs)) {
      if (!ref.animStart) continue;
      const p = Math.min(1, (now - ref.animStart) / ref.animDur);
      // Tactile mechanical detent ease (slight spring settle at 90-degree stop)
      const ease = p < 1
        ? 1 - Math.pow(1 - p, 3) + Math.sin(p * Math.PI) * 0.055 * (1 - p)
        : 1;
      ref.curDeg = ref.fromDeg + (ref.toDeg - ref.fromDeg) * ease;
      ref.rotor.setAttribute("transform", `rotate(${ref.curDeg.toFixed(2)})`);
      if (p >= 1) {
        ref.curDeg = ref.toDeg;
        ref.animStart = 0;
        ref.rotor.setAttribute("transform", `rotate(${ref.toDeg})`);
      }
    }
  }

  function drawStarFlare(x, y, radius, alpha, rCol, gCol, bCol, rot = 0, points = 4) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    // Soft radial halo
    const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    rg.addColorStop(0, `rgba(255, 252, 232, ${alpha})`);
    rg.addColorStop(0.32, `rgba(${rCol}, ${gCol}, ${bCol}, ${alpha * 0.65})`);
    rg.addColorStop(1, `rgba(${rCol}, ${gCol}, ${bCol}, 0)`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Crisp caustic spikes
    ctx.strokeStyle = `rgba(255, 248, 224, ${alpha * 0.82})`;
    ctx.lineCap = "round";
    for (let i = 0; i < points; i++) {
      const a = (i / points) * Math.PI;
      const len = radius * (i % 2 === 0 ? 0.92 : 0.62);
      ctx.lineWidth = i % 2 === 0 ? 1.7 : 1.1;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(a) * len, -Math.sin(a) * len);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderCanvas(dt) {
    elapsed += dt;
    ctx.clearRect(0, 0, 960, 720);

    const breathe = 0.94 + 0.06 * Math.sin(elapsed * 2.3);
    const flickerA = 0.9 + 0.06 * Math.sin(elapsed * 9.7) + 0.04 * Math.sin(elapsed * 17.3);
    const flickerB = 0.9 + 0.06 * Math.cos(elapsed * 11.1) + 0.04 * Math.sin(elapsed * 19.4);

    // 1. Sun Aperture volumetric light shaft entering from left wall
    const ay = cy(EMITTER_Y);
    const apGrad = ctx.createRadialGradient(84, ay, 4, 128, ay, 130);
    apGrad.addColorStop(0, `rgba(255, 244, 198, ${(0.55 * breathe).toFixed(3)})`);
    apGrad.addColorStop(0.4, `rgba(246, 178, 66, ${(0.22 * breathe).toFixed(3)})`);
    apGrad.addColorStop(1, "rgba(220, 130, 24, 0)");
    ctx.fillStyle = apGrad;
    ctx.beginPath();
    ctx.moveTo(72, ay - 16);
    ctx.lineTo(215, ay - 62);
    ctx.lineTo(215, ay + 62);
    ctx.lineTo(72, ay + 16);
    ctx.closePath();
    ctx.fill();

    // 2. Warm ambient floor light pools along every active beam segment
    ctx.save();
    ctx.lineCap = "round";
    for (const seg of trace.segments) {
      // Wide bounced light pool across dark flagstones
      ctx.strokeStyle = seg.isSplit
        ? `rgba(240, 172, 68, ${(0.12 * breathe).toFixed(3)})`
        : `rgba(242, 160, 48, ${(0.14 * breathe).toFixed(3)})`;
      ctx.lineWidth = 48;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // Soft amber outer beam bloom
      ctx.strokeStyle = seg.isSplit
        ? `rgba(248, 192, 86, ${(0.28 * breathe).toFixed(3)})`
        : `rgba(244, 168, 52, ${(0.31 * breathe).toFixed(3)})`;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // Radiant gold mid-beam
      ctx.strokeStyle = `rgba(255, 222, 126, ${(0.64 * breathe).toFixed(3)})`;
      ctx.lineWidth = 7.2;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // Shimmering white-gold optical core filament
      ctx.strokeStyle = "rgba(255, 251, 232, 0.9)";
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // Subtle traveling light shimmer pulse along beam direction
      if (!prefersReducedMotion()) {
        const len = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
        if (len > 36) {
          const u = ((elapsed * 165) % (len + 90)) / (len + 90);
          const sx = seg.x1 + (seg.x2 - seg.x1) * u;
          const sy = seg.y1 + (seg.y2 - seg.y1) * u;
          const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 18);
          sg.addColorStop(0, "rgba(255, 253, 238, 0.45)");
          sg.addColorStop(1, "rgba(255, 212, 112, 0)");
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(sx, sy, 18, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();

    // 3. Reflection bounce caustic lens flares on hit mirrors
    for (const b of trace.bounces) {
      const floorPool = ctx.createRadialGradient(b.px, b.py, 4, b.px, b.py, 64);
      floorPool.addColorStop(0, `rgba(255, 226, 146, ${(0.36 * breathe).toFixed(3)})`);
      floorPool.addColorStop(0.55, `rgba(232, 152, 46, ${(0.12 * breathe).toFixed(3)})`);
      floorPool.addColorStop(1, "rgba(232, 152, 46, 0)");
      ctx.fillStyle = floorPool;
      ctx.beginPath();
      ctx.arc(b.px, b.py, 64, 0, Math.PI * 2);
      ctx.fill();

      const flareRot = (b.type === "/" ? -Math.PI / 4 : Math.PI / 4) + Math.sin(elapsed * 1.9) * 0.05;
      drawStarFlare(b.px, b.py, 26 * breathe, 0.88, 255, 210, 110, flareRot, 4);
    }

    // 4. Pillar & wall impact warm light splashes
    for (const hit of trace.pillarHits) {
      const hg = ctx.createRadialGradient(hit.px, hit.py, 1, hit.px, hit.py, 34);
      hg.addColorStop(0, "rgba(255, 244, 206, 0.78)");
      hg.addColorStop(0.4, "rgba(244, 172, 62, 0.34)");
      hg.addColorStop(1, "rgba(220, 134, 30, 0)");
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(hit.px, hit.py, 34, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const wh of trace.wallHits) {
      const wg = ctx.createRadialGradient(wh.px, wh.py, 1, wh.px, wh.py, 30);
      wg.addColorStop(0, "rgba(255, 238, 192, 0.65)");
      wg.addColorStop(0.5, "rgba(235, 162, 54, 0.24)");
      wg.addColorStop(1, "rgba(220, 130, 26, 0)");
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(wh.px, wh.py, 30, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Central Quartz Prism cyan-gold refraction star when lit
    const spx = cx(SPLITTER.x);
    const spy = cy(SPLITTER.y);
    if (trace.splitterLit) {
      const pg = ctx.createRadialGradient(spx, spy, 4, spx, spy, 84);
      pg.addColorStop(0, `rgba(255, 252, 230, ${(0.72 * breathe).toFixed(3)})`);
      pg.addColorStop(0.32, `rgba(130, 246, 228, ${(0.42 * breathe).toFixed(3)})`);
      pg.addColorStop(0.68, `rgba(245, 188, 76, ${(0.16 * breathe).toFixed(3)})`);
      pg.addColorStop(1, "rgba(80, 200, 190, 0)");
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(spx, spy, 84, 0, Math.PI * 2);
      ctx.fill();

      drawStarFlare(spx, spy, 38 * breathe, 0.94, 145, 250, 232, elapsed * 0.35, 6);
    } else {
      // Faint natural moonlit crystal glint even before struck
      const idleG = ctx.createRadialGradient(spx, spy, 2, spx, spy, 30);
      idleG.addColorStop(0, "rgba(155, 235, 225, 0.14)");
      idleG.addColorStop(1, "rgba(90, 190, 185, 0)");
      ctx.fillStyle = idleG;
      ctx.beginPath();
      ctx.arc(spx, spy, 30, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Solar Braziers: animated flickering firelight + embers (lit) OR faint curling smoke (unlit)
    TARGETS.forEach((t, ti) => {
      const k = keyOf(t.x, t.y);
      const bx = cx(t.x);
      const by = cy(t.y);
      const isLit = trace.litTargets.has(k);
      const flk = ti === 0 ? flickerA : flickerB;

      if (isLit) {
        // Wide warm firelight pool illuminating surrounding slate flagstones
        const poolR = 112 * flk;
        const fg = ctx.createRadialGradient(bx, by, 6, bx, by, poolR);
        fg.addColorStop(0, `rgba(255, 248, 212, ${(0.72 * flk).toFixed(3)})`);
        fg.addColorStop(0.26, `rgba(255, 166, 48, ${(0.48 * flk).toFixed(3)})`);
        fg.addColorStop(0.6, `rgba(218, 78, 16, ${(0.22 * flk).toFixed(3)})`);
        fg.addColorStop(1, "rgba(180, 46, 8, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(bx, by, poolR, 0, Math.PI * 2);
        ctx.fill();

        // Sculpted dancing flame tongues inside the bronze bowl
        const tongueCount = 5;
        for (let i = 0; i < tongueCount; i++) {
          const phase = elapsed * (7.2 + i * 1.4) + i * 1.7 + ti * 2.3;
          const ox = Math.sin(phase * 0.7) * 7.5 + (i - 2) * 3.6;
          const hgt = (16 + Math.sin(phase) * 5.5 + (i === 2 ? 7 : 0)) * flk;
          const wid = 7.5 + (i === 2 ? 3 : 0);

          const tg = ctx.createRadialGradient(bx + ox, by - hgt * 0.25, 1, bx + ox, by - hgt * 0.45, hgt);
          tg.addColorStop(0, "rgba(255, 253, 232, 0.85)");
          tg.addColorStop(0.45, "rgba(255, 186, 60, 0.55)");
          tg.addColorStop(1, "rgba(225, 76, 12, 0)");
          ctx.fillStyle = tg;
          ctx.beginPath();
          ctx.ellipse(bx + ox, by - hgt * 0.35, wid, hgt * 0.72, Math.sin(phase) * 0.14, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });

    // Rising glowing ember sparks on lit braziers
    for (const e of embers) {
      if (!trace.litTargets.has(e.targetKey)) continue;
      if (!prefersReducedMotion()) {
        e.age += dt;
        if (e.age >= e.life) resetEmber(e, Math.random, false);
        e.x += (e.vx + Math.sin(elapsed * 4.5 + e.phase) * e.sway) * dt;
        e.y += e.vy * dt;
      }
      const p = e.age / e.life;
      const alpha = Math.sin(p * Math.PI) * 0.92;
      const r = e.size * (1 - p * 0.45);
      const eg = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r * 3.2);
      eg.addColorStop(0, `rgba(255, 250, 224, ${alpha.toFixed(3)})`);
      eg.addColorStop(0.45, `rgba(255, 162, 46, ${(alpha * 0.65).toFixed(3)})`);
      eg.addColorStop(1, "rgba(220, 68, 12, 0)");
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(e.x, e.y, r * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle curling cold smoke wisps on unlit braziers
    for (const s of smokeWisps) {
      if (trace.litTargets.has(s.targetKey)) continue;
      if (!prefersReducedMotion()) {
        s.age += dt;
        if (s.age >= s.life) s.age = 0;
      }
      const p = s.age / s.life;
      const sx = s.bx + Math.sin(p * 4.2 + s.phase) * 9 + s.drift * p;
      const sy = s.by - p * 34;
      const alpha = Math.sin(p * Math.PI) * 0.11;
      const rad = s.size * (0.7 + p * 1.15);
      const smg = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
      smg.addColorStop(0, `rgba(175, 195, 205, ${alpha.toFixed(3)})`);
      smg.addColorStop(1, "rgba(120, 145, 155, 0)");
      ctx.fillStyle = smg;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. 36 Drifting dust motes (glimmer bright gold within 26px of any active beam!)
    const minX = X0 + 10;
    const maxX = X0 + COLS * CW - 10;
    const minY = Y0 + 10;
    const maxY = Y0 + ROWS * CH - 10;

    for (const m of dustMotes) {
      if (!prefersReducedMotion()) {
        m.x += (m.vx + Math.sin(elapsed * 0.55 + m.phase) * 2.6) * dt;
        m.y += (m.vy + Math.cos(elapsed * 0.48 + m.phase) * 2.2) * dt;
        if (m.x < minX) m.x = maxX;
        else if (m.x > maxX) m.x = minX;
        if (m.y < minY) m.y = maxY;
        else if (m.y > maxY) m.y = minY;
      }

      let minDist = Infinity;
      for (const seg of trace.segments) {
        const d = distToSegment(m.x, m.y, seg.x1, seg.y1, seg.x2, seg.y2);
        if (d < minDist) minDist = d;
      }

      let litBoost = 0;
      if (minDist < 26) {
        litBoost = Math.pow(1 - minDist / 26, 1.45);
      }

      // Also catch subtle golden glow near lit braziers or lit prism
      if (trace.splitterLit) {
        const ds = Math.hypot(m.x - spx, m.y - spy);
        if (ds < 52) litBoost = Math.max(litBoost, (1 - ds / 52) * 0.85);
      }
      for (const t of TARGETS) {
        if (!trace.litTargets.has(keyOf(t.x, t.y))) continue;
        const db = Math.hypot(m.x - cx(t.x), m.y - cy(t.y));
        if (db < 64) litBoost = Math.max(litBoost, (1 - db / 64) * 0.9);
      }

      const twinkle = 0.72 + 0.28 * Math.sin(elapsed * m.speed * 3.2 + m.phase);
      const alpha = (0.06 + litBoost * 0.88) * twinkle;
      const rad = m.r + litBoost * 2.1;

      if (litBoost > 0.08) {
        const mg = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, rad * 3.1);
        mg.addColorStop(0, `rgba(255, 250, 224, ${alpha.toFixed(3)})`);
        mg.addColorStop(0.42, `rgba(255, 206, 98, ${(alpha * 0.58).toFixed(3)})`);
        mg.addColorStop(1, "rgba(240, 165, 42, 0)");
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(m.x, m.y, rad * 3.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(218, 214, 198, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 8. Expanding golden click ripples & victory waves
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.t += dt;
      if (rp.t >= rp.dur) {
        ripples.splice(i, 1);
        continue;
      }
      const p = rp.t / rp.dur;
      const easeOut = 1 - Math.pow(1 - p, 3);
      const r = 20 + (rp.maxR - 20) * easeOut;
      const alpha = (1 - p) * (1 - p) * 0.72;

      ctx.save();
      ctx.lineWidth = Math.max(1.2, 3.6 * (1 - p));
      if (rp.color === "cyan") {
        ctx.strokeStyle = `rgba(148, 250, 232, ${alpha.toFixed(3)})`;
      } else if (rp.color === "fire") {
        ctx.strokeStyle = `rgba(255, 178, 64, ${alpha.toFixed(3)})`;
      } else {
        ctx.strokeStyle = `rgba(255, 224, 130, ${alpha.toFixed(3)})`;
      }
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function loop(ts) {
    if (!tabActive || document.hidden) {
      rafId = 0;
      return;
    }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    stepMirrorAnimations(ts);
    renderCanvas(dt);

    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (prefersReducedMotion()) {
      renderCanvas(0.016);
      return;
    }
    if (!rafId && tabActive && !document.hidden) {
      lastTs = 0;
      rafId = requestAnimationFrame(loop);
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopLoop();
    else if (tabActive) startLoop();
  });

  /* =========================================================================
     WIRE CONTROLS & INITIALIZE
     ========================================================================= */
  $("esp-hint").addEventListener("click", () => {
    if (hintsShown >= HINTS.length) return;
    hintsShown++;
    foley.paperLift();
    renderHints("esp-hints", "esp-hint", HINTS, hintsShown);
  });

  $("esp-reset").addEventListener("click", resetPuzzle);

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__.espelhos = (seed, nivel) => {
      const g = generateEspelhosConfig(seed, nivel);
      const sols = solveChamber(g.emitterY, g.splitter, g.targets, g.pillars, g.mirrorCoords);
      return { ok: sols.length === 1 && g.hints.length === 3, sig: `${g.emitterY}|${g.splitter.x},${g.splitter.y}${g.splitter.type}|${g.mirrorCoords.length}` };
    };
  }

  registerConfigHook("espelhos", cfg => applyConfig(cfg, false));

  applyConfig(getConfig("espelhos"), false);

  registerTabHook("espelhos", isActive => {
    tabActive = isActive;
    if (isActive) startLoop();
    else stopLoop();
  });
})();
