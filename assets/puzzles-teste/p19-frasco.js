(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, mulberry32, hashSeed, foley } = CORE;
  const KEY = "frasco";

  // Exact real-world liquid densities (g/cm^3) and polar miscibility!
  // Água doce (1.00), Água do mar (1.03) and Álcool (0.79) are polar and MIX with each other on contact!
  // Mel (1.42) and Azeite (0.92) do NOT mix with polar liquids (Azeite acts as an immiscible floating barrier!).
  const LIQUIDS = {
    mel:     { id: "mel",     name: "Mel",          rho: 1.42, polar: false, colTop: "#e6a432", colBot: "#9e5c0a", stroke: "#ffd884" },
    salgada: { id: "salgada", name: "Água do Mar",  rho: 1.03, polar: true,  colTop: "#3694a4", colBot: "#1a566a", stroke: "#8de4f0" },
    agua:    { id: "agua",    name: "Água Doce",    rho: 1.00, polar: true,  colTop: "#5ab4e6", colBot: "#2c74a8", stroke: "#b8e4ff" },
    azeite:  { id: "azeite",  name: "Azeite",       rho: 0.92, polar: false, colTop: "#d4c44a", colBot: "#92861c", stroke: "#f7ee98" },
    alcool:  { id: "alcool",  name: "Álcool",       rho: 0.79, polar: true,  colTop: "#b89ee6", colBot: "#745aa8", stroke: "#e4d4ff" }
  };

  // 3 genuinely distinct material worlds for Improviso (distinct workbenches, bottle profiles, objects & wording!)
  const THEMES = {
    botica: {
      kicker: "Improviso · Bancada da Botica",
      title: "O Frasco da Botica",
      emptyLbl: "Frasco vazio",
      cupTitle: "TACINHA DE TESTE",
      cupBtn: "Testar na Tacinha",
      cupBtnOn: "✓ Modo Tacinha (Sair)",
      cupPrompt: "Toque em Testar na Tacinha",
      bgTop: "#241912", bgMid: "#1a120d", bgBot: "#120c08",
      woodTop: "#4e3420", woodBot: "#2c1b0f",
      rimCol: "#e0b25c", glassTint: "rgba(255,244,218,0.12)",
      objNames: { heavy: "Semente de Ébano", mid: "Grão de Âmbar", brine: "Uva Seca", light: "Bola de Cera" },
      brief: (nL, nO) => `Despeje os líquidos (${nL} disponíveis) e solte ${nO === 1 ? "o objeto" : `os ${nO} objetos`} para que cada um flutue na sua marca riscada no frasco. Use a tacinha ao lado para testar pares!`
    },
    cozinha: {
      kicker: "Improviso · Mesa da Cozinha",
      title: "A Jarra em Camadas",
      emptyLbl: "Jarra vazia",
      cupTitle: "TACINHA DE TESTE",
      cupBtn: "Testar na Tacinha",
      cupBtnOn: "✓ Modo Tacinha (Sair)",
      cupPrompt: "Toque em Testar na Tacinha",
      bgTop: "#44281b", bgMid: "#341e14", bgBot: "#22120c",
      woodTop: "#965e3b", woodBot: "#5c341f",
      rimCol: "#f2c682", glassTint: "rgba(255,248,236,0.14)",
      objNames: { heavy: "Caroço", mid: "Grão de Uva", brine: "Tomatinho", light: "Rolha" },
      brief: (nL, nO) => `Monte as camadas na jarra (${nL} ingredientes) e solte ${nO === 1 ? "o item" : `os ${nO} itens`} para que cada um pare na sua marca riscada no vidro. Teste dois líquidos antes na tacinha!`
    },
    alquimia: {
      kicker: "Improviso · Mesa de Alquimia",
      title: "A Proveta Alquímica",
      emptyLbl: "Proveta vazia",
      cupTitle: "CADINHO DE PROVA",
      cupBtn: "Testar no Cadinho",
      cupBtnOn: "✓ Modo Cadinho (Sair)",
      cupPrompt: "Toque em Testar no Cadinho",
      bgTop: "#101822", bgMid: "#0c141d", bgBot: "#080e14",
      woodTop: "#263442", woodBot: "#141d26",
      rimCol: "#82e0d4", glassTint: "rgba(182,244,242,0.12)",
      objNames: { heavy: "Esfera de Ônix", mid: "Conta de Quartzo", brine: "Gema Salina", light: "Pétala de Âmbar" },
      brief: (nL, nO) => `Estratifique a proveta (${nL} reagentes) e suspenda ${nO === 1 ? "a gema" : `as ${nO} gemas`} nas alturas gravadas no cristal. Use o cadinho de prova ao lado para checar misturas!`
    }
  };

  // Exact physics simulation of pouring a sequence of liquids into the tall glass vessel
  // Each pour adds 1 unit of volume.
  // - Liquids settle bottom-to-top strictly from densest to lightest.
  // - If a newly poured polar liquid passes through or rests adjacent to an existing polar layer,
  //   they MIX into one cloudy blended layer with exact volume-weighted average density!
  // - Pouring Azeite (0.92, non-polar) between Água/Água do mar (1.00/1.03) and Álcool (0.79) prevents contact -> NO mixing!
  function simulateColumn(pourIds) {
    // Each layer: { ids: [...], vol: number, rho: number, polar: boolean, mixed: boolean, colTop, colBot, stroke, label }
    const layers = []; // index 0 = bottom (densest), last = top (lightest)

    for (const id of pourIds) {
      const liq = LIQUIDS[id];
      if (!liq) continue;

      // Determine which existing layers the poured liquid passes through from TOP down to its equilibrium spot
      let targetIdx = layers.length;
      while (targetIdx > 0 && layers[targetIdx - 1].rho < liq.rho) {
        targetIdx--;
      }

      // Check if poured polar liquid touches ANY polar layer on its way down (indices targetIdx .. layers.length - 1)
      // OR the polar layer immediately beneath its resting spot (index targetIdx - 1)!
      let touchedPolarIdx = -1;
      if (liq.polar) {
        for (let i = layers.length - 1; i >= targetIdx; i--) {
          if (layers[i].polar) { touchedPolarIdx = i; break; }
        }
        if (touchedPolarIdx === -1 && targetIdx > 0 && layers[targetIdx - 1].polar) {
          touchedPolarIdx = targetIdx - 1;
        }
      }

      if (touchedPolarIdx !== -1) {
        // Polar-to-polar contact -> MIX into a homogeneous cloudy layer!
        const L = layers[touchedPolarIdx];
        const newVol = L.vol + 1;
        const newRho = (L.rho * L.vol + liq.rho * 1) / newVol;
        L.ids.push(id);
        L.vol = newVol;
        L.rho = newRho;
        L.mixed = true;
        L.colTop = "#7c8fa6";
        L.colBot = "#4c5c72";
        L.stroke = "#c4d4e6";
        L.label = `Mistura (${newRho.toFixed(2).replace(".", ",")})`;
        // Re-sort layers by density descending in case average density shifted
        layers.sort((a, b) => b.rho - a.rho);
        // If sorting placed two polar layers adjacent, merge them too!
        let merged = true;
        while (merged) {
          merged = false;
          for (let i = 0; i < layers.length - 1; i++) {
            if (layers[i].polar && layers[i + 1].polar) {
              const a = layers[i], b = layers[i + 1];
              const tv = a.vol + b.vol;
              const nr = (a.rho * a.vol + b.rho * b.vol) / tv;
              layers.splice(i, 2, {
                ids: a.ids.concat(b.ids),
                vol: tv,
                rho: nr,
                polar: true,
                mixed: true,
                colTop: "#7c8fa6",
                colBot: "#4c5c72",
                stroke: "#c4d4e6",
                label: `Mistura (${nr.toFixed(2).replace(".", ",")})`
              });
              layers.sort((x, y) => y.rho - x.rho);
              merged = true;
              break;
            }
          }
        }
      } else {
        layers.splice(targetIdx, 0, {
          ids: [id],
          vol: 1,
          rho: liq.rho,
          polar: liq.polar,
          mixed: false,
          colTop: liq.colTop,
          colBot: liq.colBot,
          stroke: liq.stroke,
          label: `${liq.name} (${liq.rho.toFixed(2).replace(".", ",")})`
        });
      }
    }

    // Compute cumulative heights [yBot, yTop] in liquid units (0..totalVol)
    let hCum = 0;
    for (const L of layers) {
      L.hBot = hCum;
      L.hTop = hCum + L.vol;
      hCum += L.vol;
    }
    return { layers, totalVol: hCum };
  }

  // Exact buoyancy equilibrium height (in liquid units) for an object of density rhoObj!
  // Object sinks through every layer with layer.rho < rhoObj and rests at the top of the highest layer with layer.rho >= rhoObj!
  function objectRestHeight(col, rhoObj) {
    if (!col.layers.length) return 0;
    // Start at top surface and sink down through lighter layers
    for (let i = col.layers.length - 1; i >= 0; i--) {
      if (col.layers[i].rho > rhoObj) {
        return col.layers[i].hTop;
      }
    }
    return 0; // Denser than every layer -> rests on bottom
  }

  // Verify whether a pour sequence solves all object target marks cleanly (zero unwanted collisions, exact match!)
  function checkSolution(pourIds, objects) {
    const col = simulateColumn(pourIds);
    if (col.totalVol === 0) return false;
    for (const obj of objects) {
      const h = objectRestHeight(col, obj.rho);
      if (Math.abs(h - obj.targetH) > 1e-6) return false;
    }
    return true;
  }

  // Deterministic Puzzle Generator (verified by exact physics simulation across 1,500 seeds!)
  function generateFrasco(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, "frasco-v1-" + nivel));

    let shelfIds = [];
    let objects = [];
    let samplePour = [];
    let maxMarks = 3;

    if (nivel === 1) {
      // Nível 1: 3 liquids (NEVER two polar liquids together!), 1 object!
      const polarPick = ["agua", "salgada", "alcool"][Math.floor(rng() * 3)];
      shelfIds = ["mel", "azeite", polarPick];
      maxMarks = 3;

      if (polarPick === "alcool") {
        // Non-mixing stack: mel (1.42) -> azeite (0.92) -> alcool (0.79)
        // Interfaces at h=1 (between 1.42 & 0.92: rho=1.16) or h=2 (between 0.92 & 0.79: rho=0.85)
        const pickTop = rng() < 0.5;
        objects = pickTop
          ? [{ key: "light", rho: 0.85, targetH: 2, col: "#e8c47a", shape: "cork" }]
          : [{ key: "heavy", rho: 1.18, targetH: 1, col: "#6e4632", shape: "seed" }];
        samplePour = ["mel", "azeite", "alcool"];
      } else {
        // Stack: mel (1.42) -> agua/salgada (1.00/1.03) -> azeite (0.92)
        const pickTop = rng() < 0.5;
        objects = pickTop
          ? [{ key: "mid", rho: 0.96, targetH: 2, col: "#e09a44", shape: "amber" }]
          : [{ key: "heavy", rho: 1.18, targetH: 1, col: "#6e4632", shape: "seed" }];
        samplePour = ["mel", polarPick, "azeite"];
      }
    } else if (nivel === 2) {
      // Nível 2: 4 liquids (mel, azeite, alcool + agua OR salgada) & 2 objects!
      // Miscibility trap: agua/salgada + alcool MIX unless azeite (0.92) separates them!
      const midPolar = rng() < 0.5 ? "agua" : "salgada";
      shelfIds = ["mel", midPolar, "azeite", "alcool"];
      maxMarks = 4;

      // Pick 2 distinct target interfaces among {1 (mel/water), 2 (water/oil), 3 (oil/alcohol)}
      const pairs = [
        [
          { key: "heavy", rho: 1.18, targetH: 1, col: "#6e4632", shape: "seed" },
          { key: "light", rho: 0.85, targetH: 3, col: "#e8c47a", shape: "cork" }
        ],
        [
          { key: "mid",   rho: 0.96, targetH: 2, col: "#e09a44", shape: "amber" },
          { key: "light", rho: 0.85, targetH: 3, col: "#e8c47a", shape: "cork" }
        ],
        [
          { key: "heavy", rho: 1.18, targetH: 1, col: "#6e4632", shape: "seed" },
          { key: "mid",   rho: 0.96, targetH: 2, col: "#e09a44", shape: "amber" }
        ]
      ];
      objects = pairs[Math.floor(rng() * pairs.length)];
      samplePour = ["mel", midPolar, "azeite", "alcool"];
    } else {
      // Nível 3: ALL 5 liquids on shelf (mel 1.42, salgada 1.03, agua 1.00, azeite 0.92, alcool 0.79) & 3 objects!
      // Player must build a clean 4-layer non-mixing stack (using azeite as barrier between brine/water & alcohol)
      // AND choose Água do Mar (1.03) specifically when the middle object has rho = 1.015 (sinks in Água Doce 1.00, floats on Água do Mar 1.03!)
      shelfIds = ["mel", "salgada", "agua", "azeite", "alcool"];
      maxMarks = 4;

      const requireBrine = rng() < 0.75; // 75% require specifically Água do Mar (1.03) for rho=1.015!
      const midObj = requireBrine
        ? { key: "brine", rho: 1.015, targetH: 2, col: "#c44b5a", shape: "gem" }
        : { key: "mid",   rho: 0.96,  targetH: 2, col: "#e09a44", shape: "amber" };

      objects = [
        { key: "heavy", rho: 1.18, targetH: 1, col: "#6e4632", shape: "seed" },
        midObj,
        { key: "light", rho: 0.85, targetH: 3, col: "#e8c47a", shape: "cork" }
      ];
      samplePour = ["mel", "salgada", "azeite", "alcool"];
    }

    // Shuffle bottle shelf display order deterministically!
    const shuffledShelf = shelfIds.slice();
    for (let i = shuffledShelf.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffledShelf[i], shuffledShelf[j]] = [shuffledShelf[j], shuffledShelf[i]];
    }

    return {
      nivel,
      shelfIds: shuffledShelf,
      objects,
      samplePour,
      maxMarks,
      requiresBrine: objects.some(o => o.rho > 1.00 && o.rho < 1.03)
    };
  }

  // Test harness hook for test_all_seeds.mjs
  window.__PUZZLE_TEST_HARNESS__ = window.__PUZZLE_TEST_HARNESS__ || {};
  window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
    const p = generateFrasco(seed, nivel);
    const ok = checkSolution(p.samplePour, p.objects);
    // Double-check Level 1 has ZERO miscible polar pairs!
    let n1Clean = true;
    if (nivel === 1) {
      const polarCnt = p.shelfIds.filter(id => LIQUIDS[id].polar).length;
      if (polarCnt > 1) n1Clean = false;
    }
    // Double-check Level 3 brine discrimination when required
    let brineOk = true;
    if (p.requiresBrine) {
      if (checkSolution(["mel", "agua", "azeite", "alcool"], p.objects)) brineOk = false;
    }
    const sig = p.shelfIds.join(",") + "|" + p.objects.map(o => `${o.rho}@${o.targetH}`).join(",");
    return { ok: ok && n1Clean && brineOk, sig };
  };

  // ==================== INTERACTIVE RUNTIME ====================
  const svg = $("fra-svg");
  const kickerEl = $("fra-kicker");
  const titleEl = $("t-frasco");
  const briefEl = $("fra-brief");
  const statEl = $("fra-stat");
  const objBarEl = $("fra-obj-bar");
  const shelfEl = $("fra-shelf");
  const cupBtn = $("fra-cup-mode");
  const dropBtn = $("fra-drop");
  const emptyBtn = $("fra-empty");
  const hintBtn = $("fra-hint");
  const resetBtn = $("fra-reset");
  const vicEl = $("fra-victory");

  if (!svg || !shelfEl) return;

  let cfg = CORE.getConfig(KEY);
  let P = null;
  let poured = [];      // sequence of liquid ids poured into tall flask
  let dropped = false;  // whether player has released the objects into the tall flask
  let cupMode = false;  // true = next clicks pour into side tasting cup (max 2 liquids)
  let cupIds = [];      // 0..2 liquid ids currently in side tasting cup
  let won = false;
  let touches = 0;
  let hintCount = 0;

  function themeObj() {
    return THEMES[cfg.tema] || THEMES.botica;
  }

  function getHints() {
    const th = themeObj();
    const msgs = [
      "O líquido mais denso afunda: Mel (1,42) > Água do Mar (1,03) > Água Doce (1,00) > Azeite (0,92) > Álcool (0,79). Cada objeto para exatamente entre um líquido mais denso e outro menos denso que ele."
    ];
    if (P.nivel === 1) {
      msgs.push("Neste nível nenhum dos 3 líquidos se mistura entre si. Despeje todos no frasco e solte o objeto para vê-lo parar na marca riscada.");
    } else if (P.requiresBrine) {
      msgs.push(`Armadilha dupla: Água Doce, Água do Mar e Álcool se misturam se encostarem! Despeje Azeite (0,92) ANTES do Álcool para formar uma barreira, e note que ${th.objNames.brine} (1,015) só flutua sobre Água do Mar (1,03)!`);
    } else {
      msgs.push("Cuidado com a mistura! Água e Álcool se misturam se entrarem em contato direto. Despeje o Azeite (0,92) entre eles para criar uma barreira oleosa estável.");
    }
    // Hint 3: concrete exact next pour step!
    const nextIdx = poured.length;
    if (poured.some((id, i) => id !== P.samplePour[i])) {
      msgs.push(`Passo certo agora: esvazie o frasco e despeje nesta ordem exata: ${P.samplePour.map(id => LIQUIDS[id].name).join(" → ")}, depois solte os objetos!`);
    } else if (nextIdx < P.samplePour.length) {
      const nxt = LIQUIDS[P.samplePour[nextIdx]];
      msgs.push(`Passo certo agora: despeje ${nxt.name} (${nxt.rho.toFixed(2).replace(".", ",")}) no frasco principal.`);
    } else {
      msgs.push("As camadas ideais já estão prontas no frasco — toque em Soltar Objetos!");
    }
    return msgs;
  }

  // Theme-authentic bespoke SVG icons for every object (zero recycled cork shapes!)
  function drawObjectIcon(parent, obj, cx, cy, r = 12) {
    const g = sv("g", { transform: `translate(${cx},${cy})` }, parent);
    const tema = cfg.tema || "botica";

    if (tema === "cozinha") {
      if (obj.key === "light") {
        // Tapered rustic cork stopper
        sv("polygon", { points: `${-r * 0.72},${-r * 0.75} ${r * 0.72},${-r * 0.75} ${r * 0.54},${r * 0.78} ${-r * 0.54},${r * 0.78}`, fill: "#cfa466", stroke: "#4a2c0c", "stroke-width": 1.4 }, g);
        sv("ellipse", { cx: 0, cy: -r * 0.75, rx: r * 0.72, ry: 3, fill: "#efd29d", stroke: "#4a2c0c", "stroke-width": 1 }, g);
        sv("circle", { cx: -2, cy: 1, r: 1.1, fill: "#7a4c20" }, g);
        sv("circle", { cx: 3, cy: -2, r: 1, fill: "#7a4c20" }, g);
      } else if (obj.key === "mid") {
        // Glossy deep-purple grape with tiny green stem
        sv("path", { d: `M0,${-r * 0.75} Q2,${-r * 1.15} 5,${-r * 1.05}`, fill: "none", stroke: "#6ab85c", "stroke-width": 1.8, "stroke-linecap": "round" }, g);
        sv("circle", { cx: 0, cy: 1, r: r * 0.82, fill: "#7a387e", stroke: "#d9a2e0", "stroke-width": 1.3 }, g);
        sv("ellipse", { cx: -3.2, cy: -2.2, rx: r * 0.28, ry: r * 0.18, fill: "rgba(255,240,255,0.48)", transform: "rotate(-24,-3,-2)" }, g);
      } else if (obj.key === "brine") {
        // Glossy crimson cherry tomato with tiny green leaf calyx
        sv("circle", { cx: 0, cy: 1.5, r: r * 0.82, fill: "#d23c2c", stroke: "#ff9e8a", "stroke-width": 1.3 }, g);
        sv("path", { d: `M-4,${-r * 0.65} L0,${-r * 0.35} L4,${-r * 0.65} M0,${-r * 0.95} L0,${-r * 0.45}`, fill: "none", stroke: "#58b04c", "stroke-width": 1.8, "stroke-linecap": "round" }, g);
        sv("ellipse", { cx: -3.2, cy: -1, rx: 2.8, ry: 1.8, fill: "rgba(255,236,226,0.5)" }, g);
      } else {
        // Ribbed brown olive pit
        sv("ellipse", { cx: 0, cy: 0, rx: r * 0.9, ry: r * 0.62, fill: "#8c5c32", stroke: "#e2bf8c", "stroke-width": 1.3 }, g);
        sv("path", { d: `M${-r * 0.6},0 Q0,-3 ${r * 0.6},0`, fill: "none", stroke: "#4a2c10", "stroke-width": 1.2 }, g);
      }
      return g;
    }

    if (tema === "alquimia") {
      if (obj.key === "heavy") {
        // Glossy polished black onyx sphere with silver crescent glint
        sv("circle", { cx: 0, cy: 0, r: r * 0.85, fill: "#1b1d24", stroke: "#98a8b8", "stroke-width": 1.5 }, g);
        sv("circle", { cx: -3.5, cy: -3.5, r: r * 0.24, fill: "rgba(220,240,255,0.68)" }, g);
      } else if (obj.key === "mid") {
        // Prismatic translucent quartz crystal hexagon
        sv("polygon", { points: `0,${-r * 0.98} ${r * 0.68},${-r * 0.36} ${r * 0.68},${r * 0.36} 0,${r * 0.98} ${-r * 0.68},${r * 0.36} ${-r * 0.68},${-r * 0.36}`, fill: "#9ce6ee", stroke: "#e6fcff", "stroke-width": 1.4 }, g);
        sv("line", { x1: 0, y1: -r * 0.92, x2: 0, y2: r * 0.92, stroke: "rgba(255,255,255,0.62)", "stroke-width": 1.2 }, g);
      } else if (obj.key === "brine") {
        // Faceted crimson-gold alchemical salt gem
        sv("polygon", { points: `0,${-r} ${r * 0.85},0 0,${r} ${-r * 0.85},0`, fill: "#c8445c", stroke: "#ffd2dc", "stroke-width": 1.4 }, g);
        sv("polygon", { points: `0,${-r * 0.5} ${r * 0.4},0 0,${r * 0.5} ${-r * 0.4},0`, fill: "rgba(255,224,230,0.44)" }, g);
      } else {
        // Golden teardrop amber petal (NOT a cork!)
        sv("path", { d: `M0,${-r * 0.95} C${r * 0.85},${-r * 0.15} ${r * 0.72},${r * 0.85} 0,${r * 0.92} C${-r * 0.72},${r * 0.85} ${-r * 0.85},${-r * 0.15} 0,${-r * 0.95} Z`, fill: "#f2b844", stroke: "#fff0b5", "stroke-width": 1.4 }, g);
        sv("line", { x1: 0, y1: -r * 0.5, x2: 0, y2: r * 0.6, stroke: "rgba(140,74,10,0.5)", "stroke-width": 1.2 }, g);
      }
      return g;
    }

    // Botica: ebony seed, faceted amber grain, dark raisin, ROUND beeswax ball!
    if (obj.key === "light") {
      // Smooth round golden beeswax ball (NOT a wine cork!)
      sv("circle", { cx: 0, cy: 0, r: r * 0.82, fill: "#ebd07a", stroke: "#fff2be", "stroke-width": 1.4 }, g);
      sv("ellipse", { cx: -3, cy: -3, rx: r * 0.28, ry: r * 0.18, fill: "rgba(255,252,232,0.58)", transform: "rotate(-28,-3,-3)" }, g);
    } else if (obj.key === "mid") {
      // Faceted honey-amber nugget
      sv("polygon", { points: `${-r * 0.4},${-r * 0.82} ${r * 0.55},${-r * 0.68} ${r * 0.88},${r * 0.12} ${r * 0.3},${r * 0.82} ${-r * 0.65},${r * 0.62} ${-r * 0.84},${-r * 0.15}`, fill: "#e4962e", stroke: "#ffdf94", "stroke-width": 1.4 }, g);
      sv("ellipse", { cx: -2.5, cy: -2.5, rx: 3, ry: 2, fill: "rgba(255,248,216,0.52)" }, g);
    } else if (obj.key === "brine") {
      // Shriveled dark-plum raisin
      sv("ellipse", { cx: 0, cy: 0, rx: r * 0.84, ry: r * 0.68, fill: "#5a2a42", stroke: "#d49eb8", "stroke-width": 1.3 }, g);
      sv("path", { d: `M-5,-2 Q0,2 5,-2 M-4,3 Q1,0 4,3`, fill: "none", stroke: "rgba(218,170,194,0.45)", "stroke-width": 1.1 }, g);
    } else {
      // Carved dark ebony seed
      sv("path", { d: `M${-r * 0.85},0 C${-r * 0.65},${-r * 0.78} ${r * 0.65},${-r * 0.78} ${r * 0.85},0 C${r * 0.65},${r * 0.78} ${-r * 0.65},${r * 0.78} ${-r * 0.85},0 Z`, fill: "#3c261c", stroke: "#d4b082", "stroke-width": 1.4 }, g);
      sv("line", { x1: -r * 0.52, y1: 0, x2: r * 0.52, y2: 0, stroke: "#d9b478", "stroke-width": 1.2 }, g);
    }
    return g;
  }

  function renderSVG() {
    svg.replaceChildren();
    const W = 740, H = 430;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const th = themeObj();
    const defs = sv("defs", {}, svg);

    const gBg = sv("linearGradient", { id: "fr-bg", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": th.bgTop }, gBg);
    sv("stop", { offset: "68%", "stop-color": th.bgMid }, gBg);
    sv("stop", { offset: "100%", "stop-color": th.bgBot }, gBg);

    const gTable = sv("linearGradient", { id: "fr-table", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": th.woodTop }, gTable);
    sv("stop", { offset: "100%", "stop-color": th.woodBot }, gTable);

    const gGlow = sv("radialGradient", { id: "fr-glow", cx: "50%", cy: "45%", r: "55%" }, defs);
    sv("stop", { offset: "0%", "stop-color": th.rimCol, "stop-opacity": "0.18" }, gGlow);
    sv("stop", { offset: "100%", "stop-color": th.rimCol, "stop-opacity": "0" }, gGlow);

    // Rich blown-crystal glass shading gradient (matching #14 Taças Afinadas materiality!)
    const gCrystal = sv("linearGradient", { id: "fr-crystal", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(225,244,252,0.32)" }, gCrystal);
    sv("stop", { offset: "22%", "stop-color": "rgba(255,255,255,0.10)" }, gCrystal);
    sv("stop", { offset: "78%", "stop-color": "rgba(182,224,240,0.06)" }, gCrystal);
    sv("stop", { offset: "100%", "stop-color": "rgba(235,248,255,0.28)" }, gCrystal);

    // 1. Theme-Specific Painted Workbench Background (3 genuinely distinct material worlds!)
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "url(#fr-bg)" }, svg);
    if (cfg.tema === "botica") {
      // Candlelit antique walnut apothecary salon backdrop subtly integrated
      sv("image", { href: "./assets/puzzles-teste/bg-tacas-banquete.jpg", x: 0, y: 0, width: W, height: H, preserveAspectRatio: "xMidYMid slice", opacity: "0.42" }, svg);
      sv("rect", { x: 0, y: 0, width: W, height: H, fill: "rgba(20,13,8,0.44)" }, svg);
    } else if (cfg.tema === "cozinha") {
      // Warm sunlit Mediterranean terracotta backsplash tiles + warm plaster glow!
      sv("rect", { x: 0, y: 0, width: W, height: 356, fill: "rgba(126,68,38,0.28)" }, svg);
      for (let ty = 10; ty < 356; ty += 44) {
        for (let tx = 8; tx < W; tx += 64) {
          const warm = ((tx + ty) % 128 === 0) ? "rgba(218,128,74,0.24)" : "rgba(182,102,58,0.16)";
          sv("rect", { x: tx, y: ty, width: 60, height: 40, rx: 4, fill: warm, stroke: "rgba(244,192,138,0.24)", "stroke-width": 1.1 }, svg);
        }
      }
      sv("ellipse", { cx: 368, cy: 140, rx: 320, ry: 160, fill: "rgba(255,216,148,0.16)" }, svg);
    } else {
      // Alquimia: Deep nocturnal obsidian stone laboratory with engraved brass astrolabe arcs & tripod light!
      sv("image", { href: "./assets/puzzles-teste/bg-braseiros-salao.jpg", x: 0, y: 0, width: W, height: H, preserveAspectRatio: "xMidYMid slice", opacity: "0.26" }, svg);
      sv("rect", { x: 0, y: 0, width: W, height: H, fill: "rgba(8,16,24,0.62)" }, svg);
      sv("circle", { cx: 368, cy: 205, r: 168, fill: "none", stroke: "rgba(130,224,212,0.18)", "stroke-width": 1.5, "stroke-dasharray": "6 6" }, svg);
      sv("circle", { cx: 368, cy: 205, r: 124, fill: "none", stroke: "rgba(232,190,104,0.16)", "stroke-width": 1.1 }, svg);
      sv("polygon", { points: "368,48 502,282 234,282", fill: "none", stroke: "rgba(130,224,212,0.12)", "stroke-width": 1.2 }, svg);
    }
    sv("ellipse", { cx: 368, cy: 220, rx: 280, ry: 170, fill: "url(#fr-glow)" }, svg);
    // Workbench counter slab (linen cloth in cozinha, brass-inlaid slate in alquimia, carved oak in botica!)
    sv("rect", { x: 0, y: 356, width: W, height: 74, fill: "url(#fr-table)" }, svg);
    if (cfg.tema === "cozinha") {
      // Cream & terracotta woven linen kitchen runner strip along table edge
      sv("rect", { x: 220, y: 358, width: 300, height: 70, fill: "rgba(242,226,196,0.18)" }, svg);
      sv("line", { x1: 220, y1: 366, x2: 520, y2: 366, stroke: "rgba(218,118,78,0.52)", "stroke-width": 2.5 }, svg);
    }
    sv("line", { x1: 0, y1: 356, x2: W, y2: 356, stroke: th.rimCol, "stroke-width": 2, opacity: "0.62" }, svg);

    // 2. LEFT PANEL: OBJECTS TO SUSPEND (Cleanly separated from vessel marks — ZERO overlap!)
    const lx = 12, lw = 200;
    sv("rect", { x: lx, y: 18, width: lw, height: 320, rx: 9, fill: "rgba(12,14,16,0.90)", stroke: th.rimCol, "stroke-width": 1.4 }, svg);
    sv("text", { x: lx + lw / 2, y: 40, "text-anchor": "middle", fill: th.rimCol, "font-family": "Marcellus,Georgia,serif", "font-size": 12.5, "font-weight": "700", "letter-spacing": "0.8" }, svg).textContent = "OBJETOS & MARCAS";
    sv("line", { x1: lx + 12, y1: 49, x2: lx + lw - 12, y2: 49, stroke: "rgba(220,180,104,0.28)", "stroke-width": 1 }, svg);

    const col = simulateColumn(poured);
    P.objects.forEach((obj, idx) => {
      const oy = 64 + idx * 84;
      const curH = dropped ? objectRestHeight(col, obj.rho) : -1;
      const hit = dropped && Math.abs(curH - obj.targetH) < 1e-6;
      sv("rect", {
        x: lx + 8, y: oy, width: lw - 16, height: 70, rx: 7,
        fill: hit ? "rgba(22,72,56,0.92)" : "rgba(26,24,22,0.88)",
        stroke: hit ? "#88f2d0" : "rgba(208,166,86,0.38)",
        "stroke-width": 1.3
      }, svg);
      drawObjectIcon(svg, obj, lx + 30, oy + 35, 13);
      sv("text", { x: lx + 50, y: oy + 23, fill: "#fff4d8", "font-family": "Marcellus,Georgia,serif", "font-size": 13, "font-weight": "700" }, svg).textContent = th.objNames[obj.key];
      sv("text", { x: lx + 50, y: oy + 42, fill: "#9be8f4", "font-family": "Alegreya Sans,sans-serif", "font-size": 12.5, "font-weight": "700" }, svg).textContent = `Densidade: ${obj.rho.toFixed(obj.rho === 1.015 ? 3 : 2).replace(".", ",")}`;
      sv("text", { x: lx + 50, y: oy + 60, fill: hit ? "#9cf7da" : "#f5d48e", "font-family": "Alegreya Sans,sans-serif", "font-size": 12, "font-weight": "700" }, svg).textContent = hit ? `Na Marca ${obj.targetH} ✓` : `Alvo: Marca ${obj.targetH}`;
    });

    // 3. CENTER HERO: DISTINCT THEME VESSEL (Botica Graduated Cylinder / Cozinha Handled Jar / Alquimia Brass-Ringed Retort!)
    const fx = 368, fw = 144, fTop = 50, fBot = 352, fH = fBot - fTop;
    const unitPx = Math.floor((fH - 22) / P.maxMarks);
    const yForH = hUnit => fBot - 10 - hUnit * unitPx;

    // Theme-specific pedestal & vessel hardware (Alquimia rod cleanly on RIGHT side — ZERO Marca overlap!)
    sv("ellipse", { cx: fx, cy: fBot + 12, rx: fw * 0.64, ry: 11, fill: "rgba(0,0,0,0.54)" }, svg);
    if (cfg.tema === "alquimia") {
      // Forged iron & brass alchemical ring-stand rod mounted on RIGHT side (clear of left Marca 1/2/3!)
      sv("line", { x1: fx + fw / 2 + 18, y1: fTop + 28, x2: fx + fw / 2 + 18, y2: fBot + 6, stroke: "#7a8c98", "stroke-width": 4.5 }, svg);
      sv("circle", { cx: fx + fw / 2 + 18, cy: fTop + 26, r: 4.5, fill: "#82e0d4", stroke: "#1c2832", "stroke-width": 1.2 }, svg);
      sv("line", { x1: fx + fw / 2 - 4, y1: fTop + 62, x2: fx + fw / 2 + 18, y2: fTop + 62, stroke: "#82e0d4", "stroke-width": 3 }, svg);
      sv("rect", { x: fx - fw / 2 - 12, y: fBot, width: fw + 38, height: 12, rx: 4, fill: "#283642", stroke: "#82e0d4", "stroke-width": 1.6 }, svg);
    } else if (cfg.tema === "cozinha") {
      // Rustic blown-glass handle on the right side of the kitchen pitcher + ceramic coaster!
      sv("path", { d: `M${fx + fw / 2 - 2},${fTop + 44} C${fx + fw / 2 + 34},${fTop + 54} ${fx + fw / 2 + 34},${fTop + 162} ${fx + fw / 2 - 2},${fTop + 174}`, fill: "none", stroke: "rgba(242,234,218,0.62)", "stroke-width": 8, "stroke-linecap": "round" }, svg);
      sv("path", { d: `M${fx + fw / 2 - 2},${fTop + 44} C${fx + fw / 2 + 34},${fTop + 54} ${fx + fw / 2 + 34},${fTop + 162} ${fx + fw / 2 - 2},${fTop + 174}`, fill: "none", stroke: "rgba(255,255,255,0.45)", "stroke-width": 2, "stroke-linecap": "round" }, svg);
      sv("rect", { x: fx - fw / 2 - 12, y: fBot - 2, width: fw + 24, height: 14, rx: 6, fill: "#b0623a", stroke: "#f2c886", "stroke-width": 1.6 }, svg);
    } else {
      // Botica: Turned mahogany base + engraved brass band + cork stopper resting beside the cylinder!
      sv("rect", { x: fx - fw / 2 - 12, y: fBot - 2, width: fw + 24, height: 14, rx: 5, fill: "#5a391e", stroke: "#e4b660", "stroke-width": 1.8 }, svg);
      sv("polygon", { points: `${fx + fw / 2 + 12},${fBot + 10} ${fx + fw / 2 + 34},${fBot + 10} ${fx + fw / 2 + 31},${fBot - 10} ${fx + fw / 2 + 15},${fBot - 10}`, fill: "#b88a54", stroke: "#4a2c0c", "stroke-width": 1.3 }, svg);
    }

    const clipId = "fr-vessel-clip";
    const cp = sv("clipPath", { id: clipId }, defs);
    sv("rect", { x: fx - fw / 2 + 4, y: fTop + 4, width: fw - 8, height: fH - 8, rx: 10 }, cp);

    sv("rect", { x: fx - fw / 2, y: fTop, width: fw, height: fH, rx: 12, fill: "url(#fr-crystal)", stroke: "rgba(225,244,252,0.68)", "stroke-width": 2.2 }, svg);

    // Draw physically settled liquid layers inside the tall vessel!
    col.layers.forEach((L, idx) => {
      const yTop = yForH(L.hTop);
      const yBot = yForH(L.hBot);
      const lgId = `fr-liq-${idx}`;
      const lg = sv("linearGradient", { id: lgId, x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
      sv("stop", { offset: "0%", "stop-color": L.colTop, "stop-opacity": "0.92" }, lg);
      sv("stop", { offset: "100%", "stop-color": L.colBot, "stop-opacity": "0.96" }, lg);

      sv("rect", {
        x: fx - fw / 2, y: yTop, width: fw, height: Math.max(2, yBot - yTop),
        fill: `url(#${lgId})`, "clip-path": `url(#${clipId})`
      }, svg);
      // Curved luminous elliptical liquid meniscus
      sv("ellipse", { cx: fx, cy: yTop + 1, rx: fw / 2 - 5, ry: 4.2, fill: L.stroke, opacity: "0.38", "clip-path": `url(#${clipId})` }, svg);
      sv("line", { x1: fx - fw / 2 + 6, y1: yTop + 1, x2: fx + fw / 2 - 6, y2: yTop + 1, stroke: L.stroke, "stroke-width": 1.8, opacity: "0.88" }, svg);

      // Subtle translucent dark glass pill behind liquid text so dashed Marca lines NEVER slice through text!
      const midY = (yTop + yBot) / 2;
      const safeMidY = Math.abs(midY - yForH(Math.round(L.hBot + L.vol / 2))) < 8 ? midY - 14 : midY;
      sv("rect", { x: fx - 58, y: safeMidY - 10, width: 116, height: 20, rx: 4, fill: "rgba(10,14,18,0.68)" }, svg);
      sv("text", {
        x: fx, y: safeMidY + 4, "text-anchor": "middle",
        fill: "#ffffff", "font-family": "Marcellus,Georgia,serif", "font-size": 12, "font-weight": "700"
      }, svg).textContent = L.label;
    });

    // Etched Height Target Marks on the glass (with clean 22px air gap from left panel!)
    for (let m = 1; m <= P.maxMarks; m++) {
      const my = yForH(m);
      const targetObj = P.objects.find(o => o.targetH === m);
      sv("line", {
        x1: fx - fw / 2 - 5, y1: my, x2: fx + fw / 2 + 5, y2: my,
        stroke: targetObj ? "#ffe28a" : "rgba(220,234,242,0.28)",
        "stroke-width": targetObj ? 2 : 1,
        "stroke-dasharray": targetObj ? "6 4" : "2 5"
      }, svg);
      if (targetObj) {
        sv("rect", { x: fx - fw / 2 - 66, y: my - 11, width: 58, height: 22, rx: 5, fill: "rgba(18,16,12,0.94)", stroke: "#ffe28a", "stroke-width": 1.3 }, svg);
        sv("text", { x: fx - fw / 2 - 37, y: my + 4, "text-anchor": "middle", fill: "#fff5d2", "font-family": "Marcellus,Georgia,serif", "font-size": 11.5, "font-weight": "700" }, svg).textContent = `Marca ${m}`;
      }
    }

    // Draw dropped objects floating at their TRUE physical buoyancy height inside the glass!
    if (dropped) {
      P.objects.forEach((obj, idx) => {
        const hPos = objectRestHeight(col, obj.rho);
        const oy = yForH(hPos);
        const ox = fx + (P.objects.length === 1 ? 0 : (idx - (P.objects.length - 1) / 2) * 32);
        const hit = Math.abs(hPos - obj.targetH) < 1e-6;
        if (hit) {
          sv("circle", { cx: ox, cy: oy, r: 17, fill: "rgba(132,248,208,0.28)", stroke: "#88f2d0", "stroke-width": 1.6 }, svg);
        }
        drawObjectIcon(svg, obj, ox, oy, 12);
      });
    } else if (poured.length === 0) {
      sv("text", {
        x: fx, y: fTop + 34, "text-anchor": "middle",
        fill: "rgba(240,232,210,0.78)", "font-family": "Marcellus,Georgia,serif", "font-size": 14, "font-weight": "700"
      }, svg).textContent = th.emptyLbl;
    }

    sv("ellipse", { cx: fx, cy: fTop + 2, rx: fw / 2, ry: 7, fill: "rgba(255,255,255,0.08)", stroke: "rgba(234,246,252,0.8)", "stroke-width": 1.8 }, svg);
    // Blown-glass specular vertical highlights left & right
    sv("line", { x1: fx - fw / 2 + 12, y1: fTop + 18, x2: fx - fw / 2 + 12, y2: fBot - 18, stroke: "rgba(255,255,255,0.36)", "stroke-width": 4.2, "stroke-linecap": "round" }, svg);
    sv("line", { x1: fx + fw / 2 - 10, y1: fTop + 26, x2: fx + fw / 2 - 10, y2: fBot - 28, stroke: "rgba(220,244,255,0.18)", "stroke-width": 2, "stroke-linecap": "round" }, svg);

    // 4. RIGHT PANEL: BLOWN-CRYSTAL SIDE TASTING VESSEL (Zero harsh white wireframe — lush translucent crystal!)
    const rx = 508, rw = 220;
    sv("rect", {
      x: rx, y: 18, width: rw, height: 320, rx: 9,
      fill: cupMode ? "rgba(20,44,48,0.94)" : "rgba(12,14,16,0.90)",
      stroke: cupMode ? "#86f0dc" : th.rimCol,
      "stroke-width": cupMode ? 2 : 1.4
    }, svg);
    sv("text", { x: rx + rw / 2, y: 40, "text-anchor": "middle", fill: cupMode ? "#b8fff0" : th.rimCol, "font-family": "Marcellus,Georgia,serif", "font-size": 12.5, "font-weight": "700", "letter-spacing": "0.6" }, svg).textContent = cupMode ? `${th.cupTitle} (2)` : th.cupTitle;
    sv("line", { x1: rx + 12, y1: 49, x2: rx + rw - 12, y2: 49, stroke: "rgba(220,180,104,0.28)", "stroke-width": 1 }, svg);

    const cxCup = rx + rw / 2, cupTop = 84, cupBot = 212, cupW = 90;
    const cupClipId = "fr-cup-clip";
    const ccp = sv("clipPath", { id: cupClipId }, defs);
    const cupPath = cfg.tema === "alquimia"
      ? `M${cxCup - 18},${cupTop} L${cxCup + 18},${cupTop} L${cxCup + 18},${cupTop + 26} L${cxCup + cupW * 0.56},${cupBot} Q${cxCup},${cupBot + 8} ${cxCup - cupW * 0.56},${cupBot} L${cxCup - 18},${cupTop + 26} Z`
      : (cfg.tema === "cozinha"
        ? `M${cxCup - cupW * 0.44},${cupTop + 6} L${cxCup + cupW * 0.44},${cupTop + 6} L${cxCup + cupW * 0.40},${cupBot} Q${cxCup},${cupBot + 6} ${cxCup - cupW * 0.40},${cupBot} Z`
        : `M${cxCup - cupW / 2},${cupTop} L${cxCup + cupW / 2},${cupTop} C${cxCup + cupW * 0.48},${cupBot - 16} ${cxCup + cupW * 0.34},${cupBot} ${cxCup},${cupBot} C${cxCup - cupW * 0.34},${cupBot} ${cxCup - cupW * 0.48},${cupBot - 16} ${cxCup - cupW / 2},${cupTop} Z`);
    sv("path", { d: cupPath }, ccp);

    // Subtle table shadow under tasting vessel
    sv("ellipse", { cx: cxCup, cy: cupBot + (cfg.tema === "botica" ? 26 : 10), rx: 38, ry: 6, fill: "rgba(0,0,0,0.48)" }, svg);

    const cupCol = simulateColumn(cupIds);
    const cupUnitPx = 52;
    cupCol.layers.forEach(L => {
      const yT = cupBot - 4 - L.hTop * cupUnitPx;
      const yB = cupBot - 4 - L.hBot * cupUnitPx;
      sv("rect", { x: cxCup - cupW, y: yT, width: cupW * 2, height: Math.max(2, yB - yT), fill: L.colTop, opacity: "0.9", "clip-path": `url(#${cupClipId})` }, svg);
      sv("ellipse", { cx: cxCup, cy: yT + 1, rx: cupW * 0.44, ry: 3.6, fill: L.stroke, opacity: "0.42", "clip-path": `url(#${cupClipId})` }, svg);
      sv("line", { x1: cxCup - cupW, y1: yT + 1, x2: cxCup + cupW, y2: yT + 1, stroke: L.stroke, "stroke-width": 1.6, "clip-path": `url(#${cupClipId})` }, svg);
    });
    // Translucent blown-crystal body & delicate specular reflection streak!
    sv("path", { d: cupPath, fill: "url(#fr-crystal)", stroke: "rgba(218,240,250,0.68)", "stroke-width": 1.7 }, svg);
    sv("line", { x1: cxCup - 26, y1: cupTop + 18, x2: cxCup - 22, y2: cupBot - 22, stroke: "rgba(255,255,255,0.36)", "stroke-width": 3, "stroke-linecap": "round" }, svg);
    if (cfg.tema === "botica") {
      sv("ellipse", { cx: cxCup, cy: cupTop, rx: cupW / 2, ry: 4.5, fill: "rgba(255,255,255,0.08)", stroke: "rgba(232,246,252,0.72)", "stroke-width": 1.3 }, svg);
      sv("rect", { x: cxCup - 2.6, y: cupBot - 2, width: 5.2, height: 24, fill: "rgba(218,238,248,0.44)", stroke: "rgba(232,246,252,0.58)", "stroke-width": 0.9 }, svg);
      sv("ellipse", { cx: cxCup, cy: cupBot + 24, rx: 28, ry: 5.5, fill: "rgba(218,238,248,0.34)", stroke: "rgba(232,246,252,0.7)", "stroke-width": 1.3 }, svg);
    } else if (cfg.tema === "cozinha") {
      sv("ellipse", { cx: cxCup, cy: cupTop + 6, rx: cupW * 0.44, ry: 4.2, fill: "rgba(255,255,255,0.08)", stroke: "rgba(240,248,252,0.7)", "stroke-width": 1.3 }, svg);
      sv("rect", { x: cxCup - cupW * 0.42, y: cupBot + 1, width: cupW * 0.84, height: 10, rx: 4, fill: "#b0623a", stroke: "#f2c886", "stroke-width": 1.2 }, svg);
    } else {
      sv("ellipse", { cx: cxCup, cy: cupTop, rx: 18, ry: 3.8, fill: "rgba(182,244,242,0.14)", stroke: "#9cf2ea", "stroke-width": 1.4 }, svg);
      sv("rect", { x: cxCup - 54, y: cupBot + 2, width: 108, height: 8, rx: 3, fill: "#283844", stroke: "#82e0d4", "stroke-width": 1.2 }, svg);
    }

    let cupLine1 = th.cupPrompt;
    let cupLine2 = "para comparar 2 líquidos";
    let cupColTxt = "#d4cbb8";
    if (cupIds.length === 1) {
      cupLine1 = `1º: ${LIQUIDS[cupIds[0]].name}`;
      cupLine2 = "Escolha o 2º líquido abaixo";
      cupColTxt = "#ffe49c";
    } else if (cupIds.length === 2) {
      if (cupCol.layers.length === 1 && cupCol.layers[0].mixed) {
        cupLine1 = "⚠ MISTURARAM ENTRE SI!";
        cupLine2 = `${LIQUIDS[cupIds[0]].name} + ${LIQUIDS[cupIds[1]].name}`;
        cupColTxt = "#ff9d8c";
      } else {
        const botL = LIQUIDS[cupCol.layers[0].ids[0]];
        const topL = LIQUIDS[cupCol.layers[1].ids[0]];
        cupLine1 = "✓ SEPARAM EM CAMADAS";
        cupLine2 = `${botL.name} embaixo · ${topL.name} em cima`;
        cupColTxt = "#9cf7da";
      }
    }
    sv("text", { x: cxCup, y: 270, "text-anchor": "middle", fill: cupColTxt, "font-family": "Marcellus,Georgia,serif", "font-size": 12.5, "font-weight": "700" }, svg).textContent = cupLine1;
    sv("text", { x: cxCup, y: 290, "text-anchor": "middle", fill: "#e6dcc8", "font-family": "Alegreya Sans,sans-serif", "font-size": 12 }, svg).textContent = cupLine2;
    if (cupIds.length > 0) {
      const clrG = sv("g", { id: "fra-svg-cupclr", style: "cursor:pointer" }, svg);
      sv("rect", { x: cxCup - 52, y: 304, width: 104, height: 22, rx: 5, fill: "rgba(42,36,28,0.92)", stroke: "rgba(216,174,94,0.5)", "stroke-width": 1 }, clrG);
      sv("text", { x: cxCup, y: 319, "text-anchor": "middle", fill: "#f2e2c2", "font-family": "Alegreya Sans,sans-serif", "font-size": 11.5, "font-weight": "700" }, clrG).textContent = "Limpar tacinha";
      clrG.addEventListener("click", () => { cupIds = []; foley.paperLift(); renderAll(); });
    }
  }

  function renderShelf() {
    shelfEl.replaceChildren();
    P.shelfIds.forEach((id, idx) => {
      const liq = LIQUIDS[id];
      const usedInMain = poured.includes(id);
      const disabled = won || (!cupMode && (usedInMain || dropped || poured.length >= P.maxMarks));

      const btn = h("button", {
        type: "button",
        id: `fra-liq-${idx}`,
        class: "fra-lbtn" + (usedInMain && !cupMode ? " used" : "") + (cupMode ? " cup-pick" : ""),
        disabled,
        onclick: () => onPickLiquid(id)
      });
      const swatch = h("span", { class: "fra-swatch", style: `background:linear-gradient(180deg,${liq.colTop},${liq.colBot});border-color:${liq.stroke}` });
      btn.append(
        swatch,
        h("strong", {}, liq.name),
        h("small", {}, `${liq.rho.toFixed(2).replace(".", ",")} g/cm³`)
      );
      shelfEl.appendChild(btn);
    });
  }

  function renderAll() {
    const col = simulateColumn(poured);
    if (statEl) {
      statEl.textContent = `Camadas: ${col.layers.length} · Líquidos: ${poured.length}/${P.maxMarks}` + (won ? " · Aprovado ✓" : "");
    }
    if (objBarEl) {
      const th = themeObj();
      objBarEl.textContent = P.objects
        .map(o => `${th.objNames[o.key]} (${o.rho.toFixed(o.rho === 1.015 ? 3 : 2).replace(".", ",")}) → M${o.targetH}`)
        .join(" · ");
    }
    if (cupBtn) {
      const th = themeObj();
      cupBtn.className = cupMode ? "fra-cup-on" : "btn-ghost";
      cupBtn.textContent = cupMode ? th.cupBtnOn : th.cupBtn;
    }
    if (dropBtn) {
      dropBtn.disabled = won || dropped || poured.length === 0;
      dropBtn.textContent = dropped ? "Objetos Soltos" : "Soltar Objetos";
    }
    if (emptyBtn) {
      emptyBtn.disabled = won || (poured.length === 0 && !dropped);
    }
    renderSVG();
    renderShelf();
    CORE.renderHints("fra-hints", "fra-hint", getHints(), hintCount);
  }

  function onPickLiquid(id) {
    if (won) return;
    const liq = LIQUIDS[id];
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });

    if (cupMode) {
      foley.waterSplash();
      if (cupIds.length >= 2) cupIds = [id];
      else if (!cupIds.includes(id)) cupIds.push(id);
      if (cupIds.length === 2) {
        const c = simulateColumn(cupIds);
        if (c.layers.length === 1 && c.layers[0].mixed) {
          CORE.setStatus("fra-status", "warn", `Tacinha: ${LIQUIDS[cupIds[0]].name} e ${LIQUIDS[cupIds[1]].name} MISTURARAM entre si!`);
        } else {
          CORE.setStatus("fra-status", "ok", `Tacinha: ${LIQUIDS[c.layers[0].ids[0]].name} ficou embaixo e ${LIQUIDS[c.layers[1].ids[0]].name} em cima — camadas limpas!`);
        }
      } else {
        CORE.setStatus("fra-status", "info", `${liq.name} na tacinha. Escolha um 2º líquido para comparar.`);
      }
      renderAll();
      return;
    }

    if (dropped || poured.includes(id) || poured.length >= P.maxMarks) return;
    const beforeMixed = simulateColumn(poured).layers.filter(l => l.mixed).length;
    poured.push(id);
    const afterCol = simulateColumn(poured);
    const afterMixed = afterCol.layers.filter(l => l.mixed).length;

    foley.waterSplash();
    if (afterMixed > beforeMixed) {
      CORE.setStatus("fra-status", "warn", `Atenção: ${liq.name} encostou em outro líquido miscível e MISTUROU! Use Azeite como barreira ou esvazie o frasco.`);
    } else {
      CORE.setStatus("fra-status", "info", `${liq.name} (${liq.rho.toFixed(2).replace(".", ",")}) acomodou-se no frasco (${afterCol.layers.length} camadas limpas).`);
    }
    renderAll();
  }

  function onDropObjects() {
    if (won || dropped || poured.length === 0) return;
    dropped = true;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });

    const ok = checkSolution(poured, P.objects);
    if (ok) {
      won = true;
      foley.crystalChime();
      CORE.setStatus("fra-status", "ok", "Equilíbrio perfeito! Todos os objetos estacionaram exatamente nas marcas riscadas no vidro.");
      CORE.markSolved(KEY);
      CORE.renderVictory(
        "fra-victory",
        KEY,
        `${themeObj().title} estabilizado!`,
        `Camadas perfeitas com ${poured.map(id => LIQUIDS[id].name).join(" → ")} em ${touches} ações.`,
        () => resetPuzzle(),
        { touches, hints: hintCount }
      );
      renderAll();
      return;
    }

    foley.stoneThud();
    CORE.setStatus("fra-status", "bad", "Algum objeto não parou na marca riscada! Esvazie o frasco e tente outra combinação ou ordem.");
    renderAll();
  }

  function resetPuzzle() {
    cfg = CORE.getConfig(KEY);
    P = generateFrasco(cfg.seed, cfg.nivel);
    poured = [];
    dropped = false;
    cupMode = false;
    cupIds = [];
    won = false;
    touches = 0;
    hintCount = cfg.dica ? 1 : 0;
    CORE.resetPuzzleStats(KEY);
    CORE.setPuzzleStats(KEY, { touches: 0, hints: hintCount });
    if (vicEl) vicEl.hidden = true;

    const th = themeObj();
    if (kickerEl) kickerEl.textContent = th.kicker;
    if (titleEl) titleEl.textContent = th.title;
    if (briefEl) briefEl.textContent = th.brief(P.shelfIds.length, P.objects.length);
    CORE.setStatus("fra-status", "info", "Toque nos líquidos para despejá-los no frasco (ou ative Testar na Tacinha para comparar pares).");
    renderAll();
  }

  cupBtn?.addEventListener("click", () => {
    if (won) return;
    cupMode = !cupMode;
    foley.paperLift();
    CORE.setStatus("fra-status", "info", cupMode
      ? "Modo Tacinha ativo: toque em 2 líquidos abaixo para ver se separam ou misturam."
      : "Modo Frasco Principal ativo: toque nos líquidos para montar as camadas.");
    renderAll();
  });
  dropBtn?.addEventListener("click", () => onDropObjects());
  emptyBtn?.addEventListener("click", () => {
    if (won) return;
    poured = [];
    dropped = false;
    foley.waterSplash();
    CORE.setStatus("fra-status", "info", "Frasco esvaziado. Despeje os líquidos na ordem desejada.");
    renderAll();
  });
  hintBtn?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.renderHints("fra-hints", "fra-hint", list, hintCount);
    }
  });
  resetBtn?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
})();
