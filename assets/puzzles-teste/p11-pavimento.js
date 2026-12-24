(() => {
  "use strict";

  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, isTabActive, registerTabHook } = CORE;

  const svg = $("pav-svg");
  const canvas = $("pav-canvas");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

  /* =========================================================================
     MATHEMATICAL INVARIANTS (VERIFIED UNIQUE HAMILTONIAN PATH — 18 TILES)
     ========================================================================= */
  const COLS = 5;
  const ROWS = 4;
  const X0 = 130;
  const Y0 = 76;
  const CW = 140;
  const CH = 122;
  const TILE_W = 126;
  const TILE_H = 108;
  const PAD_X = (CW - TILE_W) / 2; // 7
  const PAD_Y = (CH - TILE_H) / 2; // 7

  const keyOf = (c, r) => `${c},${r}`;
  const cx = c => X0 + (c + 0.5) * CW;
  const cy = r => Y0 + (r + 0.5) * CH;
  const tx = c => X0 + c * CW + PAD_X;
  const ty = r => Y0 + r * CH + PAD_Y;

  const VOIDS = new Set(["2,0", "2,3"]);
  const START = { c: 0, r: 0 };
  const END = { c: 4, r: 3 };
  const START_KEY = keyOf(START.c, START.r);
  const END_KEY = keyOf(END.c, END.r);
  const TOTAL_TILES = COLS * ROWS - VOIDS.size; // 18

  // Verified unique Hamiltonian path from (0,0) to (4,3) across all 18 intact tiles
  const UNIQUE_SOLUTION = [
    [0, 0], [1, 0], [1, 1], [0, 1], [0, 2], [0, 3],
    [1, 3], [1, 2], [2, 2], [2, 1], [3, 1], [3, 0],
    [4, 0], [4, 1], [4, 2], [3, 2], [3, 3], [4, 3]
  ];

  const HINTS = [
    "Os dois abismos na coluna central estreitam o pavimento numa ponte de apenas duas lajes. Preencha primeiro todas as 8 lajes da ala esquerda antes de cruzar o centro — do contrário não haverá volta.",
    "Na ala esquerda, avance à direita (1,0), desça um (1,1), volte à borda esquerda (0,1) e desça até o canto inferior esquerdo (0,3); depois contorne para cima por (1,3) e (1,2), entrando na ponte central pela laje inferior (2,2) e subindo a (2,1).",
    "Saindo da ponte para a ala direita em (3,1), suba ao topo (3,0), desça pela borda direita por (4,0) → (4,1) → (4,2), recue à esquerda em (3,2), desça a (3,3) e entre no Santuário (4,3) como a 18ª e última laje."
  ];

  const reducedMotionQuery = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => Boolean(reducedMotionQuery && reducedMotionQuery.matches);

  /* =========================================================================
     SEEDED PRNG (DETERMINISTIC STONE CRACKS, RUBBLE & DUST)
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

  /* =========================================================================
     STATE
     ========================================================================= */
  let path = [{ c: START.c, r: START.r }];
  let visitedSet = new Set([START_KEY]);
  let hintsShown = 0;
  let won = false;

  // Pointer drag state
  let dragging = false;
  let activePointerId = null;
  let startedOnHead = false;
  let dragMoved = false;
  let lastPointerKey = null;

  // Persistent SVG node references (no full rebuilds on interaction)
  const tileRefs = new Map(); // key -> refs
  let conduitShadow = null;
  let conduitAura = null;
  let conduitGold = null;
  let conduitCore = null;
  let conduitNodesGroup = null;
  let headMarker = null;
  let sanctumRefs = null;
  let startRefs = null;

  // Canvas2D animation & particle state
  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  const dustMotes = [];
  const sparks = [];
  const ripples = [];
  const torchPools = [
    { x: 64, y: 54, phase: 0.3 },
    { x: 896, y: 54, phase: 1.9 },
    { x: 64, y: 586, phase: 3.7 },
    { x: 896, y: 586, phase: 5.1 }
  ];

  function isValidCell(c, r) {
    return c >= 0 && c < COLS && r >= 0 && r < ROWS && !VOIDS.has(keyOf(c, r));
  }

  function isAdjacent(a, b) {
    return Math.abs(a.c - b.c) + Math.abs(a.r - b.r) === 1;
  }

  function currentHead() {
    return path[path.length - 1];
  }

  function isStandingEarlyAtEnd() {
    const h = currentHead();
    return !won && h.c === END.c && h.r === END.r && path.length < TOTAL_TILES;
  }

  function getValidNextKeys() {
    if (won || isStandingEarlyAtEnd()) return new Set();
    const h = currentHead();
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const out = new Set();
    for (const [dc, dr] of dirs) {
      const nc = h.c + dc;
      const nr = h.r + dr;
      if (isValidCell(nc, nr) && !visitedSet.has(keyOf(nc, nr))) {
        out.add(keyOf(nc, nr));
      }
    }
    return out;
  }

  /* =========================================================================
     CANVAS2D PARTICLE ENGINE (MOLTEN GOLD EMBERS & TRAIL AURA)
     ========================================================================= */
  function initDustMotes() {
    const rnd = mulberry32(11082026);
    dustMotes.length = 0;
    for (let i = 0; i < 32; i++) {
      dustMotes.push({
        x: 60 + rnd() * 840,
        y: 40 + rnd() * 560,
        vx: (rnd() - 0.5) * 7,
        vy: -(2.5 + rnd() * 5.5),
        r: 0.9 + rnd() * 1.5,
        phase: rnd() * Math.PI * 2,
        speed: 0.8 + rnd() * 1.4,
        warm: rnd() > 0.35
      });
    }
  }

  function spawnStepBurst(c, r, intensity = 1) {
    const bx = cx(c);
    const by = cy(r);
    ripples.push({
      x: bx,
      y: by,
      t: 0,
      dur: 0.52 * (intensity > 1 ? 1.45 : 1),
      maxR: (intensity > 1 ? 82 : 58),
      color: intensity < 0 ? "rgba(214, 128, 72," : "rgba(255, 212, 118,"
    });

    const count = intensity > 1 ? 26 : intensity < 0 ? 7 : 13;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (intensity > 1 ? 30 : 16) + Math.random() * (intensity > 1 ? 66 : 38);
      sparks.push({
        x: bx + (Math.random() - 0.5) * 34,
        y: by + (Math.random() - 0.5) * 26,
        vx: Math.cos(ang) * spd * 0.72,
        vy: Math.sin(ang) * spd * 0.48 - (22 + Math.random() * 34),
        age: 0,
        life: 0.55 + Math.random() * 0.75,
        size: (intensity > 1 ? 1.8 : 1.2) + Math.random() * 2.0,
        sway: (Math.random() - 0.5) * 24,
        phase: Math.random() * Math.PI * 2,
        hue: intensity < 0 ? 18 : 38 + Math.random() * 14
      });
    }
  }

  function spawnVictoryCascade() {
    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      const bx = cx(p.c);
      const by = cy(p.r);
      for (let k = 0; k < 5; k++) {
        sparks.push({
          x: bx + (Math.random() - 0.5) * 58,
          y: by + (Math.random() - 0.5) * 44,
          vx: (Math.random() - 0.5) * 28,
          vy: -(24 + Math.random() * 48),
          age: -i * 0.035,
          life: 1.0 + Math.random() * 0.9,
          size: 1.6 + Math.random() * 2.2,
          sway: (Math.random() - 0.5) * 26,
          phase: Math.random() * Math.PI * 2,
          hue: 40 + Math.random() * 14
        });
      }
    }
    spawnStepBurst(END.c, END.r, 1.8);
  }

  function renderCanvas(dt) {
    ctx.clearRect(0, 0, 960, 640);
    const reduced = prefersReducedMotion();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // 1. Subtle flickering corner torchlight pools
    for (const tp of torchPools) {
      const flick = reduced ? 1 : 0.88 + 0.12 * Math.sin(elapsed * 3.1 + tp.phase) * Math.cos(elapsed * 5.7 + tp.phase * 1.4);
      const g = ctx.createRadialGradient(tp.x, tp.y, 4, tp.x, tp.y, 138 * flick);
      g.addColorStop(0, `rgba(255, 166, 72, ${(0.16 * flick).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(210, 102, 34, ${(0.06 * flick).toFixed(3)})`);
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, 140, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Luminous pulsing molten-gold aura along the active stepped path
    if (path.length >= 1) {
      const pulse = reduced ? 1 : 0.86 + 0.14 * Math.sin(elapsed * 2.6);
      const progressRatio = path.length / TOTAL_TILES;

      if (path.length >= 2) {
        // Soft wide molten glow ribbon
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(cx(path[0].c), cy(path[0].r));
        for (let i = 1; i < path.length; i++) {
          ctx.lineTo(cx(path[i].c), cy(path[i].r));
        }
        ctx.strokeStyle = `rgba(246, 174, 58, ${((0.14 + 0.08 * progressRatio) * pulse).toFixed(3)})`;
        ctx.lineWidth = 28;
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 224, 136, ${((0.18 + 0.1 * progressRatio) * pulse).toFixed(3)})`;
        ctx.lineWidth = 10;
        ctx.stroke();

        // Traveling golden light pulse gliding along the stepped conduit
        if (!reduced) {
          const totalSegs = path.length - 1;
          const speed = won ? 3.2 : 2.1;
          const headT = (elapsed * speed) % (totalSegs + 1.4);
          const pulses = won ? [headT, (headT + (totalSegs + 1.4) * 0.5) % (totalSegs + 1.4)] : [headT];

          for (const pt of pulses) {
            if (pt <= totalSegs) {
              const segIdx = Math.min(totalSegs - 1, Math.floor(pt));
              const frac = pt - segIdx;
              const p0 = path[segIdx];
              const p1 = path[segIdx + 1];
              const px = cx(p0.c) + (cx(p1.c) - cx(p0.c)) * frac;
              const py = cy(p0.r) + (cy(p1.r) - cy(p0.r)) * frac;
              const pg = ctx.createRadialGradient(px, py, 2, px, py, 34);
              pg.addColorStop(0, "rgba(255, 248, 212, 0.58)");
              pg.addColorStop(0.42, "rgba(248, 186, 68, 0.25)");
              pg.addColorStop(1, "rgba(248, 186, 68, 0)");
              ctx.fillStyle = pg;
              ctx.beginPath();
              ctx.arc(px, py, 34, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      // Active head tile radiant aura
      const head = currentHead();
      const hx = cx(head.c);
      const hy = cy(head.r);
      const earlyWarn = isStandingEarlyAtEnd();
      const hg = ctx.createRadialGradient(hx, hy, 8, hx, hy, 64 * pulse);
      if (earlyWarn) {
        hg.addColorStop(0, "rgba(232, 96, 56, 0.34)");
        hg.addColorStop(0.55, "rgba(186, 64, 34, 0.12)");
        hg.addColorStop(1, "rgba(0, 0, 0, 0)");
      } else {
        hg.addColorStop(0, "rgba(255, 232, 152, 0.32)");
        hg.addColorStop(0.55, "rgba(238, 162, 48, 0.12)");
        hg.addColorStop(1, "rgba(0, 0, 0, 0)");
      }
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(hx, hy, 66, 0, Math.PI * 2);
      ctx.fill();

      // When 17 tiles are stepped and adjacent to Sanctum, illuminate the Sanctum beacon!
      if (!won && path.length === TOTAL_TILES - 1 && isAdjacent(head, END)) {
        const sx = cx(END.c);
        const sy = cy(END.r);
        const sb = reduced ? 1 : 0.8 + 0.2 * Math.sin(elapsed * 4.4);
        const sg = ctx.createRadialGradient(sx, sy, 10, sx, sy, 78 * sb);
        sg.addColorStop(0, "rgba(255, 244, 186, 0.45)");
        sg.addColorStop(0.45, "rgba(242, 180, 62, 0.22)");
        sg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sx, sy, 80, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Ambient micro-sparks occasionally rising from lit golden tiles
    if (!reduced && path.length >= 2 && Math.random() < dt * (won ? 14 : 4 + path.length * 0.35)) {
      const pick = path[Math.floor(Math.random() * path.length)];
      sparks.push({
        x: cx(pick.c) + (Math.random() - 0.5) * 76,
        y: cy(pick.r) + (Math.random() - 0.5) * 60,
        vx: (Math.random() - 0.5) * 10,
        vy: -(14 + Math.random() * 22),
        age: 0,
        life: 0.75 + Math.random() * 0.85,
        size: 1.0 + Math.random() * 1.4,
        sway: (Math.random() - 0.5) * 18,
        phase: Math.random() * Math.PI * 2,
        hue: 40 + Math.random() * 12
      });
    }

    // 4. Expanding pressure-plate ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.t += dt;
      if (rp.t >= rp.dur) {
        ripples.splice(i, 1);
        continue;
      }
      const u = rp.t / rp.dur;
      const ease = 1 - Math.pow(1 - u, 3);
      const radius = 14 + ease * rp.maxR;
      const alpha = (1 - u) * 0.52;
      ctx.strokeStyle = `${rp.color}${alpha.toFixed(3)})`;
      ctx.lineWidth = 2.6 * (1 - u * 0.6);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5. Rising molten-gold sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.age += dt;
      if (sp.age < 0) continue;
      if (sp.age >= sp.life) {
        sparks.splice(i, 1);
        continue;
      }
      if (!reduced) {
        sp.x += (sp.vx + Math.sin(elapsed * 4 + sp.phase) * sp.sway * 0.35) * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 1 - Math.min(0.9, dt * 1.4);
      }
      const u = sp.age / sp.life;
      const alpha = u < 0.18 ? u / 0.18 : Math.pow(1 - (u - 0.18) / 0.82, 1.5);
      const sz = sp.size * (1 - u * 0.45);
      ctx.fillStyle = `hsla(${sp.hue}, 96%, ${76 - u * 18}%, ${(alpha * 0.9).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, Math.max(0.5, sz), 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Floating Minoan chamber dust motes
    for (const m of dustMotes) {
      if (!reduced) {
        m.x += (m.vx + Math.sin(elapsed * 0.6 + m.phase) * 3.5) * dt;
        m.y += m.vy * dt;
        if (m.y < 30) { m.y = 610; m.x = 60 + Math.random() * 840; }
        if (m.x < 40) m.x = 920;
        if (m.x > 920) m.x = 40;
      }
      const tw = 0.24 + 0.28 * Math.sin(elapsed * m.speed + m.phase);
      ctx.fillStyle = m.warm
        ? `rgba(252, 214, 144, ${Math.max(0.06, tw).toFixed(3)})`
        : `rgba(232, 174, 118, ${Math.max(0.05, tw * 0.8).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function tick(ts) {
    if (!tabActive) {
      rafId = 0;
      return;
    }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    elapsed += dt;
    renderCanvas(dt);
    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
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
  }

  /* =========================================================================
     SVG ARTISAN SCENE CONSTRUCTION (MINOAN LABYRINTH SANCTUARY FLOOR)
     ========================================================================= */
  function buildDefs() {
    const defs = sv("defs", {}, svg);

    // Scoped SVG CSS for tactile depression, pulsing adjacent border & head beacon
    const styleEl = sv("style", {}, defs);
    styleEl.textContent = `
      .pav-tile { cursor: pointer; outline: none; }
      .pav-slab-body {
        transition: transform 150ms cubic-bezier(.22, 1, .36, 1);
      }
      .pav-tile.visited .pav-slab-body {
        transform: translate(0px, 2.6px);
      }
      .pav-tile.avail:hover .pav-slab-body {
        transform: translate(0px, -1.2px);
      }
      .pav-inlay-lit {
        opacity: 0;
        transition: opacity 200ms ease;
      }
      .pav-tile.visited .pav-inlay-lit {
        opacity: 1;
      }
      .pav-slab-lip {
        transition: opacity 150ms ease;
      }
      .pav-tile.visited .pav-slab-lip {
        opacity: 0.32;
      }
      .pav-avail-ring {
        opacity: 0;
        transition: opacity 180ms ease;
      }
      .pav-tile.avail .pav-avail-ring {
        opacity: 1;
        animation: pavAvailPulse 1.75s ease-in-out infinite;
      }
      .pav-tile.sanctum-ready .pav-avail-ring {
        opacity: 1;
        animation: pavSanctumBeacon 1.15s ease-in-out infinite;
      }
      .pav-tile.early-warn .pav-warn-ring {
        opacity: 1;
        animation: pavWarnPulse 1.25s ease-in-out infinite;
      }
      .pav-warn-ring {
        opacity: 0;
        transition: opacity 180ms ease;
      }
      .pav-step-num {
        opacity: 0;
        transition: opacity 180ms ease;
      }
      .pav-tile.visited .pav-step-num {
        opacity: 1;
      }
      .pav-head-spin {
        animation: pavHeadRotate 16s linear infinite;
      }
      @keyframes pavAvailPulse {
        0%, 100% { stroke-opacity: 0.52; }
        50% { stroke-opacity: 1; }
      }
      @keyframes pavSanctumBeacon {
        0%, 100% { stroke-opacity: 0.72; stroke-width: 3.4; }
        50% { stroke-opacity: 1; stroke-width: 5.2; }
      }
      @keyframes pavWarnPulse {
        0%, 100% { stroke-opacity: 0.55; }
        50% { stroke-opacity: 1; }
      }
      @keyframes pavHeadRotate {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      @media (prefers-reduced-motion: reduce) {
        .pav-tile.avail .pav-avail-ring,
        .pav-tile.sanctum-ready .pav-avail-ring,
        .pav-tile.early-warn .pav-warn-ring,
        .pav-head-spin { animation: none !important; }
      }
    `;

    // Warm Terracotta-Amber Crete Minoan color grade for camara-espelhos.jpg
    const minoanFlt = sv("filter", { id: "pav-minoan-grade", x: "0%", y: "0%", width: "100%", height: "100%" }, defs);
    sv("feColorMatrix", {
      type: "matrix",
      values: [
        "1.18  0.22  0.04  0  0.04",
        "0.24  0.76  0.06  0 -0.01",
        "0.08  0.14  0.42  0 -0.04",
        "0     0     0     1  0"
      ].join(" ")
    }, minoanFlt);

    // Subtle procedural sandstone grain overlay pattern
    const grainFlt = sv("filter", { id: "pav-stone-grain", x: "0%", y: "0%", width: "100%", height: "100%" }, defs);
    sv("feTurbulence", { type: "fractalNoise", baseFrequency: "0.65", numOctaves: "3", seed: "19", result: "n" }, grainFlt);
    sv("feColorMatrix", { type: "saturate", values: "0.25", in: "n", result: "g" }, grainFlt);
    sv("feComponentTransfer", { in: "g", result: "a" }, grainFlt);
    sv("feFuncA", { type: "linear", slope: "0.14" }, grainFlt.lastChild);
    sv("feBlend", { in: "SourceGraphic", in2: "a", mode: "multiply" }, grainFlt);

    // Molten gold bloom filter
    const moltenFlt = sv("filter", { id: "pav-molten-glow", x: "-45%", y: "-45%", width: "190%", height: "190%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "4.2", result: "b1" }, moltenFlt);
    sv("feGaussianBlur", { stdDeviation: "1.6", result: "b2" }, moltenFlt);
    const mrg = sv("feMerge", {}, moltenFlt);
    sv("feMergeNode", { in: "b1" }, mrg);
    sv("feMergeNode", { in: "b2" }, mrg);
    sv("feMergeNode", { in: "SourceGraphic" }, mrg);

    // Warm tile cast shadow
    const tileSh = sv("filter", { id: "pav-slab-shadow", x: "-14%", y: "-14%", width: "132%", height: "136%" }, defs);
    sv("feDropShadow", { dx: "2", dy: "5", stdDeviation: "3.2", "flood-color": "#140903", "flood-opacity": "0.68" }, tileSh);

    // Chasm inner shadow
    const chasmSh = sv("filter", { id: "pav-chasm-shadow", x: "-20%", y: "-20%", width: "140%", height: "140%" }, defs);
    sv("feDropShadow", { dx: "0", dy: "4", stdDeviation: "5", "flood-color": "#050201", "flood-opacity": "0.88" }, chasmSh);

    // Warm sanctuary radial vignette
    const vig = sv("radialGradient", { id: "pav-vignette", cx: "50%", cy: "48%", r: "66%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#6e3b16", "stop-opacity": "0.08" }, vig);
    sv("stop", { offset: "58%", "stop-color": "#261207", "stop-opacity": "0.34" }, vig);
    sv("stop", { offset: "100%", "stop-color": "#0d0603", "stop-opacity": "0.82" }, vig);

    // Carved Minoan sanctuary border stone
    const frameGrad = sv("linearGradient", { id: "pav-frame-stone", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#5c3f29" }, frameGrad);
    sv("stop", { offset: "45%", "stop-color": "#3f2a1b" }, frameGrad);
    sv("stop", { offset: "100%", "stop-color": "#27180f" }, frameGrad);

    // Recessed floor mortar bed
    const bedGrad = sv("linearGradient", { id: "pav-floor-bed", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#1a0e07" }, bedGrad);
    sv("stop", { offset: "50%", "stop-color": "#23140b" }, bedGrad);
    sv("stop", { offset: "100%", "stop-color": "#150b05" }, bedGrad);

    // Unvisited weathered ivory-sandstone slab
    const slabUnlit = sv("linearGradient", { id: "pav-slab-unlit", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#dfd0b4" }, slabUnlit);
    sv("stop", { offset: "48%", "stop-color": "#c9b38f" }, slabUnlit);
    sv("stop", { offset: "100%", "stop-color": "#a98e68" }, slabUnlit);

    // Visited warm gilded-terracotta sandstone slab
    const slabLit = sv("linearGradient", { id: "pav-slab-lit", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#d9b478" }, slabLit);
    sv("stop", { offset: "45%", "stop-color": "#ba8a48" }, slabLit);
    sv("stop", { offset: "100%", "stop-color": "#8f5d28" }, slabLit);

    // Special Start / End bronze-washed alabaster slab
    const slabSpecial = sv("linearGradient", { id: "pav-slab-special", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#e5d4b2" }, slabSpecial);
    sv("stop", { offset: "55%", "stop-color": "#c8a774" }, slabSpecial);
    sv("stop", { offset: "100%", "stop-color": "#9b7644" }, slabSpecial);

    // Chasm abyss radial gradient
    const abyssGrad = sv("radialGradient", { id: "pav-chasm-abyss", cx: "50%", cy: "52%", r: "56%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#040201" }, abyssGrad);
    sv("stop", { offset: "62%", "stop-color": "#0d0704" }, abyssGrad);
    sv("stop", { offset: "100%", "stop-color": "#26160d" }, abyssGrad);

    // Broken limestone cliff bevel gradient
    const cliffGrad = sv("linearGradient", { id: "pav-cliff-stone", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#8c6f52" }, cliffGrad);
    sv("stop", { offset: "50%", "stop-color": "#58402d" }, cliffGrad);
    sv("stop", { offset: "100%", "stop-color": "#2c1d13" }, cliffGrad);

    // Bronze pressure stud radial gradient
    const studGrad = sv("radialGradient", { id: "pav-bronze-stud", cx: "36%", cy: "30%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ebd094" }, studGrad);
    sv("stop", { offset: "45%", "stop-color": "#b47c34" }, studGrad);
    sv("stop", { offset: "85%", "stop-color": "#6c4316" }, studGrad);
    sv("stop", { offset: "100%", "stop-color": "#3d2409" }, studGrad);

    // Ignited molten-gold stud radial gradient
    const studLit = sv("radialGradient", { id: "pav-stud-lit", cx: "38%", cy: "32%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff8d6" }, studLit);
    sv("stop", { offset: "38%", "stop-color": "#ffd268" }, studLit);
    sv("stop", { offset: "78%", "stop-color": "#d48422" }, studLit);
    sv("stop", { offset: "100%", "stop-color": "#7b400e" }, studLit);

    // Molten gold linear stroke for inlays & conduit
    const goldStroke = sv("linearGradient", { id: "pav-gold-stroke", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2b6" }, goldStroke);
    sv("stop", { offset: "45%", "stop-color": "#f6be4e" }, goldStroke);
    sv("stop", { offset: "100%", "stop-color": "#d87d1c" }, goldStroke);

    // Verdigris Sanctum seal enamel (sealed state)
    const verdGrad = sv("radialGradient", { id: "pav-verdigris-enamel", cx: "38%", cy: "32%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#89c5b4" }, verdGrad);
    sv("stop", { offset: "58%", "stop-color": "#457b6e" }, verdGrad);
    sv("stop", { offset: "100%", "stop-color": "#1e3d37" }, verdGrad);
  }

  /* Helper: Greek-key (meander) frieze segment path */
  function buildMeanderFriezePath(xStart, yMid, count, stepW, amp) {
    let d = "";
    let x = xStart;
    for (let i = 0; i < count; i++) {
      const u = stepW / 4;
      d += `M ${x} ${yMid + amp} L ${x} ${yMid - amp} L ${x + 3 * u} ${yMid - amp} ` +
           `L ${x + 3 * u} ${yMid + amp * 0.35} L ${x + 1.5 * u} ${yMid + amp * 0.35} ` +
           `L ${x + 1.5 * u} ${yMid - amp * 0.35} L ${x + 2.25 * u} ${yMid - amp * 0.35} ` +
           `M ${x + 3 * u} ${yMid + amp} L ${x + 4 * u} ${yMid + amp} `;
      x += stepW;
    }
    return d;
  }

  /* Helper: Corner Greek-key meander inlays for a 126x108 mosaic tile */
  function buildTileMeanderPath(x, y, w, h) {
    const m = 8; // outer margin inside slab
    const k = 15; // meander corner reach
    const g = 6; // inner hook return
    const x1 = x + m, y1 = y + m;
    const x2 = x + w - m, y2 = y + h - m;
    // Four symmetrical Minoan Greek-key corners + recessed hairline connecting frame
    return [
      // Top-left spiral hook
      `M ${x1} ${y1 + k} L ${x1} ${y1} L ${x1 + k} ${y1} L ${x1 + k} ${y1 + g} L ${x1 + g} ${y1 + g} L ${x1 + g} ${y1 + k - 3}`,
      // Top-right spiral hook
      `M ${x2 - k} ${y1} L ${x2} ${y1} L ${x2} ${y1 + k} L ${x2 - g} ${y1 + k} L ${x2 - g} ${y1 + g} L ${x2 - k + 3} ${y1 + g}`,
      // Bottom-right spiral hook
      `M ${x2} ${y2 - k} L ${x2} ${y2} L ${x2 - k} ${y2} L ${x2 - k} ${y2 - g} L ${x2 - g} ${y2 - g} L ${x2 - g} ${y2 - k + 3}`,
      // Bottom-left spiral hook
      `M ${x1 + k} ${y2} L ${x1} ${y2} L ${x1} ${y2 - k} L ${x1 + g} ${y2 - k} L ${x1 + g} ${y2 - g} L ${x1 + k - 3} ${y2 - g}`,
      // Connecting inlaid perimeter bars between the four corner keys
      `M ${x1 + k + 4} ${y1 + 2} L ${x2 - k - 4} ${y1 + 2}`,
      `M ${x1 + k + 4} ${y2 - 2} L ${x2 - k - 4} ${y2 - 2}`,
      `M ${x1 + 2} ${y1 + k + 4} L ${x1 + 2} ${y2 - k - 4}`,
      `M ${x2 - 2} ${y1 + k + 4} L ${x2 - 2} ${y2 - k - 4}`
    ].join(" ");
  }

  /* Helper: Ornate corner bronze rosette boss */
  function drawCornerRosette(parent, x, y) {
    const g = sv("g", { transform: `translate(${x},${y})`, filter: "url(#f-cast-shadow)" }, parent);
    sv("circle", { r: "16", fill: "url(#pat-bronze)", stroke: "#3a220b", "stroke-width": "1.6", filter: "url(#f-bronze-bevel)" }, g);
    sv("circle", { r: "12.5", fill: "none", stroke: "#f0c778", "stroke-width": "1.1", "stroke-opacity": "0.68" }, g);
    for (let i = 0; i < 8; i++) {
      const a = (i * 45) * Math.PI / 180;
      sv("line", {
        x1: (Math.cos(a) * 4.5).toFixed(1),
        y1: (Math.sin(a) * 4.5).toFixed(1),
        x2: (Math.cos(a) * 10.5).toFixed(1),
        y2: (Math.sin(a) * 10.5).toFixed(1),
        stroke: "#f5d48e",
        "stroke-width": "1.4",
        "stroke-linecap": "round",
        opacity: "0.78"
      }, g);
    }
    sv("circle", { r: "4.6", fill: "url(#pav-bronze-stud)", stroke: "#2b1605", "stroke-width": "1" }, g);
  }

  /* Layer 1 & 2: Minoan Terracotta Sanctuary Floor & Architectural Border */
  function buildSanctuaryBackdrop() {
    const bgLayer = sv("g", { id: "pav-bg-layer" }, svg);

    // Warm terracotta-graded sanctuary chamber photograph
    sv("image", {
      href: "./assets/puzzles-teste/camara-espelhos.jpg",
      x: "0",
      y: "0",
      width: "960",
      height: "640",
      preserveAspectRatio: "xMidYMid slice",
      filter: "url(#pav-minoan-grade)"
    }, bgLayer);

    // Rich Cretan terracotta-ochre glaze wash so it feels distinctly Minoan
    sv("rect", {
      x: "0", y: "0", width: "960", height: "640",
      fill: "#7c3b14",
      opacity: "0.24",
      style: "mix-blend-mode:multiply"
    }, bgLayer);

    // Warm torchlit sanctuary vignette
    sv("rect", { x: "0", y: "0", width: "960", height: "640", fill: "url(#pav-vignette)" }, bgLayer);

    // Architectural stepped limestone curbing around the 5x4 mosaic bed
    const frameG = sv("g", { id: "pav-frame" }, bgLayer);

    // Outer heavy stone plinth shadow + raised curb
    sv("rect", {
      x: "94", y: "34", width: "772", height: "572", rx: "7",
      fill: "url(#pav-frame-stone)",
      stroke: "#8d6338",
      "stroke-width": "2",
      filter: "url(#f-cast-shadow)"
    }, frameG);

    // Subtle masonry joint seams carved around the outer curb
    const curbJoints = [
      [210, 34, 210, 68], [370, 34, 370, 68], [590, 34, 590, 68], [750, 34, 750, 68],
      [210, 572, 210, 606], [370, 572, 370, 606], [590, 572, 590, 606], [750, 572, 750, 606],
      [94, 185, 122, 185], [94, 320, 122, 320], [94, 455, 122, 455],
      [838, 185, 866, 185], [838, 320, 866, 320], [838, 455, 866, 455]
    ];
    for (const [x1, y1, x2, y2] of curbJoints) {
      sv("line", { x1, y1, x2, y2, stroke: "#180d07", "stroke-width": "1.6", opacity: "0.7" }, frameG);
      sv("line", { x1: x1 + 1, y1: y1 + 1, x2: x2 + 1, y2: y2 + 1, stroke: "#9c744c", "stroke-width": "0.8", opacity: "0.35" }, frameG);
    }

    // Hammered-bronze inner bezel lip framing the mosaic pit
    sv("rect", {
      x: "118", y: "64", width: "724", height: "512", rx: "4",
      fill: "url(#pat-bronze)",
      stroke: "#d8a454",
      "stroke-width": "1.5",
      filter: "url(#f-bronze-bevel)"
    }, frameG);

    // Top & Bottom carved Greek-key bronze meander bands
    const topLeftMeander = buildMeanderFriezePath(132, 50, 8, 22, 6);
    const topRightMeander = buildMeanderFriezePath(652, 50, 8, 22, 6);
    const botMeander = buildMeanderFriezePath(156, 590, 29, 22, 6);

    for (const d of [topLeftMeander, topRightMeander, botMeander]) {
      sv("path", {
        d, fill: "none", stroke: "#1c0e06", "stroke-width": "3.2",
        "stroke-linecap": "square", "stroke-linejoin": "miter", opacity: "0.72"
      }, frameG);
      sv("path", {
        d, fill: "none", stroke: "#d9a452", "stroke-width": "1.55",
        "stroke-linecap": "square", "stroke-linejoin": "miter", opacity: "0.82"
      }, frameG);
    }

    // Center top engraved Minoan lintel title cartouche (diegetic carved bronze plate)
    sv("rect", {
      x: "326", y: "38", width: "308", height: "24", rx: "3",
      fill: "#26160c", stroke: "#c48d42", "stroke-width": "1.2"
    }, frameG);
    sv("text", {
      x: "480", y: "54",
      "text-anchor": "middle",
      fill: "#e6c382",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "12.5",
      "letter-spacing": "2.6",
      filter: "url(#f-carved-stone)"
    }, frameG).textContent = "PAVIMENTO DE DÉDALO · XVIII";

    // Subtle carved border compass/row-col markers on left & right bronze strips
    const rowGlyphs = ["A", "B", "C", "D"];
    for (let r = 0; r < ROWS; r++) {
      sv("text", {
        x: "106", y: String(cy(r) + 5),
        "text-anchor": "middle",
        fill: "#b9915c",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "12",
        opacity: "0.62"
      }, frameG).textContent = rowGlyphs[r];
    }

    // Four corner hammered-bronze rosettes
    drawCornerRosette(frameG, 108, 48);
    drawCornerRosette(frameG, 852, 48);
    drawCornerRosette(frameG, 108, 592);
    drawCornerRosette(frameG, 852, 592);

    // Recessed volcanic-mortar pit bed beneath the 5x4 grid
    sv("rect", {
      x: "123", y: "69", width: "714", height: "502", rx: "3",
      fill: "url(#pav-floor-bed)",
      stroke: "#0c0603",
      "stroke-width": "2"
    }, frameG);

    // Subtle bronze inlaid grid grooves & rivets in the recessed mortar bed
    const mortarG = sv("g", { opacity: "0.34" }, frameG);
    for (let c = 1; c < COLS; c++) {
      const lx = X0 + c * CW;
      sv("line", { x1: lx, y1: Y0 - 2, x2: lx, y2: Y0 + ROWS * CH + 2, stroke: "#8f622e", "stroke-width": "1.2" }, mortarG);
    }
    for (let r = 1; r < ROWS; r++) {
      const ly = Y0 + r * CH;
      sv("line", { x1: X0 - 2, y1: ly, x2: X0 + COLS * CW + 2, y2: ly, stroke: "#8f622e", "stroke-width": "1.2" }, mortarG);
    }
    for (let c = 1; c < COLS; c++) {
      for (let r = 1; r < ROWS; r++) {
        sv("circle", { cx: X0 + c * CW, cy: Y0 + r * CH, r: "2.8", fill: "#b8823c" }, mortarG);
      }
    }
  }

  /* Layer 3: Collapsed Chasm Voids at (2, 0) and (2, 3) */
  function buildVoidChasm(parent, c, r, variant) {
    const x = tx(c);
    const y = ty(r);
    const w = TILE_W;
    const h = TILE_H;
    const mx = cx(c);
    const my = cy(r);

    const g = sv("g", {
      class: "pav-void",
      "data-c": c,
      "data-r": r,
      "aria-label": "Abismo desabado — intransponível"
    }, parent);

    // Outer fractured stone rim polygons (asymmetric per chasm)
    const outerPts = variant === 0
      ? [
        [x + 3, y + 6], [x + 28, y + 2], [x + 58, y + 7], [x + 92, y + 2], [x + w - 4, y + 8],
        [x + w - 2, y + 36], [x + w - 7, y + 68], [x + w - 3, y + h - 7],
        [x + 94, y + h - 2], [x + 62, y + h - 8], [x + 24, y + h - 3], [x + 4, y + h - 9],
        [x + 7, y + 62], [x + 2, y + 32]
      ]
      : [
        [x + 6, y + 4], [x + 38, y + 8], [x + 74, y + 2], [x + w - 6, y + 6],
        [x + w - 3, y + 40], [x + w - 8, y + 74], [x + w - 4, y + h - 6],
        [x + 88, y + h - 3], [x + 54, y + h - 7], [x + 18, y + h - 2], [x + 3, y + h - 10],
        [x + 6, y + 66], [x + 2, y + 28]
      ];

    // Inner deep abyss opening (inset irregularly to reveal 3D broken limestone ledge!)
    const innerPts = variant === 0
      ? [
        [x + 15, y + 17], [x + 36, y + 12], [x + 62, y + 18], [x + 88, y + 12], [x + w - 14, y + 21],
        [x + w - 12, y + 46], [x + w - 18, y + 72], [x + w - 14, y + h - 16],
        [x + 86, y + h - 12], [x + 58, y + h - 18], [x + 26, y + h - 13], [x + 15, y + h - 20],
        [x + 18, y + 62], [x + 12, y + 36]
      ]
      : [
        [x + 17, y + 15], [x + 44, y + 20], [x + 76, y + 13], [x + w - 16, y + 18],
        [x + w - 13, y + 48], [x + w - 20, y + 76], [x + w - 15, y + h - 17],
        [x + 82, y + h - 14], [x + 52, y + h - 19], [x + 24, y + h - 14], [x + 14, y + h - 22],
        [x + 18, y + 64], [x + 13, y + 34]
      ];

    const ptsStr = pts => pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

    // Broken travertine cliff rim
    sv("polygon", {
      points: ptsStr(outerPts),
      fill: "url(#pav-cliff-stone)",
      stroke: "#26160c",
      "stroke-width": "2"
    }, g);

    // Highlighted cracked limestone chips along top/left lip catching torchlight
    sv("polyline", {
      points: ptsStr(outerPts.slice(0, 6)),
      fill: "none",
      stroke: "#b89a78",
      "stroke-width": "1.6",
      opacity: "0.55"
    }, g);

    // Deep abyssal void opening
    sv("polygon", {
      points: ptsStr(innerPts),
      fill: "url(#pav-chasm-abyss)",
      stroke: "#070301",
      "stroke-width": "2.4",
      filter: "url(#pav-chasm-shadow)"
    }, g);

    // Broken stone strata ledges stepping down into darkness
    const ledgeScale = 0.72;
    const ledgePts = innerPts.map(([px, py]) => [
      mx + (px - mx) * ledgeScale,
      my + (py - my) * ledgeScale + 3
    ]);
    sv("polygon", {
      points: ptsStr(ledgePts),
      fill: "#050201",
      stroke: "#362216",
      "stroke-width": "1",
      opacity: "0.85"
    }, g);

    // Fallen fractured limestone rubble shards wedged inside the chasm
    const shards = variant === 0
      ? [
        { d: `M ${x + 22} ${y + 26} L ${x + 42} ${y + 20} L ${x + 36} ${y + 39} L ${x + 19} ${y + 36} Z`, fill: "#4a3525", op: 0.85 },
        { d: `M ${x + 82} ${y + 62} L ${x + 104} ${y + 56} L ${x + 108} ${y + 76} L ${x + 86} ${y + 82} Z`, fill: "#38261a", op: 0.8 },
        { d: `M ${x + 48} ${y + 74} L ${x + 68} ${y + 70} L ${x + 64} ${y + 88} L ${x + 44} ${y + 85} Z`, fill: "#2a1b12", op: 0.75 },
        { d: `M ${x + 74} ${y + 24} L ${x + 95} ${y + 28} L ${x + 86} ${y + 42} Z`, fill: "#5a422f", op: 0.75 }
      ]
      : [
        { d: `M ${x + 24} ${y + 60} L ${x + 48} ${y + 54} L ${x + 44} ${y + 78} L ${x + 22} ${y + 74} Z`, fill: "#432f20", op: 0.82 },
        { d: `M ${x + 76} ${y + 24} L ${x + 102} ${y + 22} L ${x + 96} ${y + 42} L ${x + 74} ${y + 38} Z`, fill: "#533c2a", op: 0.8 },
        { d: `M ${x + 54} ${y + 66} L ${x + 78} ${y + 70} L ${x + 70} ${y + 87} L ${x + 50} ${y + 82} Z`, fill: "#281911", op: 0.78 },
        { d: `M ${x + 30} ${y + 24} L ${x + 52} ${y + 28} L ${x + 40} ${y + 42} Z`, fill: "#3a271b", op: 0.74 }
      ];
    for (const sh of shards) {
      sv("path", { d: sh.d, fill: sh.fill, stroke: "#120a05", "stroke-width": "1.2", opacity: sh.op }, g);
    }

    // Snapped ancient bronze floor tie-bars protruding over the chasm edge
    const barY = variant === 0 ? y + 48 : y + 58;
    sv("line", { x1: x + 4, y1: barY, x2: x + 21, y2: barY + 3, stroke: "#8a6234", "stroke-width": "2.6", "stroke-linecap": "round" }, g);
    sv("line", { x1: x + w - 4, y1: barY - 12, x2: x + w - 20, y2: barY - 8, stroke: "#75512a", "stroke-width": "2.4", "stroke-linecap": "round" }, g);

    // Radiating surface stress fissures on the broken stone border
    const cracks = [
      `M ${x + 10} ${y + 12} L ${x + 2} ${y + 4}`,
      `M ${x + w - 10} ${y + h - 12} L ${x + w - 1} ${y + h - 2}`,
      `M ${x + w - 14} ${y + 14} L ${x + w - 3} ${y + 7}`,
      `M ${x + 14} ${y + h - 14} L ${x + 3} ${y + h - 4}`
    ];
    for (const d of cracks) {
      sv("path", { d, fill: "none", stroke: "#180d07", "stroke-width": "1.4", opacity: "0.78" }, g);
    }

    // Subtle abyssal depth cross-hatch / void label hint for instant readability on small screens
    sv("path", {
      d: `M ${mx - 14} ${my - 10} L ${mx + 14} ${my + 10} M ${mx + 14} ${my - 10} L ${mx - 14} ${my + 10}`,
      stroke: "#5c3b28",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
      opacity: "0.32"
    }, g);

    // Full cell hit target so tapping a chasm gives a helpful diegetic message
    sv("rect", {
      x: X0 + c * CW, y: Y0 + r * CH, width: CW, height: CH,
      fill: "transparent", style: "cursor:not-allowed"
    }, g);
  }

  /* Layer 4: Sculpted Mosaic Pressure Tile */
  function buildMosaicTile(parent, c, r) {
    const k = keyOf(c, r);
    const x = tx(c);
    const y = ty(r);
    const mx = cx(c);
    const my = cy(r);
    const isStart = k === START_KEY;
    const isEnd = k === END_KEY;
    const rnd = mulberry32((c + 1) * 7919 + (r + 1) * 104729);

    const tileG = sv("g", {
      class: "pav-tile",
      "data-key": k,
      "data-c": c,
      "data-r": r,
      role: "button",
      "aria-label": isStart
        ? "Portal de Entrada — início do caminho"
        : isEnd
          ? "Santuário — destino final (18ª laje)"
          : `Laje coluna ${c + 1}, fileira ${r + 1}`
    }, parent);

    // Dark recessed pressure-socket well directly underneath slab
    sv("rect", {
      x: x - 1, y: y + 2, width: TILE_W + 2, height: TILE_H + 3, rx: "5",
      fill: "#0c0603", opacity: "0.86"
    }, tileG);

    // Moving slab body (depresses downward when stepped on)
    const body = sv("g", { class: "pav-slab-body" }, tileG);

    // 3D Stone underside bevel lip (gives physical raised-slab thickness)
    const lip = sv("rect", {
      class: "pav-slab-lip",
      x: x, y: y + 4, width: TILE_W, height: TILE_H, rx: "4.5",
      fill: "#5b422a",
      stroke: "#24140a",
      "stroke-width": "1.2"
    }, body);

    // Main carved travertine / warm-ivory sandstone slab face
    const slabBase = sv("rect", {
      x: x, y: y, width: TILE_W, height: TILE_H, rx: "4",
      fill: (isStart || isEnd) ? "url(#pav-slab-special)" : "url(#pav-slab-unlit)",
      stroke: "#6c5236",
      "stroke-width": "1.3",
      filter: "url(#pav-slab-shadow)"
    }, body);

    // Visited warm gilded-sandstone overlay (fades in smoothly when stepped)
    const slabLitOverlay = sv("rect", {
      class: "pav-inlay-lit",
      x: x + 0.5, y: y + 0.5, width: TILE_W - 1, height: TILE_H - 1, rx: "3.5",
      fill: "url(#pav-slab-lit)"
    }, body);

    // Subtle hand-carved top-left bevel highlight & bottom-right shadow rim
    sv("path", {
      d: `M ${x + 3} ${y + TILE_H - 3} L ${x + 3} ${y + 3} L ${x + TILE_W - 3} ${y + 3}`,
      fill: "none", stroke: "#f8eed8", "stroke-width": "1.4", opacity: "0.52"
    }, body);
    sv("path", {
      d: `M ${x + TILE_W - 2} ${y + 4} L ${x + TILE_W - 2} ${y + TILE_H - 2} L ${x + 4} ${y + TILE_H - 2}`,
      fill: "none", stroke: "#4d351e", "stroke-width": "1.6", opacity: "0.55"
    }, body);

    // Unique deterministic stone patina flecks & subtle hairline cracks per slab
    const weatherG = sv("g", { opacity: "0.24", "pointer-events": "none" }, body);
    const crackCount = 1 + Math.floor(rnd() * 2);
    for (let i = 0; i < crackCount; i++) {
      const sx = x + 14 + rnd() * (TILE_W - 28);
      const sy = y + 12 + rnd() * (TILE_H - 24);
      const dx1 = (rnd() - 0.5) * 26;
      const dy1 = (rnd() - 0.5) * 22;
      const dx2 = dx1 + (rnd() - 0.5) * 18;
      const dy2 = dy1 + (rnd() - 0.5) * 16;
      sv("path", {
        d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} l ${dx1.toFixed(1)} ${dy1.toFixed(1)} l ${dx2.toFixed(1)} ${dy2.toFixed(1)}`,
        fill: "none",
        stroke: "#4c3621",
        "stroke-width": (0.7 + rnd() * 0.6).toFixed(2),
        "stroke-linecap": "round"
      }, weatherG);
    }
    for (let i = 0; i < 6; i++) {
      sv("circle", {
        cx: (x + 12 + rnd() * (TILE_W - 24)).toFixed(1),
        cy: (y + 12 + rnd() * (TILE_H - 24)).toFixed(1),
        r: (0.7 + rnd() * 1.5).toFixed(2),
        fill: rnd() > 0.5 ? "#5a422b" : "#f3e6cc",
        opacity: (0.25 + rnd() * 0.35).toFixed(2)
      }, weatherG);
    }

    // Carved Greek-key corner meander inlays (unlit recessed groove)
    const meanderD = buildTileMeanderPath(x, y, TILE_W, TILE_H);
    sv("path", {
      d: meanderD,
      fill: "none",
      stroke: "#6f563a",
      "stroke-width": "2.1",
      "stroke-linecap": "square",
      "stroke-linejoin": "miter",
      opacity: "0.72"
    }, body);

    // Ignited molten-gold Greek-key meander inlays (lights up on visited tiles!)
    sv("path", {
      class: "pav-inlay-lit",
      d: meanderD,
      fill: "none",
      stroke: "url(#pav-gold-stroke)",
      "stroke-width": "2.6",
      "stroke-linecap": "square",
      "stroke-linejoin": "miter",
      filter: "url(#pav-molten-glow)"
    }, body);

    // Inviting antique-gold pulsing border (shown when adjacent to head & valid)
    const availRing = sv("rect", {
      class: "pav-avail-ring",
      x: x + 2.5, y: y + 2.5, width: TILE_W - 5, height: TILE_H - 5, rx: "3.5",
      fill: "rgba(255, 212, 114, 0.11)",
      stroke: "#f6c968",
      "stroke-width": "3",
      filter: "url(#f-gold-glow)"
    }, body);

    // Crimson-amber warning rim (shown only if standing early at Sanctum)
    const warnRing = sv("rect", {
      class: "pav-warn-ring",
      x: x + 2.5, y: y + 2.5, width: TILE_W - 5, height: TILE_H - 5, rx: "3.5",
      fill: "rgba(208, 72, 42, 0.14)",
      stroke: "#e86846",
      "stroke-width": "3.2"
    }, body);

    let studLitEl = null;
    let stepNumEl = null;

    if (isStart) {
      // === START TILE (0,0): PORTAL DE ENTRADA ===
      const sg = sv("g", { class: "pav-start-emblem" }, body);

      // Ornate hammered-bronze portal medallion ring
      sv("circle", {
        cx: mx, cy: my - 4, r: "33",
        fill: "url(#pat-bronze)",
        stroke: "#f2c978",
        "stroke-width": "2",
        filter: "url(#f-bronze-bevel)"
      }, sg);
      sv("circle", {
        cx: mx, cy: my - 4, r: "25",
        fill: "#2c190b",
        stroke: "#d9a24c",
        "stroke-width": "1.3"
      }, sg);

      // Glowing golden portal archway inside ring
      sv("path", {
        d: `M ${mx - 12} ${my + 11} L ${mx - 12} ${my - 7} A 12 12 0 0 1 ${mx + 12} ${my - 7} L ${mx + 12} ${my + 11} Z`,
        fill: "url(#pav-stud-lit)",
        stroke: "#fff2bd",
        "stroke-width": "1.3",
        filter: "url(#f-gold-glow)"
      }, sg);
      // Inner carved arch keystone + forward entry chevron
      sv("path", {
        d: `M ${mx - 7} ${my + 11} L ${mx - 7} ${my - 5} A 7 7 0 0 1 ${mx + 7} ${my - 5} L ${mx + 7} ${my + 11}`,
        fill: "none",
        stroke: "#4c2808",
        "stroke-width": "1.5"
      }, sg);
      sv("path", {
        d: `M ${mx - 3} ${my - 2} L ${mx + 3} ${my + 2} L ${mx - 3} ${my + 6}`,
        fill: "none",
        stroke: "#3b1d05",
        "stroke-width": "2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      }, sg);

      // Carved bronze cartouche "ENTRADA"
      sv("rect", {
        x: mx - 35, y: y + TILE_H - 22, width: "70", height: "15", rx: "2.5",
        fill: "#2a170a", stroke: "#d9a452", "stroke-width": "1"
      }, sg);
      sv("text", {
        x: mx, y: y + TILE_H - 11.2,
        "text-anchor": "middle",
        fill: "#f7dba0",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "9.5",
        "letter-spacing": "1.4"
      }, sg).textContent = "ENTRADA";

      startRefs = { group: sg };
    } else if (isEnd) {
      // === END TILE (4,3): SANTUÁRIO (MINOTAUR-KEY SUN SEAL) ===
      const eg = sv("g", { class: "pav-sanctum-emblem" }, body);

      // 8-rayed Minoan solar corona behind bronze seal
      const raysG = sv("g", { opacity: "0.75" }, eg);
      for (let i = 0; i < 8; i++) {
        const a = (i * 45) * Math.PI / 180;
        const x1 = mx + Math.cos(a) * 26;
        const y1 = (my - 5) + Math.sin(a) * 26;
        const x2 = mx + Math.cos(a) * 38;
        const y2 = (my - 5) + Math.sin(a) * 38;
        sv("line", {
          x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1),
          stroke: "#d89c42", "stroke-width": i % 2 === 0 ? "3" : "2", "stroke-linecap": "round"
        }, raysG);
      }

      // Outer hammered bronze seal housing
      sv("circle", {
        cx: mx, cy: my - 5, r: "30",
        fill: "url(#pat-bronze)",
        stroke: "#eec574",
        "stroke-width": "2",
        filter: "url(#f-bronze-bevel)"
      }, eg);

      // Sealed verdigris enamel core (switches to molten gold when ready / solved)
      const sealDisc = sv("circle", {
        cx: mx, cy: my - 5, r: "22",
        fill: "url(#pav-verdigris-enamel)",
        stroke: "#36200b",
        "stroke-width": "1.5"
      }, eg);

      const sealGlowDisc = sv("circle", {
        cx: mx, cy: my - 5, r: "22",
        fill: "url(#pav-stud-lit)",
        opacity: "0",
        filter: "url(#pav-molten-glow)"
      }, eg);

      // Minoan Labrys / Minotaur-Key Altar Sigil carved in center
      const sigilPath = sv("path", {
        d: [
          // Stylized Minoan horns of consecration + central keyhole sun
          `M ${mx - 12} ${my - 12} Q ${mx - 11} ${my - 2} ${mx} ${my - 3} Q ${mx + 11} ${my - 2} ${mx + 12} ${my - 12}`,
          `M ${mx} ${my - 15} L ${mx} ${my + 8}`,
          `M ${mx - 6} ${my + 8} L ${mx + 6} ${my + 8}`
        ].join(" "),
        fill: "none",
        stroke: "#f6deb0",
        "stroke-width": "2.4",
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      }, eg);
      sv("circle", { cx: mx, cy: my - 10, r: "3.4", fill: "#f9e3b2", stroke: "#3b2109", "stroke-width": "0.9" }, eg);

      // Carved bronze cartouche "SANTUÁRIO"
      const badgeBg = sv("rect", {
        x: mx - 41, y: y + TILE_H - 22, width: "82", height: "15", rx: "2.5",
        fill: "#23170d", stroke: "#d9a452", "stroke-width": "1"
      }, eg);
      const badgeTxt = sv("text", {
        x: mx, y: y + TILE_H - 11.2,
        "text-anchor": "middle",
        fill: "#f4d799",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "9.4",
        "letter-spacing": "1.3"
      }, eg);
      badgeTxt.textContent = "SANTUÁRIO";

      sanctumRefs = { group: eg, raysG, sealDisc, sealGlowDisc, sigilPath, badgeBg, badgeTxt };
    } else {
      // === STANDARD SCULPTED PRESSURE-PLATE TILE ===
      // Recessed octagonal bronze socket ring
      const oct = [];
      for (let i = 0; i < 8; i++) {
        const a = ((i * 45) + 22.5) * Math.PI / 180;
        oct.push(`${(mx + Math.cos(a) * 21).toFixed(1)},${(my + Math.sin(a) * 21).toFixed(1)}`);
      }
      sv("polygon", {
        points: oct.join(" "),
        fill: "#654d33",
        stroke: "#3c2917",
        "stroke-width": "1.2",
        opacity: "0.75"
      }, body);

      // Central hammered-bronze pressure stud (unlit)
      sv("circle", {
        cx: mx, cy: my, r: "16.5",
        fill: "url(#pav-bronze-stud)",
        stroke: "#3b230c",
        "stroke-width": "1.4"
      }, body);
      sv("circle", {
        cx: mx, cy: my, r: "11.5",
        fill: "none",
        stroke: "#f0cc82",
        "stroke-width": "0.9",
        opacity: "0.48"
      }, body);

      // Molten-gold ignited stud overlay (fades in when visited)
      studLitEl = sv("circle", {
        class: "pav-inlay-lit",
        cx: mx, cy: my, r: "16.5",
        fill: "url(#pav-stud-lit)",
        stroke: "#fff0b2",
        "stroke-width": "1.5",
        filter: "url(#f-gold-glow)"
      }, body);

      // Engraved step number inside ignited stud (1..18)
      stepNumEl = sv("text", {
        class: "pav-step-num",
        x: mx, y: my + 5.2,
        "text-anchor": "middle",
        fill: "#2e1503",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "14.5",
        "font-weight": "700",
        "pointer-events": "none"
      }, body);
    }

    // Generous full-cell invisible hit rect (140x122) for effortless tap & drag
    sv("rect", {
      x: X0 + c * CW, y: Y0 + r * CH, width: CW, height: CH,
      fill: "transparent"
    }, tileG);

    tileRefs.set(k, {
      c, r, key: k,
      tileG, body, lip, slabBase, slabLitOverlay,
      availRing, warnRing, studLitEl, stepNumEl,
      isStart, isEnd
    });
  }

  /* Layer 5 & 6: Glowing Molten-Gold Conduit Path & Active Head Beacon */
  function buildConduitAndHead() {
    const conduitG = sv("g", { id: "pav-conduit-layer", "pointer-events": "none" }, svg);

    // 1. Dark recessed conduit shadow
    conduitShadow = sv("path", {
      d: "", fill: "none",
      stroke: "#2b1304", "stroke-width": "14",
      "stroke-linecap": "round", "stroke-linejoin": "round",
      opacity: "0.52"
    }, conduitG);

    // 2. Warm molten-amber outer bloom
    conduitAura = sv("path", {
      d: "", fill: "none",
      stroke: "#e28822", "stroke-width": "11",
      "stroke-linecap": "round", "stroke-linejoin": "round",
      opacity: "0.68",
      filter: "url(#pav-molten-glow)"
    }, conduitG);

    // 3. Hammered-gold main conduit bar
    conduitGold = sv("path", {
      d: "", fill: "none",
      stroke: "url(#pav-gold-stroke)", "stroke-width": "5.5",
      "stroke-linecap": "round", "stroke-linejoin": "round"
    }, conduitG);

    // 4. Incandescent molten core filament
    conduitCore = sv("path", {
      d: "", fill: "none",
      stroke: "#fff7d8", "stroke-width": "2.1",
      "stroke-linecap": "round", "stroke-linejoin": "round",
      opacity: "0.92"
    }, conduitG);

    // Junction medallions rendered over the conduit line so step numbers sit crisply on top!
    conduitNodesGroup = sv("g", { id: "pav-conduit-nodes", "pointer-events": "none" }, svg);

    // Active head sighting ring
    headMarker = sv("g", {
      id: "pav-head-marker",
      "pointer-events": "none",
      transform: `translate(${cx(START.c)},${cy(START.r)})`
    }, svg);

    const spinG = sv("g", { class: "pav-head-spin" }, headMarker);
    sv("circle", {
      r: "25.5", fill: "none",
      stroke: "#ffe296", "stroke-width": "2",
      "stroke-dasharray": "7 5",
      filter: "url(#f-gold-glow)"
    }, spinG);
    for (let i = 0; i < 4; i++) {
      const a = i * 90 * Math.PI / 180;
      sv("circle", {
        cx: (Math.cos(a) * 25.5).toFixed(1),
        cy: (Math.sin(a) * 25.5).toFixed(1),
        r: "2.6",
        fill: "#fff6d0"
      }, spinG);
    }
  }

  function buildScene() {
    svg.replaceChildren();
    tileRefs.clear();

    buildDefs();
    buildSanctuaryBackdrop();

    // Tiles & Chasms layer
    const gridG = sv("g", { id: "pav-grid-layer" }, svg);
    let voidIdx = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const k = keyOf(c, r);
        if (VOIDS.has(k)) {
          buildVoidChasm(gridG, c, r, voidIdx++);
        } else {
          buildMosaicTile(gridG, c, r);
        }
      }
    }

    buildConduitAndHead();
  }

  /* =========================================================================
     VISUAL SYNCHRONIZATION (FAST PERSISTENT-NODE UPDATES)
     ========================================================================= */
  function syncVisuals() {
    const validNext = getValidNextKeys();
    const head = currentHead();
    const headKey = keyOf(head.c, head.r);
    const earlyEnd = isStandingEarlyAtEnd();
    const sanctumReady = !won && path.length === TOTAL_TILES - 1 && validNext.has(END_KEY);

    // Build step-index map (1-based)
    const stepIdxMap = new Map();
    for (let i = 0; i < path.length; i++) {
      stepIdxMap.set(keyOf(path[i].c, path[i].r), i + 1);
    }

    // Update each mosaic tile state
    for (const [k, ref] of tileRefs.entries()) {
      const isVisited = visitedSet.has(k);
      const isAvail = validNext.has(k);
      const isEndReady = ref.isEnd && sanctumReady;
      const isEarlyWarn = ref.isEnd && earlyEnd;

      ref.tileG.classList.toggle("visited", isVisited);
      ref.tileG.classList.toggle("avail", isAvail && !isEndReady);
      ref.tileG.classList.toggle("sanctum-ready", isEndReady);
      ref.tileG.classList.toggle("early-warn", isEarlyWarn);

      if (ref.stepNumEl) {
        ref.stepNumEl.textContent = isVisited ? String(stepIdxMap.get(k)) : "";
      }
    }

    // Update Sanctum Sun-Seal luminescence
    if (sanctumRefs) {
      if (won) {
        sanctumRefs.sealGlowDisc.setAttribute("opacity", "1");
        sanctumRefs.raysG.setAttribute("opacity", "1");
        sanctumRefs.sigilPath.setAttribute("stroke", "#3d1b04");
        sanctumRefs.badgeTxt.textContent = "ABERTO · 18";
        sanctumRefs.badgeTxt.setAttribute("fill", "#fff2b8");
      } else if (sanctumReady) {
        sanctumRefs.sealGlowDisc.setAttribute("opacity", "0.86");
        sanctumRefs.raysG.setAttribute("opacity", "1");
        sanctumRefs.sigilPath.setAttribute("stroke", "#421e05");
        sanctumRefs.badgeTxt.textContent = "ÚLTIMO PASSO";
        sanctumRefs.badgeTxt.setAttribute("fill", "#ffe494");
      } else if (earlyEnd) {
        sanctumRefs.sealGlowDisc.setAttribute("opacity", "0.18");
        sanctumRefs.raysG.setAttribute("opacity", "0.5");
        sanctumRefs.sigilPath.setAttribute("stroke", "#f4b09c");
        sanctumRefs.badgeTxt.textContent = `${path.length}/18 · SELADO`;
        sanctumRefs.badgeTxt.setAttribute("fill", "#f4b09c");
      } else {
        sanctumRefs.sealGlowDisc.setAttribute("opacity", "0");
        sanctumRefs.raysG.setAttribute("opacity", "0.72");
        sanctumRefs.sigilPath.setAttribute("stroke", "#f6deb0");
        sanctumRefs.badgeTxt.textContent = "SANTUÁRIO";
        sanctumRefs.badgeTxt.setAttribute("fill", "#f4d799");
      }
    }

    // Update 4-layer glowing molten-gold conduit path
    let d = "";
    if (path.length >= 2) {
      d = `M ${cx(path[0].c)} ${cy(path[0].r)}`;
      for (let i = 1; i < path.length; i++) {
        d += ` L ${cx(path[i].c)} ${cy(path[i].r)}`;
      }
    }
    conduitShadow.setAttribute("d", d);
    conduitAura.setAttribute("d", d);
    conduitGold.setAttribute("d", d);
    conduitCore.setAttribute("d", d);

    // Render crisp step medallions above conduit junctions (keeps numbers readable over golden line!)
    conduitNodesGroup.replaceChildren();
    for (let i = 1; i < path.length; i++) {
      const p = path[i];
      const pk = keyOf(p.c, p.r);
      if (pk === END_KEY) continue; // Sanctum displays its own sun-seal
      const px = cx(p.c);
      const py = cy(p.r);
      const isHeadNode = pk === headKey;

      sv("circle", {
        cx: px, cy: py + 2.6, r: isHeadNode ? "16.8" : "14.5",
        fill: "url(#pav-stud-lit)",
        stroke: isHeadNode ? "#fff8d6" : "#f5cf78",
        "stroke-width": isHeadNode ? "2.1" : "1.4"
      }, conduitNodesGroup);

      const t = sv("text", {
        x: px, y: py + 7.6,
        "text-anchor": "middle",
        fill: "#2c1403",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": isHeadNode ? "15" : "13.5",
        "font-weight": "700"
      }, conduitNodesGroup);
      t.textContent = String(i + 1);
    }

    // Move active head compass ring (offset slightly to match depressed slab)
    const headYOffset = (headKey === START_KEY || headKey === END_KEY) ? -4 + 2.6 : 2.6;
    headMarker.setAttribute("transform", `translate(${cx(head.c)},${cy(head.r) + headYOffset})`);
    headMarker.style.display = won ? "none" : "";

    // Update HUD stat pill & button disabled states
    const statEl = $("pav-stat");
    if (statEl) {
      statEl.textContent = won
        ? `Lajes: ${TOTAL_TILES} / ${TOTAL_TILES} · Selo Aberto`
        : `Lajes: ${path.length} / ${TOTAL_TILES}`;
    }

    const undoBtn = $("pav-undo");
    const clearBtn = $("pav-clear");
    if (undoBtn) undoBtn.disabled = path.length <= 1 || won;
    if (clearBtn) clearBtn.disabled = path.length <= 1 && !won;
  }

  /* =========================================================================
     GAMEPLAY ACTIONS (STEP FORWARD, BACKTRACK, CLEAR, VICTORY)
     ========================================================================= */
  function updateStatusAfterMove() {
    if (won) return;
    const head = currentHead();
    const len = path.length;

    if (head.c === END.c && head.r === END.r && len < TOTAL_TILES) {
      setStatus(
        "pav-status",
        "warn",
        `Você chegou ao Santuário com ${len}/18 lajes — todas as 18 precisam estar pisadas! Recue com Voltar 1 passo ou toque na laje anterior.`
      );
      return;
    }

    const validNext = getValidNextKeys();
    if (len === TOTAL_TILES - 1 && validNext.has(END_KEY)) {
      setStatus(
        "pav-status",
        "ok",
        "17 de 18 lajes acesas! O selo solar do Santuário resplandece — pise nele agora para concluir o caminho de Dédalo."
      );
      return;
    }

    if (validNext.size === 0 && len < TOTAL_TILES) {
      setStatus(
        "pav-status",
        "warn",
        `Caminho bloqueado com ${len}/18 lajes — nenhuma laje vizinha livre. Recue com Voltar 1 passo ou arraste de volta pelo rastro.`
      );
      return;
    }

    if (len === 1) {
      setStatus(
        "pav-status",
        "info",
        "Toque ou arraste para uma laje vizinha iluminada. Toque na última laje do rastro para recuar um passo."
      );
    } else {
      setStatus(
        "pav-status",
        "info",
        `Passo ${len} de ${TOTAL_TILES} aceso em ouro líquido. Continue para uma laje vizinha iluminada (ou recue pela laje anterior).`
      );
    }
  }

  function stepForward(c, r) {
    if (won || isStandingEarlyAtEnd()) return false;
    const k = keyOf(c, r);
    if (!isValidCell(c, r) || visitedSet.has(k)) return false;
    if (!isAdjacent(currentHead(), { c, r })) return false;

    path.push({ c, r });
    visitedSet.add(k);

    const step = path.length;

    // Check victory (must land on Sanctum (4,3) as the 18th and final tile!)
    if (step === TOTAL_TILES && c === END.c && r === END.r) {
      won = true;
      dragging = false;
      foley.stoneThud();
      foley.bronzeClink(1.42);
      setTimeout(() => foley.crystalChime(), 90);
      spawnVictoryCascade();
      syncVisuals();
      setStatus(
        "pav-status",
        "ok",
        "Todas as 18 lajes ressoaram em ouro líquido! O selo solar do Santuário de Dédalo se destrava diante de você."
      );
      markSolved("pavimento");
      renderVictory(
        "pav-victory",
        "pavimento",
        "Santuário de Dédalo Destravado!",
        "Cada uma das 18 lajes intactas afundou em perfeita sequência, conduzindo o fio de ouro líquido através da ponte estreita entre os dois abismos até o altar final.\nCom o selo solar aberto, o mecanismo de Dédalo reconhece seu domínio sobre o único caminho possível pelo pavimento.",
        resetAll
      );
      return true;
    }

    // Early arrival on Sanctum (4,3) before all 18 tiles are visited
    if (c === END.c && r === END.r && step < TOTAL_TILES) {
      foley.stoneThud();
      foley.bronzeClink(0.74);
      spawnStepBurst(c, r, -1);
      syncVisuals();
      updateStatusAfterMove();
      return true;
    }

    // Standard step forward: tactile stone depression + ascending bronze harmonic
    foley.stoneThud();
    foley.bronzeClink(0.9 + step * 0.025);
    spawnStepBurst(c, r, 1);
    syncVisuals();
    updateStatusAfterMove();
    return true;
  }

  function stepBack() {
    if (won || path.length <= 1) return false;
    const removed = path.pop();
    visitedSet.delete(keyOf(removed.c, removed.r));
    foley.stoneGrind();
    foley.bronzeClink(0.84 + path.length * 0.02);
    spawnStepBurst(removed.c, removed.r, -1);
    syncVisuals();
    updateStatusAfterMove();
    return true;
  }

  function clearToStart() {
    if (won) {
      resetAll();
      return;
    }
    if (path.length <= 1) return;
    path = [{ c: START.c, r: START.r }];
    visitedSet = new Set([START_KEY]);
    foley.stoneGrind();
    foley.ratchetClick();
    spawnStepBurst(START.c, START.r, 1);
    syncVisuals();
    updateStatusAfterMove();
  }

  function resetAll() {
    won = false;
    dragging = false;
    activePointerId = null;
    path = [{ c: START.c, r: START.r }];
    visitedSet = new Set([START_KEY]);
    hintsShown = 0;
    const vic = $("pav-victory");
    if (vic) vic.hidden = true;
    renderHints("pav-hints", "pav-hint", HINTS, hintsShown);
    foley.ratchetClick();
    spawnStepBurst(START.c, START.r, 1);
    syncVisuals();
    updateStatusAfterMove();
  }

  /* =========================================================================
     POINTER / TOUCH (TAP + CONTINUOUS DRAG TRACING) & KEYBOARD INPUT
     ========================================================================= */
  function clientToSvgPoint(clientX, clientY) {
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      return pt.matrixTransform(ctm.inverse());
    }
    const r = svg.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / Math.max(1, r.width)) * 960,
      y: ((clientY - r.top) / Math.max(1, r.height)) * 640
    };
  }

  function pointToGridCell(clientX, clientY, tightForDrag = false) {
    const pt = clientToSvgPoint(clientX, clientY);
    const rx = pt.x - X0;
    const ry = pt.y - Y0;
    if (rx < 0 || ry < 0 || rx >= COLS * CW || ry >= ROWS * CH) return null;
    const c = Math.floor(rx / CW);
    const r = Math.floor(ry / CH);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;

    // Slight inner margin during continuous drag prevents accidental corner-clipping
    if (tightForDrag) {
      const localX = rx - c * CW;
      const localY = ry - r * CH;
      if (localX < 6 || localX > CW - 6 || localY < 6 || localY > CH - 6) return null;
    }
    return { c, r, key: keyOf(c, r) };
  }

  function handlePointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    if (won) return;

    const cell = pointToGridCell(e.clientX, e.clientY, false);
    if (!cell) return;

    e.preventDefault();
    svg.focus({ preventScroll: true });

    if (VOIDS.has(cell.key)) {
      foley.stoneThud();
      setStatus("pav-status", "warn", "Abismo desabado! Esta laje colapsou nas profundezas e bloqueia a passagem.");
      return;
    }

    const head = currentHead();
    const headKey = keyOf(head.c, head.r);
    const prevTile = path.length >= 2 ? path[path.length - 2] : null;
    const prevKey = prevTile ? keyOf(prevTile.c, prevTile.r) : null;

    dragging = true;
    activePointerId = e.pointerId;
    startedOnHead = false;
    dragMoved = false;
    lastPointerKey = cell.key;

    try { svg.setPointerCapture(e.pointerId); } catch {}

    // Case 1: Tapped/pressed on adjacent unvisited tile -> step forward immediately & allow continued drag
    if (!isStandingEarlyAtEnd() && !visitedSet.has(cell.key) && isAdjacent(head, cell)) {
      stepForward(cell.c, cell.r);
      dragMoved = true;
      return;
    }

    // Case 2: Tapped/pressed on previous tile (second-to-last) -> step back 1 & allow continued drag
    if (prevKey && cell.key === prevKey) {
      stepBack();
      dragMoved = true;
      return;
    }

    // Case 3: Pressed on current head tile -> allow dragging out OR quick tap to undo 1 step on release
    if (cell.key === headKey) {
      startedOnHead = true;
      return;
    }

    // Case 4: Standing early on Sanctum and clicked another tile
    if (isStandingEarlyAtEnd()) {
      foley.stoneGrind();
      updateStatusAfterMove();
      return;
    }

    // Case 5: Clicked an earlier visited tile or non-adjacent tile
    foley.stoneGrind();
    if (visitedSet.has(cell.key)) {
      setStatus("pav-status", "info", "Esta laje já faz parte do seu rastro. Toque na laje anterior ou use Voltar 1 passo para recuar.");
    } else {
      setStatus("pav-status", "info", "Avance apenas para uma laje vizinha iluminada (horizontal ou vertical, sem diagonais).");
    }
  }

  function handlePointerMove(e) {
    if (!dragging || won) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;

    const cell = pointToGridCell(e.clientX, e.clientY, true);
    if (!cell || cell.key === lastPointerKey) return;
    lastPointerKey = cell.key;

    if (VOIDS.has(cell.key)) return;

    const head = currentHead();
    const prevTile = path.length >= 2 ? path[path.length - 2] : null;
    const prevKey = prevTile ? keyOf(prevTile.c, prevTile.r) : null;

    // Continuous drag forward onto adjacent unvisited tile
    if (!isStandingEarlyAtEnd() && !visitedSet.has(cell.key) && isAdjacent(head, cell)) {
      dragMoved = true;
      stepForward(cell.c, cell.r);
      return;
    }

    // Continuous drag backward onto second-to-last tile -> smooth backtrack!
    if (prevKey && cell.key === prevKey) {
      dragMoved = true;
      stepBack();
    }
  }

  function handlePointerUp(e) {
    if (!dragging) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;

    const shouldUndoHeadTap = startedOnHead && !dragMoved && path.length > 1 && !won;
    dragging = false;
    activePointerId = null;
    startedOnHead = false;
    dragMoved = false;
    lastPointerKey = null;

    try { svg.releasePointerCapture(e.pointerId); } catch {}

    if (shouldUndoHeadTap) {
      stepBack();
    }
  }

  function handleKeyDown(e) {
    if (!isTabActive("pavimento")) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    const dirMap = {
      ArrowRight: [1, 0],
      ArrowLeft: [-1, 0],
      ArrowDown: [0, 1],
      ArrowUp: [0, -1]
    };

    if (e.key === "Backspace" || ((e.key === "z" || e.key === "Z") && !e.altKey)) {
      if (path.length > 1 && !won) {
        e.preventDefault();
        stepBack();
      }
      return;
    }

    const dir = dirMap[e.key];
    if (!dir) return;
    e.preventDefault();
    if (won) return;

    const head = currentHead();
    const nc = head.c + dir[0];
    const nr = head.r + dir[1];
    const nk = keyOf(nc, nr);

    const prevTile = path.length >= 2 ? path[path.length - 2] : null;
    if (prevTile && prevTile.c === nc && prevTile.r === nr) {
      stepBack();
      return;
    }

    if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS || VOIDS.has(nk)) {
      foley.stoneGrind();
      return;
    }

    if (!isStandingEarlyAtEnd() && !visitedSet.has(nk)) {
      stepForward(nc, nr);
    } else {
      foley.stoneGrind();
      updateStatusAfterMove();
    }
  }

  /* =========================================================================
     INITIALIZATION & EVENT WIRING
     ========================================================================= */
  svg.setAttribute("tabindex", "0");
  buildScene();
  initDustMotes();

  svg.addEventListener("pointerdown", handlePointerDown);
  svg.addEventListener("pointermove", handlePointerMove);
  svg.addEventListener("pointerup", handlePointerUp);
  svg.addEventListener("pointercancel", handlePointerUp);
  window.addEventListener("keydown", handleKeyDown);

  const undoBtn = $("pav-undo");
  const clearBtn = $("pav-clear");
  const hintBtn = $("pav-hint");
  const resetBtn = $("pav-reset");

  if (undoBtn) undoBtn.addEventListener("click", () => { stepBack(); });
  if (clearBtn) clearBtn.addEventListener("click", () => { clearToStart(); });
  if (hintBtn) {
    hintBtn.addEventListener("click", () => {
      if (hintsShown < HINTS.length) {
        hintsShown++;
        foley.paperLift();
        renderHints("pav-hints", "pav-hint", HINTS, hintsShown);
      }
    });
  }
  if (resetBtn) resetBtn.addEventListener("click", () => { resetAll(); });

  renderHints("pav-hints", "pav-hint", HINTS, hintsShown);
  syncVisuals();
  updateStatusAfterMove();

  registerTabHook("pavimento", active => {
    tabActive = active;
    if (active) {
      startLoop();
    } else {
      stopLoop();
      dragging = false;
      activePointerId = null;
    }
  });
})();
