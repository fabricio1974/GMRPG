/* Puzzle 6 — As Pipas Ligadas (Masmorras · Vasos Comunicantes)
 * Astrolábio-grade museum diorama: heavy weathered-oak & riveted-iron framed
 * vaulted limestone wine cellar, real coopered oak barrels (pat-oak), forged
 * iron hoops with domed brass rivets, blown-crystal sight glasses with bolted
 * hammered-bronze flanges (pat-bronze) & dual brass caliper target clamps,
 * oxidized copper/verdigris conduits, sculpted rotating T-lever valves, and
 * synced Fólio do Tanoeiro wax seals & hammered-bronze valve console.
 */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook, registerConfigHook, getConfig, mulberry32, hashSeed } = CORE;

  const VW = 900;
  const VH = 616;
  const CAP = 12; // Internal liquid height capacity of every barrel (in units)
  const EPS = 0.06;
  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => Boolean(reducedMotionMQ && reducedMotionMQ.matches);

  /* ==================== EXACT COMMUNICATING-VESSELS PHYSICS ==================== */
  function equalizeComponent(depths, areas, bases, comp) {
    let totalVol = 0;
    for (const i of comp) totalVol += areas[i] * depths[i];
    if (totalVol <= 1e-9) {
      for (const i of comp) depths[i] = 0;
      return;
    }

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

  function stateKey(depths, openMask) {
    let s = String(openMask) + "|";
    for (let i = 0; i < depths.length; i++) {
      if (i) s += ",";
      s += Math.round(depths[i] * 40);
    }
    return s;
  }

  /* ==================== INDEPENDENT BFS SOLVER ==================== */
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

      const bases = new Array(n).fill(0);
      let elevatedIdx = -1;
      if (nivel === 3) {
        elevatedIdx = 1 + Math.floor(rng() * (n - 2));
        bases[elevatedIdx] = 3;
      }

      const initDepths = [];
      for (let i = 0; i < n; i++) {
        const choices = i === elevatedIdx ? [6, 8, 9, 10] : [1, 2, 3, 8, 9, 10, 11];
        initDepths.push(pick(choices));
      }
      const minD = Math.min(...initDepths);
      const maxD = Math.max(...initDepths);
      if (maxD - minD < 6) continue;

      const queue = [{ d: initDepths.slice(), m: 0, dist: 0, path: [] }];
      const seen = new Set([stateKey(initDepths, 0)]);
      const candidates = [];
      let qi = 0;
      // Vinho abaixo do degrau não atravessa a pipa elevada vazia: descarta arranjos em que isso apareceria
      let brokenColumn = false;
      while (qi < queue.length && seen.size < 1800) {
        const cur = queue[qi++];
        if (cur.dist >= minMoves && cur.dist <= maxMoves) {
          let changed = 0;
          let distinctLevels = new Set();
          for (let i = 0; i < n; i++) {
            if (Math.abs(cur.d[i] - initDepths[i]) >= 0.45) changed++;
            distinctLevels.add(Math.round((cur.d[i] + bases[i]) * 2));
          }
          if (changed >= Math.min(n, 3) && distinctLevels.size >= 2) {
            candidates.push({ targets: cur.d.slice(), dist: cur.dist, path: cur.path });
          }
        }
        if (cur.dist >= maxMoves) continue;
        for (let e = 0; e < pipes.length; e++) {
          const nm = cur.m ^ (1 << e);
          const opening = Boolean(nm & (1 << e));
          const nd = opening ? applyOpenValves(cur.d, areas, bases, pipes, nm) : cur.d;
          if (opening && elevatedIdx > 0 && nd[elevatedIdx] <= 0.001 &&
              (nm & (1 << (elevatedIdx - 1))) && (nm & (1 << elevatedIdx)) &&
              nd[elevatedIdx - 1] < bases[elevatedIdx] - 0.01) brokenColumn = true;
          const k = stateKey(nd, nm);
          if (seen.has(k)) continue;
          seen.add(k);
          queue.push({ d: nd, m: nm, dist: cur.dist + 1, path: cur.path.concat(e) });
        }
      }
      if (brokenColumn) continue;

      if (!candidates.length) continue;
      candidates.sort((a, b) => b.dist - a.dist);
      const topPool = candidates.slice(0, Math.min(8, candidates.length));
      const chosen = pick(topPool);

      const verifiedPath = solvePipasBFS(initDepths, chosen.targets, areas, bases, pipes, 0, 3200);
      if (!verifiedPath || verifiedPath.length < minMoves) continue;

      const firstValve = verifiedPath[0];
      const vPair = `${firstValve + 1} e ${firstValve + 2}`;
      const hints = [
        nivel === 3
          ? `Repare na pipa ${elevatedIdx + 1}, apoiada sobre o pedestal de cantaria: abrir o registro iguala a altura da superfície do vinho em relação ao chão da adega, não a quantidade dentro dela.`
          : nivel === 2
            ? "Observe a largura de cada pipa antes de abrir um registro: a pipa larga (4×) quase não desce, enquanto a pipa estreita (1×) sobe rapidamente."
            : "Compare o nível atual do vinho com a garra dourada de cada pipa. Abrir um registro iguala as pipas ligadas — e fechá-lo trava esse nível.",
        "Lembre-se de fechar um registro depois que o vinho estabilizar, antes de abrir outro vizinho: assim você preserva o nível de uma pipa enquanto ajusta as outras.",
        `Comece do estado inicial (ou toque em "Encher de novo") e abra primeiro o registro entre as pipas ${vPair}.`
      ];

      return { n, areas, bases, elevatedIdx, pipes, initDepths, targets: chosen.targets, optimalLen: verifiedPath.length, hints };
    }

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
        "Compare a altura atual do vinho com as garras de latão em cada tubo de vidro.",
        "Feche um registro depois de estabilizar para isolar aquela pipa antes de igualar o próximo par.",
        "Comece abrindo o registro entre as pipas 1 e 2."
      ]
    };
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

  const svg = $("pip-svg");
  const canvas = $("pip-canvas");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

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

  let barrelGeom = [];
  let valveGeom = [];
  let barrelRefs = [];
  let sealRefs = [];
  let valveBtnRefs = [];
  const pipeFlows = [];

  function computeLayout(p) {
    const n = p.n;
    const floorY = 516;
    const unitPx = 20.5; // 12 units = 246px sight-glass height
    const barrelH = CAP * unitPx + 28;
    const stepUnitPx = unitPx;

    // Strong unmistakable physical width contrast + generous breathing room for visible copper pipes!
    const widthForArea = a => {
      if (n <= 4) return 102;
      if (a === 1) return 54;
      if (a === 2) return 70;
      if (a === 3) return 86;
      return 104;
    };

    const widths = p.areas.map(widthForArea);
    const totalW = widths.reduce((s, v) => s + v, 0);
    // Keep barrels centered neatly inside the vaulted stone arch with wide visible conduit gaps!
    const availW = 738;
    const gap = Math.max(52, Math.min(82, (availW - totalW) / (n - 1)));
    const spanW = totalW + gap * (n - 1);
    let cursorX = (VW - spanW) / 2;

    barrelGeom = [];
    for (let i = 0; i < n; i++) {
      const w = widths[i];
      const cx = cursorX + w / 2;
      const yBot = floorY - p.bases[i] * stepUnitPx;
      const yTop = yBot - barrelH;
      const innerBot = yBot - 16;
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
      const x1 = ga.x + ga.w - 3;
      const x2 = gb.x + 3;
      const midX = (x1 + x2) / 2;
      const ya = ga.innerBot - 22;
      const yb = gb.innerBot - 22;
      // Stepped architectural pipe geometry when one barrel sits on stone plinth
      const isStepped = Math.abs(ya - yb) > 4;
      const vy = (ya + yb) / 2;
      return { e, a, b, x1, x2, midX, ya, yb, vy, isStepped };
    });
  }

  /* ==================== HELPER: SLOTTED BRASS SCREW RIVET ==================== */
  function addBrassRivet(parent, cx, cy, r = 4.2, angle = 32) {
    const g = sv("g", { transform: `translate(${cx.toFixed(1)}, ${cy.toFixed(1)})` }, parent);
    sv("circle", { cx: 0.7, cy: 1.1, r: r + 0.5, fill: "rgba(10,5,1,0.62)" }, g);
    sv("circle", { cx: 0, cy: 0, r, fill: "url(#pip-rivet-grad)", stroke: "#321a06", "stroke-width": "0.9" }, g);
    const rad = (angle * Math.PI) / 180;
    const dx = Math.cos(rad) * (r * 0.72);
    const dy = Math.sin(rad) * (r * 0.72);
    sv("line", {
      x1: (-dx).toFixed(1), y1: (-dy).toFixed(1),
      x2: dx.toFixed(1), y2: dy.toFixed(1),
      stroke: "#2d1604", "stroke-width": "1.15", "stroke-linecap": "round"
    }, g);
  }

  /* ==================== ASTROLÁBIO-GRADE WINE CELLAR DIORAMA ==================== */
  function buildScene() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);

    // Inner diorama clip (inside 22px weathered oak & iron shadowbox frame)
    const clip = sv("clipPath", { id: "pip-inner-clip" }, defs);
    sv("rect", { x: 22, y: 22, width: VW - 44, height: VH - 44, rx: 2 }, clip);

    // Subtle atmospheric depth vignette over painted vaulted alcove
    const cellarVig = sv("radialGradient", { id: "pip-vig", cx: "50%", cy: "48%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#341c0a", "stop-opacity": "0.02" }, cellarVig);
    sv("stop", { offset: "72%", "stop-color": "#110904", "stop-opacity": "0.28" }, cellarVig);
    sv("stop", { offset: "100%", "stop-color": "#060301", "stop-opacity": "0.68" }, cellarVig);

    // Cylindrical top-left candlelight chiaroscuro overlay over pat-oak barrel staves
    const oakCyl = sv("linearGradient", { id: "pip-oak-cyl", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#140802", "stop-opacity": "0.78" }, oakCyl);
    sv("stop", { offset: "18%", "stop-color": "#c98540", "stop-opacity": "0.24" }, oakCyl);
    sv("stop", { offset: "34%", "stop-color": "#ffcf86", "stop-opacity": "0.28" }, oakCyl);
    sv("stop", { offset: "58%", "stop-color": "#3a1c08", "stop-opacity": "0.26" }, oakCyl);
    sv("stop", { offset: "86%", "stop-color": "#120702", "stop-opacity": "0.68" }, oakCyl);
    sv("stop", { offset: "100%", "stop-color": "#080301", "stop-opacity": "0.86" }, oakCyl);

    // Vertical barrel belly shadow (top-lit rim + darker floor base)
    const oakVert = sv("linearGradient", { id: "pip-oak-vert", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#0e0602", "stop-opacity": "0.35" }, oakVert);
    sv("stop", { offset: "16%", "stop-color": "#ffda9e", "stop-opacity": "0.14" }, oakVert);
    sv("stop", { offset: "65%", "stop-color": "#180b03", "stop-opacity": "0.12" }, oakVert);
    sv("stop", { offset: "100%", "stop-color": "#070301", "stop-opacity": "0.58" }, oakVert);

    // Forged dark-iron hoop metallic gradient
    const ironGrad = sv("linearGradient", { id: "pip-iron", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#141210" }, ironGrad);
    sv("stop", { offset: "24%", "stop-color": "#5d564e" }, ironGrad);
    sv("stop", { offset: "38%", "stop-color": "#7b7266" }, ironGrad);
    sv("stop", { offset: "62%", "stop-color": "#34302c" }, ironGrad);
    sv("stop", { offset: "100%", "stop-color": "#0e0d0c" }, ironGrad);

    // Hammered bronze lighting glaze (matches Astrolábio ast-bronze-light)
    const bronzeLight = sv("linearGradient", { id: "pip-bronze-light", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2c6", "stop-opacity": "0.38" }, bronzeLight);
    sv("stop", { offset: "45%", "stop-color": "#a86c22", "stop-opacity": "0.08" }, bronzeLight);
    sv("stop", { offset: "100%", "stop-color": "#180c02", "stop-opacity": "0.58" }, bronzeLight);

    // Domed brass rivet gradient
    const rivetGrad = sv("radialGradient", { id: "pip-rivet-grad", cx: "32%", cy: "28%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2be" }, rivetGrad);
    sv("stop", { offset: "48%", "stop-color": "#c98b34" }, rivetGrad);
    sv("stop", { offset: "100%", "stop-color": "#502d08" }, rivetGrad);

    // Oxidized copper conduit pipe vertical cylinder shading
    const copperPipe = sv("linearGradient", { id: "pip-copper-pipe", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#45230d" }, copperPipe);
    sv("stop", { offset: "26%", "stop-color": "#e9aa62" }, copperPipe);
    sv("stop", { offset: "48%", "stop-color": "#b77131" }, copperPipe);
    sv("stop", { offset: "78%", "stop-color": "#693714" }, copperPipe);
    sv("stop", { offset: "100%", "stop-color": "#261105" }, copperPipe);

    // Deep luminous ruby-garnet wine column (real cellar wine with candlelight core!)
    const wineGrad = sv("linearGradient", { id: "pip-wine", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#2c0309" }, wineGrad);
    sv("stop", { offset: "26%", "stop-color": "#9b172c" }, wineGrad);
    sv("stop", { offset: "46%", "stop-color": "#c52840" }, wineGrad);
    sv("stop", { offset: "70%", "stop-color": "#6d0b1a" }, wineGrad);
    sv("stop", { offset: "100%", "stop-color": "#200206" }, wineGrad);

    // Blown-crystal sight-glass tubular sheen
    const glassGrad = sv("linearGradient", { id: "pip-glass", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffffff", "stop-opacity": "0.52" }, glassGrad);
    sv("stop", { offset: "18%", "stop-color": "#fff6df", "stop-opacity": "0.14" }, glassGrad);
    sv("stop", { offset: "52%", "stop-color": "#000000", "stop-opacity": "0.02" }, glassGrad);
    sv("stop", { offset: "84%", "stop-color": "#080402", "stop-opacity": "0.34" }, glassGrad);
    sv("stop", { offset: "100%", "stop-color": "#ffdfb0", "stop-opacity": "0.36" }, glassGrad);

    // Sculpted brass T-lever handle gradient (closed vs open)
    const leverClosed = sv("linearGradient", { id: "pip-lever-closed", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#e3ba6d" }, leverClosed);
    sv("stop", { offset: "50%", "stop-color": "#a8742a" }, leverClosed);
    sv("stop", { offset: "100%", "stop-color": "#4f310c" }, leverClosed);

    const leverOpen = sv("linearGradient", { id: "pip-lever-open", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff6cc" }, leverOpen);
    sv("stop", { offset: "45%", "stop-color": "#f3be54" }, leverOpen);
    sv("stop", { offset: "100%", "stop-color": "#945a14" }, leverOpen);

    // Carved ashlar stone plinth shading for Level 3 elevated barrel
    const stoneTop = sv("linearGradient", { id: "pip-stone-top", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#bfa985" }, stoneTop);
    sv("stop", { offset: "100%", "stop-color": "#7b684e" }, stoneTop);

    const stoneFace = sv("linearGradient", { id: "pip-stone-face", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#8c775a" }, stoneFace);
    sv("stop", { offset: "55%", "stop-color": "#61503c" }, stoneFace);
    sv("stop", { offset: "100%", "stop-color": "#382c1f" }, stoneFace);

    // Floor contact shadow radial gradient
    const floorSh = sv("radialGradient", { id: "pip-floor-sh", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#050201", "stop-opacity": "0.84" }, floorSh);
    sv("stop", { offset: "65%", "stop-color": "#090401", "stop-opacity": "0.48" }, floorSh);
    sv("stop", { offset: "100%", "stop-color": "#090401", "stop-opacity": "0" }, floorSh);

    // 1. INNER VAULTED STONE WINE CELLAR SCENE (clipped inside heavy shadowbox frame)
    const sceneG = sv("g", { "clip-path": "url(#pip-inner-clip)" }, svg);

    sv("image", {
      href: "./assets/puzzles-teste/bg-pipas-adega.jpg",
      x: 16, y: 18, width: VW - 32, height: VH - 36,
      preserveAspectRatio: "xMidYMid slice"
    }, sceneG);

    // Subtle chiaroscuro vignette + grounded shadow band along flagstones
    sv("rect", { x: 22, y: 22, width: VW - 44, height: VH - 44, fill: "url(#pip-vig)" }, sceneG);

    // 2. SCULPTED STONE ASHLAR MASONRY PLINTH (for Level 3 elevated barrel)
    const plinthLayer = sv("g", { id: "pip-plinth-layer" }, sceneG);
    barrelGeom.forEach(b => {
      if (b.base <= 0) return;
      const floorY = 516;
      const pw = b.w + 30;
      const px = b.cx - pw / 2;
      const py = b.yBot - 2;
      const ph = floorY - py + 4;
      const pg = sv("g", { filter: "url(#f-cast-shadow-deep)" }, plinthLayer);

      // Ground contact shadow under masonry pedestal
      sv("ellipse", { cx: b.cx + 4, cy: floorY + 6, rx: pw * 0.58, ry: 12, fill: "url(#pip-floor-sh)" }, pg);

      // Main chiseled limestone block body (overlaying bronze patina multiply grain for stone pitting)
      sv("rect", { x: px, y: py, width: pw, height: ph, rx: 3, fill: "url(#pip-stone-face)", stroke: "#281f15", "stroke-width": "2" }, pg);
      sv("rect", { x: px, y: py, width: pw, height: ph, rx: 3, fill: "url(#pat-bronze)", opacity: "0.22" }, pg);

      // Horizontal ashlar stone mortar courses & vertical block joints
      const midY = py + ph * 0.54;
      sv("line", { x1: px + 2, y1: midY, x2: px + pw - 2, y2: midY, stroke: "#221910", "stroke-width": "2.2" }, pg);
      sv("line", { x1: px + 2, y1: midY + 1.8, x2: px + pw - 2, y2: midY + 1.8, stroke: "rgba(230,204,160,0.22)", "stroke-width": "1" }, pg);
      sv("line", { x1: b.cx - pw * 0.16, y1: py + 12, x2: b.cx - pw * 0.16, y2: midY, stroke: "#221910", "stroke-width": "1.8" }, pg);
      sv("line", { x1: b.cx + pw * 0.22, y1: midY, x2: b.cx + pw * 0.22, y2: py + ph - 2, stroke: "#221910", "stroke-width": "1.8" }, pg);

      // Overhanging beveled stone cap slab
      sv("rect", { x: px - 5, y: py - 5, width: pw + 10, height: 13, rx: 2, fill: "url(#pip-stone-top)", stroke: "#2d2318", "stroke-width": "1.6" }, pg);
      sv("line", { x1: px - 3, y1: py - 3.5, x2: px + pw + 3, y2: py - 3.5, stroke: "rgba(255,238,200,0.48)", "stroke-width": "1.3" }, pg);
      // Deep shadow cast beneath cap overhang
      sv("rect", { x: px, y: py + 8, width: pw, height: 5, fill: "rgba(12,7,3,0.48)" }, pg);
    });

    // 3. OXIDIZED COPPER & BRONZE CONNECTING CONDUIT PIPES (with elbow fittings & bolted barrel flanges!)
    const pipesLayer = sv("g", { id: "pip-pipes-layer" }, sceneG);
    valveGeom.forEach(v => {
      const pg = sv("g", { filter: "url(#f-cast-shadow)" }, pipesLayer);
      let dPath;
      if (v.isStepped) {
        // Crisp 90-degree architectural copper elbow descending from elevated barrel
        const elbowX = v.midX;
        const r = 10;
        const dirY = v.yb > v.ya ? 1 : -1;
        dPath = `M ${v.x1 - 4},${v.ya} L ${elbowX - r},${v.ya} Q ${elbowX},${v.ya} ${elbowX},${v.ya + dirY * r} L ${elbowX},${v.yb - dirY * r} Q ${elbowX},${v.yb} ${elbowX + r},${v.yb} L ${v.x2 + 4},${v.yb}`;
      } else {
        dPath = `M ${v.x1 - 4},${v.ya} L ${v.x2 + 4},${v.yb}`;
      }

      // Dark outer forged pipe border
      sv("path", { d: dPath, fill: "none", stroke: "#1c0e05", "stroke-width": "19", "stroke-linecap": "round", "stroke-linejoin": "round" }, pg);
      // Warm copper-bronze tubular body
      sv("path", { d: dPath, fill: "none", stroke: "url(#pip-copper-pipe)", "stroke-width": "14", "stroke-linecap": "round", "stroke-linejoin": "round" }, pg);
      // Subtle oxidized verdigris patina glint along underside
      sv("path", { d: dPath, fill: "none", stroke: "url(#pat-verdigris)", "stroke-width": "13", opacity: "0.26", "stroke-linecap": "round", "stroke-linejoin": "round" }, pg);
      // Upper candlelight metallic specular highlight
      sv("path", { d: dPath, fill: "none", stroke: "rgba(255,234,186,0.42)", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, pg);

      // Luminous ruby-amber live flow vein (visible inside copper conduit when valve is OPEN!)
      const flowVein = sv("path", {
        d: dPath, fill: "none", stroke: "#ff6e54", "stroke-width": "6.5",
        "stroke-dasharray": "12 6", "stroke-linecap": "round", "stroke-linejoin": "round",
        opacity: "0", filter: "url(#f-gold-glow)"
      }, pg);
      const flowCore = sv("path", {
        d: dPath, fill: "none", stroke: "#ffe6a8", "stroke-width": "2.2",
        "stroke-dasharray": "12 6", "stroke-linecap": "round", "stroke-linejoin": "round",
        opacity: "0"
      }, pg);
      v.flowVein = flowVein;
      v.flowCore = flowCore;
      v.dPath = dPath;

      // Bolted hammered-bronze wall-entry collar flanges at both barrel sockets
      [[v.x1, v.ya], [v.x2, v.yb]].forEach(([fx, fy]) => {
        sv("rect", {
          x: fx - 6, y: fy - 14, width: 12, height: 28, rx: 3,
          fill: "url(#pat-bronze)", stroke: "#2b1606", "stroke-width": "1.6"
        }, pg);
        sv("rect", {
          x: fx - 6, y: fy - 14, width: 12, height: 28, rx: 3,
          fill: "url(#pip-bronze-light)"
        }, pg);
        addBrassRivet(pg, fx, fy - 9, 2.2, 20);
        addBrassRivet(pg, fx, fy + 9, 2.2, -30);
      });
    });

    // 4. REAL COOPERED AGED-OAK BARRELS (pat-oak) + IRON HOOPS + BLOWN-CRYSTAL SIGHT GLASS + BRASS CALIPER CLAMPS
    const barrelsLayer = sv("g", { id: "pip-barrels-layer" }, sceneG);
    barrelRefs = [];

    barrelGeom.forEach((b, idx) => {
      const g = sv("g", { class: "pip-barrel" }, barrelsLayer);

      // Deep ambient-occlusion contact shadow grounding barrel onto flagstones / stone plinth
      sv("ellipse", { cx: b.cx + 5, cy: b.yBot + 5, rx: b.w * 0.56, ry: 11, fill: "url(#pip-floor-sh)" }, g);

      // Curved coopered barrel silhouette (bulging belly ~9% wider at midpoint)
      const bulge = Math.max(7, b.w * 0.105);
      const xL = b.x;
      const xR = b.x + b.w;
      const yT = b.yTop;
      const yB = b.yBot;
      const midY = (yT + yB) / 2;

      const barrelPath = `
        M ${xL + 4},${yT + 4}
        Q ${b.cx},${yT - 7} ${xR - 4},${yT + 4}
        C ${xR + bulge},${yT + b.h * 0.28} ${xR + bulge},${yB - b.h * 0.28} ${xR - 4},${yB - 4}
        Q ${b.cx},${yB + 8} ${xL + 4},${yB - 4}
        C ${xL - bulge},${yB - b.h * 0.28} ${xL - bulge},${yT + b.h * 0.28} ${xL + 4},${yT + 4} Z
      `;

      // Clip path per barrel so pat-oak, stave seams & iron hoops conform tightly to belly curve
      const bClipId = `pip-bclip-${idx}`;
      const bClip = sv("clipPath", { id: bClipId }, defs);
      sv("path", { d: barrelPath }, bClip);

      // Outer drop shadow + real painted coopered aged oak texture fill (pat-oak)!
      const bodyG = sv("g", { filter: "url(#f-cast-shadow)" }, g);
      sv("path", { d: barrelPath, fill: "url(#pat-oak)", stroke: "#180b03", "stroke-width": "2.4" }, bodyG);

      // Cylindrical candlelight shading + stave seams inside barrel silhouette
      const shadedG = sv("g", { "clip-path": `url(#${bClipId})` }, g);
      sv("path", { d: barrelPath, fill: "url(#pip-oak-cyl)" }, shadedG);
      sv("path", { d: barrelPath, fill: "url(#pip-oak-vert)" }, shadedG);

      // Curved coopered oak stave grooves following barrel bulge
      const staveCount = Math.max(4, Math.round(b.w / 14));
      for (let s = 1; s < staveCount; s++) {
        const frac = s / staveCount;
        const off = (frac - 0.5) * 2; // -1..1
        const sxTop = xL + frac * b.w;
        const sxMid = b.cx + off * (b.w * 0.5 + bulge * 0.84);
        sv("path", {
          d: `M ${sxTop.toFixed(1)},${yT} Q ${sxMid.toFixed(1)},${midY.toFixed(1)} ${sxTop.toFixed(1)},${yB}`,
          fill: "none", stroke: "rgba(14,6,2,0.52)", "stroke-width": "1.35"
        }, shadedG);
        sv("path", {
          d: `M ${(sxTop + 1.4).toFixed(1)},${yT} Q ${(sxMid + 1.4).toFixed(1)},${midY.toFixed(1)} ${(sxTop + 1.4).toFixed(1)},${yB}`,
          fill: "none", stroke: "rgba(255,214,154,0.12)", "stroke-width": "0.9"
        }, shadedG);
      }

      // Recessed top oak chime rim & dark barrel head lid
      sv("ellipse", {
        cx: b.cx, cy: yT + 4, rx: b.w * 0.45, ry: 7.5,
        fill: "#221106", stroke: "#69411e", "stroke-width": "1.6"
      }, g);
      sv("ellipse", {
        cx: b.cx, cy: yT + 4.8, rx: b.w * 0.36, ry: 4.5,
        fill: "#140903", stroke: "rgba(218,162,92,0.22)", "stroke-width": "0.9"
      }, g);

      // 4 Forged dark-iron cooper hoops with cast shadow on oak & domed brass rivets
      [0.10, 0.29, 0.71, 0.90].forEach(frac => {
        const hy = yT + b.h * frac;
        const bellyFactor = Math.sin(frac * Math.PI);
        const hw = b.w + bulge * 1.56 * bellyFactor;
        const hx = b.cx - hw / 2;
        const curveSag = 5 + bellyFactor * 2.5;
        // Shadow cast by iron hoop onto oak staves below
        sv("path", {
          d: `M ${hx.toFixed(1)},${(hy + 4).toFixed(1)} Q ${b.cx.toFixed(1)},${(hy + curveSag + 5).toFixed(1)} ${(hx + hw).toFixed(1)},${(hy + 4).toFixed(1)}`,
          fill: "none", stroke: "rgba(8,3,1,0.68)", "stroke-width": "7"
        }, shadedG);
        // Forged iron band
        sv("path", {
          d: `M ${hx.toFixed(1)},${hy.toFixed(1)} Q ${b.cx.toFixed(1)},${(hy + curveSag).toFixed(1)} ${(hx + hw).toFixed(1)},${hy.toFixed(1)}`,
          fill: "none", stroke: "url(#pip-iron)", "stroke-width": "9.5"
        }, shadedG);
        // Metallic upper highlight edge
        sv("path", {
          d: `M ${(hx + 4).toFixed(1)},${(hy - 3).toFixed(1)} Q ${b.cx.toFixed(1)},${(hy + curveSag - 3).toFixed(1)} ${(hx + hw - 4).toFixed(1)},${(hy - 3).toFixed(1)}`,
          fill: "none", stroke: "rgba(255,228,184,0.26)", "stroke-width": "1.2"
        }, shadedG);
        // Domed brass rivets flanking the sight-glass channel
        const rOff = Math.max(18, hw * 0.34);
        addBrassRivet(g, b.cx - rOff, hy + curveSag * 0.42, 2.5, 25);
        addBrassRivet(g, b.cx + rOff, hy + curveSag * 0.42, 2.5, -20);
      });

      // Barrel outer crisp rim shadow stroke
      sv("path", { d: barrelPath, fill: "none", stroke: "#120802", "stroke-width": "2" }, g);

      // BLOWN-CRYSTAL SIGHT-GLASS COLUMN + BOLTED HAMMERED-BRONZE FLANGES
      const gw = Math.min(26, Math.max(21, b.w * 0.31));
      const gx = b.cx - gw / 2;
      const gTop = b.innerTop - 4;
      const gH = CAP * b.unitPx + 8;

      // Dark recessed oak housing channel behind glass tube
      sv("rect", {
        x: gx - 5, y: gTop - 5, width: gw + 10, height: gH + 10, rx: 7,
        fill: "#120803", stroke: "#4f3216", "stroke-width": "1.6"
      }, g);

      // Inner crystal glass bore background
      sv("rect", { x: gx, y: gTop, width: gw, height: gH, rx: 4, fill: "#1a110e" }, g);

      // Outer burnished-gold bezel halo ONLY (NO opaque fog inside empty glass above the wine!)
      const matchGlow = sv("rect", {
        x: gx - 5.5, y: gTop - 5.5, width: gw + 11, height: gH + 11, rx: 7.5,
        fill: "none", stroke: "#ffe496", "stroke-width": "2.6",
        opacity: "0", filter: "url(#f-gold-glow)"
      }, g);

      // Clip path inside crystal glass tube for ruby wine column
      const gClipId = `pip-gclip-${idx}`;
      const gClip = sv("clipPath", { id: gClipId }, defs);
      sv("rect", { x: gx + 1, y: gTop + 1, width: gw - 2, height: gH - 2, rx: 3 }, gClip);

      const wineG = sv("g", { "clip-path": `url(#${gClipId})` }, g);
      const wineRect = sv("rect", {
        x: gx, y: b.innerBot, width: gw, height: 0,
        fill: "url(#pip-wine)"
      }, wineG);
      // Curved luminous ruby-rose meniscus ellipse at top of wine column
      const meniscusEllipse = sv("ellipse", {
        cx: b.cx, cy: b.innerBot, rx: gw * 0.48, ry: 3.6,
        fill: "#f8768c", stroke: "#ffd8e0", "stroke-width": "0.9", opacity: "0"
      }, wineG);

      // Etched hairline graduation ticks on glass (every 2 units)
      for (let u = 2; u < CAP; u += 2) {
        const ty = b.innerBot - u * b.unitPx;
        sv("line", {
          x1: gx + 2, y1: ty.toFixed(1), x2: gx + (u % 4 === 0 ? 7 : 5), y2: ty.toFixed(1),
          stroke: "rgba(255,232,196,0.38)", "stroke-width": "1"
        }, g);
      }

      // Blown-glass specular reflection overlay + outer crystal rim
      sv("rect", {
        x: gx, y: gTop, width: gw, height: gH, rx: 4,
        fill: "url(#pip-glass)", stroke: "#9c743d", "stroke-width": "1.2",
        "pointer-events": "none"
      }, g);
      // Crisp bright glass highlight streak on left wall
      sv("rect", {
        x: gx + 3, y: gTop + 4, width: 2.5, height: gH - 8, rx: 1.2,
        fill: "rgba(255,250,236,0.34)", "pointer-events": "none"
      }, g);

      // Top & bottom bolted hammered-bronze collar flanges (pat-bronze + rivets!)
      [gTop - 9, gTop + gH - 3].forEach(fy => {
        sv("rect", {
          x: gx - 9, y: fy, width: gw + 18, height: 12, rx: 3,
          fill: "url(#pat-bronze)", stroke: "#281405", "stroke-width": "1.5"
        }, g);
        sv("rect", {
          x: gx - 9, y: fy, width: gw + 18, height: 12, rx: 3,
          fill: "url(#pip-bronze-light)"
        }, g);
        addBrassRivet(g, gx - 4.5, fy + 6, 2.0, 15);
        addBrassRivet(g, gx + gw + 4.5, fy + 6, 2.0, -35);
      });

      // UNMISTAKABLE BOLTED BRASS CALIPER TARGET CLAMP (+18% presence for crisp 360px legibility!)
      const targetY = b.innerBot - puzzle.targets[idx] * b.unitPx;
      const clampG = sv("g", { transform: `translate(0, ${targetY.toFixed(1)})` }, g);

      // Luminous golden target hairline across the crystal tube (high contrast over dark glass & ruby wine)
      sv("line", {
        x1: gx - 3, y1: 0, x2: gx + gw + 3, y2: 0,
        stroke: "#160902", "stroke-width": "4.8"
      }, clampG);
      const clampLine = sv("line", {
        x1: gx - 2, y1: 0, x2: gx + gw + 2, y2: 0,
        stroke: "#fff0ae", "stroke-width": "2.6", "stroke-dasharray": "4.5 2"
      }, clampG);

      // Left & right bolder sculpted brass triangular pointer jaws biting into the target line!
      const jawL = sv("polygon", {
        points: `${gx - 18},-8.5 ${gx - 1.5},0 ${gx - 18},8.5 ${gx - 13.5},0`,
        fill: "#f5cd70", stroke: "#1c0c02", "stroke-width": "1.8",
        filter: "url(#f-cast-shadow)"
      }, clampG);
      const jawR = sv("polygon", {
        points: `${gx + gw + 18},-8.5 ${gx + gw + 1.5},0 ${gx + gw + 18},8.5 ${gx + gw + 13.5},0`,
        fill: "#f5cd70", stroke: "#1c0c02", "stroke-width": "1.8",
        filter: "url(#f-cast-shadow)"
      }, clampG);

      // RIVETED HAMMERED-BRONZE TOP BARREL MEDALLION (1..6) — lights up warm gold when matched!
      const medG = sv("g", { transform: `translate(${b.cx.toFixed(1)}, ${(b.yTop - 22).toFixed(1)})`, filter: "url(#f-cast-shadow)" }, g);
      const medRing = sv("circle", {
        cx: 0, cy: 0, r: 16.5,
        fill: "url(#pat-bronze)", stroke: "#2b1605", "stroke-width": "2"
      }, medG);
      sv("circle", { cx: 0, cy: 0, r: 16.5, fill: "url(#pip-bronze-light)" }, medG);
      const medInner = sv("circle", {
        cx: 0, cy: 0, r: 12.8,
        fill: "#261507", stroke: "#dfaa52", "stroke-width": "1.4"
      }, medG);
      const numLbl = sv("text", {
        x: 0, y: 6, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "18", "font-weight": "700",
        fill: "#ffebc0"
      }, medG);
      numLbl.textContent = String(idx + 1);

      // RIVETED HAMMERED-BRONZE CAPACITY PLAQUE AT BASE (1×..4× — never floating white text!)
      const plY = 548;
      const plW = 46;
      const plH = 24;
      const plG = sv("g", { transform: `translate(${b.cx.toFixed(1)}, ${plY})`, filter: "url(#f-cast-shadow)" }, g);
      sv("rect", {
        x: -plW / 2, y: -plH / 2, width: plW, height: plH, rx: 3.5,
        fill: "url(#pat-bronze)", stroke: "#241204", "stroke-width": "1.6"
      }, plG);
      sv("rect", {
        x: -plW / 2, y: -plH / 2, width: plW, height: plH, rx: 3.5,
        fill: "url(#pip-bronze-light)"
      }, plG);
      sv("rect", {
        x: -plW / 2 + 2.5, y: -plH / 2 + 2.5, width: plW - 5, height: plH - 5, rx: 2,
        fill: "none", stroke: "rgba(42,22,6,0.55)", "stroke-width": "0.9"
      }, plG);
      addBrassRivet(plG, -plW / 2 + 5.5, 0, 1.8, 30);
      addBrassRivet(plG, plW / 2 - 5.5, 0, 1.8, -20);
      const capTag = sv("text", {
        x: 0, y: 5.5, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "15", "font-weight": "700",
        fill: "#1f0f03"
      }, plG);
      capTag.textContent = puzzle.n === 4 ? "1×" : `${b.area}×`;

      barrelRefs.push({
        wineRect, meniscusEllipse, matchGlow, clampLine, jawL, jawR,
        medRing, medInner, numLbl,
        gx, gw, innerBot: b.innerBot, unitPx: b.unitPx
      });
    });

    // 5. SCULPTED HAMMERED-BRONZE IN-SCENE T-LEVER VALVES (ZERO ugly [x] squares!)
    const valvesLayer = sv("g", { id: "pip-valves-layer" }, sceneG);
    valveGeom.forEach(v => {
      const vx = v.midX;
      const vy = v.vy;
      const vg = sv("g", {
        transform: `translate(${vx.toFixed(1)}, ${vy.toFixed(1)})`,
        cursor: "pointer",
        tabindex: "0",
        role: "button",
        "aria-label": `Registro entre pipa ${v.a + 1} e pipa ${v.b + 1} — fechado`
      }, valvesLayer);

      // Generous invisible touch target around pipe valve
      sv("circle", { cx: 0, cy: 0, r: 46, fill: "transparent" }, vg);

      // Contained warm amber-gold rim glow (strictly stays inside the gap between barrels — never inflates!)
      const glowEl = sv("circle", {
        cx: 0, cy: 0, r: 19.5,
        fill: "rgba(255,204,96,0.16)", stroke: "#ffe494", "stroke-width": "2.2",
        opacity: "0", filter: "url(#f-gold-glow)"
      }, vg);

      // Sculpted hammered-bronze valve housing collar (realistic physical diameter, never inflates!)
      const housingG = sv("g", { filter: "url(#f-cast-shadow)" }, vg);
      sv("circle", {
        cx: 0, cy: 0, r: 16.5,
        fill: "url(#pat-bronze)", stroke: "#231104", "stroke-width": "2"
      }, housingG);
      sv("circle", { cx: 0, cy: 0, r: 16.5, fill: "url(#pip-bronze-light)" }, housingG);
      sv("circle", {
        cx: 0, cy: 0, r: 11.8,
        fill: "#201106", stroke: "#b77e32", "stroke-width": "1.2"
      }, housingG);

      // Rotating forged brass T-lever handle:
      // 0° = VERTICAL (blocks pipe crosswise = CLOSED)
      // 90° = HORIZONTAL (aligns along pipe = OPEN!) — fits cleanly between barrels without overlap!
      const wheelG = sv("g", { style: "transition: transform 240ms cubic-bezier(.22,1.25,.36,1)" }, vg);
      const leverBar = sv("rect", {
        x: -4.2, y: -21, width: 8.4, height: 42, rx: 4,
        fill: "url(#pip-lever-closed)", stroke: "#241103", "stroke-width": "1.6",
        filter: "url(#f-cast-shadow)"
      }, wheelG);
      // Forged brass end-knobs on both tips of the T-lever
      sv("circle", { cx: 0, cy: -18.5, r: 4.8, fill: "url(#pip-rivet-grad)", stroke: "#241103", "stroke-width": "1.2" }, wheelG);
      sv("circle", { cx: 0, cy: 18.5, r: 4.8, fill: "url(#pip-rivet-grad)", stroke: "#241103", "stroke-width": "1.2" }, wheelG);
      // Central brass spindle nut
      sv("circle", { cx: 0, cy: 0, r: 6.5, fill: "url(#pip-rivet-grad)", stroke: "#241103", "stroke-width": "1.4" }, wheelG);
      sv("circle", { cx: 0, cy: 0, r: 2.6, fill: "#381e06" }, wheelG);

      const activate = () => toggleValve(v.e);
      vg.addEventListener("click", activate);
      vg.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); activate(); }
      });

      v.rootEl = vg;
      v.wheelG = wheelG;
      v.leverBar = leverBar;
      v.glowEl = glowEl;
      v.vx = vx;
      v.vy = vy;
    });

    // 6. HEAVY WEATHERED-OAK & RIVETED-IRON MUSEUM SHADOWBOX FRAME (matches Astrolábio wooden frame!)
    const frameG = sv("g", { id: "pip-museum-frame", "pointer-events": "none" }, svg);
    // 4 mitered oak border planks textured with real pat-oak
    const fw = 22;
    const frameRects = [
      { x: 0, y: 0, w: VW, h: fw },
      { x: 0, y: VH - fw, w: VW, h: fw },
      { x: 0, y: fw, w: fw, h: VH - fw * 2 },
      { x: VW - fw, y: fw, w: fw, h: VH - fw * 2 }
    ];
    frameRects.forEach(fr => {
      sv("rect", { x: fr.x, y: fr.y, width: fr.w, height: fr.h, fill: "url(#pat-oak)" }, frameG);
      sv("rect", { x: fr.x, y: fr.y, width: fr.w, height: fr.h, fill: "rgba(38,20,7,0.34)" }, frameG);
    });
    // Outer beveled edge & inner shadowbox rabbet recess
    sv("rect", { x: 1, y: 1, width: VW - 2, height: VH - 2, fill: "none", stroke: "#8a5c2a", "stroke-width": "2" }, frameG);
    sv("rect", { x: fw, y: fw, width: VW - fw * 2, height: VH - fw * 2, fill: "none", stroke: "#0c0602", "stroke-width": "3.5" }, frameG);
    sv("rect", { x: fw - 2, y: fw - 2, width: VW - fw * 2 + 4, height: VH - fw * 2 + 4, fill: "none", stroke: "rgba(232,184,110,0.32)", "stroke-width": "1.1" }, frameG);

    // 4 Corner forged iron brackets with slotted brass screws
    const corners = [
      { x: 0, y: 0, sx: 1, sy: 1 },
      { x: VW, y: 0, sx: -1, sy: 1 },
      { x: 0, y: VH, sx: 1, sy: -1 },
      { x: VW, y: VH, sx: -1, sy: -1 }
    ];
    corners.forEach(c => {
      const cg = sv("g", { transform: `translate(${c.x}, ${c.y}) scale(${c.sx}, ${c.sy})` }, frameG);
      sv("path", {
        d: "M 0,0 L 66,0 L 66,22 L 22,22 L 22,66 L 0,66 Z",
        fill: "#26211c", stroke: "#0e0b09", "stroke-width": "1.6"
      }, cg);
      sv("path", {
        d: "M 2,2 L 64,2 L 64,20 L 20,20 L 20,64 L 2,64 Z",
        fill: "url(#pat-bronze)", opacity: "0.34"
      }, cg);
      sv("path", {
        d: "M 3,3 L 62,3 M 3,3 L 3,62",
        fill: "none", stroke: "rgba(255,224,168,0.28)", "stroke-width": "1.2"
      }, cg);
      addBrassRivet(cg, 11, 11, 3.8, 35);
      addBrassRivet(cg, 48, 11, 3.4, -20);
      addBrassRivet(cg, 11, 48, 3.4, 65);
    });
    // Mid-rail brass rivets along top & bottom frame planks (authentic museum box joinery)
    [VW * 0.34, VW * 0.66].forEach(rx => {
      addBrassRivet(frameG, rx, 11, 3.2, 18);
      addBrassRivet(frameG, rx, VH - 11, 3.2, -32);
    });
  }

  /* ==================== FÓLIO DO TANOEIRO (WAX SEALS + BRONZE MANIFOLD) ==================== */
  function buildFolioControls() {
    const r2 = $("pip-rule-2");
    if (r2) {
      if (puzzle.n === 4) {
        r2.innerHTML = "<strong>II. Pares Iguais:</strong> Todas as quatro pipas têm a mesma largura (<strong>1×</strong>); feche uma torneira antes de igualar o próximo par.";
      } else if (puzzle.elevatedIdx >= 0) {
        r2.innerHTML = `<strong>II. Largura &amp; Degrau:</strong> A pipa <strong>${puzzle.elevatedIdx + 1}</strong> está sobre o degrau de pedra — o vinho sempre iguala pela altura absoluta do chão.`;
      } else {
        r2.innerHTML = "<strong>II. Capacidade:</strong> Pipa larga (<strong>4×</strong>) quase não desce; pipa estreita (<strong>1×</strong>) sobe rápido.";
      }
    }

    // 1. Embossed 3D Wax Seals Row (1..N) — properly append DOM children!
    const sealsBox = $("pip-seals");
    sealRefs = [];
    if (sealsBox) {
      sealsBox.replaceChildren();
      sealsBox.style.setProperty("--pip-cols", String(puzzle.n));
      for (let i = 0; i < puzzle.n; i++) {
        const capTxt = puzzle.n === 4 ? "1×" : `${puzzle.areas[i]}×`;
        const numSpan = h("span", {}, String(i + 1));
        const chkEl = h("span", { class: "seal-chk" }, "✓");
        const disc = h("div", { class: "pip-seal-disc" });
        disc.append(numSpan, chkEl);
        const lbl = h("span", { class: "pip-seal-lbl" }, puzzle.elevatedIdx === i ? `${capTxt} ▲` : capTxt);
        const item = h("div", { class: "pip-seal-item", title: `Pipa ${i + 1} (${capTxt})` });
        item.append(disc, lbl);
        sealsBox.appendChild(item);
        sealRefs.push({ item, chkEl });
      }
    }

    // 2. Forged Antique Bronze Valve Manifold Console (1–2 .. 5–6, every button >= 48x58px!)
    const grid = $("pip-valves-ui");
    valveBtnRefs = [];
    if (grid) {
      grid.replaceChildren();
      grid.style.setProperty("--pip-vcols", String(puzzle.pipes.length));
      puzzle.pipes.forEach(([a, b], e) => {
        const leverSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        leverSvg.setAttribute("viewBox", "-18 -18 36 36");
        leverSvg.setAttribute("class", "pv-lever");
        leverSvg.setAttribute("aria-hidden", "true");
        sv("circle", { cx: 0, cy: 0, r: 12, fill: "rgba(18,10,4,0.68)", stroke: "#d9a24c", "stroke-width": "1.6" }, leverSvg);
        sv("rect", { x: -3.2, y: -15, width: 6.4, height: 30, rx: 3, fill: "#f7d486", stroke: "#281404", "stroke-width": "1.3" }, leverSvg);
        sv("circle", { cx: 0, cy: 0, r: 4.2, fill: "#fff0be", stroke: "#281404", "stroke-width": "1.1" }, leverSvg);

        const lblEl = h("span", { class: "pv-lbl" }, `${a + 1}–${b + 1}`);
        const stEl = h("span", { class: "pv-st" }, "Fech.");
        const btn = h("button", {
          type: "button",
          class: "pip-valve-btn",
          "data-v": String(e),
          "aria-pressed": "false",
          "aria-label": `Registro ${a + 1}–${b + 1} — fechado`,
          onclick: () => toggleValve(e)
        });
        btn.append(leverSvg, lblEl, stEl);
        grid.appendChild(btn);
        valveBtnRefs.push({ btn, stEl, a, b });
      });
    }
  }

  /* ==================== INTERACTION & ANIMATION ==================== */
  function syncBarrelVisuals() {
    for (let i = 0; i < puzzle.n; i++) {
      const ref = barrelRefs[i];
      if (!ref) continue;
      const d = Math.max(0, Math.min(CAP, visDepths[i]));
      const hPx = d * ref.unitPx;
      const topY = ref.innerBot - hPx;
      ref.wineRect.setAttribute("y", topY.toFixed(1));
      ref.wineRect.setAttribute("height", hPx.toFixed(1));
      ref.meniscusEllipse.setAttribute("cy", topY.toFixed(1));
      ref.meniscusEllipse.setAttribute("opacity", d > 0.08 ? "0.92" : "0");

      const matched = Math.abs(curDepths[i] - puzzle.targets[i]) <= EPS && Math.abs(visDepths[i] - curDepths[i]) < 0.14;
      ref.matchGlow.setAttribute("opacity", matched ? "0.95" : "0");
      ref.jawL.setAttribute("fill", matched ? "#fff3b8" : "#ecc268");
      ref.jawR.setAttribute("fill", matched ? "#fff3b8" : "#ecc268");
      ref.clampLine.setAttribute("stroke", matched ? "#fff8d4" : "#ffea9e");
      ref.medInner.setAttribute("fill", matched ? "#d99d34" : "#261507");
      ref.medInner.setAttribute("stroke", matched ? "#fff2be" : "#dfaa52");
      ref.numLbl.setAttribute("fill", matched ? "#241103" : "#ffebc0");

      const seal = sealRefs[i];
      if (seal) {
        seal.item.classList.toggle("matched", matched);
      }
    }
  }

  function syncValveVisuals() {
    valveGeom.forEach((v, idx) => {
      const isOpen = Boolean(openMask & (1 << v.e));
      v.wheelG.setAttribute("transform", isOpen ? "rotate(90)" : "rotate(0)");
      v.leverBar.setAttribute("fill", isOpen ? "url(#pip-lever-open)" : "url(#pip-lever-closed)");
      v.glowEl.setAttribute("opacity", isOpen ? "0.9" : "0");
      v.flowVein.setAttribute("opacity", isOpen ? "0.92" : "0");
      v.flowCore.setAttribute("opacity", isOpen ? "0.78" : "0");
      v.rootEl.setAttribute("aria-label", `Registro entre pipa ${v.a + 1} e pipa ${v.b + 1} — ${isOpen ? "aberto" : "fechado"}`);

      const ui = valveBtnRefs[idx];
      if (ui) {
        ui.btn.classList.toggle("open", isOpen);
        ui.btn.setAttribute("aria-pressed", String(isOpen));
        ui.btn.setAttribute("aria-label", `Registro ${ui.a + 1}–${ui.b + 1} — ${isOpen ? "aberto" : "fechado"}`);
        ui.stEl.textContent = isOpen ? "Aberto" : "Fech.";
      }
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
      const v = valveGeom[e];
      const deltaA = curDepths[v.a] - prevDepths[v.a];
      if (Math.abs(deltaA) > 0.05) {
        for (let k = 0; k < 6; k++) {
          pipeFlows.push({
            e,
            dir: deltaA < 0 ? 1 : -1,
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
      setStatus("pip-status", "ok", "Todas as pipas estabilizaram exatamente nas garras douradas — a adega está equilibrada!");
      renderVictory(
        "pip-victory",
        "pipas",
        "Pipas Niveladas na Marca!",
        `Em ${moves} ${moves === 1 ? "toque" : "toques"}, você equalizou os vasos comunicantes respeitando a largura e o degrau de cada pipa até o vinho parar em todas as marcas.`,
        resetPuzzle,
        { touches: moves, hints: hintsShown }
      );
      return;
    }

    if (justOpened != null) {
      const v = valveGeom[valveIdx];
      if (justOpened) {
        setStatus("pip-status", "info", `Registro ${v.a + 1}–${v.b + 1} aberto: o vinho se equilibra na mesma altura. Toque de novo para fechar e travar o nível.`);
      } else {
        setStatus("pip-status", "info", `Registro ${v.a + 1}–${v.b + 1} fechado. ${matchedCount} de ${puzzle.n} pipas na marca.`);
      }
    } else {
      setStatus("pip-status", "info", "Gire um registro na cena ou no console de bronze para igualar as pipas vizinhas. Feche para travar o nível.");
    }
  }

  function drawCanvas(dt) {
    ctx.clearRect(0, 0, VW, VH);
    elapsed += dt;

    // 1. Subtle warm candle-sconce glow aligned exactly with the twin wall sconces in bg-pipas-adega.jpg
    const flk = 0.88 + 0.08 * Math.sin(elapsed * 6.2) + 0.04 * Math.sin(elapsed * 12.7);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    [[78, 102], [VW - 78, 102]].forEach(([sx, sy], idx) => {
      const f = flk + Math.sin(elapsed * 7.8 + idx * 2.4) * 0.05;
      const g = ctx.createRadialGradient(sx, sy, 3, sx, sy, 74 * f);
      g.addColorStop(0, `rgba(255,222,138,${(0.24 * f).toFixed(3)})`);
      g.addColorStop(0.48, `rgba(232,148,48,${(0.09 * f).toFixed(3)})`);
      g.addColorStop(1, "rgba(200,90,20,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, 74 * f, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // 2. Animated ruby-gold liquid surge pulses traveling along open conduits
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
      const a = Math.sin(pf.t * Math.PI) * 0.88;
      ctx.fillStyle = `rgba(255,198,130,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function tick(ts) {
    if (!tabActive) { rafId = 0; return; }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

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
    buildFolioControls();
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

  // Fixed button ID binding (puzzles-teste.html uses #pip-reset)
  const btnRefill = $("pip-reset") || $("pip-refill");
  if (btnRefill) btnRefill.addEventListener("click", resetPuzzle);

  const btnHint = $("pip-hint");
  if (btnHint) {
    btnHint.addEventListener("click", () => {
      if (hintsShown >= puzzle.hints.length) return;
      hintsShown++;
      foley.paperLift();
      const liveHints = puzzle.hints.slice();
      if (hintsShown === 3 && !won) {
        const livePath = solvePipasBFS(curDepths, puzzle.targets, puzzle.areas, puzzle.bases, puzzle.pipes, openMask, 2400);
        if (livePath && livePath.length > 0) {
          const e = livePath[0];
          const isOpen = Boolean(openMask & (1 << e));
          liveHints[2] = `${isOpen ? "Feche" : "Abra"} agora o registro entre as pipas ${e + 1} e ${e + 2} (faltam ${livePath.length} ${livePath.length === 1 ? "passo" : "passos"}).`;
        } else {
          liveHints[2] = `Deste estado atual não dá mais para alcançar todas as marcas. Toque em "Encher de novo" e comece abrindo o registro entre as pipas ${puzzle.hints[2].match(/\d+ e \d+/)?.[0] || "1 e 2"}.`;
        }
      }
      renderHints("pip-hints", "pip-hint", liveHints, hintsShown);
    });
  }

  registerConfigHook("pipas", cfg => applyConfig(cfg, false));
  applyConfig(getConfig("pipas"), false);

  registerTabHook("pipas", isActive => {
    tabActive = isActive;
    if (isActive) startLoop();
    else stopLoop();
  });
})();
