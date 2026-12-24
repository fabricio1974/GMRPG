/* ============================================================================
   PUZZLE 10: AS ESCORAS (escoras · Masmorras) — RODADA 2 (MUSEU)
   Galeria de mina pintada em corte lateral (`bg-escoras-mina.jpg`).
   - Física limpa em inteiros: tora inteira tem força 4 (sustenta 4 diretamente
     acima + 2 em cada vão vizinho = 100% + 50%/50%); no Nível 3, uma tora
     rachada e amarrada com corda tem força 2 (2 acima + 1 nos vizinhos).
   - Arquitetura didática: escoras pesadas em "T" com mãos-francesas diagonais
     abraçando fisicamente metade dos dois vãos vizinhos.
   - Sem micro-caixas no SVG: bandeja de toras em botões táteis de madeira
     (>= 48px) abaixo da cena; vãos verticais inteiros clicáveis; pó visível
     caindo forte nos vãos sem apoio e acalmando quando firmados.
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;

  const { $, sv, foley, mulberry32, hashSeed } = CORE;
  const KEY = "escoras";
  const W = 960;
  const H = 520;

  // Aligned to the painted mine gallery cutaway bands in bg-escoras-mina.jpg
  const GAL_X0 = 152;
  const GAL_X1 = 816;
  const ROOF_Y = 176;
  const FLOOR_Y = 362;

  function computeSupport(spansCount, placements, propStrengths) {
    const sup = new Array(spansCount).fill(0);
    for (let p = 0; p < placements.length; p++) {
      const slot = placements[p];
      if (slot === null || slot === undefined || slot < 0 || slot >= spansCount) continue;
      const str = propStrengths[p];
      sup[slot] += str;
      if (slot - 1 >= 0) sup[slot - 1] += str / 2;
      if (slot + 1 < spansCount) sup[slot + 1] += str / 2;
    }
    return sup;
  }

  function solveEscoras(data) {
    const { spans, loads, propStrengths } = data;
    const P = propStrengths.length;
    const used = new Array(spans).fill(false);
    const cur = new Array(P).fill(-1);
    let found = null;

    function bt(idx) {
      if (found) return;
      if (idx === P) {
        const sup = computeSupport(spans, cur, propStrengths);
        for (let s = 0; s < spans; s++) {
          if (sup[s] < loads[s]) return;
        }
        found = cur.slice();
        return;
      }
      const startSlot = (idx > 0 && propStrengths[idx] === propStrengths[idx - 1]) ? cur[idx - 1] + 1 : 0;
      for (let slot = startSlot; slot < spans; slot++) {
        if (used[slot]) continue;
        used[slot] = true;
        cur[idx] = slot;
        bt(idx + 1);
        used[slot] = false;
        if (found) return;
      }
    }
    bt(0);
    return found;
  }

  function generateEscoras(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `escoras:v2:n${nivel}`));
    const spans = nivel === 1 ? 5 : (nivel === 2 ? 7 : 9);
    const propCount = nivel === 1 ? 3 : 4;
    // Clean whole-integer physics: normal oak timber = 4 (4 center, 2 each side); weak lashed timber (N3) = 2 (2 center, 1 each side)
    const propStrengths = [];
    for (let i = 0; i < propCount; i++) {
      propStrengths.push(nivel === 3 && i === propCount - 1 ? 2 : 4);
    }

    const allSlots = Array.from({ length: spans }, (_, i) => i);
    for (let i = allSlots.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [allSlots[i], allSlots[j]] = [allSlots[j], allSlots[i]];
    }

    const targetSlots = allSlots.slice(0, propCount);
    const mid = Math.floor(spans / 2);
    if (!targetSlots.includes(mid) && !targetSlots.includes(mid - 1) && !targetSlots.includes(mid + 1)) {
      targetSlots[0] = mid;
    }

    const sup = computeSupport(spans, targetSlots, propStrengths);
    // Build crisp whole-integer roof loads <= sup[i], heavier toward center spans
    const loads = sup.map((val, i) => {
      if (val <= 0) return 0;
      const distCenter = Math.abs(i - (spans - 1) / 2) / (spans / 2);
      const tightness = 0.72 + (1 - distCenter) * 0.24 + rng() * 0.04;
      const raw = Math.min(val, Math.max(1, Math.round(val * tightness)));
      return Math.min(val, raw);
    });

    if (loads.every(l => l <= 0)) loads[mid] = 2;

    return { spans, propCount, propStrengths, loads, weakIndex: nivel === 3 ? propCount - 1 : -1 };
  }

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
      const d = generateEscoras(seed, nivel);
      const sol = solveEscoras(d);
      const emptyOk = d.loads.every(l => l <= 0);
      return { ok: !!sol && !emptyOk, sig: d.loads.join(",") };
    };
  }

  const svg = $("esc-svg");
  const canvas = $("esc-canvas");
  const rackEl = $("esc-rack");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

  let cfg = CORE.getConfig(KEY);
  let data = null;
  let placements = [];
  let selectedProp = null;
  let collapsedSlot = -1;
  let cartX = 52;
  let cartAnim = null;
  let dustParticles = [];
  let hintCount = 0;
  let won = false;
  let touches = 0;
  let active = false;
  let rafId = null;

  const prefersReduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function slotW() { return (GAL_X1 - GAL_X0) / data.spans; }
  function slotX(i) { return GAL_X0 + slotW() * (i + 0.5); }

  function getHints() {
    const sol = solveEscoras(data);
    const h3 = sol
      ? `Neste arranjo, firme a Tora 1 sob o vão ${sol[0] + 1}${sol.length > 1 ? ` e a Tora 2 sob o vão ${sol[1] + 1}` : ""}.`
      : "Distribua as toras sob os trechos com maior carga no teto.";
    return [
      "Cada tora inteira segura 4 no vão direto e 2 em cada vão vizinho (pelas mãos-francesas inclinadas). Vãos centrais mais pesados cedem primeiro.",
      "Observe as cortinas de poeira e os números no teto: enquanto um vão estiver laranja e soltando pó, o apoio ainda está abaixo da carga da rocha.",
      h3
    ];
  }

  function renderRack() {
    if (!rackEl) return;
    rackEl.replaceChildren();
    for (let p = 0; p < data.propCount; p++) {
      const isPlaced = placements[p] !== null;
      const isSel = selectedProp === p;
      const isWeak = p === data.weakIndex;
      const str = data.propStrengths[p];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = `esc-prop-btn-${p}`;
      btn.className = "esc-log-btn" + (isSel ? " sel" : "") + (isPlaced ? " placed" : "") + (isWeak ? " weak" : "");
      btn.setAttribute("aria-pressed", String(isSel));
      btn.innerHTML =
        `<span class="esc-log-icon" aria-hidden="true"></span>` +
        `<span><strong>Tora ${p + 1}${isWeak ? " (fraca)" : ""}</strong>` +
        `<small>${isPlaced ? `Firmada no vão ${placements[p] + 1}` : `Força ${str} (+${str / 2} nos lados)`}</small></span>`;
      btn.addEventListener("click", () => onPropTap(p));
      rackEl.appendChild(btn);
    }
  }

  function renderSVG() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);

    // Rich cylindrical oak timber gradients
    const woodGrad = sv("linearGradient", { id: "e-wood", x1: "0", y1: "0", x2: "1", y2: "0" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#3d230e" }, woodGrad);
    sv("stop", { offset: "26%", "stop-color": "#8f5d2f" }, woodGrad);
    sv("stop", { offset: "48%", "stop-color": "#b88249" }, woodGrad);
    sv("stop", { offset: "78%", "stop-color": "#6b411c" }, woodGrad);
    sv("stop", { offset: "100%", "stop-color": "#2b1708" }, woodGrad);

    const woodH = sv("linearGradient", { id: "e-wood-h", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#9b6938" }, woodH);
    sv("stop", { offset: "45%", "stop-color": "#6b431f" }, woodH);
    sv("stop", { offset: "100%", "stop-color": "#2e1a0b" }, woodH);

    const weakWood = sv("linearGradient", { id: "e-weak", x1: "0", y1: "0", x2: "1", y2: "0" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#3a2b1d" }, weakWood);
    sv("stop", { offset: "42%", "stop-color": "#85674b" }, weakWood);
    sv("stop", { offset: "100%", "stop-color": "#2b1f14" }, weakWood);

    const rockSlab = sv("linearGradient", { id: "e-slab", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#4f3c2d" }, rockSlab);
    sv("stop", { offset: "55%", "stop-color": "#34261c" }, rockSlab);
    sv("stop", { offset: "100%", "stop-color": "#1c130d" }, rockSlab);

    const rockDanger = sv("linearGradient", { id: "e-slab-bad", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#663e2c" }, rockDanger);
    sv("stop", { offset: "55%", "stop-color": "#422318" }, rockDanger);
    sv("stop", { offset: "100%", "stop-color": "#22100b" }, rockDanger);

    const dustGrad = sv("linearGradient", { id: "e-dust-col", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(222,182,128,0.42)" }, dustGrad);
    sv("stop", { offset: "55%", "stop-color": "rgba(196,154,104,0.18)" }, dustGrad);
    sv("stop", { offset: "100%", "stop-color": "rgba(160,122,82,0.02)" }, dustGrad);

    const lampGrad = sv("radialGradient", { id: "e-lamp", cx: "0%", cy: "50%", r: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(255,214,126,0.48)" }, lampGrad);
    sv("stop", { offset: "60%", "stop-color": "rgba(255,186,88,0.12)" }, lampGrad);
    sv("stop", { offset: "100%", "stop-color": "rgba(255,170,64,0)" }, lampGrad);

    const cartBody = sv("linearGradient", { id: "e-cart-b", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#7d5430" }, cartBody);
    sv("stop", { offset: "55%", "stop-color": "#52341c" }, cartBody);
    sv("stop", { offset: "100%", "stop-color": "#2b1a0d" }, cartBody);

    // 1. Painted mine gallery cutaway backdrop (`bg-escoras-mina.jpg`, 144 KB)
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "#130e0a" }, svg);
    sv("image", {
      href: "./assets/puzzles-teste/bg-escoras-mina.jpg",
      x: 0, y: 0, width: W, height: H,
      preserveAspectRatio: "xMidYMid slice",
      opacity: "0.96"
    }, svg);
    // Gentle atmospheric darkening over central shaft so timbers, dust & medals pop crisply
    sv("rect", { x: GAL_X0 - 12, y: ROOF_Y, width: GAL_X1 - GAL_X0 + 24, height: FLOOR_Y - ROOF_Y, fill: "rgba(10,7,5,0.32)" }, svg);
    // Subtle dark gradient along top bedrock for crystal-clear stone load plaques
    sv("rect", { x: 0, y: 0, width: W, height: 112, fill: "rgba(10,7,5,0.42)" }, svg);

    // Subtle carved stone sign near sunlit exit archway on far right (no potato oval!)
    sv("rect", { x: 842, y: 126, width: 84, height: 28, rx: 5, fill: "rgba(22,16,10,0.82)", stroke: "#d9a95c", "stroke-width": "1.3" }, svg);
    const exLbl = sv("text", {
      x: 884, y: 145, "text-anchor": "middle", fill: "#ffe4a6",
      "font-family": "Marcellus,Georgia,serif", "font-size": "14", "font-weight": "700", "letter-spacing": "1.6"
    }, svg);
    exLbl.textContent = "SAÍDA →";

    const sup = computeSupport(data.spans, placements, data.propStrengths);
    const sw = slotW();

    // 2. Render roof rock slabs, fissures, load plaques, dust curtains, and clickable vertical bays
    for (let i = 0; i < data.spans; i++) {
      const x0 = GAL_X0 + i * sw;
      const cx = x0 + sw * 0.5;
      const load = data.loads[i];
      const curSup = sup[i];
      const ok = curSup >= load;
      const deficit = Math.max(0, load - curSup);
      const sag = ok ? 0 : Math.min(18, 4 + deficit * 3.2);
      const placedIdx = placements.indexOf(i);

      // Visible static + live dust curtain pouring down from unsupported bays!
      if (!ok && !won) {
        sv("path", {
          d: `M ${x0 + 10} ${ROOF_Y + 8 + sag} L ${x0 + sw - 10} ${ROOF_Y + 8 + sag} L ${x0 + sw - 4} ${FLOOR_Y - 6} L ${x0 + 4} ${FLOOR_Y - 6} Z`,
          fill: "url(#e-dust-col)", opacity: String(Math.min(0.95, 0.42 + deficit * 0.14))
        }, svg);
        // Falling dust streaks & small falling pebbles baked into SVG so even static screenshots show it vividly!
        const streaks = Math.min(5, 2 + Math.ceil(deficit * 0.6));
        for (let st = 0; st < streaks; st++) {
          const sx = x0 + 14 + ((st + 0.5) / streaks) * (sw - 28);
          const sy1 = ROOF_Y + 18 + sag + ((i * 19 + st * 29) % 36);
          const sy2 = Math.min(FLOOR_Y - 18, sy1 + 42 + ((i * 11 + st * 17) % 52));
          sv("line", {
            x1: sx, y1: sy1, x2: sx, y2: sy2,
            stroke: "rgba(232,196,144,0.45)", "stroke-width": "1.6", "stroke-dasharray": "4 7"
          }, svg);
          sv("circle", { cx: sx + (st % 2 ? 3 : -3), cy: sy2 + 6, r: 2.3, fill: "#c79e6b", opacity: "0.78" }, svg);
        }
      }

      // Sculpted overhanging fractured rock keystone block (organic jagged rock facets, not plain boxes)
      const jag = (i % 2 === 0 ? 5 : -4);
      const topY = ROOF_Y - 62 + sag * 0.35;
      const blockPath = `M ${x0 + 7} ${topY + 4} L ${cx - sw * 0.16} ${topY - 3} L ${cx + sw * 0.2} ${topY + 2} L ${x0 + sw - 6} ${topY + 5} L ${x0 + sw - 2} ${ROOF_Y - 28 + sag * 0.7} L ${x0 + sw - 3} ${ROOF_Y - 4 + sag} L ${cx + sw * 0.18} ${ROOF_Y + 3 + sag + jag} L ${cx - sw * 0.14} ${ROOF_Y - 2 + sag - jag} L ${x0 + 3} ${ROOF_Y - 4 + sag} L ${x0 + 2} ${ROOF_Y - 30 + sag * 0.7} Z`;
      sv("path", {
        d: blockPath,
        fill: ok ? "url(#e-slab)" : "url(#e-slab-bad)",
        stroke: ok ? "rgba(138,118,92,0.72)" : "rgba(226,126,76,0.88)",
        "stroke-width": ok ? "1.5" : "2.1",
        filter: "url(#f-cast-shadow)"
      }, svg);
      // Subtle chiseled stone highlight facet near top of rock block
      sv("path", {
        d: `M ${x0 + 10} ${topY + 8} L ${cx} ${topY + 3} L ${x0 + sw - 12} ${topY + 9}`,
        fill: "none", stroke: "rgba(255,226,184,0.16)", "stroke-width": "1.6", "stroke-linecap": "round"
      }, svg);

      // Deep geological cracks proportional to load
      const cracks = Math.min(4, Math.max(1, Math.ceil(load / 1.8)));
      for (let c = 0; c < cracks; c++) {
        const fx = x0 + 14 + ((c + 0.5) / cracks) * (sw - 28);
        const dp = 18 + ((i * 13 + c * 17) % 28);
        sv("path", {
          d: `M ${fx} ${ROOF_Y - 4 + sag} L ${fx - 5} ${ROOF_Y - 4 + sag - dp * 0.55} L ${fx + 4} ${ROOF_Y - 4 + sag - dp}`,
          fill: "none",
          stroke: ok ? "#140d09" : "#180604",
          "stroke-width": ok ? "2" : "3",
          "stroke-linecap": "round"
        }, svg);
        if (!ok) {
          sv("path", {
            d: `M ${fx + 1.5} ${ROOF_Y - 4 + sag} L ${fx - 3.5} ${ROOF_Y - 4 + sag - dp * 0.55}`,
            fill: "none", stroke: "rgba(255,158,92,0.55)", "stroke-width": "1.1"
          }, svg);
        }
      }

      // Timber cap beam bolted under roof block (turns emerald-gold when supported!)
      sv("rect", {
        x: x0 + 3, y: ROOF_Y - 6 + sag, width: sw - 6, height: 15, rx: 2,
        fill: "url(#e-wood-h)",
        stroke: ok ? "#7bc4b2" : "#5e361c",
        "stroke-width": ok ? "2" : "1.2"
      }, svg);

      // HIGH-CONTRAST ENGRAVED STONE LOAD MEDALLION (clean whole integers like "0/5" or "6/5", huge & crisp at 360px!)
      const badgeW = Math.min(sw - 6, 82);
      const bx = cx - badgeW / 2;
      const by = 44;
      sv("rect", {
        x: bx, y: by, width: badgeW, height: 50, rx: 7,
        fill: ok ? "rgba(18,38,34,0.94)" : "rgba(44,18,12,0.95)",
        stroke: ok ? "#7dd3be" : "#f0995c",
        "stroke-width": "2"
      }, svg);
      // Small support bar inside top of badge
      const fillFrac = load > 0 ? Math.min(1, curSup / load) : 1;
      sv("rect", { x: bx + 6, y: by + 6, width: badgeW - 12, height: 5, rx: 2.5, fill: "rgba(0,0,0,0.55)" }, svg);
      sv("rect", { x: bx + 6, y: by + 6, width: (badgeW - 12) * fillFrac, height: 5, rx: 2.5, fill: ok ? "#7dd3be" : "#e89254" }, svg);

      const tVal = sv("text", {
        x: cx, y: by + 39,
        "text-anchor": "middle",
        fill: ok ? "#c9faec" : "#ffe0bd",
        "font-family": "Marcellus,Georgia,serif",
        "font-size": data.spans >= 9 ? "20" : "23",
        "font-weight": "700"
      }, svg);
      tVal.textContent = `${curSup}/${load}`;
    }

    // 3. Draw placed heavy oak "T"-PROPS WITH ANGLED KNEE-BRACES (mãos-francesas -> visually shows 100% + 50% + 50%!)
    const propsLayer = sv("g", { "pointer-events": "none" }, svg);
    for (let p = 0; p < data.propCount; p++) {
      const slot = placements[p];
      if (slot === null || slot === undefined) continue;
      const cx = slotX(slot);
      const isWeak = p === data.weakIndex;
      const pw = isWeak ? 22 : 30;
      const topY = ROOF_Y + 8;
      const botY = FLOOR_Y - 6;
      const str = data.propStrengths[p];
      const braceSpan = Math.min(sw * 0.88, 92);

      // Angled diagonal knee-braces (mãos-francesas) reaching into neighbor spans k-1 and k+1!
      const drawBrace = (dir) => {
        const neighbor = slot + dir;
        if (neighbor < 0 || neighbor >= data.spans) return;
        const xStart = cx + dir * (pw * 0.35);
        const yStart = topY + 62;
        const xEnd = cx + dir * braceSpan;
        const yEnd = topY + 5;
        // Shadow
        sv("line", { x1: xStart, y1: yStart + 3, x2: xEnd, y2: yEnd + 3, stroke: "rgba(0,0,0,0.55)", "stroke-width": isWeak ? "11" : "14", "stroke-linecap": "round" }, propsLayer);
        // Oak diagonal strut
        sv("line", { x1: xStart, y1: yStart, x2: xEnd, y2: yEnd, stroke: isWeak ? "#6e5339" : "#8c5c2d", "stroke-width": isWeak ? "9" : "12", "stroke-linecap": "round" }, propsLayer);
        sv("line", { x1: xStart, y1: yStart - 2, x2: xEnd, y2: yEnd - 2, stroke: "rgba(245,208,148,0.34)", "stroke-width": "2.4", "stroke-linecap": "round" }, propsLayer);
        // Subtle force transfer badge (+2 or +1) at the brace contact point!
        const mx = (xStart + xEnd) * 0.52;
        const my = (yStart + yEnd) * 0.48;
        sv("circle", { cx: mx, cy: my, r: 12, fill: "rgba(18,32,28,0.92)", stroke: "#8bd9c5", "stroke-width": "1.5" }, propsLayer);
        const bt = sv("text", { x: mx, y: my + 5, "text-anchor": "middle", fill: "#d2fff2", "font-family": "Marcellus,Georgia,serif", "font-size": "13", "font-weight": "700" }, propsLayer);
        bt.textContent = `+${str / 2}`;
      };
      drawBrace(-1);
      drawBrace(1);

      // Horizontal T-head bolster beam directly under center bay
      sv("rect", {
        x: cx - sw * 0.42, y: topY, width: sw * 0.84, height: 14, rx: 3,
        fill: "url(#e-wood-h)", stroke: "#b88246", "stroke-width": "1.3", filter: "url(#f-cast-shadow)"
      }, propsLayer);

      // Heavy vertical oak trunk
      sv("rect", {
        x: cx - pw / 2, y: topY + 10, width: pw, height: botY - topY - 10, rx: 4,
        fill: isWeak ? "url(#e-weak)" : "url(#e-wood)",
        stroke: isWeak ? "#c99666" : "#c79252",
        "stroke-width": "1.6",
        filter: "url(#f-cast-shadow)"
      }, propsLayer);
      // Bark grain lines
      sv("line", { x1: cx - pw * 0.18, y1: topY + 18, x2: cx - pw * 0.18, y2: botY - 12, stroke: "rgba(24,12,4,0.42)", "stroke-width": "1.4" }, propsLayer);
      sv("line", { x1: cx + pw * 0.2, y1: topY + 24, x2: cx + pw * 0.2, y2: botY - 18, stroke: "rgba(255,222,168,0.18)", "stroke-width": "1.2" }, propsLayer);

      // Iron collar bands top & bottom
      sv("rect", { x: cx - pw / 2 - 2, y: topY + 14, width: pw + 4, height: 8, rx: 2, fill: "#2e353b", stroke: "#8f9ca8", "stroke-width": "1" }, propsLayer);
      sv("rect", { x: cx - pw / 2 - 2, y: botY - 14, width: pw + 4, height: 8, rx: 2, fill: "#2e353b", stroke: "#8f9ca8", "stroke-width": "1" }, propsLayer);

      if (isWeak) {
        // Visibly split timber lashed with hemp rope!
        sv("path", { d: `M ${cx - 10} 252 L ${cx + 11} 282`, stroke: "#140b06", "stroke-width": "3.2" }, propsLayer);
        for (let r = 0; r < 3; r++) {
          sv("line", { x1: cx - 13, y1: 260 + r * 6, x2: cx + 13, y2: 263 + r * 6, stroke: "#d4b47c", "stroke-width": "3.2", "stroke-linecap": "round" }, propsLayer);
        }
      }

      // Crisp center strength medallion (+4 or +2)
      sv("circle", { cx, cy: 294, r: 16, fill: "rgba(18,12,6,0.92)", stroke: "#f0c878", "stroke-width": "1.8" }, propsLayer);
      const pt = sv("text", { x: cx, y: 300, "text-anchor": "middle", fill: "#fff2ce", "font-family": "Marcellus,Georgia,serif", "font-size": "16", "font-weight": "700" }, propsLayer);
      pt.textContent = `+${str}`;
    }

    // 4. Iron minecart rails & heavy wooden sleepers along tunnel floor
    for (let tx = 28; tx < 930; tx += 30) {
      sv("rect", { x: tx, y: FLOOR_Y + 4, width: 12, height: 10, rx: 1.5, fill: "#3e2715", stroke: "#1b0f07", "stroke-width": "1" }, svg);
    }
    sv("line", { x1: 18, y1: FLOOR_Y + 2, x2: 942, y2: FLOOR_Y + 2, stroke: "#b8c4ce", "stroke-width": "4.5" }, svg);
    sv("line", { x1: 18, y1: FLOOR_Y + 6, x2: 942, y2: FLOOR_Y + 6, stroke: "#485159", "stroke-width": "2.2" }, svg);

    // 5. Interactive clickable vertical bays (full tunnel height!) + floor iron anchor shoes + crisp bay numbers
    for (let i = 0; i < data.spans; i++) {
      const x0 = GAL_X0 + i * sw;
      const cx = x0 + sw * 0.5;
      const placedIdx = placements.indexOf(i);

      const sockG = sv("g", {
        id: `esc-slot-${i}`,
        style: "cursor:pointer",
        role: "button",
        tabindex: "0",
        "aria-label": `Vão ${i + 1}${placedIdx >= 0 ? `, escorado com Tora ${placedIdx + 1}` : ", vazio — toque para escorar"}`
      }, svg);

      // Full-height generous touch hit-area (44..60px wide × 190px tall on 360px phone!)
      sv("rect", { x: x0 + 1, y: ROOF_Y, width: sw - 2, height: 245, fill: "transparent" }, sockG);

      // Glowing subtle vertical guide when a timber is selected & bay is empty
      if (selectedProp !== null && placedIdx < 0) {
        sv("rect", {
          x: cx - 18, y: ROOF_Y + 20, width: 36, height: FLOOR_Y - ROOF_Y - 34, rx: 5,
          fill: "rgba(244,200,116,0.06)", stroke: "rgba(244,200,116,0.34)", "stroke-width": "1.5", "stroke-dasharray": "6 6"
        }, sockG);
      }

      // Recessed forged-iron anchor shoe on rail bed
      sv("rect", {
        x: cx - 24, y: FLOOR_Y - 11, width: 48, height: 15, rx: 3,
        fill: placedIdx >= 0 ? "#4d3820" : "#1f1812",
        stroke: placedIdx >= 0 ? "#e6b868" : (selectedProp !== null ? "#ffe096" : "#80684c"),
        "stroke-width": selectedProp !== null && placedIdx < 0 ? "2.4" : "1.5"
      }, sockG);

      // Bold bay number engraved below rail bed (large & crystal clear on 360px mobile!)
      sv("circle", {
        cx, cy: FLOOR_Y + 42, r: 19,
        fill: placedIdx >= 0 ? "rgba(24,52,44,0.92)" : "rgba(22,16,12,0.88)",
        stroke: placedIdx >= 0 ? "#7dd3be" : (selectedProp !== null ? "#ecc071" : "rgba(196,158,104,0.52)"),
        "stroke-width": "1.8"
      }, sockG);
      const bNum = sv("text", {
        x: cx, y: FLOOR_Y + 49, "text-anchor": "middle",
        fill: placedIdx >= 0 ? "#ccfaec" : "#f3e3c2",
        "font-family": "Marcellus,Georgia,serif", "font-size": "20", "font-weight": "700"
      }, sockG);
      bNum.textContent = String(i + 1);

      // Collapsed rock rubble if last test failed on this bay
      if (collapsedSlot === i) {
        sv("path", {
          d: `M ${cx - 42} ${FLOOR_Y + 2} Q ${cx - 18} ${FLOOR_Y - 58} ${cx} ${FLOOR_Y - 46} Q ${cx + 22} ${FLOOR_Y - 62} ${cx + 44} ${FLOOR_Y + 2} Z`,
          fill: "#4a3728", stroke: "#1c120b", "stroke-width": "2.2"
        }, svg);
      }

      const handleSlot = () => onSlotTap(i);
      sockG.addEventListener("click", handleSlot);
      sockG.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleSlot(); } });
    }

    // 6. Detailed Painted-Style Riveted Wooden & Iron Minecart with Headlamp!
    const cartG = sv("g", { id: "esc-cart", transform: `translate(${cartX}, ${FLOOR_Y - 66})` }, svg);
    // Warm headlamp beam cone projecting ahead
    sv("polygon", { points: "88,16 196,-14 196,52", fill: "url(#e-lamp)" }, cartG);
    // Mounded golden ore & stone inside cart
    sv("path", {
      d: "M 14 8 Q 28 -14 44 -4 Q 60 -18 76 8 Z",
      fill: "#594329", stroke: "#291c0e", "stroke-width": "1.5"
    }, cartG);
    // Golden mineral glints in ore pile
    [[30, 0], [46, -4], [60, 1], [39, 4]].forEach(([ox, oy]) => {
      sv("polygon", { points: `${ox - 5},${oy + 2} ${ox},${oy - 4} ${ox + 5},${oy + 2}`, fill: "#e6b85c" }, cartG);
    });
    // Timber hopper body
    sv("path", {
      d: "M 4 8 L 86 8 L 76 48 L 14 48 Z",
      fill: "url(#e-cart-b)", stroke: "#2b190b", "stroke-width": "2", filter: "url(#f-cast-shadow)"
    }, cartG);
    // Horizontal plank lines & riveted iron bands
    sv("line", { x1: 8, y1: 22, x2: 82, y2: 22, stroke: "rgba(20,10,4,0.58)", "stroke-width": "1.5" }, cartG);
    sv("line", { x1: 11, y1: 35, x2: 79, y2: 35, stroke: "rgba(20,10,4,0.58)", "stroke-width": "1.5" }, cartG);
    [22, 66].forEach(bx => {
      sv("rect", { x: bx - 3, y: 8, width: 6, height: 40, fill: "#384149", stroke: "#8f9ca6", "stroke-width": "0.9" }, cartG);
      sv("circle", { cx: bx, cy: 15, r: 1.5, fill: "#d4dde4" }, cartG);
      sv("circle", { cx: bx, cy: 41, r: 1.5, fill: "#d4dde4" }, cartG);
    });
    // Iron top rim & glowing brass front headlamp
    sv("rect", { x: 2, y: 4, width: 86, height: 7, rx: 2, fill: "#404952", stroke: "#9aa8b4", "stroke-width": "1.1" }, cartG);
    sv("rect", { x: 83, y: 12, width: 8, height: 11, rx: 2, fill: "#d4a44e", stroke: "#5c3f14", "stroke-width": "1" }, cartG);
    sv("circle", { cx: 88, cy: 17.5, r: 3.5, fill: "#fff4c4" }, cartG);
    // Spoked cast-iron wheels seated right on the railhead
    [24, 66].forEach(wx => {
      sv("circle", { cx: wx, cy: 55, r: 11.5, fill: "#1f2429", stroke: "#a8b4be", "stroke-width": "2.8" }, cartG);
      sv("line", { x1: wx - 9, y1: 55, x2: wx + 9, y2: 55, stroke: "#75808a", "stroke-width": "1.5" }, cartG);
      sv("line", { x1: wx, y1: 46, x2: wx, y2: 64, stroke: "#75808a", "stroke-width": "1.5" }, cartG);
      sv("circle", { cx: wx, cy: 55, r: 3.6, fill: "#e0b05e", stroke: "#3b260c", "stroke-width": "1" }, cartG);
    });

    renderRack();
    updateStatUI();
  }

  function onPropTap(pIdx) {
    if (won || cartAnim) return;
    collapsedSlot = -1;
    foley.stoneThud();
    if (placements[pIdx] !== null) {
      placements[pIdx] = null;
      selectedProp = pIdx;
      CORE.setStatus("esc-status", "info", `Tora ${pIdx + 1} retirada. Toque em um vão da galeria para posicioná-la.`);
    } else {
      selectedProp = selectedProp === pIdx ? null : pIdx;
      CORE.setStatus("esc-status", "info", selectedProp !== null ? `Tora ${pIdx + 1} selecionada. Toque sob o vão onde deseja escorar.` : "Selecione uma tora abaixo da galeria.");
    }
    renderSVG();
  }

  function onSlotTap(slotIdx) {
    if (won || cartAnim) return;
    collapsedSlot = -1;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });

    const existing = placements.indexOf(slotIdx);
    if (selectedProp !== null) {
      if (existing >= 0 && existing !== selectedProp) {
        placements[existing] = null;
      }
      placements[selectedProp] = slotIdx;
      foley.stoneThud();
      const nextFree = placements.findIndex(v => v === null);
      selectedProp = nextFree >= 0 ? nextFree : null;
      CORE.setStatus("esc-status", "info", `Escora firmada no vão ${slotIdx + 1} (sustentando o centro e metade dos vãos vizinhos).`);
      renderSVG();
      return;
    }

    if (existing >= 0) {
      placements[existing] = null;
      selectedProp = existing;
      foley.paperLift();
      CORE.setStatus("esc-status", "info", `Tora ${existing + 1} solta do vão ${slotIdx + 1}. Escolha outro ponto de apoio.`);
      renderSVG();
    } else {
      const firstFree = placements.findIndex(v => v === null);
      if (firstFree >= 0) {
        placements[firstFree] = slotIdx;
        foley.stoneThud();
        CORE.setStatus("esc-status", "info", `Tora ${firstFree + 1} posicionada no vão ${slotIdx + 1}.`);
        renderSVG();
      } else {
        CORE.setStatus("esc-status", "info", "Todas as toras estão em uso. Toque numa escora na galeria ou num botão abaixo para reposicioná-la.");
      }
    }
  }

  function pullCart() {
    if (won || cartAnim) return;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });

    const sup = computeSupport(data.spans, placements, data.propStrengths);
    let failSlot = -1;
    for (let i = 0; i < data.spans; i++) {
      if (sup[i] < data.loads[i]) { failSlot = i; break; }
    }

    foley.stoneGrind();
    collapsedSlot = -1;
    cartAnim = {
      phase: "rolling",
      failSlot,
      targetX: failSlot >= 0 ? Math.max(84, slotX(failSlot) - 72) : 842
    };
  }

  function updateStatUI() {
    const placed = placements.filter(v => v !== null).length;
    const st = $("esc-stat");
    if (st) st.textContent = `Toras: ${placed}/${data.propCount}`;
  }

  function tick() {
    if (!active) { rafId = null; return; }
    ctx.clearRect(0, 0, W, H);

    const reduced = prefersReduced();
    const sup = computeSupport(data.spans, placements, data.propStrengths);
    const sw = slotW();

    if (!won && !reduced) {
      for (let i = 0; i < data.spans; i++) {
        const deficit = data.loads[i] - sup[i];
        const chance = deficit > 0 ? Math.min(0.62, 0.22 + deficit * 0.12) : 0.015;
        if (Math.random() < chance) {
          dustParticles.push({
            x: GAL_X0 + i * sw + 10 + Math.random() * (sw - 20),
            y: ROOF_Y + 12,
            vy: 1.5 + Math.random() * (deficit > 0 ? 2.8 : 0.8),
            r: deficit > 0 ? 2.2 + Math.random() * 2.4 : 1.2,
            a: deficit > 0 ? 0.88 : 0.32
          });
        }
      }
    }

    for (let i = dustParticles.length - 1; i >= 0; i--) {
      const p = dustParticles[i];
      p.y += p.vy;
      if (p.y > FLOOR_Y) { dustParticles.splice(i, 1); continue; }
      ctx.fillStyle = `rgba(218,180,128,${p.a.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }

    if (cartAnim) {
      const el = $("esc-cart");
      if (cartAnim.phase === "rolling") {
        cartX += reduced ? 32 : 9.5;
        if (cartX >= cartAnim.targetX) {
          cartX = cartAnim.targetX;
          if (cartAnim.failSlot >= 0) {
            collapsedSlot = cartAnim.failSlot;
            foley.stoneCrack();
            renderSVG();
            CORE.setStatus("esc-status", "err", `O vão ${cartAnim.failSlot + 1} cedeu e derrubou terra na frente! O carrinho voltou para a entrada.`);
            cartAnim.phase = "back";
          } else {
            cartAnim = null;
            won = true;
            CORE.markSolved(KEY);
            CORE.setStatus("esc-status", "ok", "O teto segurou firme e o carrinho chegou intacto à saída!");
            CORE.renderVictory(
              "esc-victory", KEY,
              "Galeria Escorada!",
              `A carga dos ${data.spans} trechos do teto foi distribuída com segurança entre as ${data.propCount} escoras.`,
              () => resetPuzzle(),
              { touches, hints: hintCount }
            );
          }
        }
      } else if (cartAnim.phase === "back") {
        cartX -= reduced ? 36 : 11.5;
        if (cartX <= 52) {
          cartX = 52;
          cartAnim = null;
        }
      }
      if (el) el.setAttribute("transform", `translate(${cartX.toFixed(1)}, ${FLOOR_Y - 66})`);
    }

    rafId = requestAnimationFrame(tick);
  }

  function resetPuzzle() {
    cfg = CORE.getConfig(KEY);
    data = generateEscoras(cfg.seed, cfg.nivel);
    placements = new Array(data.propCount).fill(null);
    selectedProp = 0;
    collapsedSlot = -1;
    cartX = 52;
    cartAnim = null;
    dustParticles = [];
    won = false;
    touches = 0;
    hintCount = cfg.dica ? 1 : 0;
    CORE.resetPuzzleStats(KEY);
    CORE.setPuzzleStats(KEY, { touches: 0, hints: hintCount });
    const v = $("esc-victory");
    if (v) v.hidden = true;
    const brief = $("esc-brief");
    if (brief) {
      brief.textContent = data.weakIndex >= 0
        ? `Posicione as ${data.propCount} toras sob os ${data.spans} trechos do teto (a Tora ${data.weakIndex + 1} está rachada e segura metade). Depois puxe o carrinho.`
        : `Posicione as ${data.propCount} toras sob os ${data.spans} trechos do teto. Cada escora sustenta o trecho acima dela e metade dos dois vizinhos. Depois puxe o carrinho.`;
    }
    CORE.renderHints("esc-hints", "esc-hint", getHints(), hintCount);
    CORE.setStatus("esc-status", "info", "Toque em um vão (1 a " + data.spans + ") para firmar a tora selecionada. O pó cai forte onde falta apoio.");
    renderSVG();
  }

  $("esc-go")?.addEventListener("click", pullCart);
  $("esc-clear")?.addEventListener("click", () => {
    if (won || cartAnim) return;
    placements = new Array(data.propCount).fill(null);
    selectedProp = 0;
    collapsedSlot = -1;
    foley.paperLift();
    renderSVG();
  });
  $("esc-hint")?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.renderHints("esc-hints", "esc-hint", list, hintCount);
    }
  });
  $("esc-reset")?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
  CORE.registerTabHook(KEY, isAct => {
    active = isAct;
    if (isAct && !rafId) rafId = requestAnimationFrame(tick);
  });
})();
