/* ============================================================================
   PUZZLE 23: OS BRASEIROS IRMÃOS (braseiros · Improviso · fogo, cristal, agua)
   RODADA 2 (MUSEU — 3 MUNDOS MATERIAIS COMPLETOS + ARENA JUSTA 680×560):
   - fogo:    salão circular de templo pintado (bg-braseiros-salao.jpg), braseiros
              de ferro forjado com lenha carbonizada em cruz (apagado) / chamas
              multicamadas (aceso), ligados por ELOS DE CORRENTE DE FERRO reais.
   - cristal: santuário de basalto/obsidiana com veios rúnicos gravados na pedra,
              pedestais octogonais com quartzo cinza-escuro (inativo) / cristais
              ametista prismáticos radiantes (ativo).
   - agua:    pátio claro de mármore travertino pintado (bg-canais-piso.jpg),
              bacias esculpidas de mármore com roseta seca (vazia) / fontes
              turquesa borbulhantes com espuma (jorrando), ligadas por CANALETAS
              esculpidas na pedra.
   * ZERO anel decorativo cruzando os nós — apenas as ligações reais do grafo!
   * Gerado de trás para frente + verificado por eliminação gaussiana em GF(2).
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;

  const { $, sv, foley, mulberry32, hashSeed } = CORE;
  const KEY = "braseiros";
  const W = 680;
  const H = 560;

  const THEMES = {
    fogo: {
      id: "fogo",
      kicker: "Improviso · Braseiros de Ferro",
      title: "Os Braseiros Irmãos",
      brief: "Toque em um braseiro para inverter o estado dele e dos que estão ligados a ele por correntes de ferro. Acenda todos ao mesmo tempo.",
      noun: "braseiro",
      linkName: "correntes de ferro",
      statWord: "Acesos",
      onLabel: "aceso", offLabel: "apagado",
      prompt: "Siga as correntes de ferro no piso: apenas os braseiros acorrentados respondem juntos.",
      winTitle: "Salão em Chamas!",
      winMsg: "Todos os braseiros ardem em uníssono pelo salão!",
      particle: "#ffdf94"
    },
    cristal: {
      id: "cristal",
      kicker: "Improviso · Pilares de Cristal",
      title: "Os Cristais Irmãos",
      brief: "Toque em um pilar de cristal para inverter o estado dele e dos ligados a ele por veios rúnicos. Ative todos os cristais.",
      noun: "pilar",
      linkName: "veios rúnicos",
      statWord: "Ativos",
      onLabel: "ativo", offLabel: "apagado",
      prompt: "Siga os veios rúnicos gravados no basalto: apenas os pilares conectados ressoam juntos.",
      winTitle: "Cristais em Ressonância!",
      winMsg: "Todos os pilares de cristal brilham em harmonia!",
      particle: "#e8d2ff"
    },
    agua: {
      id: "agua",
      kicker: "Improviso · Fontes de Mármore",
      title: "As Fontes Irmãs",
      brief: "Toque em uma fonte de mármore para inverter o estado dela e das ligadas por canaletas de pedra. Faça todas jorrarem juntas.",
      noun: "fonte",
      linkName: "canaletas de pedra",
      statWord: "Jorrando",
      onLabel: "jorrando", offLabel: "seca",
      prompt: "Siga as canaletas esculpidas no mármore: apenas as fontes ligadas mudam juntas.",
      winTitle: "Pátio das Fontes Vivo!",
      winMsg: "Todas as fontes jorram em uníssono pelo pátio de mármore!",
      particle: "#d6fcff"
    }
  };

  // Tight, generous hall layouts inside 680x560 (ZERO wasted side margins -> >= 56px touch targets on 360px phone!)
  const LAYOUTS = {
    5: [
      { x: 340, y: 92 },
      { x: 118, y: 238 }, { x: 562, y: 238 },
      { x: 196, y: 446 }, { x: 484, y: 446 }
    ],
    7: [
      { x: 340, y: 280 },
      { x: 340, y: 84 },
      { x: 546, y: 178 }, { x: 546, y: 382 },
      { x: 340, y: 470 },
      { x: 134, y: 382 }, { x: 134, y: 178 }
    ],
    9: [
      { x: 340, y: 280 },
      { x: 158, y: 102 }, { x: 340, y: 76 }, { x: 522, y: 102 },
      { x: 584, y: 280 }, { x: 522, y: 454 },
      { x: 340, y: 478 }, { x: 158, y: 454 }, { x: 96, y: 280 }
    ]
  };

  // Independent GF(2) Gaussian elimination solver
  function solveGF2(adj, currentLit) {
    const n = adj.length;
    const mat = Array.from({ length: n }, (_, r) => {
      const row = new Array(n + 1).fill(0);
      row[r] = 1;
      for (const nb of adj[r]) row[nb] = 1;
      row[n] = currentLit[r] ? 0 : 1;
      return row;
    });

    const pivotCol = new Array(n).fill(-1);
    let row = 0;
    for (let col = 0; col < n && row < n; col++) {
      let sel = -1;
      for (let r = row; r < n; r++) if (mat[r][col] === 1) { sel = r; break; }
      if (sel < 0) continue;
      [mat[row], mat[sel]] = [mat[sel], mat[row]];
      pivotCol[row] = col;
      for (let r = 0; r < n; r++) {
        if (r !== row && mat[r][col] === 1) {
          for (let c = col; c <= n; c++) mat[r][c] ^= mat[row][c];
        }
      }
      row++;
    }

    for (let r = row; r < n; r++) {
      if (mat[r][n] === 1) return null;
    }
    const sol = new Array(n).fill(0);
    for (let r = 0; r < row; r++) sol[pivotCol[r]] = mat[r][n];
    return sol;
  }

  function generateBraseiros(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `braseiros:n${nivel}`));
    const n = nivel === 1 ? 5 : (nivel === 2 ? 7 : 9);
    const coords = LAYOUTS[n];
    const adj = Array.from({ length: n }, () => []);
    const edges = [];

    const addEdge = (a, b) => {
      if (a === b || adj[a].includes(b)) return;
      adj[a].push(b);
      adj[b].push(a);
      edges.push([Math.min(a, b), Math.max(a, b)]);
    };

    if (n === 5) {
      for (let i = 0; i < 5; i++) addEdge(i, (i + 1) % 5);
      const c1 = Math.floor(rng() * 5);
      addEdge(c1, (c1 + 2) % 5);
    } else {
      const outer = n - 1;
      for (let i = 0; i < outer; i++) addEdge(1 + i, 1 + ((i + 1) % outer));
      const spokeCount = nivel === 2 ? 3 : 4;
      const perm = Array.from({ length: outer }, (_, i) => i + 1);
      for (let i = perm.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [perm[i], perm[j]] = [perm[j], perm[i]];
      }
      for (let s = 0; s < spokeCount; s++) addEdge(0, perm[s]);
    }

    const startLit = new Array(n).fill(1);
    const pressCount = nivel === 1 ? (2 + Math.floor(rng() * 2)) : (nivel === 2 ? (3 + Math.floor(rng() * 2)) : (4 + Math.floor(rng() * 2)));
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const chosen = order.slice(0, pressCount);
    const toggle = (arr, idx) => {
      arr[idx] ^= 1;
      for (const nb of adj[idx]) arr[nb] ^= 1;
    };
    chosen.forEach(idx => toggle(startLit, idx));
    if (startLit.filter(v => v === 0).length < 2) {
      toggle(startLit, order[pressCount % n]);
    }

    const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
    return { n, coords, adj, edges, startLit, labels: roman.slice(0, n) };
  }

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
      const d = generateBraseiros(seed, nivel);
      const sol = solveGF2(d.adj, d.startLit);
      const notSolved = d.startLit.some(v => v === 0);
      return { ok: !!sol && notSolved, sig: `${d.startLit.join("")}|${d.edges.map(e => e.join("-")).join(",")}` };
    };
  }

  const svg = $("bra-svg");
  const canvas = $("bra-canvas");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

  let cfg = CORE.getConfig(KEY);
  let data = null;
  let lit = [];
  let history = [];
  let hintCount = 0;
  let won = false;
  let touches = 0;
  let active = false;
  let rafId = null;
  let embers = [];

  const prefersReduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function getHints() {
    const theme = THEMES[cfg.tema] || THEMES.fogo;
    const sol = solveGF2(data.adj, lit);
    const stepIdx = sol ? sol.findIndex(v => v === 1) : -1;
    const h3 = stepIdx >= 0
      ? `Neste arranjo, tocar em ${data.labels[stepIdx]} faz parte da sequência exata que ativa todos.`
      : "Todos já estão ativos!";
    return [
      "A ordem dos toques não importa, e tocar duas vezes no mesmo elemento anula o efeito.",
      `Observe apenas as ligações reais (${theme.linkName}): só os conectados mudam junto com o escolhido.`,
      h3
    ];
  }

  function drawLink(parent, theme, pa, pb, bothLit) {
    const dx = pb.x - pa.x, dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx) * (180 / Math.PI);

    if (theme.id === "fogo") {
      // REAL FORGED IRON INTERLOCKING CHAIN LINKS!
      sv("line", { x1: pa.x + 3, y1: pa.y + 6, x2: pb.x + 3, y2: pb.y + 6, stroke: "rgba(0,0,0,0.65)", "stroke-width": "12", "stroke-linecap": "round" }, parent);
      const step = 16;
      const count = Math.floor(dist / step);
      const ux = dx / dist, uy = dy / dist;
      for (let k = 2; k <= count - 2; k++) {
        const lx = pa.x + ux * (k * step);
        const ly = pa.y + uy * (k * step);
        const flat = k % 2 === 0;
        sv("ellipse", {
          cx: lx, cy: ly,
          rx: flat ? 8.5 : 5, ry: flat ? 4.6 : 2.6,
          fill: flat ? "none" : (bothLit ? "#d99848" : "#6a747d"),
          stroke: bothLit ? "#f5be6b" : "#89949e",
          "stroke-width": flat ? "3.1" : "1.8",
          transform: `rotate(${ang.toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)})`
        }, parent);
      }
    } else if (theme.id === "cristal") {
      // CARVED RUNIC CRYSTAL VEINS INLAID IN BASALT (NO iron chains!)
      sv("line", { x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, stroke: "#07070f", "stroke-width": "14" }, parent);
      sv("line", { x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, stroke: bothLit ? "#9d6cff" : "#44486b", "stroke-width": "8", ...(bothLit ? { filter: "url(#b-glow)" } : {}) }, parent);
      sv("line", { x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, stroke: bothLit ? "#f6e8ff" : "#7e86b0", "stroke-width": "2.4", "stroke-dasharray": "10 6" }, parent);
      // Small diamond crystal rune nodes along vein midpoint
      const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
      sv("polygon", {
        points: `${mx},${my - 7} ${mx + 7},${my} ${mx},${my + 7} ${mx - 7},${my}`,
        fill: bothLit ? "#f0d4ff" : "#3a3f5e", stroke: bothLit ? "#ffffff" : "#858eb8", "stroke-width": "1.5"
      }, parent);
    } else {
      // CARVED TRAVERTINE STONE WATER CHANNELS / CANALETAS (NO iron chains!)
      sv("line", { x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, stroke: "#5c4e38", "stroke-width": "18" }, parent);
      sv("line", { x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, stroke: "#263338", "stroke-width": "12" }, parent);
      if (bothLit) {
        sv("line", { x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, stroke: "#2cc6db", "stroke-width": "9", filter: "url(#b-glow)" }, parent);
        sv("line", { x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, stroke: "#e6feff", "stroke-width": "2.5", "stroke-dasharray": "10 7" }, parent);
      } else {
        sv("line", { x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, stroke: "#3a4547", "stroke-width": "6" }, parent);
      }
    }
  }

  function renderSVG() {
    svg.replaceChildren();
    const theme = THEMES[cfg.tema] || THEMES.fogo;
    const defs = sv("defs", {}, svg);

    const glow = sv("filter", { id: "b-glow", filterUnits: "userSpaceOnUse", x: String(-W), y: String(-H), width: String(W * 2), height: String(H * 2) }, defs);
    sv("feGaussianBlur", { stdDeviation: "4", result: "b" }, glow);
    const mg = sv("feMerge", {}, glow);
    sv("feMergeNode", { in: "b" }, mg);
    sv("feMergeNode", { in: "SourceGraphic" }, mg);

    const fireAura = sv("radialGradient", { id: "b-fire-a", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(255,156,52,0.58)" }, fireAura);
    sv("stop", { offset: "55%", "stop-color": "rgba(235,98,28,0.22)" }, fireAura);
    sv("stop", { offset: "100%", "stop-color": "rgba(235,98,28,0)" }, fireAura);

    const crysAura = sv("radialGradient", { id: "b-crys-a", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(182,124,255,0.56)" }, crysAura);
    sv("stop", { offset: "58%", "stop-color": "rgba(130,72,226,0.22)" }, crysAura);
    sv("stop", { offset: "100%", "stop-color": "rgba(130,72,226,0)" }, crysAura);

    const watAura = sv("radialGradient", { id: "b-wat-a", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(62,212,232,0.5)" }, watAura);
    sv("stop", { offset: "58%", "stop-color": "rgba(38,168,192,0.18)" }, watAura);
    sv("stop", { offset: "100%", "stop-color": "rgba(38,168,192,0)" }, watAura);

    const ironBowl = sv("radialGradient", { id: "b-iron-bowl", cx: "34%", cy: "30%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#6e6254" }, ironBowl);
    sv("stop", { offset: "52%", "stop-color": "#38322c" }, ironBowl);
    sv("stop", { offset: "100%", "stop-color": "#171412" }, ironBowl);

    const marbleBowl = sv("radialGradient", { id: "b-marble", cx: "32%", cy: "28%", r: "72%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f4ece0" }, marbleBowl);
    sv("stop", { offset: "58%", "stop-color": "#cfc3ad" }, marbleBowl);
    sv("stop", { offset: "100%", "stop-color": "#877a66" }, marbleBowl);

    const basaltPed = sv("linearGradient", { id: "b-basalt", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#3c415c" }, basaltPed);
    sv("stop", { offset: "55%", "stop-color": "#23273b" }, basaltPed);
    sv("stop", { offset: "100%", "stop-color": "#111320" }, basaltPed);

    // 1. THREE COMPLETELY DISTINCT PAINTED FLOOR ENVIRONMENTS!
    if (theme.id === "fogo") {
      // Custom painted sunken circular Greek temple hall floor (`bg-braseiros-salao.jpg`, 188 KB)
      sv("rect", { x: 0, y: 0, width: W, height: H, fill: "#111417" }, svg);
      sv("image", { href: "./assets/puzzles-teste/bg-braseiros-salao.jpg", x: 0, y: 0, width: W, height: H, preserveAspectRatio: "xMidYMid slice", opacity: "0.86" }, svg);
      // Warm smoky dungeon contrast glaze so chains & braziers pop dramatically
      sv("rect", { x: 0, y: 0, width: W, height: H, fill: "rgba(12,10,9,0.44)" }, svg);
    } else if (theme.id === "cristal") {
      // Deep obsidian-basalt arcane sanctum floor with faint violet vignette & carved stone flagstones
      sv("rect", { x: 0, y: 0, width: W, height: H, fill: "#0d0e1a" }, svg);
      sv("image", { href: "./assets/puzzles-teste/tex-verdigris-slate.jpg", x: 0, y: 0, width: W, height: H, preserveAspectRatio: "xMidYMid slice", opacity: "0.28" }, svg);
      sv("rect", { x: 0, y: 0, width: W, height: H, fill: "rgba(16,12,34,0.62)" }, svg);
      // Corner obsidian monolith border inlays (never crossing nodes!)
      sv("rect", { x: 14, y: 14, width: W - 28, height: H - 28, rx: 10, fill: "none", stroke: "rgba(154,126,232,0.34)", "stroke-width": "2" }, svg);
      [[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34]].forEach(([kx, ky]) => {
        sv("polygon", { points: `${kx},${ky - 12} ${kx + 12},${ky} ${kx},${ky + 12} ${kx - 12},${ky}`, fill: "rgba(154,126,232,0.22)", stroke: "rgba(196,170,255,0.52)", "stroke-width": "1.5" }, svg);
      });
    } else {
      // BRIGHT SUNLIT MEDITERRANEAN TRAVERTINE MARBLE COURTYARD (total visual contrast vs dark fogo/cristal!)
      sv("rect", { x: 0, y: 0, width: W, height: H, fill: "#b8aa90" }, svg);
      sv("image", { href: "./assets/puzzles-teste/bg-canais-piso.jpg", x: 0, y: 0, width: W, height: H, preserveAspectRatio: "xMidYMid slice", opacity: "0.52" }, svg);
      // Warm sunlit limestone travertine courtyard tiles
      sv("rect", { x: 24, y: 24, width: W - 48, height: H - 48, rx: 10, fill: "rgba(196,182,154,0.82)", stroke: "#756549", "stroke-width": "3" }, svg);
      // Subtle courtyard flagstone grid lines + mossy seam flecks
      for (let gx = 96; gx < W - 40; gx += 78) {
        sv("line", { x1: gx, y1: 26, x2: gx, y2: H - 26, stroke: "rgba(92,78,56,0.22)", "stroke-width": "1.4" }, svg);
      }
      for (let gy = 96; gy < H - 40; gy += 78) {
        sv("line", { x1: 26, y1: gy, x2: W - 26, y2: gy, stroke: "rgba(92,78,56,0.22)", "stroke-width": "1.4" }, svg);
      }
    }

    // 2. REAL GRAPH LINKS ONLY (ZERO deceptive decorative circle through outer nodes!)
    const linkG = sv("g", {}, svg);
    for (const [a, b] of data.edges) {
      drawLink(linkG, theme, data.coords[a], data.coords[b], !!(lit[a] && lit[b]));
    }

    // 3. SCULPTED THEME-DISTINCT NODES (56px+ touch targets on 360px phone!)
    const nodeR = data.n >= 9 ? 44 : 50;
    for (let i = 0; i < data.n; i++) {
      const { x, y } = data.coords[i];
      const isOn = !!lit[i];
      const g = sv("g", {
        id: `bra-node-${i}`,
        transform: `translate(${x}, ${y})`,
        style: "cursor:pointer",
        role: "button",
        tabindex: "0",
        "aria-label": `${theme.noun} ${data.labels[i]} (${isOn ? theme.onLabel : theme.offLabel})`
      }, svg);

      // Generous invisible touch target
      sv("circle", { cx: 0, cy: 0, r: nodeR + 12, fill: "transparent" }, g);

      if (theme.id === "fogo") {
        // --- FOGO: Forged Iron Brazier Cauldron + Crossed Charred Logs (off) / Multi-layered Flames (on) ---
        if (isOn) sv("circle", { cx: 0, cy: 0, r: nodeR + 36, fill: "url(#b-fire-a)" }, g);
        // 4 forged iron tripod claws around cauldron rim
        [45, 135, 225, 315].forEach(deg => {
          sv("rect", { x: -5, y: -nodeR - 5, width: 10, height: 14, rx: 2, fill: "#4a433c", stroke: "#181410", "stroke-width": "1.5", transform: `rotate(${deg})` }, g);
        });
        sv("circle", { cx: 0, cy: 0, r: nodeR, fill: "url(#b-iron-bowl)", stroke: isOn ? "#ffcf78" : "#786e63", "stroke-width": isOn ? "3.2" : "2.2", filter: "url(#f-cast-shadow)" }, g);
        sv("circle", { cx: 0, cy: 0, r: nodeR * 0.72, fill: isOn ? "#6e2608" : "#171412", stroke: "#0e0b09", "stroke-width": "2.4" }, g);
        // Crossed charred timber logs inside brazier (visible unlit AND glowing ember-rimmed when lit!)
        [-36, 36].forEach(deg => {
          sv("rect", { x: -24, y: -5, width: 48, height: 10, rx: 3, fill: isOn ? "#3b1708" : "#2c2520", stroke: isOn ? "#ff882e" : "#4a4038", "stroke-width": "1.3", transform: `rotate(${deg})` }, g);
        });
        if (isOn) {
          // Sculpted multi-layered organic fire tongues (crimson-orange -> gold -> cream core!)
          sv("path", { d: "M 0 -30 C 12 -18 26 -8 20 12 C 15 24 -15 24 -20 12 C -26 -8 -12 -18 0 -30 Z", fill: "#ff6b1a", filter: "url(#b-glow)" }, g);
          sv("path", { d: "M -4 -22 C 8 -14 16 -2 12 12 C 8 20 -10 20 -14 10 C -17 -2 -10 -12 -4 -22 Z", fill: "#ffba3b" }, g);
          sv("path", { d: "M 2 -14 C 9 -6 10 4 6 12 C 2 16 -5 16 -7 9 C -9 2 -3 -7 2 -14 Z", fill: "#fff5cc" }, g);
        }
      } else if (theme.id === "cristal") {
        // --- CRISTAL: Octagonal Basalt Pedestal + Dark Smoky-Quartz Shards (off) / Radiant Amethyst Cluster (on) ---
        if (isOn) sv("circle", { cx: 0, cy: 0, r: nodeR + 36, fill: "url(#b-crys-a)" }, g);
        const oct = Array.from({ length: 8 }, (_, k) => {
          const a = (k * Math.PI) / 4 + Math.PI / 8;
          return `${(Math.cos(a) * nodeR).toFixed(1)},${(Math.sin(a) * nodeR).toFixed(1)}`;
        }).join(" ");
        sv("polygon", { points: oct, fill: "url(#b-basalt)", stroke: isOn ? "#e0c2ff" : "#5e658a", "stroke-width": isOn ? "3" : "2.2", filter: "url(#f-cast-shadow)" }, g);
        const innerOct = Array.from({ length: 8 }, (_, k) => {
          const a = (k * Math.PI) / 4 + Math.PI / 8;
          return `${(Math.cos(a) * nodeR * 0.72).toFixed(1)},${(Math.sin(a) * nodeR * 0.72).toFixed(1)}`;
        }).join(" ");
        sv("polygon", { points: innerOct, fill: isOn ? "#2f1b52" : "#131524", stroke: isOn ? "#a97eff" : "#3a405e", "stroke-width": "1.6" }, g);
        // Faceted 3-shard crystal cluster (clearly crystal even when OFF — smoky gray-violet vs radiant amethyst!)
        const cFill1 = isOn ? "#b87cff" : "#393e54";
        const cFill2 = isOn ? "#e2c4ff" : "#525978";
        const cStroke = isOn ? "#ffffff" : "#7c85a8";
        sv("polygon", { points: "-24,10 -14,-16 -2,4 -12,18", fill: cFill1, stroke: cStroke, "stroke-width": "1.4" }, g);
        sv("polygon", { points: "24,10 14,-14 2,4 12,18", fill: cFill1, stroke: cStroke, "stroke-width": "1.4" }, g);
        sv("polygon", { points: "0,-28 15,-4 8,18 -8,18 -15,-4", fill: cFill2, stroke: cStroke, "stroke-width": "1.8", ...(isOn ? { filter: "url(#b-glow)" } : {}) }, g);
        // Prismatic central facet ridge
        sv("line", { x1: 0, y1: -26, x2: 0, y2: 16, stroke: isOn ? "#ffffff" : "rgba(210,220,255,0.38)", "stroke-width": "1.6" }, g);
      } else {
        // --- AGUA: Carved White-Travertine Marble Fountain Basin + Dry Bronze Rosette (off) / Bubbling Turquoise Spring (on) ---
        if (isOn) sv("circle", { cx: 0, cy: 0, r: nodeR + 30, fill: "url(#b-wat-a)" }, g);
        sv("circle", { cx: 0, cy: 0, r: nodeR, fill: "url(#b-marble)", stroke: isOn ? "#26a8bf" : "#6b5d47", "stroke-width": "3", filter: "url(#f-cast-shadow)" }, g);
        sv("circle", { cx: 0, cy: 0, r: nodeR * 0.74, fill: isOn ? "#1eb4c9" : "#756a58", stroke: "#4f4435", "stroke-width": "2" }, g);
        if (isOn) {
          // Concentric turquoise ripples + white foaming water jet!
          sv("circle", { cx: 0, cy: 0, r: nodeR * 0.56, fill: "none", stroke: "rgba(230,254,255,0.72)", "stroke-width": "2.2" }, g);
          sv("circle", { cx: 0, cy: 0, r: nodeR * 0.36, fill: "#7ef0fc", stroke: "#ffffff", "stroke-width": "2" }, g);
          sv("circle", { cx: 0, cy: 0, r: nodeR * 0.16, fill: "#ffffff", filter: "url(#b-glow)" }, g);
        } else {
          // Dry carved bronze rosette spout in empty marble basin (unmistakably a dry fountain!)
          sv("circle", { cx: 0, cy: 0, r: nodeR * 0.52, fill: "#5e5445" }, g);
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            sv("circle", { cx: Math.cos(a) * 11, cy: Math.sin(a) * 11, r: 4.5, fill: "#9c7e4c", stroke: "#3b2c14", "stroke-width": "1" }, g);
          }
          sv("circle", { cx: 0, cy: 0, r: 7, fill: "#382c1c", stroke: "#c4a060", "stroke-width": "1.6" }, g);
        }
      }

      // Crisp LARGE Roman numeral medallion tag below each node (21px — razor-sharp at 360px!)
      const tagY = nodeR - 4;
      const tagFill = theme.id === "agua" ? (isOn ? "#12343b" : "#3a3022") : (theme.id === "cristal" ? (isOn ? "#261442" : "#141624") : (isOn ? "#2e1808" : "#171411"));
      const tagStroke = theme.id === "agua" ? (isOn ? "#8ef2ff" : "#c9b38c") : (theme.id === "cristal" ? (isOn ? "#e0c2ff" : "#7880a8") : (isOn ? "#ffd27a" : "#807568"));
      sv("rect", { x: -24, y: tagY, width: 48, height: 27, rx: 6, fill: tagFill, stroke: tagStroke, "stroke-width": "1.8" }, g);
      const t = sv("text", {
        x: 0, y: tagY + 20, "text-anchor": "middle",
        fill: isOn ? "#fff8e2" : "#e2d8c5",
        "font-family": "Marcellus, Georgia, serif", "font-size": "19", "font-weight": "700"
      }, g);
      t.textContent = data.labels[i];

      const onTap = () => toggleBrazier(i);
      g.addEventListener("click", onTap);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTap(); } });
    }

    const onCount = lit.filter(Boolean).length;
    const st = $("bra-stat");
    if (st) st.textContent = `${theme.statWord}: ${onCount}/${data.n} · Toques: ${touches}`;
  }

  function toggleBrazier(idx) {
    if (won) return;
    const theme = THEMES[cfg.tema] || THEMES.fogo;
    history.push(lit.slice());
    lit[idx] ^= 1;
    for (const nb of data.adj[idx]) lit[nb] ^= 1;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
    if (cfg.tema === "agua") foley.waterSplash();
    else if (cfg.tema === "cristal") foley.crystalChime();
    else foley.fireWhoosh();
    renderSVG();

    if (lit.every(v => v === 1)) {
      won = true;
      CORE.markSolved(KEY);
      CORE.setStatus("bra-status", "ok", theme.winMsg);
      CORE.renderVictory(
        "bra-victory", KEY,
        theme.winTitle,
        `Todos os ${data.n} elementos foram ativados em ${touches} ${touches === 1 ? "toque" : "toques"}.`,
        () => resetPuzzle(),
        { touches, hints: hintCount }
      );
    } else {
      const rem = lit.filter(v => !v).length;
      CORE.setStatus("bra-status", "info", `${data.labels[idx]} acionado junto com seus vizinhos ligados por ${theme.linkName}. Faltam ${rem}.`);
    }
  }

  function tick() {
    if (!active) { rafId = null; return; }
    ctx.clearRect(0, 0, W, H);
    const theme = THEMES[cfg.tema] || THEMES.fogo;
    const reduced = prefersReduced();

    if (!reduced) {
      for (let i = 0; i < data.n; i++) {
        if (!lit[i]) continue;
        if (Math.random() < 0.28) {
          const { x, y } = data.coords[i];
          embers.push({
            x: x + (Math.random() - 0.5) * 34,
            y: y - 4 + (Math.random() - 0.5) * 20,
            vx: (Math.random() - 0.5) * 0.85,
            vy: theme.id === "agua" ? (-0.4 - Math.random() * 0.7) : (-0.8 - Math.random() * 1.3),
            r: 1.8 + Math.random() * 2.4,
            life: 1.0,
            color: theme.particle
          });
        }
      }
    }

    for (let i = embers.length - 1; i >= 0; i--) {
      const p = embers[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.024;
      if (p.life <= 0) { embers.splice(i, 1); continue; }
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    rafId = requestAnimationFrame(tick);
  }

  function resetPuzzle() {
    cfg = CORE.getConfig(KEY);
    const theme = THEMES[cfg.tema] || THEMES.fogo;
    data = generateBraseiros(cfg.seed, cfg.nivel);
    lit = data.startLit.slice();
    history = [];
    embers = [];
    won = false;
    touches = 0;
    hintCount = cfg.dica ? 1 : 0;
    CORE.resetPuzzleStats(KEY);
    CORE.setPuzzleStats(KEY, { touches: 0, hints: hintCount });
    const v = $("bra-victory"); if (v) v.hidden = true;
    const k = $("bra-kicker"); if (k) k.textContent = theme.kicker;
    const t = $("t-braseiros"); if (t) t.textContent = theme.title;
    const b = $("bra-brief"); if (b) b.textContent = theme.brief;
    CORE.renderHints("bra-hints", "bra-hint", getHints(), hintCount);
    CORE.setStatus("bra-status", "info", theme.prompt);
    renderSVG();
  }

  $("bra-undo")?.addEventListener("click", () => {
    if (won || !history.length) return;
    lit = history.pop();
    foley.paperLift();
    renderSVG();
  });
  $("bra-hint")?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.renderHints("bra-hints", "bra-hint", list, hintCount);
    }
  });
  $("bra-reset")?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
  CORE.registerTabHook(KEY, isAct => {
    active = isAct;
    if (isAct && !rafId) rafId = requestAnimationFrame(tick);
  });
})();
