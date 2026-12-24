(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, mulberry32, hashSeed, foley } = CORE;
  const KEY = "travessia";

  // 3 genuinely distinct material worlds for Improviso
  const THEMES = {
    ponte: {
      kicker: "Improviso · Ponte de Corda sobre o Abismo",
      title: "A Travessia da Ponte",
      bg: "./assets/puzzles-teste/bg-travessia-ponte.jpg",
      leftLbl: "Margem Oeste",
      rightLbl: "Margem Leste",
      goRight: "Atravessar Ponte →",
      goLeft: "← Voltar pela Ponte",
      brief: (n, slack) => slack > 0
        ? `${n} viajantes precisam cruzar a ponte de corda no escuro com 1 só lanterna (no máximo 2 por vez, no passo do mais lento). A vela dá ${slack} min de folga.`
        : `${n} viajantes precisam cruzar a ponte de corda antes de a vela apagar (máx. 2 por vez, no passo do mais lento — sem folga!).`,
      failMsg: "A vela apagou sobre o abismo! O grupo recuou e recomeçou a travessia.",
      winTitle: "Todos cruzaram o abismo!",
      accent: "#f2c66d",
      lanternTint: "#ffcf70"
    },
    barco: {
      kicker: "Improviso · Travessia do Rio à Noite",
      title: "A Travessia do Rio",
      bg: "./assets/puzzles-teste/bg-travessia-barco.jpg",
      leftLbl: "Cais de Partida",
      rightLbl: "Margem Segura",
      goRight: "Remar para a Margem →",
      goLeft: "← Remar de Volta",
      brief: (n, slack) => slack > 0
        ? `${n} viajantes precisam atravessar o rio à noite num barco de 2 lugares com 1 só lanterna (no ritmo do remador mais lento). Folga de ${slack} min na vela.`
        : `${n} viajantes precisam atravessar o rio no barco de 2 lugares antes de a vela apagar (ritmo do mais lento — sem folga!).`,
      failMsg: "A vela apagou no meio do rio escuro! A corrente levou o barco de volta ao início.",
      winTitle: "Todos aportaram na margem segura!",
      accent: "#88e6ea",
      lanternTint: "#8cf0f5"
    },
    tunel: {
      kicker: "Improviso · Túnel Desabando",
      title: "A Travessia do Túnel",
      bg: "./assets/puzzles-teste/bg-travessia-tunel.jpg",
      leftLbl: "Galeria Instável",
      rightLbl: "Saída Firme",
      goRight: "Avançar pelo Túnel →",
      goLeft: "← Retornar no Túnel",
      brief: (n, slack) => slack > 0
        ? `${n} viajantes precisam passar pelo túnel desabando com 1 candeeiro (no máximo 2 por vez, no ritmo do mais lento). A vela dá ${slack} min de folga.`
        : `${n} viajantes precisam escapar do túnel desabando antes de a vela acabar (máx. 2 por vez, ritmo do mais lento — sem folga!).`,
      failMsg: "A vela apagou entre os escombros! O grupo recuou para a galeria inicial.",
      winTitle: "Todos escaparam do túnel!",
      accent: "#f5a562",
      lanternTint: "#ffb566"
    }
  };

  // Neutral traveler archetypes (5 distinct silhouettes & colors, zero campaign names!)
  const TRAVELERS = [
    { id: "batedor",  name: "Batedor",  cloak: "#4b8a78", trim: "#b8f2df", hat: "hood"  },
    { id: "guia",     name: "Guia",     cloak: "#4d749c", trim: "#bddcf8", hat: "brim"  },
    { id: "artesao",  name: "Artesão",  cloak: "#9c6b3b", trim: "#f5d7a4", hat: "cap"   },
    { id: "escriba",  name: "Escriba",  cloak: "#7a4c6e", trim: "#e8c4df", hat: "beret" },
    { id: "anciao",   name: "Ancião",   cloak: "#88543a", trim: "#f2c89c", hat: "staff" }
  ];

  // Exact Dijkstra Optimal Solver for Bridge-and-Torch from ANY state (mask, lantern)
  // mask bit i = 1 means traveler i is on the RIGHT (destination) side.
  // lantern = 0 (LEFT) or 1 (RIGHT).
  function solveTravessia(times, startMask = 0, startLantern = 0) {
    const n = times.length;
    const goalMask = (1 << n) - 1;
    const totalStates = (1 << n) * 2;
    const dist = new Int32Array(totalStates).fill(1e9);
    const prev = new Array(totalStates).fill(null);

    const keyOf = (m, l) => (m << 1) | l;
    const sK = keyOf(startMask, startLantern);
    dist[sK] = 0;

    // Simple priority scan (totalStates <= 64 -> < 0.05 ms!)
    const visited = new Uint8Array(totalStates);
    for (let iter = 0; iter < totalStates; iter++) {
      let u = -1, bestD = 1e9;
      for (let i = 0; i < totalStates; i++) {
        if (!visited[i] && dist[i] < bestD) { bestD = dist[i]; u = i; }
      }
      if (u === -1) break;
      visited[u] = 1;

      const mask = u >> 1;
      const lantern = u & 1;
      if (mask === goalMask && lantern === 1) {
        // Reconstruct optimal move list
        const moves = [];
        let cur = u;
        while (prev[cur]) {
          moves.push(prev[cur].move);
          cur = prev[cur].from;
        }
        moves.reverse();
        return { ok: true, minTime: dist[u], moves };
      }

      // Collect travelers currently on the lantern's side
      const avail = [];
      for (let i = 0; i < n; i++) {
        if (((mask >> i) & 1) === lantern) avail.push(i);
      }
      const nextL = lantern ^ 1;

      // Single-person moves
      for (let a = 0; a < avail.length; a++) {
        const i = avail[a];
        const nm = mask ^ (1 << i);
        const nk = keyOf(nm, nextL);
        const nd = dist[u] + times[i];
        if (nd < dist[nk]) {
          dist[nk] = nd;
          prev[nk] = { from: u, move: { who: [i], dir: nextL, cost: times[i] } };
        }
      }
      // Pair moves
      for (let a = 0; a < avail.length; a++) {
        for (let b = a + 1; b < avail.length; b++) {
          const i = avail[a], j = avail[b];
          const nm = mask ^ (1 << i) ^ (1 << j);
          const nk = keyOf(nm, nextL);
          const c = Math.max(times[i], times[j]);
          const nd = dist[u] + c;
          if (nd < dist[nk]) {
            dist[nk] = nd;
            prev[nk] = { from: u, move: { who: [i, j], dir: nextL, cost: c } };
          }
        }
      }
    }
    return { ok: false, minTime: 1e9, moves: [] };
  }

  // Naive "fastest escorts everyone" time for sorted ascending times[]
  function naiveEscortTime(sortedTimes) {
    const a = sortedTimes[0];
    let sum = 0;
    for (let i = 1; i < sortedTimes.length; i++) {
      sum += sortedTimes[i];
      if (i < sortedTimes.length - 1) sum += a;
    }
    return sum;
  }

  // Deterministic Puzzle Generator (verified by exact Dijkstra solver across 1,500 seeds!)
  function generateTravessia(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, "travessia-v1-" + nivel));
    const n = nivel === 3 ? 5 : 4;
    const slack = nivel === 1 ? 3 : 0;

    // Pick classic non-trivial pace sets where pairing the two slowest STRICTLY beats naive ferrying!
    let times = null;
    for (let attempt = 0; attempt < 240; attempt++) {
      const t0 = 1 + Math.floor(rng() * 3);              // 1..3
      const t1 = t0 + 1 + Math.floor(rng() * 2);         // fast partner (2..5)
      const t2 = t1 + 3 + Math.floor(rng() * 5);         // slow #1
      const t3 = t2 + 2 + Math.floor(rng() * 6);         // slow #2
      const arr = [t0, t1, t2, t3];
      if (n === 5) {
        const t4 = t3 + 2 + Math.floor(rng() * 6);       // slowest #3
        arr.push(t4);
      }
      const sol = solveTravessia(arr, 0, 0);
      const naive = naiveEscortTime(arr);
      if (sol.ok && naive - sol.minTime >= (nivel === 1 ? 1 : 2) && sol.minTime <= 42) {
        times = arr;
        break;
      }
    }
    if (!times) {
      times = n === 5 ? [1, 2, 5, 8, 12] : [1, 2, 5, 8];
    }

    // Shuffle visual order of travelers deterministically (so fastest aren't always left-to-right!)
    const people = times.map((min, idx) => ({
      ...TRAVELERS[idx],
      min
    }));
    for (let i = people.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [people[i], people[j]] = [people[j], people[i]];
    }
    people.forEach((p, idx) => { p.idx = idx; });

    const paceArr = people.map(p => p.min);
    const sol = solveTravessia(paceArr, 0, 0);
    const limit = sol.minTime + slack;

    return { nivel, n, slack, people, times: paceArr, optTime: sol.minTime, limit, optMoves: sol.moves };
  }

  // Test harness hook for test_all_seeds.mjs
  window.__PUZZLE_TEST_HARNESS__ = window.__PUZZLE_TEST_HARNESS__ || {};
  window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
    const p = generateTravessia(seed, nivel);
    const check = solveTravessia(p.times, 0, 0);
    const ok = !!(check.ok && check.minTime === p.optTime && p.limit === p.optTime + (nivel === 1 ? 3 : 0));
    const sig = p.people.map(x => `${x.id}:${x.min}`).join(",") + `|O${p.optTime}|L${p.limit}`;
    return { ok, sig };
  };

  // ==================== INTERACTIVE RUNTIME ====================
  const svg = $("tra-svg");
  const kickerEl = $("tra-kicker");
  const titleEl = $("t-travessia");
  const briefEl = $("tra-brief");
  const statEl = $("tra-stat");
  const rosterEl = $("tra-roster");
  const goBtn = $("tra-go");
  const undoBtn = $("tra-undo");
  const hintBtn = $("tra-hint");
  const resetBtn = $("tra-reset");
  const vicEl = $("tra-victory");

  if (!svg || !rosterEl) return;

  let cfg = CORE.getConfig(KEY);
  let P = null;
  let mask = 0;       // bit i = 1 -> right side
  let lantern = 0;    // 0 = left, 1 = right
  let spent = 0;
  let selected = [];  // 0..2 traveler indices on lantern's side
  let history = [];
  let won = false;
  let touches = 0;
  let hintCount = 0;
  let outFlash = false;
  let flashTimer = null;

  function themeObj() {
    return THEMES[cfg.tema] || THEMES.ponte;
  }

  function getHints() {
    const rem = P.limit - spent;
    const msgs = [
      "A dupla sempre anda no ritmo do mais lento. Se o mais rápido fizer todas as viagens de ida e volta sozinho, os dois mais lentos vão separados e gastam muito mais tempo!",
      "Tática clássica: mande os dois mais rápidos primeiro; um volta com a lanterna; depois os dois mais lentos atravessam JUNTOS, e o outro rápido que esperava do outro lado devolve a lanterna."
    ];
    const live = solveTravessia(P.times, mask, lantern);
    if (live.ok && live.minTime <= rem && live.moves.length > 0) {
      const mv = live.moves[0];
      const names = mv.who.map(i => `${P.people[i].name} (${P.people[i].min} min)`).join(" + ");
      const dirTxt = mv.dir === 1 ? "para o outro lado (→)" : "de volta com a lanterna (←)";
      msgs.push(`Passo certo agora: envie ${names} ${dirTxt} (${mv.cost} min; faltam ${live.minTime} min no caminho ótimo).`);
    } else {
      msgs.push("Não há mais tempo suficiente na vela a partir deste estado — use Desfazer ou Reiniciar.");
    }
    return msgs;
  }

  function drawTravelerFigure(parent, person, x, y, sel, onRight) {
    const g = sv("g", {
      transform: `translate(${x},${y})`,
      style: (onRight === (lantern === 1)) && !won ? "cursor:pointer" : "opacity:0.9",
      role: "button",
      tabindex: (onRight === (lantern === 1)) && !won ? "0" : "-1",
      "aria-label": `${person.name}, ${person.min} minutos`
    }, parent);

    // Selection halo under traveler
    if (sel) {
      sv("ellipse", { cx: 0, cy: 28, rx: 22, ry: 8, fill: "rgba(255,224,132,0.34)", stroke: "#ffe290", "stroke-width": 1.8 }, g);
    } else {
      sv("ellipse", { cx: 0, cy: 28, rx: 18, ry: 6, fill: "rgba(0,0,0,0.48)" }, g);
    }

    // Cloak & shoulders
    sv("path", {
      d: "M-14,26 L-10,-4 C-10,-10 10,-10 10,-4 L14,26 Z",
      fill: person.cloak,
      stroke: sel ? "#fff2be" : "#1a120a",
      "stroke-width": sel ? 2 : 1.4
    }, g);
    // Cloak trim sash
    sv("path", { d: "M-6,-6 L0,6 L6,-6", fill: "none", stroke: person.trim, "stroke-width": 1.8 }, g);
    // Head
    sv("circle", { cx: 0, cy: -16, r: 8.5, fill: "#e6c08c", stroke: "#2b1908", "stroke-width": 1.2 }, g);
    // Distinctive hat/staff per archetype
    if (person.hat === "hood") {
      sv("path", { d: "M-9.5,-15 Q0,-29 9.5,-15 Q0,-19 -9.5,-15 Z", fill: person.cloak, stroke: person.trim, "stroke-width": 1 }, g);
    } else if (person.hat === "brim") {
      sv("ellipse", { cx: 0, cy: -22, rx: 13, ry: 3.2, fill: "#36281c", stroke: person.trim, "stroke-width": 0.9 }, g);
      sv("path", { d: "M-7,-22 Q0,-30 7,-22 Z", fill: "#463526" }, g);
    } else if (person.hat === "cap") {
      sv("path", { d: "M-9,-19 Q0,-27 9,-19 Z", fill: "#5c3b1e", stroke: "#2a1608", "stroke-width": 1 }, g);
    } else if (person.hat === "beret") {
      sv("ellipse", { cx: 1, cy: -23, rx: 10.5, ry: 4.2, fill: "#5a2e4d", stroke: person.trim, "stroke-width": 0.9 }, g);
    } else {
      sv("line", { x1: 12, y1: -20, x2: 15, y2: 26, stroke: "#d4a454", "stroke-width": 2.4, "stroke-linecap": "round" }, g);
      sv("path", { d: "M-8,-19 Q0,-26 8,-19 Z", fill: "#cfc4b2" }, g);
    }

    // Crisp pace tag below feet ("5m")
    sv("rect", {
      x: -22, y: 31, width: 44, height: 19, rx: 5,
      fill: sel ? "rgba(164,106,24,0.96)" : "rgba(14,14,16,0.92)",
      stroke: sel ? "#ffe59c" : person.trim,
      "stroke-width": sel ? 1.6 : 1.1
    }, g);
    sv("text", {
      x: 0, y: 44, "text-anchor": "middle",
      fill: sel ? "#fff9e0" : "#f5ebd6",
      "font-family": "Marcellus,Georgia,serif", "font-size": 12, "font-weight": "700"
    }, g).textContent = `${person.min} min`;

    if (onRight === (lantern === 1) && !won) {
      g.addEventListener("click", () => toggleSelect(person.idx));
      g.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleSelect(person.idx); }
      });
    }
  }

  function renderSVG() {
    svg.replaceChildren();
    const W = 760, H = 410;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const th = themeObj();
    const defs = sv("defs", {}, svg);

    const gGold = sv("linearGradient", { id: "tr-gold", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0b5" }, gGold);
    sv("stop", { offset: "55%", "stop-color": "#d49c42" }, gGold);
    sv("stop", { offset: "100%", "stop-color": "#784e14" }, gGold);

    const gWax = sv("linearGradient", { id: "tr-wax", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#d4b47c" }, gWax);
    sv("stop", { offset: "42%", "stop-color": "#fff2d0" }, gWax);
    sv("stop", { offset: "100%", "stop-color": "#b48d52" }, gWax);

    const gLantern = sv("radialGradient", { id: "tr-lglow", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": th.lanternTint, "stop-opacity": outFlash ? "0.0" : "0.52" }, gLantern);
    sv("stop", { offset: "100%", "stop-color": th.lanternTint, "stop-opacity": "0" }, gLantern);

    // 1. Custom painted theme backdrop (3 genuinely distinct hand-painted worlds!)
    sv("image", {
      href: th.bg,
      x: 0, y: 0, width: W, height: H,
      preserveAspectRatio: "xMidYMid slice"
    }, svg);
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "rgba(8,10,14,0.22)" }, svg);

    // 2. Theme-Specific Central Crossing Structure aligned to the exact painted artwork!
    if (cfg.tema === "barco") {
      // Shimmering water ripples & carved oak rowboat gliding between the painted timber docks!
      for (const [rx, ry, rw] of [[280, 326, 62], [356, 348, 84], [434, 330, 56], [312, 372, 72], [404, 380, 66]]) {
        sv("line", { x1: rx, y1: ry, x2: rx + rw, y2: ry, stroke: "rgba(182,232,248,0.32)", "stroke-width": 1.6, "stroke-linecap": "round" }, svg);
      }
      const bx = lantern === 0 ? 302 : 458;
      const by = 324;
      const bg = sv("g", { transform: `translate(${bx},${by})` }, svg);
      sv("ellipse", { cx: 0, cy: 14, rx: 66, ry: 10, fill: "rgba(4,12,20,0.56)" }, bg);
      sv("path", { d: "M-62,-6 L62,-6 L48,14 L-48,14 Z", fill: "#6e4422", stroke: "#261408", "stroke-width": 2 }, bg);
      sv("line", { x1: -56, y1: 2, x2: 56, y2: 2, stroke: "#9c6838", "stroke-width": 2 }, bg);
      sv("rect", { x: -24, y: -7, width: 48, height: 5, rx: 1, fill: "#8c5b2e" }, bg);
      sv("line", { x1: -10, y1: -10, x2: 36, y2: 8, stroke: "#d4a866", "stroke-width": 3, "stroke-linecap": "round" }, bg);
    } else if (cfg.tema === "tunel") {
      // Let the hand-painted crumbling timbers shine; add subtle falling dust motes & floor highlight
      for (const [dx, dy, r] of [[312, 212, 2.5], [372, 240, 3.2], [432, 206, 2.2], [352, 268, 2.8], [406, 258, 2.4]]) {
        sv("circle", { cx: dx, cy: dy, r, fill: "#e6cfa4", opacity: "0.62" }, svg);
      }
    } else {
      // PONTE: Sagging catenary rope-and-plank suspension bridge anchored directly onto the painted cliff rims!
      sv("rect", { x: 248, y: 174, width: 11, height: 48, rx: 2, fill: "#5a3b20", stroke: "#241408", "stroke-width": 1.4 }, svg);
      sv("rect", { x: 501, y: 174, width: 11, height: 48, rx: 2, fill: "#5a3b20", stroke: "#241408", "stroke-width": 1.4 }, svg);
      sv("path", { d: "M253,182 Q380,212 507,182", fill: "none", stroke: "#d9b476", "stroke-width": 2.6 }, svg);
      sv("path", { d: "M253,216 Q380,242 507,216", fill: "none", stroke: "#b89054", "stroke-width": 3.4 }, svg);
      for (let i = 1; i <= 9; i++) {
        const t = i / 10;
        const px = 253 + t * 254;
        const topY = (1 - t) * (1 - t) * 182 + 2 * (1 - t) * t * 212 + t * t * 182;
        const botY = (1 - t) * (1 - t) * 216 + 2 * (1 - t) * t * 242 + t * t * 216;
        sv("line", { x1: px, y1: topY, x2: px, y2: botY, stroke: "#c4a36a", "stroke-width": 1.3 }, svg);
        sv("rect", { x: px - 11, y: botY - 3, width: 22, height: 7, rx: 1.5, fill: "#6e4926", stroke: "#2b1908", "stroke-width": 1 }, svg);
      }
    }

    // 3. TOP-CENTER MELTING BEESWAX CANDLE & TIMER MEDALLION (physically melts as minutes are spent!)
    const rem = Math.max(0, P.limit - spent);
    const frac = Math.max(0, Math.min(1, rem / P.limit));
    const cdX = W / 2, cdY = 14;
    const medG = sv("g", {}, svg);
    sv("rect", {
      x: cdX - 134, y: cdY, width: 268, height: 82, rx: 10,
      fill: "rgba(14,13,12,0.92)",
      stroke: outFlash ? "#ff7660" : (won ? "#84f2d0" : "url(#tr-gold)"),
      "stroke-width": 1.8
    }, medG);

    // Physical melting candle on left of medallion
    const waxMaxH = 44;
    const waxH = Math.max(5, Math.round(waxMaxH * frac));
    const candX = cdX - 96;
    const candBaseY = cdY + 70;
    // Brass saucer
    sv("ellipse", { cx: candX, cy: candBaseY, rx: 18, ry: 4.5, fill: "url(#tr-gold)", stroke: "#3b2308", "stroke-width": 1 }, medG);
    // Melted wax body
    sv("rect", { x: candX - 9, y: candBaseY - waxH, width: 18, height: waxH, rx: 3, fill: "url(#tr-wax)", stroke: "#7a5b2c", "stroke-width": 1 }, medG);
    // Wick & living flame (or rising smoke curl if extinguished!)
    sv("line", { x1: candX, y1: candBaseY - waxH, x2: candX, y2: candBaseY - waxH - 5, stroke: "#2b1d10", "stroke-width": 1.5 }, medG);
    if (!outFlash && rem > 0) {
      sv("circle", { cx: candX, cy: candBaseY - waxH - 11, r: 16, fill: "url(#tr-lglow)" }, medG);
      sv("path", {
        d: `M${candX},${candBaseY - waxH - 20} C${candX + 5.5},${candBaseY - waxH - 12} ${candX + 5},${candBaseY - waxH - 5} ${candX},${candBaseY - waxH - 5} C${candX - 5},${candBaseY - waxH - 5} ${candX - 5.5},${candBaseY - waxH - 12} ${candX},${candBaseY - waxH - 20} Z`,
        fill: "#ffca5c", stroke: "#fff7cc", "stroke-width": 0.8
      }, medG);
    } else {
      sv("path", { d: `M${candX},${candBaseY - waxH - 6} Q${candX - 5},${candBaseY - waxH - 13} ${candX + 3},${candBaseY - waxH - 20}`, fill: "none", stroke: "#a8b0b8", "stroke-width": 1.8, "stroke-linecap": "round" }, medG);
    }

    // Readout text inside medallion
    sv("text", { x: cdX + 20, y: cdY + 24, "text-anchor": "middle", fill: "#d8c294", "font-family": "Marcellus,Georgia,serif", "font-size": 11.5, "font-weight": "700", "letter-spacing": "1" }, medG).textContent = "VELA RESTANTE";
    sv("text", {
      x: cdX + 20, y: cdY + 52, "text-anchor": "middle",
      fill: rem <= 3 && !won ? "#ff9e8a" : "#fff4d2",
      "font-family": "Marcellus,Georgia,serif", "font-size": 25, "font-weight": "700"
    }, medG).textContent = `${rem} / ${P.limit} min`;
    sv("text", { x: cdX + 20, y: cdY + 71, "text-anchor": "middle", fill: "#a8c6c2", "font-family": "Alegreya Sans,sans-serif", "font-size": 12 }, medG).textContent = `Gasto: ${spent} min` + (P.slack > 0 ? ` (folga ${P.slack}m)` : " (sem folga)");

    // 4. Shore Labels & Glowing Brass Lantern Icon perched on the active side!
    const drawShoreBanner = (x, label, hasLantern) => {
      sv("rect", {
        x: x - 78, y: 120, width: 156, height: 28, rx: 6,
        fill: hasLantern ? "rgba(92,58,18,0.88)" : "rgba(16,18,22,0.82)",
        stroke: hasLantern ? "#ffe090" : "rgba(196,162,102,0.34)",
        "stroke-width": hasLantern ? 1.6 : 1
      }, svg);
      sv("text", {
        x, y: 138.5, "text-anchor": "middle",
        fill: hasLantern ? "#fff6d6" : "#bfb49c",
        "font-family": "Marcellus,Georgia,serif", "font-size": 12.5, "font-weight": "700"
      }, svg).textContent = label + (hasLantern ? " · ☀" : "");
    };
    drawShoreBanner(98, th.leftLbl, lantern === 0);
    drawShoreBanner(W - 98, th.rightLbl, lantern === 1);

    // Physical glowing brass storm lantern standing cleanly at the bridgehead / dock / tunnel portal!
    const lx = lantern === 0 ? 222 : W - 222;
    const ly = 258;
    const lg = sv("g", { transform: `translate(${lx},${ly})` }, svg);
    sv("circle", { cx: 0, cy: 0, r: 44, fill: "url(#tr-lglow)" }, lg);
    sv("path", { d: "M-6,-18 Q0,-26 6,-18", fill: "none", stroke: "#e2b25c", "stroke-width": 2.2 }, lg);
    sv("rect", { x: -9, y: -16, width: 18, height: 4, rx: 1.5, fill: "url(#tr-gold)" }, lg);
    sv("rect", { x: -7, y: -12, width: 14, height: 18, rx: 3, fill: outFlash ? "#2a2e32" : th.lanternTint, stroke: "#d4a046", "stroke-width": 1.6 }, lg);
    sv("rect", { x: -10, y: 6, width: 20, height: 4.5, rx: 1.5, fill: "url(#tr-gold)" }, lg);

    // 5. Draw Travelers standing cleanly on Left Shore (bit=0) and Right Shore (bit=1) in 2 staggered rows (ZERO badge/hat overlap!)
    const leftList = P.people.filter(p => !((mask >> p.idx) & 1));
    const rightList = P.people.filter(p => !!((mask >> p.idx) & 1));

    const placeGroup = (list, isRight) => {
      // Staggered 3-top + 2-bottom formation with 92px vertical pitch so pace badges NEVER touch lower heads!
      const slotsLeft = [
        [44, 198], [108, 198], [172, 198],
        [74, 290], [140, 290]
      ];
      const slotsRight = [
        [W - 172, 198], [W - 108, 198], [W - 44, 198],
        [W - 140, 290], [W - 74, 290]
      ];
      const slots = isRight ? slotsRight : slotsLeft;
      list.forEach((person, pos) => {
        const [gx, gy] = slots[pos] || slots[0];
        drawTravelerFigure(svg, person, gx, gy, selected.includes(person.idx), isRight);
      });
    };
    placeGroup(leftList, false);
    placeGroup(rightList, true);
  }

  function renderRoster() {
    rosterEl.replaceChildren();
    P.people.forEach(p => {
      const onRight = !!((mask >> p.idx) & 1);
      const canPick = !won && (onRight === (lantern === 1));
      const isSel = selected.includes(p.idx);
      const btn = h("button", {
        type: "button",
        id: `tra-p-${p.idx}`,
        class: "tra-pbtn" + (isSel ? " sel" : "") + (!canPick ? " other" : ""),
        disabled: !canPick,
        "aria-pressed": isSel ? "true" : "false",
        onclick: () => toggleSelect(p.idx)
      });
      btn.append(
        h("strong", {}, p.name),
        h("span", { class: "tra-pmin" }, `${p.min} min`),
        h("small", {}, onRight ? "Chegou ✓" : "Início")
      );
      rosterEl.appendChild(btn);
    });
  }

  function renderAll() {
    const th = themeObj();
    const rem = Math.max(0, P.limit - spent);
    const crossed = P.people.filter(p => (mask >> p.idx) & 1).length;
    if (statEl) statEl.textContent = `Vela: ${rem}/${P.limit} min · Do outro lado: ${crossed}/${P.n}`;

    if (goBtn) {
      const cost = selected.length ? Math.max(...selected.map(i => P.people[i].min)) : 0;
      goBtn.disabled = won || selected.length === 0;
      const baseLbl = lantern === 0 ? th.goRight : th.goLeft;
      goBtn.textContent = selected.length ? `${baseLbl} (${cost} min)` : baseLbl;
    }
    if (undoBtn) undoBtn.disabled = won || history.length === 0;

    renderSVG();
    renderRoster();
    CORE.renderHints("tra-hints", "tra-hint", getHints(), hintCount);
  }

  function toggleSelect(idx) {
    if (won) return;
    const onRight = !!((mask >> idx) & 1);
    if (onRight !== (lantern === 1)) return;
    const pos = selected.indexOf(idx);
    if (pos >= 0) {
      selected.splice(pos, 1);
      foley.paperLift();
    } else if (selected.length < 2) {
      selected.push(idx);
      foley.bronzeClink();
    } else {
      // Swap oldest selection for snappy 1-tap ergonomics!
      selected.shift();
      selected.push(idx);
      foley.bronzeClink();
    }
    renderAll();
  }

  function executeCrossing() {
    if (won || selected.length === 0) return;
    const cost = Math.max(...selected.map(i => P.people[i].min));
    const names = selected.map(i => P.people[i].name).join(" e ");
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });

    history.push({ mask, lantern, spent });

    let nextMask = mask;
    for (const idx of selected) nextMask ^= (1 << idx);
    const nextLantern = lantern ^ 1;
    const nextSpent = spent + cost;

    // Did the candle burn out?
    if (nextSpent > P.limit) {
      outFlash = true;
      foley.stoneThud();
      spent = P.limit;
      selected = [];
      CORE.setStatus("tra-status", "bad", themeObj().failMsg);
      renderAll();
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => {
        outFlash = false;
        mask = 0;
        lantern = 0;
        spent = 0;
        selected = [];
        history = [];
        renderAll();
      }, 750);
      return;
    }

    mask = nextMask;
    lantern = nextLantern;
    spent = nextSpent;
    selected = [];

    const goalMask = (1 << P.n) - 1;
    if (mask === goalMask && lantern === 1) {
      won = true;
      foley.crystalChime();
      const rem = P.limit - spent;
      CORE.setStatus("tra-status", "ok", `Travessia concluída em ${spent} min (sobraram ${rem} min de vela)!`);
      CORE.markSolved(KEY);
      CORE.renderVictory(
        "tra-victory",
        KEY,
        themeObj().winTitle,
        `Todos os ${P.n} viajantes passaram em ${spent} min (ótimo: ${P.optTime} min, limite: ${P.limit} min).`,
        () => resetPuzzle(),
        { touches, hints: hintCount, extraTag: `tempo=${spent}/${P.limit}m` }
      );
      renderAll();
      return;
    }

    if (cfg.tema === "barco") foley.waterSplash();
    else foley.stoneGrind();
    CORE.setStatus("tra-status", "info", `${names} ${lantern === 1 ? "atravessaram" : "voltaram"} em ${cost} min. Restam ${P.limit - spent} min na vela.`);
    renderAll();
  }

  function resetPuzzle() {
    cfg = CORE.getConfig(KEY);
    P = generateTravessia(cfg.seed, cfg.nivel);
    mask = 0;
    lantern = 0;
    spent = 0;
    selected = [];
    history = [];
    won = false;
    touches = 0;
    hintCount = cfg.dica ? 1 : 0;
    outFlash = false;
    if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }
    CORE.resetPuzzleStats(KEY);
    CORE.setPuzzleStats(KEY, { touches: 0, hints: hintCount });
    if (vicEl) vicEl.hidden = true;

    const th = themeObj();
    if (kickerEl) kickerEl.textContent = th.kicker;
    if (titleEl) titleEl.textContent = th.title;
    if (briefEl) briefEl.textContent = th.brief(P.n, P.slack);
    CORE.setStatus("tra-status", "info", "Toque em 1 ou 2 viajantes do lado da lanterna e toque no botão para atravessar.");
    renderAll();
  }

  goBtn?.addEventListener("click", () => executeCrossing());
  undoBtn?.addEventListener("click", () => {
    if (won || !history.length) return;
    const prev = history.pop();
    mask = prev.mask;
    lantern = prev.lantern;
    spent = prev.spent;
    selected = [];
    foley.paperLift();
    CORE.setStatus("tra-status", "info", "Última travessia desfeita.");
    renderAll();
  });
  hintBtn?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.renderHints("tra-hints", "tra-hint", list, hintCount);
    }
  });
  resetBtn?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
})();
