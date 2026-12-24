/* ============================================================================
   PUZZLE 20: OS CANAIS (canais · Improviso · temas: agua, vapor, luz) — RODADA 2
   Três mundos materiais distintos e táteis (ZERO tint swap!):
   - agua:  lajes de calcário claro esculpido sobre moldura pintada (bg-canais-piso.jpg),
            sulcos fundos de pedra molhada, água turquesa com espuma, fonte de bronze,
            bacias rebaixadas e jato de água visível no vazamento.
   - vapor: placas de ferro fundido escuro com rebites nos 4 cantos, TUBOS CILÍNDRICOS
            DE COBRE polido/oxidado com flanges de latão parafusadas, caldeira com
            manômetro, volantes de válvula de latão e plumas espessas de vapor branco.
   - luz:   lajes de basalto azul-noite com sulcos contornados a ouro-velho, cristal
            líquido dourado radiante, fonte prismática, gemas hexagonais receptoras e
            faíscas luminosas transbordando no derramamento.
   Moldura justa (640x640 em 5x5/6x6, 780x588 em 6x8) garantindo lajes >= 48px em 360px!
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;

  const { $, sv, foley, mulberry32, hashSeed } = CORE;
  const KEY = "canais";

  const N = 1, E = 2, S = 4, W = 8;
  const DIRS = [
    { bit: N, opp: S, dr: -1, dc: 0 },
    { bit: E, opp: W, dr: 0, dc: 1 },
    { bit: S, opp: N, dr: 1, dc: 0 },
    { bit: W, opp: E, dr: 0, dc: -1 }
  ];

  function rotMask(mask, turns) {
    let m = mask;
    const t = ((turns % 4) + 4) % 4;
    for (let i = 0; i < t; i++) {
      let nm = 0;
      if (m & N) nm |= E;
      if (m & E) nm |= S;
      if (m & S) nm |= W;
      if (m & W) nm |= N;
      m = nm;
    }
    return m;
  }

  const THEMES = {
    agua: {
      id: "agua",
      kicker: "Improviso · Canais de Pedra",
      title: "Os Canais",
      brief: "Gire as lajes de calcário para levar a água da nascente até todas as bacias sem deixar nenhum vazamento.",
      basinPlural: "Bacias",
      leakPlural: "Vazamentos",
      leakSingular: "Vazamento de água",
      sourceName: "Nascente",
      basinName: "Bacia",
      winTitle: "Canais Selados!",
      flow: "#2cc6db", flowMid: "#6be8f7", flowHi: "#eefdff",
      leakColor: "#b8f7ff",
      prompt: "Toque em qualquer laje livre para girar o canal em 90°. A água espirra na primeira emenda solta."
    },
    vapor: {
      id: "vapor",
      kicker: "Improviso · Tubos de Cobre",
      title: "Os Canais de Vapor",
      brief: "Gire as placas de ferro para conduzir o vapor sob pressão da caldeira até todas as válvulas sem escapar.",
      basinPlural: "Válvulas",
      leakPlural: "Escapes",
      leakSingular: "Escape de vapor",
      sourceName: "Caldeira",
      basinName: "Válvula",
      winTitle: "Pressão Estabilizada!",
      flow: "#f0b468", flowMid: "#ffe2ad", flowHi: "#ffffff",
      leakColor: "#f7f1e6",
      prompt: "Toque em qualquer placa de ferro para girar os tubos de cobre em 90°. O vapor jorra na emenda aberta."
    },
    luz: {
      id: "luz",
      kicker: "Improviso · Cristal Líquido",
      title: "Os Sulcos de Luz",
      brief: "Gire as lajes de basalto para guiar o cristal luminoso da fonte até todos os receptores sem derramar.",
      basinPlural: "Receptores",
      leakPlural: "Derramamentos",
      leakSingular: "Derramamento de luz",
      sourceName: "Fonte Solar",
      basinName: "Receptor",
      winTitle: "Circuito Iluminado!",
      flow: "#f5c242", flowMid: "#ffe382", flowHi: "#fffce0",
      leakColor: "#ffe88a",
      prompt: "Toque em qualquer laje de basalto para girar os sulcos dourados em 90°. A luz transborda na emenda aberta."
    }
  };

  function evaluateFlow(rows, cols, gridMasks, rots, source, basins) {
    const curMask = (r, c) => rotMask(gridMasks[r][c], rots[r][c]);
    const visited = Array.from({ length: rows }, () => new Array(cols).fill(false));
    const leaks = [];
    const q = [[source.r, source.c]];
    visited[source.r][source.c] = true;

    while (q.length) {
      const [r, c] = q.shift();
      const m = curMask(r, c);
      for (const d of DIRS) {
        if (!(m & d.bit)) continue;
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) {
          leaks.push({ r, c, dir: d });
          continue;
        }
        const nm = curMask(nr, nc);
        if (nm & d.opp) {
          if (!visited[nr][nc]) {
            visited[nr][nc] = true;
            q.push([nr, nc]);
          }
        } else {
          leaks.push({ r, c, dir: d });
        }
      }
    }

    const filledBasins = basins.filter(b => visited[b.r][b.c]).length;
    return {
      visited,
      leaks,
      filledBasins,
      solved: filledBasins === basins.length && leaks.length === 0
    };
  }

  function generateCanais(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `canais:n${nivel}`));
    const rows = nivel === 1 ? 5 : 6;
    const cols = nivel === 1 ? 5 : (nivel === 2 ? 6 : 8);
    const basinCount = nivel === 1 ? 1 : (nivel === 2 ? 2 : 3);

    const source = { r: Math.floor(rng() * rows), c: 0 };

    const basinCandidates = [];
    for (let r = 0; r < rows; r++) {
      for (let c = Math.floor(cols / 2); c < cols; c++) {
        if (r === source.r && c === source.c) continue;
        basinCandidates.push({ r, c });
      }
    }
    for (let i = basinCandidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [basinCandidates[i], basinCandidates[j]] = [basinCandidates[j], basinCandidates[i]];
    }
    const basins = [];
    for (const cand of basinCandidates) {
      if (basins.every(b => Math.abs(b.r - cand.r) + Math.abs(b.c - cand.c) >= 2)) {
        basins.push(cand);
        if (basins.length === basinCount) break;
      }
    }
    while (basins.length < basinCount) basins.push(basinCandidates[basins.length]);

    const masks = Array.from({ length: rows }, () => new Array(cols).fill(0));
    const inTree = Array.from({ length: rows }, () => new Array(cols).fill(false));
    inTree[source.r][source.c] = true;

    function connectToTree(target) {
      const parent = Array.from({ length: rows }, () => new Array(cols).fill(null));
      const seen = Array.from({ length: rows }, () => new Array(cols).fill(false));
      const q = [[target.r, target.c]];
      seen[target.r][target.c] = true;
      let hit = null;

      while (q.length && !hit) {
        const pick = Math.min(q.length - 1, Math.floor(rng() * Math.min(3, q.length)));
        const [r, c] = q.splice(pick, 1)[0];
        const order = DIRS.slice();
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [order[i], order[j]] = [order[j], order[i]];
        }
        for (const d of order) {
          const nr = r + d.dr, nc = c + d.dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || seen[nr][nc]) continue;
          seen[nr][nc] = true;
          parent[nr][nc] = { r, c, d };
          if (inTree[nr][nc]) { hit = [nr, nc]; break; }
          q.push([nr, nc]);
        }
      }
      if (!hit) return;
      let [cr, cc] = hit;
      while (!(cr === target.r && cc === target.c)) {
        const p = parent[cr][cc];
        masks[p.r][p.c] |= p.d.bit;
        masks[cr][cc] |= p.d.opp;
        inTree[p.r][p.c] = true;
        inTree[cr][cc] = true;
        cr = p.r; cc = p.c;
      }
    }

    for (const b of basins) connectToTree(b);

    const decoys = [N | S, E | W, N | E, E | S, S | W, W | N];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (masks[r][c] === 0) {
          masks[r][c] = decoys[Math.floor(rng() * decoys.length)];
        }
      }
    }

    let locked = null;
    if (nivel === 3) {
      const candidates = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (!inTree[r][c]) continue;
          if (r === source.r && c === source.c) continue;
          if (basins.some(b => b.r === r && b.c === c)) continue;
          candidates.push({ r, c });
        }
      }
      if (candidates.length) locked = candidates[Math.floor(rng() * candidates.length)];
    }

    const startRots = Array.from({ length: rows }, () => new Array(cols).fill(0));
    let scrambledAny = false;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === source.r && c === source.c) continue;
        if (basins.some(b => b.r === r && b.c === c)) continue;
        if (locked && locked.r === r && locked.c === c) continue;
        const turn = inTree[r][c] ? (1 + Math.floor(rng() * 3)) : Math.floor(rng() * 4);
        startRots[r][c] = turn;
        if (inTree[r][c] && rotMask(masks[r][c], turn) !== masks[r][c]) scrambledAny = true;
      }
    }
    if (!scrambledAny) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (inTree[r][c] && !(r === source.r && c === source.c) && !basins.some(b => b.r === r && b.c === c)) {
            startRots[r][c] = 1;
            break;
          }
        }
      }
    }

    return { rows, cols, masks, inTree, source, basins, locked, startRots };
  }

  function verifyCanais(d) {
    const zeroRots = Array.from({ length: d.rows }, () => new Array(d.cols).fill(0));
    const solvedEv = evaluateFlow(d.rows, d.cols, d.masks, zeroRots, d.source, d.basins);
    const startEv = evaluateFlow(d.rows, d.cols, d.masks, d.startRots, d.source, d.basins);
    return solvedEv.solved && !startEv.solved;
  }

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
      const d = generateCanais(seed, nivel);
      const ok = verifyCanais(d);
      return { ok, sig: `${d.source.r},${d.source.c}|${d.basins.map(b => `${b.r},${b.c}`).join(";")}` };
    };
  }

  const svg = $("can-svg");
  const canvas = $("can-canvas");
  const stageWrap = $("can-stage-wrap");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

  let cfg = CORE.getConfig(KEY);
  let data = null;
  let rots = null;
  let history = [];
  let hintCount = 0;
  let won = false;
  let touches = 0;
  let active = false;
  let rafId = null;
  let sprayParticles = [];
  let lastEval = null;

  const prefersReduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Tight dynamic architectural frame: ZERO wasted side margins -> >= 48px touch targets on 360px phone!
  function boardMetrics() {
    const pad = 44;
    const cell = data.cols >= 8 ? 86 : (data.cols === 6 ? 92 : 110);
    const svgW = data.cols * cell + pad * 2;
    const svgH = data.rows * cell + pad * 2;
    return { svgW, svgH, cell, ox: pad, oy: pad };
  }

  function getHints() {
    const theme = THEMES[cfg.tema] || THEMES.agua;
    let fixCell = null;
    for (let r = 0; r < data.rows && !fixCell; r++) {
      for (let c = 0; c < data.cols && !fixCell; c++) {
        if (!data.inTree[r][c]) continue;
        if (rotMask(data.masks[r][c], rots[r][c]) !== data.masks[r][c]) {
          fixCell = { r, c };
        }
      }
    }
    const h3 = fixCell
      ? `Neste arranjo, gire a placa da linha ${fixCell.r + 1}, coluna ${fixCell.c + 1} até fechar a emenda sem ${theme.leakSingular.toLowerCase()}.`
      : "Todas as peças principais já estão alinhadas.";
    return [
      `Siga o fluxo a partir de ${theme.sourceName} (borda esquerda): o jorro aponta exatamente a primeira emenda desalinhada.`,
      `Peças fora do caminho principal não precisam ser conectadas — feche o circuito apenas até ${theme.basinPlural.toLowerCase()}.`,
      h3
    ];
  }

  function renderLeakVisual(parent, theme, lx, ly, dir) {
    const g = sv("g", { "pointer-events": "none" }, parent);
    const dx = dir.dc, dy = dir.dr;
    const px = -dy, py = dx; // perpendicular vector

    if (theme.id === "agua") {
      // Vivid splashing water puddle + spraying turquoise-white fan!
      sv("ellipse", { cx: lx + dx * 6, cy: ly + dy * 6, rx: 17, ry: 13, fill: "rgba(44,198,219,0.45)", filter: "url(#c-glow)" }, g);
      [-1, 0, 1].forEach(k => {
        const tx = lx + dx * (20 - Math.abs(k) * 4) + px * k * 11;
        const ty = ly + dy * (20 - Math.abs(k) * 4) + py * k * 11;
        sv("path", {
          d: `M ${lx} ${ly} Q ${lx + dx * 10 + px * k * 4} ${ly + dy * 10 + py * k * 4} ${tx} ${ty}`,
          fill: "none", stroke: "#c8fbff", "stroke-width": k === 0 ? "3.4" : "2.4", "stroke-linecap": "round"
        }, g);
        sv("circle", { cx: tx + dx * 4, cy: ty + dy * 4, r: k === 0 ? 3.4 : 2.3, fill: "#eefdff" }, g);
      });
      sv("circle", { cx: lx, cy: ly, r: 7.5, fill: "#e6feff", stroke: "#2cc6db", "stroke-width": "2.4" }, g);
    } else if (theme.id === "vapor") {
      // Thick billowing white pressurized steam cloud shooting from open copper flange!
      [
        [dx * 8, dy * 8, 12, 0.86],
        [dx * 16 + px * 7, dy * 16 + py * 7, 11, 0.72],
        [dx * 18 - px * 6, dy * 18 - py * 6, 10, 0.68],
        [dx * 26 + px * 2, dy * 26 + py * 2, 13, 0.48]
      ].forEach(([ox, oy, r, op]) => {
        sv("circle", { cx: lx + ox, cy: ly + oy, r, fill: "#f7f2e8", opacity: String(op), filter: "url(#c-steam)" }, g);
      });
      [-1, 0, 1].forEach(k => {
        sv("line", {
          x1: lx, y1: ly, x2: lx + dx * 18 + px * k * 7, y2: ly + dy * 18 + py * k * 7,
          stroke: "#ffffff", "stroke-width": "2.2", "stroke-linecap": "round", opacity: "0.9"
        }, g);
      });
      sv("circle", { cx: lx, cy: ly, r: 6.5, fill: "#fff7e2", stroke: "#e69245", "stroke-width": "2.2" }, g);
    } else {
      // Bursting liquid-gold light spill + sparkling sun flare rays!
      sv("circle", { cx: lx + dx * 5, cy: ly + dy * 5, r: 16, fill: "rgba(245,194,66,0.42)", filter: "url(#c-glow)" }, g);
      for (let a = -2; a <= 2; a++) {
        const len = a === 0 ? 22 : (Math.abs(a) === 1 ? 17 : 12);
        sv("line", {
          x1: lx, y1: ly,
          x2: lx + dx * len + px * a * 6, y2: ly + dy * len + py * a * 6,
          stroke: "#fff6cc", "stroke-width": a === 0 ? "3" : "2", "stroke-linecap": "round"
        }, g);
      }
      sv("circle", { cx: lx, cy: ly, r: 7, fill: "#fffde8", stroke: "#f5c242", "stroke-width": "2.4" }, g);
    }
  }

  function renderSVG() {
    svg.replaceChildren();
    const theme = THEMES[cfg.tema] || THEMES.agua;
    const { svgW, svgH, cell, ox, oy } = boardMetrics();

    svg.setAttribute("viewBox", `0 0 ${svgW} ${svgH}`);
    canvas.width = svgW;
    canvas.height = svgH;
    if (stageWrap) stageWrap.style.maxWidth = data.cols >= 8 ? "620px" : "476px";

    lastEval = evaluateFlow(data.rows, data.cols, data.masks, rots, data.source, data.basins);

    const defs = sv("defs", {}, svg);

    const glow = sv("filter", { id: "c-glow", x: "-35%", y: "-35%", width: "170%", height: "170%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "3.2", result: "b" }, glow);
    const mg = sv("feMerge", {}, glow);
    sv("feMergeNode", { in: "b" }, mg);
    sv("feMergeNode", { in: "SourceGraphic" }, mg);

    const steamBlur = sv("filter", { id: "c-steam", x: "-40%", y: "-40%", width: "180%", height: "180%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "2.4" }, steamBlur);

    // Theme-specific rich material gradients!
    // AGUA: Warm sunlit carved limestone slab
    const limeGrad = sv("linearGradient", { id: "c-lime", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#b8a88b" }, limeGrad);
    sv("stop", { offset: "52%", "stop-color": "#948469" }, limeGrad);
    sv("stop", { offset: "100%", "stop-color": "#6e604a" }, limeGrad);

    const limeWet = sv("linearGradient", { id: "c-lime-wet", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#95998a" }, limeWet);
    sv("stop", { offset: "55%", "stop-color": "#6f776c" }, limeWet);
    sv("stop", { offset: "100%", "stop-color": "#4f5952" }, limeWet);

    // VAPOR: Riveted dark cast-iron plate + metallic cylindrical copper pipe!
    const ironGrad = sv("linearGradient", { id: "c-iron", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#343940" }, ironGrad);
    sv("stop", { offset: "55%", "stop-color": "#202429" }, ironGrad);
    sv("stop", { offset: "100%", "stop-color": "#13161a" }, ironGrad);

    const copperH = sv("linearGradient", { id: "c-cop-h", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#5e2a10" }, copperH);
    sv("stop", { offset: "28%", "stop-color": "#d67a42" }, copperH);
    sv("stop", { offset: "45%", "stop-color": "#ffbc82" }, copperH);
    sv("stop", { offset: "72%", "stop-color": "#a85224" }, copperH);
    sv("stop", { offset: "100%", "stop-color": "#421b08" }, copperH);

    const copperV = sv("linearGradient", { id: "c-cop-v", x1: "0", y1: "0", x2: "1", y2: "0" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#5e2a10" }, copperV);
    sv("stop", { offset: "28%", "stop-color": "#d67a42" }, copperV);
    sv("stop", { offset: "45%", "stop-color": "#ffbc82" }, copperV);
    sv("stop", { offset: "72%", "stop-color": "#a85224" }, copperV);
    sv("stop", { offset: "100%", "stop-color": "#421b08" }, copperV);

    // LUZ: Midnight carved basalt slab with gilded bronze/gold channel inlays!
    const basaltGrad = sv("linearGradient", { id: "c-basalt", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#262f42" }, basaltGrad);
    sv("stop", { offset: "55%", "stop-color": "#19202e" }, basaltGrad);
    sv("stop", { offset: "100%", "stop-color": "#0e121c" }, basaltGrad);

    const goldRing = sv("linearGradient", { id: "c-gold", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f2cf7e" }, goldRing);
    sv("stop", { offset: "50%", "stop-color": "#b58534" }, goldRing);
    sv("stop", { offset: "100%", "stop-color": "#6e4b14" }, goldRing);

    // 1. Theme-specific painted architectural border & recessed pit!
    if (theme.id === "agua") {
      sv("rect", { x: 0, y: 0, width: svgW, height: svgH, fill: "#121a1c" }, svg);
      sv("image", { href: "./assets/puzzles-teste/bg-canais-piso.jpg", x: 0, y: 0, width: svgW, height: svgH, preserveAspectRatio: "xMidYMid slice", opacity: "0.96" }, svg);
      sv("rect", { x: ox - 8, y: oy - 8, width: cell * data.cols + 16, height: cell * data.rows + 16, rx: 6, fill: "#131c1e", stroke: "#5c4d38", "stroke-width": "3" }, svg);
    } else if (theme.id === "vapor") {
      sv("rect", { x: 0, y: 0, width: svgW, height: svgH, fill: "#181412" }, svg);
      sv("image", { href: "./assets/puzzles-teste/tex-bronze-patina.jpg", x: 0, y: 0, width: svgW, height: svgH, preserveAspectRatio: "xMidYMid slice", opacity: "0.52" }, svg);
      // Heavy riveted industrial bronze-iron surround frame
      sv("rect", { x: 10, y: 10, width: svgW - 20, height: svgH - 20, rx: 10, fill: "none", stroke: "#9e6a3c", "stroke-width": "3.5" }, svg);
      [[22, 22], [svgW - 22, 22], [22, svgH - 22], [svgW - 22, svgH - 22]].forEach(([rx, ry]) => {
        sv("circle", { cx: rx, cy: ry, r: 7, fill: "#b87a42", stroke: "#2b1608", "stroke-width": "2" }, svg);
        sv("circle", { cx: rx - 2, cy: ry - 2, r: 2, fill: "#ffe0b2" }, svg);
      });
      sv("rect", { x: ox - 8, y: oy - 8, width: cell * data.cols + 16, height: cell * data.rows + 16, rx: 6, fill: "#0e1012", stroke: "#b87a42", "stroke-width": "3" }, svg);
    } else {
      sv("rect", { x: 0, y: 0, width: svgW, height: svgH, fill: "#0b0e17" }, svg);
      sv("image", { href: "./assets/puzzles-teste/tex-verdigris-slate.jpg", x: 0, y: 0, width: svgW, height: svgH, preserveAspectRatio: "xMidYMid slice", opacity: "0.35" }, svg);
      // Engraved golden temple mosaic border
      sv("rect", { x: 10, y: 10, width: svgW - 20, height: svgH - 20, rx: 10, fill: "none", stroke: "url(#c-gold)", "stroke-width": "2.6" }, svg);
      sv("rect", { x: 18, y: 18, width: svgW - 36, height: svgH - 36, rx: 7, fill: "none", stroke: "rgba(242,207,126,0.34)", "stroke-width": "1.2", "stroke-dasharray": "8 6" }, svg);
      sv("rect", { x: ox - 8, y: oy - 8, width: cell * data.cols + 16, height: cell * data.rows + 16, rx: 6, fill: "#080b12", stroke: "url(#c-gold)", "stroke-width": "2.8" }, svg);
    }

    const pipeW = Math.max(16, Math.round(cell * 0.27));
    const half = cell / 2;

    // 2. Render every tile with unmistakable theme materiality
    for (let r = 0; r < data.rows; r++) {
      for (let c = 0; c < data.cols; c++) {
        const x = ox + c * cell;
        const y = oy + r * cell;
        const isSource = r === data.source.r && c === data.source.c;
        const isBasin = data.basins.some(b => b.r === r && b.c === c);
        const isLocked = data.locked && data.locked.r === r && data.locked.c === c;
        const fixed = isSource || isBasin || isLocked;
        const wet = lastEval.visited[r][c];
        const m = rotMask(data.masks[r][c], rots[r][c]);

        const g = sv("g", {
          id: `can-tile-${r}-${c}`,
          transform: `translate(${x}, ${y})`,
          style: fixed ? "cursor:default" : "cursor:pointer",
          role: fixed ? "img" : "button",
          tabindex: fixed ? "-1" : "0",
          "aria-label": isSource ? theme.sourceName : (isBasin ? theme.basinName : `Peça ${r + 1},${c + 1}${isLocked ? " (presa)" : ""}`)
        }, svg);

        // --- A. TILE BASE MATERIAL ---
        if (theme.id === "agua") {
          // Chiseled warm limestone flagstone with 3D sunlit top-left bevel & dark mortar shadow!
          sv("rect", {
            x: 2, y: 2, width: cell - 4, height: cell - 4, rx: 5,
            fill: isLocked ? "#6e6256" : (wet ? "url(#c-lime-wet)" : "url(#c-lime)"),
            stroke: wet ? "#5bdbe8" : "#3a3225",
            "stroke-width": wet ? "2" : "1.6"
          }, g);
          // 3D sunlit limestone bevel highlight
          sv("path", { d: `M 5 ${cell - 6} L 5 5 L ${cell - 6} 5`, fill: "none", stroke: "rgba(255,248,230,0.34)", "stroke-width": "1.6" }, g);
          // Subtle organic moss tuck on alternating stone corners
          if ((r * 7 + c * 11) % 3 === 0) {
            sv("path", { d: "M 4 14 Q 8 6 16 4 L 4 4 Z", fill: "rgba(74,104,62,0.55)" }, g);
          }
        } else if (theme.id === "vapor") {
          // Heavy dark cast-iron floor plate with 4 corner iron rivets
          sv("rect", {
            x: 2, y: 2, width: cell - 4, height: cell - 4, rx: 4,
            fill: "url(#c-iron)",
            stroke: wet ? "#f2b86b" : "#4b525a",
            "stroke-width": wet ? "2" : "1.5"
          }, g);
          sv("path", { d: `M 5 ${cell - 5} L 5 5 L ${cell - 5} 5`, fill: "none", stroke: "rgba(220,235,250,0.12)", "stroke-width": "1.2" }, g);
          [[9, 9], [cell - 9, 9], [9, cell - 9], [cell - 9, cell - 9]].forEach(([rx, ry]) => {
            sv("circle", { cx: rx, cy: ry, r: 2.6, fill: "#5a636c", stroke: "#0c0e10", "stroke-width": "0.9" }, g);
          });
        } else {
          // Carved midnight basalt tile with fine antique gold corner inlay
          sv("rect", {
            x: 2, y: 2, width: cell - 4, height: cell - 4, rx: 5,
            fill: "url(#c-basalt)",
            stroke: wet ? "#f5c242" : "rgba(186,144,68,0.45)",
            "stroke-width": wet ? "2" : "1.4"
          }, g);
          sv("rect", { x: 6, y: 6, width: cell - 12, height: cell - 12, rx: 3, fill: "none", stroke: "rgba(242,207,126,0.12)", "stroke-width": "1" }, g);
        }

        // --- B. CHANNELS / PIPES / GILDED GROOVES ---
        const drawStroke = (col, width, extra = {}) => {
          const attrs = { stroke: col, "stroke-width": width, "stroke-linecap": "butt", fill: "none", ...extra };
          if (m & N) sv("line", { x1: half, y1: half, x2: half, y2: 2, ...attrs }, g);
          if (m & E) sv("line", { x1: half, y1: half, x2: cell - 2, y2: half, ...attrs }, g);
          if (m & S) sv("line", { x1: half, y1: half, x2: half, y2: cell - 2, ...attrs }, g);
          if (m & W) sv("line", { x1: half, y1: half, x2: 2, y2: half, ...attrs }, g);
          sv("circle", { cx: half, cy: half, r: width * 0.5, fill: col, ...(extra.filter ? { filter: extra.filter } : {}) }, g);
        };

        if (theme.id === "agua") {
          // Deep chiseled dark slate groove rimmed with carved stone lip (HUGE contrast against bright limestone!)
          drawStroke("#3b3528", pipeW + 7);
          drawStroke("#162328", pipeW + 2);
          if (wet) {
            drawStroke(theme.flow, pipeW - 3, { filter: "url(#c-glow)" });
            drawStroke(theme.flowMid, pipeW * 0.55);
            drawStroke(theme.flowHi, Math.max(2.6, pipeW * 0.22), { "stroke-dasharray": "10 6" });
          } else {
            // Dry recessed channel inner shadow floor
            drawStroke("#223238", pipeW - 7);
          }
        } else if (theme.id === "vapor") {
          // REAL METALLIC CYLINDRICAL COPPER PIPES (drawn as <rect> so linearGradients gleam!) + bolted brass flanges!
          const drawCopperArm = (x, y, w, h, isVert) => {
            const grad = isVert ? "url(#c-cop-v)" : "url(#c-cop-h)";
            sv("rect", { x: x - 2, y: y - 2, width: w + 4, height: h + 4, rx: 2, fill: "#180b04" }, g);
            sv("rect", { x, y, width: w, height: h, fill: grad }, g);
          };
          if (m & N) drawCopperArm(half - pipeW / 2, 3, pipeW, half - 3, true);
          if (m & S) drawCopperArm(half - pipeW / 2, half, pipeW, half - 3, true);
          if (m & E) drawCopperArm(half, half - pipeW / 2, half - 3, pipeW, false);
          if (m & W) drawCopperArm(3, half - pipeW / 2, half - 3, pipeW, false);
          // Cast copper elbow/T junction hub in center
          sv("circle", { cx: half, cy: half, r: pipeW * 0.58, fill: "#c46b35", stroke: "#2b1306", "stroke-width": "2" }, g);
          sv("circle", { cx: half - 2.5, cy: half - 2.5, r: pipeW * 0.28, fill: "#ffcca0", opacity: "0.8" }, g);

          // Bolted brass flange collars at every open pipe rim (unmistakable steampunk copper!)
          const fw = pipeW + 9;
          const drawFlange = (fx, fy, w, h) => {
            sv("rect", { x: fx, y: fy, width: w, height: h, rx: 2, fill: "#d49c4e", stroke: "#3b220a", "stroke-width": "1.3" }, g);
          };
          if (m & N) drawFlange(half - fw / 2, 2, fw, 6);
          if (m & S) drawFlange(half - fw / 2, cell - 8, fw, 6);
          if (m & W) drawFlange(2, half - fw / 2, 6, fw);
          if (m & E) drawFlange(cell - 8, half - fw / 2, 6, fw);

          // Pressurized glowing steam rushing through active copper pipes
          if (wet) {
            drawStroke(theme.flow, pipeW * 0.52, { filter: "url(#c-glow)" });
            drawStroke(theme.flowHi, Math.max(3, pipeW * 0.24), { "stroke-dasharray": "9 6" });
          }
        } else {
          // LUZ: Gilded antique-gold channel rims framing deep obsidian crystal troughs (high contrast even when unlit!)
          drawStroke("#b5893c", pipeW + 6);
          drawStroke("#080b12", pipeW);
          if (wet) {
            drawStroke(theme.flow, pipeW - 4, { filter: "url(#c-glow)" });
            drawStroke(theme.flowMid, pipeW * 0.52);
            drawStroke(theme.flowHi, Math.max(2.6, pipeW * 0.22));
          } else {
            // Subtle gilded floor filament inside empty crystal groove
            drawStroke("rgba(186,144,68,0.28)", 3);
          }
        }

        // --- C. SOURCE MEDALLION (Theme-distinct!) ---
        if (isSource) {
          if (theme.id === "agua") {
            // Antique bronze rosette fountain head with turquoise spring
            sv("circle", { cx: half, cy: half, r: cell * 0.34, fill: "url(#c-gold)", stroke: "#291a08", "stroke-width": "2.2" }, g);
            sv("circle", { cx: half, cy: half, r: cell * 0.25, fill: "#133036", stroke: "#ffe4a0", "stroke-width": "1.6" }, g);
            sv("circle", { cx: half, cy: half, r: cell * 0.17, fill: theme.flow, filter: "url(#c-glow)" }, g);
            sv("circle", { cx: half - 3, cy: half - 3, r: cell * 0.07, fill: "#ffffff", opacity: "0.9" }, g);
          } else if (theme.id === "vapor") {
            // Copper boiler drum with brass pressure gauge dial & red needle!
            sv("circle", { cx: half, cy: half, r: cell * 0.35, fill: "#b8622e", stroke: "#ffe0a8", "stroke-width": "2.4" }, g);
            sv("circle", { cx: half, cy: half, r: cell * 0.24, fill: "#f4ebd6", stroke: "#3b220a", "stroke-width": "1.8" }, g);
            sv("line", { x1: half, y1: half, x2: half + cell * 0.14, y2: half - cell * 0.12, stroke: "#b82e1e", "stroke-width": "2.6", "stroke-linecap": "round" }, g);
            sv("circle", { cx: half, cy: half, r: 3.5, fill: "#2b1a0c" }, g);
          } else {
            // Faceted radiant sun-prism crystal in gold octagonal bezel
            const r1 = cell * 0.34;
            const oct = Array.from({ length: 8 }, (_, k) => {
              const a = (k * Math.PI) / 4 + Math.PI / 8;
              return `${(half + Math.cos(a) * r1).toFixed(1)},${(half + Math.sin(a) * r1).toFixed(1)}`;
            }).join(" ");
            sv("polygon", { points: oct, fill: "url(#c-gold)", stroke: "#2b1c08", "stroke-width": "2" }, g);
            sv("circle", { cx: half, cy: half, r: cell * 0.21, fill: "#fff2a6", filter: "url(#c-glow)" }, g);
            sv("circle", { cx: half, cy: half, r: cell * 0.1, fill: "#ffffff" }, g);
          }
        }

        // --- D. BASIN / VALVE / CRYSTAL RECEIVER (Theme-distinct!) ---
        if (isBasin) {
          if (theme.id === "agua") {
            // Recessed carved stone pool basin with bronze rim
            sv("circle", { cx: half, cy: half, r: cell * 0.35, fill: "#4a3e2d", stroke: wet ? "#ffe8a6" : "#c79a52", "stroke-width": "2.8" }, g);
            sv("circle", { cx: half, cy: half, r: cell * 0.25, fill: wet ? theme.flow : "#141f24", filter: wet ? "url(#c-glow)" : "" }, g);
            if (wet) {
              sv("circle", { cx: half, cy: half, r: cell * 0.15, fill: "none", stroke: "#eefdff", "stroke-width": "2", opacity: "0.85" }, g);
            } else {
              // Teardrop water-needed symbol
              sv("path", { d: `M ${half} ${half - 10} C ${half + 7} ${half} ${half + 7} ${half + 8} ${half} ${half + 9} C ${half - 7} ${half + 8} ${half - 7} ${half} ${half} ${half - 10} Z`, fill: "none", stroke: "#9ed6de", "stroke-width": "1.8" }, g);
            }
          } else if (theme.id === "vapor") {
            // Sculpted spoked brass handwheel valve!
            const vr = cell * 0.33;
            sv("circle", { cx: half, cy: half, r: vr, fill: wet ? "rgba(240,180,104,0.28)" : "#171412", stroke: wet ? "#ffe29c" : "#c98b44", "stroke-width": "4.5" }, g);
            for (let k = 0; k < 4; k++) {
              const a = (k * Math.PI) / 4;
              sv("line", {
                x1: half - Math.cos(a) * (vr - 2), y1: half - Math.sin(a) * (vr - 2),
                x2: half + Math.cos(a) * (vr - 2), y2: half + Math.sin(a) * (vr - 2),
                stroke: wet ? "#ffe29c" : "#b87a38", "stroke-width": "3"
              }, g);
            }
            sv("circle", { cx: half, cy: half, r: cell * 0.12, fill: wet ? "#fff6d4" : "#3b2410", stroke: "#e6b868", "stroke-width": "1.8" }, g);
          } else {
            // Hexagonal faceted crystal gem receptor in gold prongs!
            const hr = cell * 0.34;
            const hex = Array.from({ length: 6 }, (_, k) => {
              const a = (k * Math.PI) / 3 - Math.PI / 6;
              return `${(half + Math.cos(a) * hr).toFixed(1)},${(half + Math.sin(a) * hr).toFixed(1)}`;
            }).join(" ");
            sv("polygon", {
              points: hex,
              fill: wet ? "#f7ca48" : "#182034",
              stroke: wet ? "#fff8cc" : "#c99a46",
              "stroke-width": "2.6",
              filter: wet ? "url(#c-glow)" : ""
            }, g);
            const inner = Array.from({ length: 6 }, (_, k) => {
              const a = (k * Math.PI) / 3 - Math.PI / 6;
              return `${(half + Math.cos(a) * hr * 0.52).toFixed(1)},${(half + Math.sin(a) * hr * 0.52).toFixed(1)}`;
            }).join(" ");
            sv("polygon", { points: inner, fill: wet ? "#fffce0" : "#27324d", stroke: wet ? "#fff" : "#7884a6", "stroke-width": "1.2" }, g);
          }
        }

        // --- E. HEAVY LOCKED CLAMPS ON N3 LOCKED TILE ---
        if (isLocked) {
          [[10, 10], [cell - 10, 10], [10, cell - 10], [cell - 10, cell - 10]].forEach(([bx, by]) => {
            sv("rect", { x: bx - 6, y: by - 6, width: 12, height: 12, rx: 2, fill: "#4a5159", stroke: "#0e1012", "stroke-width": "1.6" }, g);
            sv("circle", { cx: bx, cy: by, r: 2.8, fill: "#b8c4ce" }, g);
          });
        }

        if (!fixed) {
          const onRot = () => rotateTile(r, c);
          g.addEventListener("click", onRot);
          g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onRot(); } });
        }
      }
    }

    // 3. Draw dramatic thematic leaks right on the open seams (visible even in static screenshots!)
    if (lastEval.leaks.length > 0 && !won) {
      lastEval.leaks.slice(0, 3).forEach(lk => {
        const lx = ox + lk.c * cell + half + lk.dir.dc * (half - 1);
        const ly = oy + lk.r * cell + half + lk.dir.dr * (half - 1);
        renderLeakVisual(svg, theme, lx, ly, lk.dir);
      });
    }

    const st = $("can-stat");
    if (st) st.textContent = `${theme.basinPlural}: ${lastEval.filledBasins}/${data.basins.length} · ${theme.leakPlural}: ${lastEval.leaks.length}`;
  }

  function rotateTile(r, c) {
    if (won) return;
    const theme = THEMES[cfg.tema] || THEMES.agua;
    history.push({ r, c, prev: rots[r][c] });
    rots[r][c] = (rots[r][c] + 1) % 4;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
    foley.stoneGrind();
    renderSVG();

    if (lastEval.solved) {
      won = true;
      foley.waterSplash();
      CORE.markSolved(KEY);
      CORE.setStatus("can-status", "ok", `Todos os ${theme.basinPlural.toLowerCase()} foram ativados e nenhuma emenda vaza!`);
      CORE.renderVictory(
        "can-victory", KEY,
        theme.winTitle,
        `O fluxo percorreu a grade ${data.rows}×${data.cols} e completou ${data.basins.length} ${theme.basinPlural.toLowerCase()} sem nenhum ${theme.leakSingular.toLowerCase()}.`,
        () => resetPuzzle(),
        { touches, hints: hintCount }
      );
    } else if (lastEval.leaks.length > 0) {
      const lk = lastEval.leaks[0];
      CORE.setStatus("can-status", "info", `${theme.leakSingular} na linha ${lk.r + 1}, coluna ${lk.c + 1} (${lastEval.leaks.length} abertos · ${lastEval.filledBasins}/${data.basins.length} ${theme.basinPlural.toLowerCase()}).`);
    }
  }

  function tick() {
    if (!active) { rafId = null; return; }
    const { svgW, svgH, cell, ox, oy } = boardMetrics();
    ctx.clearRect(0, 0, svgW, svgH);

    const reduced = prefersReduced();
    if (!reduced && lastEval && lastEval.leaks.length > 0 && !won) {
      const theme = THEMES[cfg.tema] || THEMES.agua;
      const half = cell / 2;
      const activeLeaks = lastEval.leaks.slice(0, 3);
      for (const lk of activeLeaks) {
        if (Math.random() < 0.52) {
          const lx = ox + lk.c * cell + half + lk.dir.dc * (half - 1);
          const ly = oy + lk.r * cell + half + lk.dir.dr * (half - 1);
          sprayParticles.push({
            x: lx, y: ly,
            vx: lk.dir.dc * (1.8 + Math.random() * 2.2) + (Math.random() - 0.5) * 2.2,
            vy: lk.dir.dr * (1.8 + Math.random() * 2.2) + (Math.random() - 0.5) * 2.2,
            r: theme.id === "vapor" ? (3.5 + Math.random() * 4.5) : (2.2 + Math.random() * 2.6),
            life: 1.0,
            color: theme.leakColor
          });
        }
      }
    }

    for (let i = sprayParticles.length - 1; i >= 0; i--) {
      const p = sprayParticles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.036;
      if (p.life <= 0) { sprayParticles.splice(i, 1); continue; }
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    rafId = requestAnimationFrame(tick);
  }

  function resetPuzzle() {
    cfg = CORE.getConfig(KEY);
    const theme = THEMES[cfg.tema] || THEMES.agua;
    data = generateCanais(cfg.seed, cfg.nivel);
    rots = data.startRots.map(row => row.slice());
    history = [];
    sprayParticles = [];
    won = false;
    touches = 0;
    hintCount = cfg.dica ? 1 : 0;
    CORE.resetPuzzleStats(KEY);
    CORE.setPuzzleStats(KEY, { touches: 0, hints: hintCount });
    const v = $("can-victory");
    if (v) v.hidden = true;
    const k = $("can-kicker"); if (k) k.textContent = theme.kicker;
    const t = $("t-canais"); if (t) t.textContent = theme.title;
    const b = $("can-brief"); if (b) b.textContent = theme.brief + (data.locked ? " Uma peça parafusada não gira." : "");
    CORE.renderHints("can-hints", "can-hint", getHints(), hintCount);
    CORE.setStatus("can-status", "info", theme.prompt);
    renderSVG();
  }

  $("can-undo")?.addEventListener("click", () => {
    if (won || !history.length) return;
    const last = history.pop();
    rots[last.r][last.c] = last.prev;
    foley.paperLift();
    renderSVG();
  });
  $("can-hint")?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.renderHints("can-hints", "can-hint", list, hintCount);
    }
  });
  $("can-reset")?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
  CORE.registerTabHook(KEY, isAct => {
    active = isAct;
    if (isAct && !rafId) rafId = requestAnimationFrame(tick);
  });
})();
