/* ============================================================================
   PUZZLE 10: AS ESCORAS (escoras · Masmorras) — ASTROLÁBIO MUSEUM EDITION
   Painted mine gallery cutaway (`bg-escoras-mina.jpg`) framed in heavy aged
   oak mine-timbers & riveted iron brackets (pat-oak), sculpted fractured
   bedrock blocks (pat-stone), riveted bronze/verdigris load plaques embedded
   in the rock (ZERO neon HUD rectangles!), coopered oak T-props with diagonal
   knee-braces (mãos-francesas) showing +4/+2 & +2/+1 force transfer, delicate
   falling mineral dust (ZERO dashed barcode curtains!), riveted oak minecart
   with headlamp cone, and Fólio do Mineiro with 4 timber selectors + 9-bay
   forged bronze console (>= 46px touch targets on Android 360x780!).
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;

  const { $, sv, h, foley, mulberry32, hashSeed } = CORE;
  const KEY = "escoras";
  const W = 900;
  const H = 620;

  // Gallery shaft aligned harmoniously inside the 900x620 shadowbox frame (leaving generous sunlit SAÍDA arch visible on right!)
  const FW = 20;
  const GAL_X0 = 134;
  const GAL_X1 = 742;
  const ROOF_Y = 216;
  const FLOOR_Y = 442;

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
  const baysEl = $("esc-bays");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

  let cfg = CORE.getConfig(KEY);
  let data = null;
  let placements = [];
  let selectedProp = null;
  let collapsedSlot = -1;
  let cartX = 48;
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
      "Cada tora inteira segura 4 no vão direto e +2 em cada vão vizinho (pelas mãos-francesas inclinadas). Vãos centrais pesados cedem primeiro.",
      "Observe a poeira fina e as plaquetas de bronze no teto: quando o apoio iguala ou supera a carga, a plaqueta vira verde-azinhavre (✓) e a poeira cessa.",
      h3
    ];
  }

  /* ==================== HELPER: SLOTTED BRASS SCREW RIVET ==================== */
  function addBrassRivet(parent, cx, cy, r = 3.5, angle = 30) {
    const g = sv("g", { transform: `translate(${cx.toFixed(1)}, ${cy.toFixed(1)})` }, parent);
    sv("circle", { cx: 0.6, cy: 1.0, r: r + 0.5, fill: "rgba(10,5,1,0.64)" }, g);
    sv("circle", { cx: 0, cy: 0, r, fill: "url(#e-rivet-grad)", stroke: "#2d1605", "stroke-width": "0.9" }, g);
    const rad = (angle * Math.PI) / 180;
    const dx = Math.cos(rad) * (r * 0.7);
    const dy = Math.sin(rad) * (r * 0.7);
    sv("line", {
      x1: (-dx).toFixed(1), y1: (-dy).toFixed(1),
      x2: dx.toFixed(1), y2: dy.toFixed(1),
      stroke: "#261204", "stroke-width": "1.05", "stroke-linecap": "round"
    }, g);
  }

  /* ==================== FÓLIO DO MINEIRO (4 TIMBER SEALS + 9-BAY BRONZE CONSOLE) ==================== */
  function renderFolioUI() {
    const placed = placements.filter(v => v !== null).length;
    const st = $("esc-stat");
    if (st) st.textContent = `Toras: ${placed}/${data.propCount}`;

    const r1 = $("esc-rule-1");
    if (r1) {
      r1.innerHTML = data.weakIndex >= 0
        ? "<strong>I. Apoio &amp; Braços:</strong> Tora firme apoia <strong>4</strong> (+2 nos lados); <strong>Tora IV rachada</strong> apoia <strong>2</strong> (+1 nos lados)."
        : "<strong>I. Apoio &amp; Braços:</strong> Cada tora de carvalho apoia <strong>4</strong> no vão direto e <strong>+2</strong> em cada vão vizinho.";
    }

    const titleEl = $("esc-bays-title");
    if (titleEl) titleEl.textContent = `Vãos do Túnel (1–${data.spans})`;

    // 1. 4 Timber Selector Seals (Tora I..IV)
    if (rackEl) {
      rackEl.replaceChildren();
      rackEl.style.setProperty("--esc-pcols", String(data.propCount));
      const rom = ["I", "II", "III", "IV"];
      for (let p = 0; p < data.propCount; p++) {
        const isPlaced = placements[p] !== null;
        const isSel = selectedProp === p;
        const isWeak = p === data.weakIndex;
        const str = data.propStrengths[p];
        const btn = h("button", {
          type: "button",
          id: `esc-prop-btn-${p}`,
          "data-prop": String(p),
          class: `esc-tora-btn${isSel ? " sel" : ""}${isPlaced ? " placed" : ""}${isWeak ? " weak" : ""}`,
          "aria-pressed": String(isSel),
          onclick: () => onPropTap(p)
        });
        btn.append(
          h("span", { class: "et-t" }, `T${rom[p]} · ${str}`),
          h("span", { class: "et-s" }, isPlaced ? `Vão ${placements[p] + 1} ✓` : (isWeak ? "Fraca +1" : `+${str / 2} lados`))
        );
        rackEl.appendChild(btn);
      }
    }

    // 2. Forged Bronze 9-Bay Console (1..5 top, 6..9 bottom -> >= 46px touch targets on 360x780!)
    if (baysEl) {
      baysEl.replaceChildren();
      const sup = computeSupport(data.spans, placements, data.propStrengths);
      for (let i = 0; i < data.spans; i++) {
        const load = data.loads[i];
        const curSup = sup[i];
        const ok = curSup >= load;
        const placedIdx = placements.indexOf(i);
        const btn = h("button", {
          type: "button",
          "data-bay": String(i),
          class: `esc-bay-btn${ok ? " ok" : ""}${placedIdx >= 0 ? " propped" : ""}`,
          "aria-label": `Vão ${i + 1}: apoio ${curSup} de ${load}${placedIdx >= 0 ? `, com Tora ${placedIdx + 1}` : ""}`,
          onclick: () => onSlotTap(i)
        });
        const valTxt = load === 0 ? "Firme" : (ok ? `${curSup}/${load} ✓` : `${curSup}/${load}`);
        btn.append(
          h("span", { class: "eb-n" }, `Vão ${i + 1}`),
          h("span", { class: "eb-v" }, valTxt)
        );
        baysEl.appendChild(btn);
      }
    }
  }

  /* ==================== ASTROLÁBIO-GRADE MINE GALLERY CUTAWAY SVG ==================== */
  function renderSVG() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);

    const clip = sv("clipPath", { id: "e-inner-clip" }, defs);
    sv("rect", { x: FW, y: FW, width: W - FW * 2, height: H - FW * 2, rx: 2 }, clip);

    // Cylindrical oak pillar shading overlay over real pat-oak texture
    const oakCyl = sv("linearGradient", { id: "e-oak-cyl", x1: "0", y1: "0", x2: "1", y2: "0" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#160a03", "stop-opacity": "0.74" }, oakCyl);
    sv("stop", { offset: "28%", "stop-color": "#f6c982", "stop-opacity": "0.28" }, oakCyl);
    sv("stop", { offset: "62%", "stop-color": "#42230c", "stop-opacity": "0.28" }, oakCyl);
    sv("stop", { offset: "100%", "stop-color": "#0b0502", "stop-opacity": "0.82" }, oakCyl);

    const bronzeLight = sv("linearGradient", { id: "e-bronze-light", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2c6", "stop-opacity": "0.38" }, bronzeLight);
    sv("stop", { offset: "48%", "stop-color": "#9c621d", "stop-opacity": "0.08" }, bronzeLight);
    sv("stop", { offset: "100%", "stop-color": "#160a02", "stop-opacity": "0.58" }, bronzeLight);

    const rivetGrad = sv("radialGradient", { id: "e-rivet-grad", cx: "32%", cy: "28%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2be" }, rivetGrad);
    sv("stop", { offset: "48%", "stop-color": "#c98b34" }, rivetGrad);
    sv("stop", { offset: "100%", "stop-color": "#502d08" }, rivetGrad);

    // Soft organic feathered dust mist filter + gradient (NO hard rectangular dust columns!)
    const dustBlur = sv("filter", { id: "e-dust-blur", x: "-30%", y: "-10%", width: "160%", height: "120%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "5.5" }, dustBlur);

    const dustMist = sv("linearGradient", { id: "e-dust-mist", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#e4bc84", "stop-opacity": "0.34" }, dustMist);
    sv("stop", { offset: "52%", "stop-color": "#c9965c", "stop-opacity": "0.14" }, dustMist);
    sv("stop", { offset: "100%", "stop-color": "#9c7040", "stop-opacity": "0" }, dustMist);

    // Warm brass minecart headlamp cone
    const lampGrad = sv("radialGradient", { id: "e-lamp", cx: "0%", cy: "50%", r: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(255,222,138,0.55)" }, lampGrad);
    sv("stop", { offset: "55%", "stop-color": "rgba(255,186,84,0.16)" }, lampGrad);
    sv("stop", { offset: "100%", "stop-color": "rgba(255,168,60,0)" }, lampGrad);

    const vigGrad = sv("radialGradient", { id: "e-vig", cx: "50%", cy: "50%", r: "68%" }, defs);
    sv("stop", { offset: "42%", "stop-color": "rgba(12,8,5,0.04)" }, vigGrad);
    sv("stop", { offset: "100%", "stop-color": "rgba(6,4,2,0.64)" }, vigGrad);

    // 1. PAINTED MINE GALLERY CUTAWAY BACKDROP (shifted slightly left to frame the ENTIRE sunlit SAÍDA stone arch!)
    const sceneG = sv("g", { "clip-path": "url(#e-inner-clip)" }, svg);
    sv("rect", { x: FW, y: FW, width: W - FW * 2, height: H - FW * 2, fill: "#130e0a" }, sceneG);
    sv("image", {
      href: "./assets/puzzles-teste/bg-escoras-mina.jpg",
      x: FW - 26, y: FW - 4, width: W - FW * 2 + 32, height: H - FW * 2 + 8,
      preserveAspectRatio: "xMidYMid slice"
    }, sceneG);
    // Subtle chiaroscuro darkening over shaft interior so timbers, dust & bronze plaques pop cleanly
    sv("rect", { x: GAL_X0 - 10, y: ROOF_Y, width: GAL_X1 - GAL_X0 + 20, height: FLOOR_Y - ROOF_Y, fill: "rgba(10,6,3,0.34)" }, sceneG);
    sv("rect", { x: FW, y: FW, width: W - FW * 2, height: 112, fill: "rgba(10,6,3,0.36)" }, sceneG);
    sv("rect", { x: FW, y: FW, width: W - FW * 2, height: H - FW * 2, fill: "url(#e-vig)" }, sceneG);

    // Riveted brass SAÍDA plaque nailed neatly above the full sunlit stone exit arch
    const exG = sv("g", { transform: "translate(812, 186)", filter: "url(#f-cast-shadow)" }, sceneG);
    sv("rect", { x: -34, y: -12, width: 68, height: 24, rx: 3, fill: "url(#pat-bronze)", stroke: "#281404", "stroke-width": "1.6" }, exG);
    sv("rect", { x: -34, y: -12, width: 68, height: 24, rx: 3, fill: "url(#e-bronze-light)" }, exG);
    addBrassRivet(exG, -28, 0, 1.8, 25);
    addBrassRivet(exG, 28, 0, 1.8, -25);
    sv("text", {
      x: 0, y: 4.8, "text-anchor": "middle",
      "font-family": "Marcellus,Georgia,serif", "font-size": "12", "font-weight": "700",
      "letter-spacing": "0.08em", fill: "#1f0f03"
    }, exG).textContent = "SAÍDA";

    const sup = computeSupport(data.spans, placements, data.propStrengths);
    const sw = slotW();

    // 2. SCULPTED FRACTURED BEDROCK BLOCKS (pat-stone) + RIVETED BRONZE LOAD PLAQUES + DELICATE FALLING DUST
    for (let i = 0; i < data.spans; i++) {
      const x0 = GAL_X0 + i * sw;
      const cx = x0 + sw * 0.5;
      const load = data.loads[i];
      const curSup = sup[i];
      const ok = curSup >= load;
      const deficit = Math.max(0, load - curSup);
      const sag = ok ? 0 : Math.min(18, 4 + deficit * 3.0);
      const rng = mulberry32(activeCfgSeed() + i * 71);

      // Soft organically feathered mineral dust wisps falling ONLY from unsupported fractured rock!
      if (!ok && !won) {
        const wispW = sw * (0.44 + Math.min(0.24, deficit * 0.04));
        const sway = (rng() - 0.5) * 14;
        sv("path", {
          d: `M ${(cx - wispW * 0.5).toFixed(1)} ${(ROOF_Y + 6 + sag).toFixed(1)} Q ${(cx - wispW * 0.65 + sway).toFixed(1)} ${(ROOF_Y + 115).toFixed(1)} ${(cx - wispW * 0.35).toFixed(1)} ${(FLOOR_Y - 12).toFixed(1)} L ${(cx + wispW * 0.45).toFixed(1)} ${(FLOOR_Y - 12).toFixed(1)} Q ${(cx + wispW * 0.65 + sway).toFixed(1)} ${(ROOF_Y + 115).toFixed(1)} ${(cx + wispW * 0.5).toFixed(1)} ${(ROOF_Y + 6 + sag).toFixed(1)} Z`,
          fill: "url(#e-dust-mist)", opacity: String(Math.min(0.95, 0.50 + deficit * 0.12)),
          filter: "url(#e-dust-blur)"
        }, sceneG);
        const grains = Math.min(8, 3 + deficit);
        for (let gIdx = 0; gIdx < grains; gIdx++) {
          const gx = x0 + 10 + rng() * (sw - 20);
          const gy = ROOF_Y + 22 + sag + rng() * (FLOOR_Y - ROOF_Y - 52);
          const gr = 1.1 + rng() * 1.6;
          sv("circle", { cx: gx.toFixed(1), cy: gy.toFixed(1), r: gr.toFixed(1), fill: "#ebca96", opacity: (0.34 + rng() * 0.4).toFixed(2) }, sceneG);
        }
      }

      // Unique organically stratified cavern bedrock mass per bay (NO stamped identical tooth silhouettes!)
      const topL = ROOF_Y - (load === 0 ? 52 : (58 + Math.round(rng() * 18))) + sag * 0.35;
      const topR = ROOF_Y - (load === 0 ? 54 : (56 + Math.round(rng() * 18))) + sag * 0.35;
      const midTopY = Math.min(topL, topR) - (load === 0 ? 6 : (4 + Math.round(rng() * 10)));
      const midTopX = cx + (rng() - 0.5) * (sw * 0.36);
      const botL = ROOF_Y - 4 + sag + (load === 0 ? 0 : Math.round((rng() - 0.3) * 7));
      const botM = ROOF_Y - 2 + sag + (load === 0 ? -2 : Math.round((rng() - 0.2) * 10));
      const botR = ROOF_Y - 4 + sag + (load === 0 ? 0 : Math.round((rng() - 0.3) * 7));
      const blockPath = load === 0
        // Smooth solid intact arched bedrock vault
        ? `M ${x0 + 2} ${topL} Q ${cx} ${midTopY - 6} ${x0 + sw - 2} ${topR} L ${x0 + sw - 1} ${ROOF_Y - 5} Q ${cx} ${ROOF_Y - 12} ${x0 + 1} ${ROOF_Y - 5} Z`
        // Asymmetric jagged fractured hanging keystone slab
        : `M ${x0 + 3} ${topL} L ${midTopX.toFixed(1)} ${midTopY} L ${x0 + sw - 3} ${topR} L ${x0 + sw - 1.5} ${(ROOF_Y - 26 + sag * 0.7).toFixed(1)} L ${x0 + sw - 3} ${botR} L ${(cx + sw * 0.14).toFixed(1)} ${botM} L ${(cx - sw * 0.18).toFixed(1)} ${(botM + (rng() - 0.5) * 6).toFixed(1)} L ${x0 + 2.5} ${botL} L ${x0 + 1.5} ${(ROOF_Y - 28 + sag * 0.7).toFixed(1)} Z`;

      const rkG = sv("g", { filter: "url(#f-cast-shadow)" }, sceneG);
      sv("path", { d: blockPath, fill: "url(#pat-stone)", stroke: "#18100a", "stroke-width": "1.8" }, rkG);
      sv("path", {
        d: blockPath,
        fill: load === 0 ? "rgba(28,42,36,0.64)" : (ok ? "rgba(32,48,40,0.62)" : "rgba(68,26,14,0.64)")
      }, rkG);
      // Stratified sedimentary rock ledge highlight facet
      sv("path", {
        d: `M ${x0 + 7} ${(topL + 10).toFixed(1)} L ${midTopX.toFixed(1)} ${(midTopY + 9).toFixed(1)} L ${x0 + sw - 7} ${(topR + 10).toFixed(1)}`,
        fill: "none", stroke: "rgba(255,234,196,0.22)", "stroke-width": "1.4", "stroke-linecap": "round"
      }, rkG);

      // Deep natural fractures proportional to rock load (intact 0-load bedrock has ZERO cracks!)
      if (load > 0) {
        const cracks = Math.min(4, Math.max(1, Math.ceil(load / 1.7)));
        for (let c = 0; c < cracks; c++) {
          const fx = x0 + 12 + ((c + 0.5) / cracks) * (sw - 24);
          const dp = 20 + ((i * 13 + c * 17) % 30);
          sv("path", {
            d: `M ${fx.toFixed(1)} ${(ROOF_Y - 4 + sag).toFixed(1)} L ${(fx - 5).toFixed(1)} ${(ROOF_Y - 4 + sag - dp * 0.55).toFixed(1)} L ${(fx + 4).toFixed(1)} ${(ROOF_Y - 4 + sag - dp).toFixed(1)}`,
            fill: "none",
            stroke: "#100805",
            "stroke-width": ok ? "2" : "3.1",
            "stroke-linecap": "round"
          }, rkG);
          if (!ok) {
            sv("path", {
              d: `M ${(fx + 1.4).toFixed(1)} ${(ROOF_Y - 4 + sag).toFixed(1)} L ${(fx - 3.6).toFixed(1)} ${(ROOF_Y - 4 + sag - dp * 0.55).toFixed(1)}`,
              fill: "none", stroke: "rgba(255,152,84,0.52)", "stroke-width": "1.1"
            }, rkG);
          }
        }
      }

      // Bolted coopered oak cap beam under bedrock block
      sv("rect", {
        x: x0 + 3, y: ROOF_Y - 6 + sag, width: sw - 6, height: 14, rx: 2,
        fill: "url(#pat-oak)", stroke: ok ? "#8ed2bc" : "#5e361c", "stroke-width": ok ? "1.8" : "1.2"
      }, sceneG);

      // RIVETED HAMMERED-BRONZE / VERDIGRIS LOAD PLAQUE NAILED INTO BEDROCK (ZERO black HUD boxes or cyan neon!)
      const plW = Math.min(sw - 6, 62);
      const plH = 38;
      const px = cx - plW / 2;
      const py = 74;
      const plG = sv("g", { filter: "url(#f-cast-shadow)" }, sceneG);
      sv("rect", {
        x: px, y: py, width: plW, height: plH, rx: 4,
        fill: ok ? "url(#pat-verdigris)" : "url(#pat-bronze)",
        stroke: ok ? "#a6e0cc" : "#2b1606", "stroke-width": "1.7"
      }, plG);
      sv("rect", {
        x: px, y: py, width: plW, height: plH, rx: 4,
        fill: ok ? "rgba(14,34,30,0.44)" : "rgba(42,16,6,0.54)"
      }, plG);
      sv("rect", { x: px, y: py, width: plW, height: plH, rx: 4, fill: "url(#e-bronze-light)", opacity: "0.55" }, plG);
      addBrassRivet(plG, px + 5, py + 5, 1.7, 25);
      addBrassRivet(plG, px + plW - 5, py + 5, 1.7, -25);
      addBrassRivet(plG, px + 5, py + plH - 5, 1.7, -20);
      addBrassRivet(plG, px + plW - 5, py + plH - 5, 1.7, 30);

      const tVal = sv("text", {
        x: cx, y: py + 25.5,
        "text-anchor": "middle",
        fill: ok ? "#dcfcf2" : "#ffecd0",
        "font-family": "Marcellus,Georgia,serif",
        "font-size": load === 0 ? "18" : (data.spans >= 9 ? "17.5" : "20"),
        "font-weight": "700"
      }, plG);
      tVal.textContent = load === 0 ? "✓" : `${curSup}/${load}`;
    }

    // 3. COOPERED OAK T-PROPS (pat-oak) WITH ANGLED DIAGONAL KNEE-BRACES (mãos-francesas -> +4/+2 & +2/+1!)
    const propsLayer = sv("g", { "pointer-events": "none" }, sceneG);
    const braceBadgesLayer = sv("g", { "pointer-events": "none" }, sceneG);
    for (let p = 0; p < data.propCount; p++) {
      const slot = placements[p];
      if (slot === null || slot === undefined) continue;
      const cx = slotX(slot);
      const isWeak = p === data.weakIndex;
      const pw = isWeak ? 22 : 30;
      const topY = ROOF_Y + 8;
      const botY = FLOOR_Y - 6;
      const str = data.propStrengths[p];
      const braceSpan = Math.min(sw * 0.84, isWeak ? 58 : 72);

      // Diagonal oak knee-braces reaching into neighboring bays k-1 & k+1!
      const drawBrace = dir => {
        const neighbor = slot + dir;
        if (neighbor < 0 || neighbor >= data.spans) return;
        const xStart = cx + dir * (pw * 0.35);
        const yStart = topY + (isWeak ? 54 : 68);
        const xEnd = cx + dir * braceSpan;
        const yEnd = topY + 6;
        sv("line", { x1: xStart, y1: yStart + 3, x2: xEnd, y2: yEnd + 3, stroke: "rgba(0,0,0,0.62)", "stroke-width": isWeak ? "10" : "14", "stroke-linecap": "round" }, propsLayer);
        sv("line", { x1: xStart, y1: yStart, x2: xEnd, y2: yEnd, stroke: isWeak ? "#684e34" : "#87572a", "stroke-width": isWeak ? "8.5" : "12", "stroke-linecap": "round" }, propsLayer);
        sv("line", { x1: xStart, y1: yStart - 2, x2: xEnd, y2: yEnd - 2, stroke: "rgba(255,222,164,0.34)", "stroke-width": "2.2", "stroke-linecap": "round" }, propsLayer);
        // Place force-transfer badge (+2 or +1) tightly near its own oak trunk with vertical stagger -> ZERO collision even on adjacent props!
        const mx = cx + dir * (pw * 0.5 + 10.5);
        const my = yStart - 16 + (dir > 0 ? 14 : -4);
        sv("circle", { cx: mx.toFixed(1), cy: my.toFixed(1), r: 10.5, fill: "url(#pat-verdigris)", stroke: "#9ce0cc", "stroke-width": "1.5" }, braceBadgesLayer);
        sv("circle", { cx: mx.toFixed(1), cy: my.toFixed(1), r: 10.5, fill: "rgba(12,30,26,0.72)" }, braceBadgesLayer);
        const bt = sv("text", { x: mx.toFixed(1), y: (my + 4.1).toFixed(1), "text-anchor": "middle", fill: "#dcfff4", "font-family": "Marcellus,Georgia,serif", "font-size": "11.5", "font-weight": "700" }, braceBadgesLayer);
        bt.textContent = `+${str / 2}`;
      };
      drawBrace(-1);
      drawBrace(1);

      // Horizontal oak T-bolster wedge directly supporting ceiling cap beam
      sv("rect", {
        x: cx - sw * 0.42, y: topY, width: sw * 0.84, height: 14, rx: 3,
        fill: "url(#pat-oak)", stroke: "#281506", "stroke-width": "1.5", filter: "url(#f-cast-shadow)"
      }, propsLayer);
      sv("rect", { x: cx - sw * 0.42, y: topY, width: sw * 0.84, height: 14, rx: 3, fill: "url(#e-bronze-light)", opacity: "0.42" }, propsLayer);

      // Heavy coopered vertical oak trunk (real pat-oak + cylindrical shading!)
      sv("rect", {
        x: cx - pw / 2, y: topY + 10, width: pw, height: botY - topY - 10, rx: 4,
        fill: "url(#pat-oak)", stroke: "#221105", "stroke-width": "1.8", filter: "url(#f-cast-shadow)"
      }, propsLayer);
      sv("rect", { x: cx - pw / 2, y: topY + 10, width: pw, height: botY - topY - 10, rx: 4, fill: "url(#e-oak-cyl)" }, propsLayer);

      // Forged dark-iron collar bands with brass rivets top & bottom
      [topY + 15, botY - 16].forEach(cy => {
        sv("rect", { x: cx - pw / 2 - 2, y: cy, width: pw + 4, height: 9, rx: 2, fill: "#282e34", stroke: "#8f9ca8", "stroke-width": "1" }, propsLayer);
        addBrassRivet(propsLayer, cx - pw * 0.28, cy + 4.5, 1.8, 20);
        addBrassRivet(propsLayer, cx + pw * 0.28, cy + 4.5, 1.8, -20);
      });

      if (isWeak) {
        // Visibly split weak timber lashed tightly with braided hemp rope coils!
        sv("path", { d: `M ${cx - 10} 296 L ${cx + 11} 332`, stroke: "#0e0703", "stroke-width": "3.6" }, propsLayer);
        for (let r = 0; r < 4; r++) {
          sv("line", { x1: cx - 13, y1: 304 + r * 6, x2: cx + 13, y2: 307 + r * 6, stroke: "#d6b57a", "stroke-width": "3.4", "stroke-linecap": "round" }, propsLayer);
        }
      }

      // Riveted hammered-bronze pillar strength medallion (+4 or +2)
      sv("circle", { cx, cy: 368, r: 15.5, fill: "url(#pat-bronze)", stroke: "#281404", "stroke-width": "1.8", filter: "url(#f-cast-shadow)" }, propsLayer);
      sv("circle", { cx, cy: 368, r: 15.5, fill: "url(#e-bronze-light)" }, propsLayer);
      sv("circle", { cx, cy: 368, r: 12, fill: "#261406", stroke: "#f0c878", "stroke-width": "1.1" }, propsLayer);
      const pt = sv("text", { x: cx, y: 373.5, "text-anchor": "middle", fill: "#fff2ce", "font-family": "Marcellus,Georgia,serif", "font-size": "15.5", "font-weight": "700" }, propsLayer);
      pt.textContent = `+${str}`;
    }

    // 4. FORGED IRON MINECART RAILS & AGED OAK SLEEPERS ALONG TUNNEL FLOOR
    for (let tx = FW + 10; tx < W - FW - 12; tx += 28) {
      sv("rect", { x: tx, y: FLOOR_Y + 4, width: 12, height: 11, rx: 1.5, fill: "url(#pat-oak)", stroke: "#180d05", "stroke-width": "1" }, sceneG);
    }
    sv("line", { x1: FW, y1: FLOOR_Y + 5, x2: W - FW, y2: FLOOR_Y + 5, stroke: "#161a1f", "stroke-width": "7" }, sceneG);
    sv("line", { x1: FW, y1: FLOOR_Y + 2, x2: W - FW, y2: FLOOR_Y + 2, stroke: "#b8c4ce", "stroke-width": "3.8" }, sceneG);
    sv("line", { x1: FW, y1: FLOOR_Y + 1, x2: W - FW, y2: FLOOR_Y + 1, stroke: "rgba(255,244,218,0.55)", "stroke-width": "1.1" }, sceneG);

    // 5. CLICKABLE VERTICAL BAYS + FORGED IRON ANCHOR SHOES + RIVETED BAY MEDALLIONS
    for (let i = 0; i < data.spans; i++) {
      const x0 = GAL_X0 + i * sw;
      const cx = x0 + sw * 0.5;
      const placedIdx = placements.indexOf(i);

      const sockG = sv("g", {
        id: `esc-slot-${i}`,
        "data-slot": String(i),
        style: "cursor:pointer",
        role: "button",
        tabindex: "0",
        "aria-label": `Vão ${i + 1}${placedIdx >= 0 ? `, escorado com Tora ${placedIdx + 1}` : ", vazio — toque para escorar"}`
      }, sceneG);

      sv("rect", { x: x0 + 1, y: ROOF_Y, width: sw - 2, height: 280, fill: "transparent" }, sockG);

      // Subtle warm torchlight anchor bracket on rail bed when timber is selected & bay is empty (ZERO dashed rectangles!)
      if (selectedProp !== null && placedIdx < 0) {
        sv("rect", {
          x: cx - 22, y: FLOOR_Y - 12, width: 44, height: 16, rx: 3,
          fill: "rgba(255,212,110,0.16)", stroke: "#ffe496", "stroke-width": "2",
          filter: "url(#f-gold-glow)"
        }, sockG);
      }

      // Recessed forged-iron anchor shoe behind rail bed
      sv("rect", {
        x: cx - 22, y: FLOOR_Y - 11, width: 44, height: 14, rx: 3,
        fill: placedIdx >= 0 ? "url(#pat-bronze)" : "#1f1812",
        stroke: placedIdx >= 0 ? "#ffe296" : (selectedProp !== null ? "#f0c878" : "#6c563e"),
        "stroke-width": "1.5"
      }, sockG);

      // Riveted antique bronze bay number medallion below sleepers
      sv("circle", {
        cx, cy: FLOOR_Y + 46, r: 17.5,
        fill: placedIdx >= 0 ? "url(#pat-verdigris)" : "url(#pat-bronze)",
        stroke: placedIdx >= 0 ? "#9ce0cc" : "#2b1605", "stroke-width": "1.8",
        filter: "url(#f-cast-shadow)"
      }, sockG);
      sv("circle", { cx, cy: FLOOR_Y + 46, r: 13.5, fill: placedIdx >= 0 ? "#16332c" : "#241408" }, sockG);
      const bNum = sv("text", {
        x: cx, y: FLOOR_Y + 52, "text-anchor": "middle",
        fill: placedIdx >= 0 ? "#d2fff2" : "#f7e4bc",
        "font-family": "Marcellus,Georgia,serif", "font-size": "17.5", "font-weight": "700"
      }, sockG);
      bNum.textContent = String(i + 1);

      if (collapsedSlot === i) {
        sv("path", {
          d: `M ${cx - 42} ${FLOOR_Y + 2} Q ${cx - 18} ${FLOOR_Y - 58} ${cx} ${FLOOR_Y - 46} Q ${cx + 22} ${FLOOR_Y - 62} ${cx + 44} ${FLOOR_Y + 2} Z`,
          fill: "url(#pat-stone)", stroke: "#1c120b", "stroke-width": "2.2"
        }, sceneG);
      }

      const handleSlot = () => onSlotTap(i);
      sockG.addEventListener("click", handleSlot);
      sockG.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleSlot(); } });
    }

    // 6. RIVETED COOPERED OAK & IRON MINECART WITH GOLDEN ORE & WARM HEADLAMP CONE!
    const cartG = sv("g", { id: "esc-cart", transform: `translate(${cartX}, ${FLOOR_Y - 68})` }, sceneG);
    sv("polygon", { points: "88,16 218,-18 218,56", fill: "url(#e-lamp)" }, cartG);
    // Mounded ore & golden nuggets
    sv("path", { d: "M 14 8 Q 28 -14 44 -4 Q 60 -18 76 8 Z", fill: "url(#pat-stone)", stroke: "#24170a", "stroke-width": "1.5" }, cartG);
    sv("path", { d: "M 14 8 Q 28 -14 44 -4 Q 60 -18 76 8 Z", fill: "rgba(44,28,12,0.52)" }, cartG);
    [[30, 0], [46, -4], [60, 1], [39, 4]].forEach(([ox, oy]) => {
      sv("polygon", { points: `${ox - 5},${oy + 2} ${ox},${oy - 4} ${ox + 5},${oy + 2}`, fill: "#f2c664" }, cartG);
    });
    // Coopered oak timber hopper body
    sv("path", {
      d: "M 4 8 L 86 8 L 76 48 L 14 48 Z",
      fill: "url(#pat-oak)", stroke: "#241206", "stroke-width": "2", filter: "url(#f-cast-shadow)"
    }, cartG);
    sv("path", { d: "M 4 8 L 86 8 L 76 48 L 14 48 Z", fill: "url(#e-bronze-light)", opacity: "0.35" }, cartG);
    sv("line", { x1: 8, y1: 22, x2: 82, y2: 22, stroke: "rgba(18,9,3,0.62)", "stroke-width": "1.5" }, cartG);
    sv("line", { x1: 11, y1: 35, x2: 79, y2: 35, stroke: "rgba(18,9,3,0.62)", "stroke-width": "1.5" }, cartG);
    [22, 66].forEach(bx => {
      sv("rect", { x: bx - 3.5, y: 8, width: 7, height: 40, fill: "#2e353d", stroke: "#8f9ca6", "stroke-width": "0.9" }, cartG);
      addBrassRivet(cartG, bx, 15, 1.8, 20);
      addBrassRivet(cartG, bx, 41, 1.8, -20);
    });
    sv("rect", { x: 2, y: 4, width: 86, height: 7, rx: 2, fill: "#38414a", stroke: "#9aa8b4", "stroke-width": "1.1" }, cartG);
    // Glowing brass headlamp
    sv("rect", { x: 83, y: 12, width: 9, height: 12, rx: 2, fill: "url(#pat-bronze)", stroke: "#3b2208", "stroke-width": "1.2" }, cartG);
    sv("circle", { cx: 89, cy: 18, r: 4, fill: "#fff6c8", filter: "url(#f-gold-glow)" }, cartG);
    // Spoked cast-iron wheels seated cleanly on steel railhead
    [24, 66].forEach(wx => {
      sv("circle", { cx: wx, cy: 56, r: 12, fill: "#1d2228", stroke: "#aebac4", "stroke-width": "2.8" }, cartG);
      sv("line", { x1: wx - 9, y1: 56, x2: wx + 9, y2: 56, stroke: "#7a8692", "stroke-width": "1.5" }, cartG);
      sv("line", { x1: wx, y1: 47, x2: wx, y2: 65, stroke: "#7a8692", "stroke-width": "1.5" }, cartG);
      addBrassRivet(cartG, wx, 56, 3.6, 20);
    });

    // 7. HEAVY WEATHERED-OAK & RIVETED-IRON MUSEUM SHADOWBOX FRAME (identical Astrolábio family!)
    const frameG = sv("g", { id: "esc-museum-frame", "pointer-events": "none" }, svg);
    [
      { x: 0, y: 0, w: W, h: FW },
      { x: 0, y: H - FW, w: W, h: FW },
      { x: 0, y: FW, w: FW, h: H - FW * 2 },
      { x: W - FW, y: FW, w: FW, h: H - FW * 2 }
    ].forEach(fr => {
      sv("rect", { x: fr.x, y: fr.y, width: fr.w, height: fr.h, fill: "url(#pat-oak)" }, frameG);
      sv("rect", { x: fr.x, y: fr.y, width: fr.w, height: fr.h, fill: "rgba(28,15,6,0.38)" }, frameG);
    });
    sv("rect", { x: 1, y: 1, width: W - 2, height: H - 2, fill: "none", stroke: "#8c602c", "stroke-width": "2" }, frameG);
    sv("rect", { x: FW, y: FW, width: W - FW * 2, height: H - FW * 2, fill: "none", stroke: "#0b0602", "stroke-width": "3.2" }, frameG);

    const cLen = 58;
    [
      { x: 0, y: 0, sx: 1, sy: 1 },
      { x: W, y: 0, sx: -1, sy: 1 },
      { x: 0, y: H, sx: 1, sy: -1 },
      { x: W, y: H, sx: -1, sy: -1 }
    ].forEach(c => {
      const cg = sv("g", { transform: `translate(${c.x}, ${c.y}) scale(${c.sx}, ${c.sy})` }, frameG);
      sv("path", {
        d: `M 0,0 L ${cLen},0 L ${cLen},${FW} L ${FW},${FW} L ${FW},${cLen} L 0,${cLen} Z`,
        fill: "#26211c", stroke: "#0c0907", "stroke-width": "1.5"
      }, cg);
      sv("path", {
        d: `M 2,2 L ${cLen - 2},2 L ${cLen - 2},${FW - 2} L ${FW - 2},${FW - 2} L ${FW - 2},${cLen - 2} L 2,${cLen - 2} Z`,
        fill: "url(#pat-bronze)", opacity: "0.34"
      }, cg);
      addBrassRivet(cg, FW * 0.5, FW * 0.5, 3.6, 35);
      addBrassRivet(cg, cLen - 14, FW * 0.5, 3.2, -20);
      addBrassRivet(cg, FW * 0.5, cLen - 14, 3.2, 65);
    });

    renderFolioUI();
  }

  function activeCfgSeed() { return Number(cfg && cfg.seed) || 4821; }

  function onPropTap(pIdx) {
    if (won || cartAnim) return;
    collapsedSlot = -1;
    foley.stoneThud();
    if (placements[pIdx] !== null) {
      placements[pIdx] = null;
      selectedProp = pIdx;
      CORE.setStatus("esc-status", "info", `Tora ${pIdx + 1} retirada. Toque num vão (1 a ${data.spans}) para reposicioná-la.`);
    } else {
      selectedProp = selectedProp === pIdx ? null : pIdx;
      CORE.setStatus("esc-status", "info", selectedProp !== null ? `Tora ${pIdx + 1} selecionada. Toque num vão da galeria ou do console de bronze.` : "Selecione uma tora no Fólio do Mineiro.");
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
      CORE.setStatus("esc-status", "info", `Escora firmada no vão ${slotIdx + 1} (sustentando o centro e metade dos dois vãos vizinhos).`);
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
        CORE.setStatus("esc-status", "info", "Todas as toras estão em uso. Toque numa tora ou vão para reposicioná-la.");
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
      targetX: failSlot >= 0 ? Math.max(76, slotX(failSlot) - 70) : 786
    };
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
        const chance = deficit > 0 ? Math.min(0.42, 0.14 + deficit * 0.08) : 0;
        if (Math.random() < chance) {
          dustParticles.push({
            x: GAL_X0 + i * sw + 10 + Math.random() * (sw - 20),
            y: ROOF_Y + 12,
            vy: 1.2 + Math.random() * 2.2,
            r: 1.2 + Math.random() * 1.8,
            a: 0.38 + Math.random() * 0.34
          });
        }
      }
    }

    for (let i = dustParticles.length - 1; i >= 0; i--) {
      const p = dustParticles[i];
      p.y += p.vy;
      if (p.y > FLOOR_Y) { dustParticles.splice(i, 1); continue; }
      ctx.fillStyle = `rgba(226,188,136,${p.a.toFixed(2)})`;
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
        if (cartX <= 48) {
          cartX = 48;
          cartAnim = null;
        }
      }
      if (el) el.setAttribute("transform", `translate(${cartX.toFixed(1)}, ${FLOOR_Y - 68})`);
    }

    rafId = requestAnimationFrame(tick);
  }

  function resetPuzzle() {
    cfg = CORE.getConfig(KEY);
    data = generateEscoras(cfg.seed, cfg.nivel);
    placements = new Array(data.propCount).fill(null);
    selectedProp = 0;
    collapsedSlot = -1;
    cartX = 48;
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
    CORE.setStatus("esc-status", "info", "Escolha uma tora e toque num vão da galeria (ou no console de bronze) para escorar o teto.");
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
