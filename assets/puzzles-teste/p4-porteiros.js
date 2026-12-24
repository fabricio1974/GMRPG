(() => {
  "use strict";

  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { NS, $, sv, h, foley, markSolved, setStatus, renderHints, renderVictory, registerConfigHook, getConfig, mulberry32, hashSeed } = CORE;

  const svg = $("port-svg");
  const tabletsBox = $("port-tablets");
  const mobileTabsBox = $("port-mobile-tabs");
  if (!svg || !tabletsBox || !mobileTabsBox) return;

  /* =========================================================================
     GUARDIAN GEOMETRY + SEEDED LOGIC GENERATOR & EXACT 36-WORLD SOLVER
     ========================================================================= */
  const GUARDIANS = [
    {
      id: "coruja",
      roman: "I",
      name: "A Coruja",
      shortName: "Coruja",
      tabTitle: "I · Coruja",
      cardTitle: "I · A Coruja",
      pedestalLabel: "I · CORUJA",
      pedestalFontSize: 13.8,
      pedestalSpacing: "0.03em",
      pedestalRuleHalf: 32,
      ofName: "da Coruja",
      archCx: 176,
      archPath: "M 86,534 L 86,225 A 90,111 0 0 1 266,225 L 266,534 Z",
      hitPath: "M 78,536 L 78,220 A 98,118 0 0 1 274,220 L 274,536 Z",
      eyes: [[157, 266], [202, 266]],
      eyeGrad: "url(#port-eye-gold)",
      pedestalCx: 170,
      quotes: [],
      solution: { nature: "misto", chamber: "vazio" }
    },
    {
      id: "leao",
      roman: "II",
      name: "O Leão",
      shortName: "Leão",
      tabTitle: "II · Leão",
      cardTitle: "II · O Leão",
      pedestalLabel: "II · LEÃO",
      pedestalFontSize: 14.5,
      pedestalSpacing: "0.04em",
      pedestalRuleHalf: 36,
      ofName: "do Leão",
      archCx: 480,
      archPath: "M 382,534 L 382,220 A 98,110 0 0 1 578,220 L 578,534 Z",
      hitPath: "M 374,536 L 374,216 A 106,116 0 0 1 586,216 L 586,536 Z",
      eyes: [[460, 260], [503, 260]],
      eyeGrad: "url(#port-eye-gold)",
      pedestalCx: 476,
      quotes: [],
      solution: { nature: "mentira", chamber: "armadilha" }
    },
    {
      id: "serpente",
      roman: "III",
      name: "A Serpente",
      shortName: "Serpente",
      tabTitle: "III · Serpente",
      cardTitle: "III · A Serpente",
      pedestalLabel: "III · SERPENTE",
      pedestalFontSize: 11.8,
      pedestalSpacing: "0.02em",
      pedestalRuleHalf: 32,
      ofName: "da Serpente",
      archCx: 784,
      archPath: "M 692,534 L 692,225 A 92,111 0 0 1 876,225 L 876,534 Z",
      hitPath: "M 684,536 L 684,220 A 100,118 0 0 1 884,220 L 884,536 Z",
      eyes: [[768, 258], [805, 248]],
      eyeGrad: "url(#port-eye-verdigris)",
      pedestalCx: 790,
      quotes: [],
      solution: { nature: "verdade", chamber: "chave" }
    }
  ];

  const PERMS_3 = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  const NATURES = ["verdade", "misto", "mentira"];
  const CHAMBERS = ["chave", "vazio", "armadilha"];
  const ALL_WORLDS = [];
  for (const pn of PERMS_3) {
    for (const pc of PERMS_3) {
      ALL_WORLDS.push({
        natures: [NATURES[pn[0]], NATURES[pn[1]], NATURES[pn[2]]],
        chambers: [CHAMBERS[pc[0]], CHAMBERS[pc[1]], CHAMBERS[pc[2]]]
      });
    }
  }

  function buildStatementCatalog(speakerIdx) {
    const props = [];
    // Self chamber statements
    props.push({ tag: "sc", neg: false, text: "“A Chave está atrás de mim.”", eval: w => w.chambers[speakerIdx] === "chave" });
    props.push({ tag: "sc", neg: false, text: "“Meu arco está vazio.”", eval: w => w.chambers[speakerIdx] === "vazio" });
    props.push({ tag: "sc", neg: true,  text: "“Eu não guardo a Armadilha.”", eval: w => w.chambers[speakerIdx] !== "armadilha" });
    props.push({ tag: "sc", neg: true,  text: "“A Chave não está atrás de mim.”", eval: w => w.chambers[speakerIdx] !== "chave" });

    for (let j = 0; j < 3; j++) {
      if (j === speakerIdx) continue;
      const g = GUARDIANS[j];
      props.push({ tag: `oc${j}`, neg: false, text: `“${g.name} guarda a Chave.”`, eval: w => w.chambers[j] === "chave" });
      props.push({ tag: `oc${j}`, neg: false, text: `“${g.name} guarda a Armadilha.”`, eval: w => w.chambers[j] === "armadilha" });
      props.push({ tag: `oc${j}`, neg: false, text: `“O arco ${g.ofName} está vazio.”`, eval: w => w.chambers[j] === "vazio" });
      props.push({ tag: `oc${j}`, neg: true,  text: `“${g.name} não guarda a Armadilha.”`, eval: w => w.chambers[j] !== "armadilha" });
      props.push({ tag: `oc${j}`, neg: true,  text: `“${g.name} não guarda a Chave.”`, eval: w => w.chambers[j] !== "chave" });

      props.push({ tag: `on${j}`, neg: false, text: `“${g.name} sempre diz a verdade.”`, eval: w => w.natures[j] === "verdade" });
      props.push({ tag: `on${j}`, neg: false, text: `“${g.name} sempre mente.”`, eval: w => w.natures[j] === "mentira" });
      props.push({ tag: `on${j}`, neg: false, text: `“${g.name} é misto.”`, eval: w => w.natures[j] === "misto" });
      props.push({ tag: `on${j}`, neg: true,  text: `“${g.name} não diz sempre a verdade.”`, eval: w => w.natures[j] !== "verdade" });
      props.push({ tag: `on${j}`, neg: true,  text: `“${g.name} não mente sempre.”`, eval: w => w.natures[j] !== "mentira" });
    }
    return props;
  }

  const CATALOG = [0, 1, 2].map(buildStatementCatalog);

  function solvePorteiros(chosenQuotes) {
    const matches = [];
    for (const w of ALL_WORLDS) {
      let ok = true;
      for (let i = 0; i < 3; i++) {
        const expected = w.natures[i] === "verdade" ? 2 : w.natures[i] === "misto" ? 1 : 0;
        const tCount = (chosenQuotes[i][0].eval(w) ? 1 : 0) + (chosenQuotes[i][1].eval(w) ? 1 : 0);
        if (tCount !== expected) { ok = false; break; }
      }
      if (ok) {
        matches.push(w);
        if (matches.length > 2) break;
      }
    }
    return matches;
  }

  function generatePorteirosConfig(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `porteiros:n${nivel}`));
    const targetWorld = ALL_WORLDS[Math.floor(rng() * ALL_WORLDS.length)];
    const pick = arr => arr[Math.floor(rng() * arr.length)];

    const natLabel = { verdade: "Verdade (2 verdadeiras)", misto: "Misto (1 de cada)", mentira: "Mentira (2 falsas)" };
    const chamLabel = { chave: "a Chave de Bronze", vazio: "a câmara Vazia", armadilha: "a Armadilha" };

    for (let attempt = 0; attempt < 900; attempt++) {
      const chosen = [];
      let validBuild = true;

      for (let i = 0; i < 3; i++) {
        const nat = targetWorld.natures[i];
        let pool = CATALOG[i];
        if (nivel === 1) {
          const simple = pool.filter(p => !p.neg || rng() < 0.35);
          if (simple.length >= 4) pool = simple;
        } else if (nivel === 3) {
          const hard = pool.filter(p => p.neg || p.tag.startsWith("on") || rng() < 0.45);
          if (hard.length >= 4) pool = hard;
        }
        const trues = pool.filter(p => p.eval(targetWorld));
        const falses = pool.filter(p => !p.eval(targetWorld));

        let q1 = null, q2 = null;
        if (nat === "verdade") {
          if (trues.length < 2) { validBuild = false; break; }
          q1 = pick(trues);
          const rest = trues.filter(p => p !== q1 && p.tag !== q1.tag);
          if (!rest.length) { validBuild = false; break; }
          q2 = pick(rest);
        } else if (nat === "mentira") {
          if (falses.length < 2) { validBuild = false; break; }
          q1 = pick(falses);
          const rest = falses.filter(p => p !== q1 && p.tag !== q1.tag);
          if (!rest.length) { validBuild = false; break; }
          q2 = pick(rest);
        } else {
          if (!trues.length || !falses.length) { validBuild = false; break; }
          q1 = pick(trues);
          const rest = falses.filter(p => p.tag !== q1.tag);
          if (!rest.length) { validBuild = false; break; }
          q2 = pick(rest);
          if (rng() < 0.5) [q1, q2] = [q2, q1];
        }
        chosen.push([q1, q2]);
      }

      if (!validBuild) continue;
      const sols = solvePorteiros(chosen);
      if (sols.length === 1) {
        const liarIdx = targetWorld.natures.indexOf("mentira");
        const truthIdx = targetWorld.natures.indexOf("verdade");
        const keyIdx = targetWorld.chambers.indexOf("chave");
        const trapIdx = targetWorld.chambers.indexOf("armadilha");
        const hints = [
          `Comece testando ${GUARDIANS[liarIdx].name}: compare as duas declarações com as dos outros guardiões para ver qual hipótese gera contradição.`,
          `A única combinação sem contradição coloca ${GUARDIANS[liarIdx].name} como Mentira (2 falsas) e ${GUARDIANS[truthIdx].name} como Verdade (2 verdadeiras).`,
          `Logo, ${GUARDIANS[trapIdx].name} guarda ${chamLabel.armadilha}, e ${GUARDIANS[keyIdx].name} guarda ${chamLabel.chave} — abra o arco ${GUARDIANS[keyIdx].ofName}!`
        ];
        return { world: targetWorld, chosen, hints, natLabel, chamLabel };
      }
    }

    // Deterministic fallback guaranteed unique (classic)
    const fbWorld = { natures: ["misto", "mentira", "verdade"], chambers: ["vazio", "armadilha", "chave"] };
    const findTxt = (i, sub) => CATALOG[i].find(p => p.text.includes(sub));
    const fbChosen = [
      [findTxt(0, "atrás de mim"), findTxt(0, "Leão sempre mente")],
      [findTxt(1, "Serpente guarda a Armadilha"), findTxt(1, "não guardo a Armadilha")],
      [findTxt(2, "Coruja está vazio"), findTxt(2, "Coruja não diz sempre")]
    ];
    return {
      world: fbWorld,
      chosen: fbChosen,
      hints: [
        "Examine O Leão: teste se ele poderia dizer a verdade ou ser misto — ambas as hipóteses geram contradição.",
        "O Leão sempre mente e guarda a Armadilha; a Serpente diz sempre a verdade.",
        "Portanto, a Coruja é Mista (câmara vazia) e a Chave de Bronze está atrás da Serpente."
      ],
      natLabel,
      chamLabel
    };
  }

  let activeCfg = { seed: 4821, nivel: 2, dica: 0 };
  let HINTS = [];

  const NATURE_CYCLE = ["", "verdade", "misto", "mentira"];
  const CHAMBER_CYCLE = ["", "chave", "vazio", "armadilha"];

  const NATURE_META = {
    "": { label: "Marcar...", glyph: "?", cls: "", aria: "Sem selo" },
    verdade: { label: "Verdade", glyph: "☀", cls: "st-verdade", aria: "Verdade (2 verdadeiras)" },
    misto: { label: "Misto", glyph: "◐", cls: "st-misto", aria: "Misto (1 de cada)" },
    mentira: { label: "Mentira", glyph: "✕", cls: "st-mentira", aria: "Mentira (2 falsas)" }
  };

  const CHAMBER_META = {
    "": { label: "Marcar...", glyph: "?", cls: "", aria: "Sem selo" },
    chave: { label: "Chave", glyph: "⚷", cls: "st-chave", aria: "Chave de Bronze" },
    vazio: { label: "Vazio", glyph: "○", cls: "st-vazio", aria: "Câmara Vazia" },
    armadilha: { label: "Armadilha", glyph: "☣", cls: "st-armadilha", aria: "Armadilha" }
  };

  /* =========================================================================
     SCOPED ARTISAN SVG ANIMATIONS & KNOCKER ICON TRANSITIONS
     ========================================================================= */
  function injectStyles() {
    if (document.getElementById("port-artisan-style")) return;
    const style = document.createElement("style");
    style.id = "port-artisan-style";
    style.textContent = `
      #port-svg .port-bust-hit { cursor: pointer; outline: none; }
      #port-svg .port-bust-hit:focus-visible .port-bust-focus { opacity: .65; }

      /* Soft feathery radial sunset aura behind hovered/selected bust */
      #port-svg .port-arch-aura {
        opacity: 0;
        transition: opacity .38s ease;
        pointer-events: none;
      }
      #port-svg .port-arch-aura.soft { opacity: .34; }
      #port-svg .port-arch-aura.lit { opacity: .78; }
      #port-svg .port-arch-aura.solved { opacity: .92; }

      /* Sculpted guardian eyes */
      #port-svg .port-eyes {
        opacity: .06;
        transition: opacity .32s ease;
        pointer-events: none;
      }
      #port-svg .port-eyes.soft { opacity: .52; }
      #port-svg .port-eyes.lit {
        opacity: .96;
        animation: portEyeBreath 3.2s ease-in-out infinite;
      }
      #port-svg .port-eyes.crimson {
        opacity: 1;
        animation: portCrimsonFlare 1.4s ease-out forwards;
      }
      @keyframes portEyeBreath {
        0%, 100% { opacity: .88; }
        50% { opacity: 1; }
      }
      @keyframes portCrimsonFlare {
        0% { opacity: 1; }
        65% { opacity: .95; }
        100% { opacity: .38; }
      }

      /* Physical wax/bronze tokens stamped on limestone plinth ledge */
      #port-svg .port-ledge-token {
        transform-box: fill-box;
        transform-origin: center;
      }
      #port-svg .port-ledge-token.stamp-pop {
        animation: portStampPop .28s cubic-bezier(.22,1.28,.36,1);
      }
      @keyframes portStampPop {
        0% { transform: scale(.55); opacity: .35; }
        65% { transform: scale(1.12); opacity: 1; }
        100% { transform: scale(1); opacity: 1; }
      }

      /* Stage subtle recoil shake when Lion trap triggers */
      #port-svg .port-scene-root.recoil {
        animation: portRecoilShake .44s cubic-bezier(.36,.07,.19,.97);
      }
      @keyframes portRecoilShake {
        0%, 100% { transform: translate(0, 0); }
        16% { transform: translate(-4px, 2px); }
        32% { transform: translate(4px, -2px); }
        48% { transform: translate(-3px, 1.5px); }
        68% { transform: translate(2.5px, -1px); }
        84% { transform: translate(-1.5px, .5px); }
      }

      /* Coruja: cold wind dust shimmer */
      #port-svg .port-mist-layer { opacity: 0; pointer-events: none; transition: opacity .45s ease; }
      #port-svg .port-mist-layer.active { opacity: 1; }
      #port-svg .port-mist-ribbon { animation: portMistSweep 2.6s ease-out forwards; }
      #port-svg .port-mist-ribbon.r2 { animation-delay: .18s; }
      #port-svg .port-mist-ribbon.r3 { animation-delay: .36s; }
      @keyframes portMistSweep {
        0% { opacity: 0; transform: translate(-24px, 10px) scaleX(.75); }
        28% { opacity: .62; }
        78% { opacity: .28; }
        100% { opacity: .14; transform: translate(28px, -18px) scaleX(1.14); }
      }
      #port-svg .port-dust-mote { animation: portDustFloat 3.4s ease-in-out infinite; }
      @keyframes portDustFloat {
        0%, 100% { opacity: .18; transform: translate(0, 0); }
        50% { opacity: .74; transform: translate(14px, -12px); }
      }

      /* Leão: billowing dark-crimson & ochre smoke plumes */
      #port-svg .port-smoke-layer { opacity: 0; pointer-events: none; transition: opacity .35s ease; }
      #port-svg .port-smoke-layer.active { opacity: 1; }
      #port-svg .port-smoke-puff {
        transform-box: fill-box;
        transform-origin: center;
        animation: portSmokeRise 2.4s ease-out forwards;
      }
      #port-svg .port-smoke-puff.p2 { animation-delay: .12s; }
      #port-svg .port-smoke-puff.p3 { animation-delay: .24s; }
      #port-svg .port-smoke-puff.p4 { animation-delay: .36s; }
      #port-svg .port-smoke-puff.p5 { animation-delay: .48s; }
      @keyframes portSmokeRise {
        0% { opacity: 0; transform: translateY(72px) scale(.52); }
        22% { opacity: .88; }
        68% { opacity: .52; transform: translateY(-48px) scale(1.22); }
        100% { opacity: .22; transform: translateY(-86px) scale(1.38); }
      }
      #port-svg .port-trap-ember { animation: portEmberRise 1.9s ease-out infinite; }
      @keyframes portEmberRise {
        0% { opacity: 0; transform: translateY(28px) scale(.6); }
        30% { opacity: .95; }
        100% { opacity: 0; transform: translateY(-110px) scale(.2); }
      }

      /* Serpente: golden dawn flood & sculpted Chave de Bronze */
      #port-svg .port-dawn-layer { opacity: 0; pointer-events: none; transition: opacity .6s ease; }
      #port-svg .port-dawn-layer.active { opacity: 1; }
      #port-svg .port-dawn-rays {
        transform-box: fill-box;
        transform-origin: 50% 85%;
        animation: portDawnPulse 4.2s ease-in-out infinite;
      }
      @keyframes portDawnPulse {
        0%, 100% { opacity: .72; transform: scale(1); }
        50% { opacity: .96; transform: scale(1.04); }
      }
      #port-svg .port-key-wrap { opacity: 0; pointer-events: none; }
      #port-svg .port-key-wrap.active {
        opacity: 1;
        animation: portKeyRise 1.15s cubic-bezier(.18,.9,.28,1) forwards;
      }
      #port-svg .port-key-float { animation: portKeyHover 3.4s ease-in-out 1.15s infinite; }
      @keyframes portKeyRise {
        0% { opacity: 0; transform: translateY(205px) scale(.65); }
        55% { opacity: 1; }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }
      @keyframes portKeyHover {
        0%, 100% { transform: translateY(0); }
        50% { transform: translateY(-6px); }
      }
      #port-svg .port-gold-mote { animation: portGoldMote 3.2s ease-in-out infinite; }
      @keyframes portGoldMote {
        0% { opacity: 0; transform: translateY(42px) scale(.6); }
        35% { opacity: .92; }
        85% { opacity: .45; }
        100% { opacity: 0; transform: translateY(-96px) scale(1.1); }
      }

      /* Bronze door-knocker ring icon animation inside .pt-knocker */
      .pt-knocker-ico {
        flex: 0 0 22px;
        width: 22px;
        height: 22px;
        display: block;
      }
      .pt-knocker-ring {
        transform-box: fill-box;
        transform-origin: 50% 15%;
        transition: transform .22s cubic-bezier(.22,1.25,.36,1);
      }
      .pt-knocker:hover:not(:disabled) .pt-knocker-ring,
      .pt-knocker:focus-visible .pt-knocker-ring {
        transform: rotate(-14deg);
      }
      .pt-knocker.is-solved {
        background: linear-gradient(180deg, rgba(58,118,103,.86), rgba(26,64,55,.96));
        border-color: #8fd9c5;
        color: #f4fff9;
      }
      .pt-seal-btn .sl-med.med-pop {
        animation: portStampPop .24s cubic-bezier(.22,1.28,.36,1);
      }
    `;
    document.head.appendChild(style);
  }

  /* =========================================================================
     STATE
     ========================================================================= */
  let state = createInitialState();

  function createInitialState() {
    return {
      attempts: 0,
      hintsShown: 0,
      solved: false,
      selectedIdx: 0,
      hoveredIdx: -1,
      notes: [
        { nature: "", chamber: "" },
        { nature: "", chamber: "" },
        { nature: "", chamber: "" }
      ],
      tried: { coruja: false, leao: false, serpente: false }
    };
  }

  const refs = {
    sceneRoot: null,
    archAuras: [],
    eyeGroups: [],
    eyeDots: [],
    pedestalMarks: [],
    ledgeTokens: [], // [{ nature: g, chamber: g }]
    mistLayer: null,
    smokeLayer: null,
    dawnLayer: null,
    keyWrap: null,
    tabletEls: [],
    tabletBadgeEls: [],
    sealBtns: [], // [{ nature, chamber }]
    knockerBtns: [],
    mobileTabBtns: []
  };

  /* =========================================================================
     PHYSICAL WAX/BRONZE DEDUCTION TOKEN FOR LIMESTONE PLINTH LEDGE (y = 534)
     ========================================================================= */
  function renderLedgeToken(container, kind, val, cx, cy, animatePop) {
    container.replaceChildren();
    if (!val) return;

    const r = 11;
    const s = r / 18;

    // Grounded contact shadow on the stone ledge
    sv("ellipse", {
      cx: cx + 1.2, cy: cy + 2.2, rx: r + 0.8, ry: r * 0.92,
      fill: "#090603", opacity: "0.52"
    }, container);

    if (kind === "nature") {
      if (val === "verdade") {
        sv("circle", { cx, cy, r, fill: "url(#port-wax-truth)", stroke: "#ecc071", "stroke-width": "1.2" }, container);
        const pts = [];
        for (let i = 0; i < 16; i++) {
          const ang = (i * Math.PI) / 8 - Math.PI / 2;
          const rad = i % 2 === 0 ? r * 0.66 : r * 0.28;
          pts.push(`${(cx + Math.cos(ang) * rad).toFixed(2)},${(cy + Math.sin(ang) * rad).toFixed(2)}`);
        }
        sv("polygon", { points: pts.join(" "), fill: "#f7d486" }, container);
      } else if (val === "misto") {
        sv("circle", { cx, cy, r, fill: "url(#port-wax-mixed)", stroke: "#f3c774", "stroke-width": "1.2" }, container);
        sv("path", {
          d: `M ${cx + 2.4 * s},${cy - 8.5 * s} A ${8.8 * s},${8.8 * s} 0 1 0 ${cx + 2.4 * s},${cy + 8.5 * s} A ${6.4 * s},${6.4 * s} 0 1 1 ${cx + 2.4 * s},${cy - 8.5 * s} Z`,
          fill: "#fde29c"
        }, container);
        sv("circle", { cx: cx + 4.2 * s, cy: cy - 0.5 * s, r: 2.0 * s, fill: "#fff2cc" }, container);
      } else if (val === "mentira") {
        sv("circle", { cx, cy, r, fill: "url(#port-wax-lie)", stroke: "#e58d6f", "stroke-width": "1.2" }, container);
        sv("path", {
          d: `M ${cx - 6.2 * s},${cy - 6.2 * s} L ${cx + 6.2 * s},${cy + 6.2 * s} M ${cx + 6.2 * s},${cy - 6.2 * s} L ${cx - 6.2 * s},${cy + 6.2 * s}`,
          stroke: "#fce0d2", "stroke-width": "2.1", "stroke-linecap": "round"
        }, container);
      }
    } else {
      if (val === "chave") {
        sv("circle", { cx, cy, r, fill: "url(#port-seal-key)", stroke: "#fae09c", "stroke-width": "1.2" }, container);
        const gk = sv("g", { transform: `translate(${cx},${cy}) rotate(-32) scale(${s * 1.05})` }, container);
        sv("circle", { cx: -5.2, cy: 0, r: 4.2, fill: "none", stroke: "#fff3c8", "stroke-width": "2.2" }, gk);
        sv("path", { d: "M -1,0 L 9.4,0 M 5.8,0 L 5.8,3.6 M 9,0 L 9,4.2", stroke: "#fff3c8", "stroke-width": "2.2", "stroke-linecap": "round" }, gk);
      } else if (val === "vazio") {
        sv("circle", { cx, cy, r, fill: "url(#port-seal-empty)", stroke: "#b8c7c1", "stroke-width": "1.2" }, container);
        sv("circle", { cx, cy, r: r * 0.46, fill: "none", stroke: "#eef5f2", "stroke-width": "1.8" }, container);
      } else if (val === "armadilha") {
        sv("circle", { cx, cy, r, fill: "url(#port-seal-trap)", stroke: "#f09e75", "stroke-width": "1.2" }, container);
        sv("path", {
          d: `M ${cx},${cy - 9 * s} L ${cx + 2.8 * s},${cy - 3.2 * s} L ${cx + 8.5 * s},${cy - 4.2 * s} L ${cx + 4.2 * s},${cy + 1.2 * s} L ${cx + 7.2 * s},${cy + 7.4 * s} L ${cx},${cy + 4.4 * s} L ${cx - 7.2 * s},${cy + 7.4 * s} L ${cx - 4.2 * s},${cy + 1.2 * s} L ${cx - 8.5 * s},${cy - 4.2 * s} L ${cx - 2.8 * s},${cy - 3.2 * s} Z`,
          fill: "#ffd1a8"
        }, container);
      }
    }

    if (animatePop) {
      container.classList.remove("stamp-pop");
      void container.getBoundingClientRect();
      container.classList.add("stamp-pop");
    }
  }

  /* =========================================================================
     BUILD PURE, UNOBSTRUCTED 960x560 SACRED PORTICO SVG SCENE
     ========================================================================= */
  function buildSVGScene() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);

    // Arch opening clip paths
    GUARDIANS.forEach((g, idx) => {
      const cp = sv("clipPath", { id: `port-clip-arch-${idx}` }, defs);
      sv("path", { d: g.archPath }, cp);
    });

    // Subtle edge framing vignette (merges cleanly into .port-plinth below)
    const vig = sv("linearGradient", { id: "port-edge-vig", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#060809", "stop-opacity": "0.30" }, vig);
    sv("stop", { offset: "12%", "stop-color": "#060809", "stop-opacity": "0" }, vig);
    sv("stop", { offset: "88%", "stop-color": "#060809", "stop-opacity": "0" }, vig);
    sv("stop", { offset: "100%", "stop-color": "#080b0c", "stop-opacity": "0.52" }, vig);

    // Soft, feathery radial sunset warmth behind hovered/selected bust
    const auraG = sv("radialGradient", { id: "port-arch-aura-grad", cx: "50%", cy: "54%", r: "52%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffe296", "stop-opacity": "0.42" }, auraG);
    sv("stop", { offset: "45%", "stop-color": "#e0993c", "stop-opacity": "0.18" }, auraG);
    sv("stop", { offset: "80%", "stop-color": "#c97a24", "stop-opacity": "0.04" }, auraG);
    sv("stop", { offset: "100%", "stop-color": "#c97a24", "stop-opacity": "0" }, auraG);

    // Golden dawn flood (Serpente victory)
    const dawnG = sv("radialGradient", { id: "port-dawn-grad", cx: "50%", cy: "65%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff4cc", "stop-opacity": "0.86" }, dawnG);
    sv("stop", { offset: "38%", "stop-color": "#f3b84c", "stop-opacity": "0.52" }, dawnG);
    sv("stop", { offset: "78%", "stop-color": "#b86b1a", "stop-opacity": "0.18" }, dawnG);
    sv("stop", { offset: "100%", "stop-color": "#b86b1a", "stop-opacity": "0" }, dawnG);

    // Guardian sculpted eye firelight glows
    const eyeGold = sv("radialGradient", { id: "port-eye-gold", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fffbe6", "stop-opacity": "1" }, eyeGold);
    sv("stop", { offset: "26%", "stop-color": "#ffd268", "stop-opacity": "0.95" }, eyeGold);
    sv("stop", { offset: "58%", "stop-color": "#d87d1f", "stop-opacity": "0.48" }, eyeGold);
    sv("stop", { offset: "100%", "stop-color": "#c96a14", "stop-opacity": "0" }, eyeGold);

    const eyeVerd = sv("radialGradient", { id: "port-eye-verdigris", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f5fff9", "stop-opacity": "1" }, eyeVerd);
    sv("stop", { offset: "28%", "stop-color": "#8be6c8", "stop-opacity": "0.94" }, eyeVerd);
    sv("stop", { offset: "60%", "stop-color": "#379c84", "stop-opacity": "0.48" }, eyeVerd);
    sv("stop", { offset: "100%", "stop-color": "#1e6e5c", "stop-opacity": "0" }, eyeVerd);

    const eyeCrim = sv("radialGradient", { id: "port-eye-crimson", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0d6", "stop-opacity": "1" }, eyeCrim);
    sv("stop", { offset: "30%", "stop-color": "#f05a32", "stop-opacity": "0.96" }, eyeCrim);
    sv("stop", { offset: "65%", "stop-color": "#9a1d0f", "stop-opacity": "0.52" }, eyeCrim);
    sv("stop", { offset: "100%", "stop-color": "#6e1008", "stop-opacity": "0" }, eyeCrim);

    // Wax / bronze token gradients for limestone ledge tokens
    const makeRad = (id, c0, c1, c2) => {
      const rg = sv("radialGradient", { id, cx: "34%", cy: "28%", r: "70%" }, defs);
      sv("stop", { offset: "0%", "stop-color": c0 }, rg);
      sv("stop", { offset: "62%", "stop-color": c1 }, rg);
      sv("stop", { offset: "100%", "stop-color": c2 }, rg);
    };
    makeRad("port-wax-truth", "#3b8f7c", "#1f5a4d", "#10322b");
    makeRad("port-wax-mixed", "#d18c34", "#8c5114", "#4d2908");
    makeRad("port-wax-lie", "#c84431", "#851f14", "#4c0e08");
    makeRad("port-seal-key", "#d89b3b", "#8d5915", "#4c2c07");
    makeRad("port-seal-empty", "#6d7875", "#434c4a", "#252b2a");
    makeRad("port-seal-trap", "#ba4628", "#742111", "#3e0e06");

    // Sculpted Golden Key metallic gradient
    const keyGrad = sv("linearGradient", { id: "port-gold-key-grad", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff5c8" }, keyGrad);
    sv("stop", { offset: "32%", "stop-color": "#f1be59" }, keyGrad);
    sv("stop", { offset: "72%", "stop-color": "#b4731e" }, keyGrad);
    sv("stop", { offset: "100%", "stop-color": "#6b3e0a" }, keyGrad);

    // Smoke & mist blur filters
    const smokeFlt = sv("filter", { id: "port-smoke-blur", x: "-30%", y: "-30%", width: "160%", height: "160%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "10" }, smokeFlt);

    const mistFlt = sv("filter", { id: "port-mist-blur", x: "-25%", y: "-25%", width: "150%", height: "150%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "6" }, mistFlt);

    const sceneRoot = sv("g", { class: "port-scene-root" }, svg);
    refs.sceneRoot = sceneRoot;

    /* --- LAYER 1: Unobstructed Painted Portico (960x720 framed by viewBox 0 36 960 508) --- */
    sv("image", {
      href: "./assets/puzzles-teste/portico-guardioes.jpg",
      x: "0", y: "0", width: "960", height: "720",
      preserveAspectRatio: "xMidYMin slice"
    }, sceneRoot);

    sv("rect", {
      x: "0", y: "36", width: "960", height: "508",
      fill: "url(#port-edge-vig)",
      "pointer-events": "none"
    }, sceneRoot);

    /* --- LAYER 2: Feathery Radial Warm Sunset Auras & Arch Opening Animations --- */
    const archFxGroup = sv("g", { "pointer-events": "none" }, sceneRoot);

    GUARDIANS.forEach((g, idx) => {
      const auraClip = sv("g", { "clip-path": `url(#port-clip-arch-${idx})` }, archFxGroup);
      const auraEl = sv("g", { class: "port-arch-aura" }, auraClip);
      // Soft feathery radial glow ONLY — zero hard outline strokes!
      sv("ellipse", {
        cx: g.archCx, cy: 308, rx: 104, ry: 162,
        fill: "url(#port-arch-aura-grad)",
        style: "mix-blend-mode:screen"
      }, auraEl);
      refs.archAuras[idx] = auraEl;
    });

    // Dynamic arch FX positioned on whichever guardian holds Vazio / Armadilha / Chave
    const emptyIdx = Math.max(0, GUARDIANS.findIndex(g => g.solution.chamber === "vazio"));
    const trapIdx = Math.max(0, GUARDIANS.findIndex(g => g.solution.chamber === "armadilha"));
    const keyIdx = Math.max(0, GUARDIANS.findIndex(g => g.solution.chamber === "chave"));
    const dxEmpty = GUARDIANS[emptyIdx].archCx - 176;
    const dxTrap = GUARDIANS[trapIdx].archCx - 480;
    const dxKey = GUARDIANS[keyIdx].archCx - 784;

    // Vazio arch: Cold-wind dust shimmer
    const mistClip = sv("g", { "clip-path": `url(#port-clip-arch-${emptyIdx})` }, archFxGroup);
    const mistLayer = sv("g", { class: "port-mist-layer" }, mistClip);
    const mistInner = sv("g", { transform: `translate(${dxEmpty}, 0)` }, mistLayer);
    sv("ellipse", {
      cx: 172, cy: 365, rx: 105, ry: 44,
      fill: "#d4e6e8", opacity: "0.38", filter: "url(#port-mist-blur)",
      class: "port-mist-ribbon"
    }, mistInner);
    sv("path", {
      d: "M 75,320 Q 150,290 225,318 T 290,295",
      fill: "none", stroke: "#dceef0", "stroke-width": "18", "stroke-linecap": "round",
      opacity: "0.42", filter: "url(#port-mist-blur)",
      class: "port-mist-ribbon r2"
    }, mistInner);
    sv("path", {
      d: "M 82,425 Q 165,395 255,415",
      fill: "none", stroke: "#c2d8dc", "stroke-width": "22", "stroke-linecap": "round",
      opacity: "0.34", filter: "url(#port-mist-blur)",
      class: "port-mist-ribbon r3"
    }, mistInner);
    [[116, 224, 1.8], [148, 355, 2.2], [194, 196, 1.6], [228, 330, 2.0], [134, 412, 1.7], [214, 278, 1.5], [164, 164, 1.9]].forEach(([dx, dy, dr], i) => {
      sv("circle", {
        cx: dx, cy: dy, r: dr, fill: "#eef8fa",
        class: "port-dust-mote",
        style: `animation-delay:${(i * 0.37).toFixed(2)}s`
      }, mistInner);
    });
    refs.mistLayer = mistLayer;

    // Armadilha arch: Billowing dark-crimson/ochre smoke plumes
    const smokeClip = sv("g", { "clip-path": `url(#port-clip-arch-${trapIdx})` }, archFxGroup);
    const smokeLayer = sv("g", { class: "port-smoke-layer" }, smokeClip);
    const smokeInner = sv("g", { transform: `translate(${dxTrap}, 0)` }, smokeLayer);
    [
      { cx: 432, cy: 405, r: 58, fill: "#4a110b", cls: "port-smoke-puff" },
      { cx: 522, cy: 392, r: 62, fill: "#691910", cls: "port-smoke-puff p2" },
      { cx: 478, cy: 356, r: 68, fill: "#8f3716", cls: "port-smoke-puff p3" },
      { cx: 444, cy: 298, r: 56, fill: "#280b08", cls: "port-smoke-puff p4" },
      { cx: 516, cy: 288, r: 54, fill: "#7a2313", cls: "port-smoke-puff p5" }
    ].forEach(p => {
      sv("circle", {
        cx: p.cx, cy: p.cy, r: p.r,
        fill: p.fill, opacity: "0.78",
        filter: "url(#port-smoke-blur)",
        class: p.cls
      }, smokeInner);
    });
    [[425, 420], [452, 440], [486, 430], [518, 415], [468, 395], [534, 438], [440, 385]].forEach(([ex, ey], i) => {
      sv("circle", {
        cx: ex, cy: ey, r: i % 2 === 0 ? 2.6 : 1.9,
        fill: i % 2 === 0 ? "#ff9b42" : "#ff5730",
        class: "port-trap-ember",
        style: `animation-delay:${(i * 0.24).toFixed(2)}s`
      }, smokeInner);
    });
    refs.smokeLayer = smokeLayer;

    // Chave arch: Golden dawn flood + Sculpted Chave de Bronze
    const dawnClip = sv("g", { "clip-path": `url(#port-clip-arch-${keyIdx})` }, archFxGroup);
    const dawnLayer = sv("g", { class: "port-dawn-layer" }, dawnClip);
    const dawnInner = sv("g", { transform: `translate(${dxKey}, 0)` }, dawnLayer);
    sv("rect", {
      x: 684, y: 110, width: 204, height: 426,
      fill: "url(#port-dawn-grad)",
      style: "mix-blend-mode:screen"
    }, dawnInner);
    const raysG = sv("g", { class: "port-dawn-rays", style: "mix-blend-mode:screen" }, dawnInner);
    [-34, -18, 0, 18, 34].forEach(deg => {
      sv("polygon", {
        points: "786,440 760,112 812,112",
        fill: "#ffe49c",
        opacity: deg === 0 ? "0.24" : "0.14",
        transform: `rotate(${deg} 786 440)`
      }, raysG);
    });
    [[728, 390, 2.4], [756, 330, 1.9], [786, 360, 2.7], [818, 340, 2.1], [842, 405, 1.8], [744, 250, 2.2], [826, 265, 2.4], [784, 225, 2.0]].forEach(([mx, my, mr], i) => {
      sv("circle", {
        cx: mx, cy: my, r: mr,
        fill: "#fff4c2",
        filter: "url(#f-gold-glow)",
        class: "port-gold-mote",
        style: `animation-delay:${(i * 0.38).toFixed(2)}s`
      }, dawnInner);
    });
    refs.dawnLayer = dawnLayer;

    // Sculpted Chave de Bronze rising into the winning arch crown
    const keyWrap = sv("g", { class: "port-key-wrap" }, archFxGroup);
    const keyFloat = sv("g", { class: "port-key-float", transform: `translate(${GUARDIANS[keyIdx].archCx}, 166)` }, keyWrap);
    sv("ellipse", {
      cx: 0, cy: 0, rx: 64, ry: 32,
      fill: "url(#port-eye-gold)", opacity: "0.52",
      style: "mix-blend-mode:screen"
    }, keyFloat);
    const keyArt = sv("g", { transform: "rotate(-10)", filter: "url(#f-cast-shadow)" }, keyFloat);
    sv("circle", { cx: -32, cy: 0, r: 17, fill: "none", stroke: "url(#port-gold-key-grad)", "stroke-width": "5.2" }, keyArt);
    sv("circle", { cx: -32, cy: 0, r: 10.5, fill: "none", stroke: "#fff2c2", "stroke-width": "1.2", opacity: "0.75" }, keyArt);
    [[-50, 0], [-32, -18], [-32, 18]].forEach(([bx, by]) => {
      sv("circle", { cx: bx, cy: by, r: 3.1, fill: "url(#port-gold-key-grad)", stroke: "#5c3408", "stroke-width": "0.8" }, keyArt);
    });
    sv("rect", { x: -16, y: -6.5, width: 4.5, height: 13, rx: 1.5, fill: "url(#port-gold-key-grad)", stroke: "#5a3207", "stroke-width": "0.8" }, keyArt);
    sv("rect", { x: -11, y: -4.8, width: 3.5, height: 9.6, rx: 1, fill: "url(#port-gold-key-grad)" }, keyArt);
    sv("rect", { x: -8, y: -3.6, width: 52, height: 7.2, rx: 2.5, fill: "url(#port-gold-key-grad)", stroke: "#5b3408", "stroke-width": "0.9" }, keyArt);
    sv("line", { x1: -6, y1: -1.4, x2: 41, y2: -1.4, stroke: "#fff6d1", "stroke-width": "1.2", opacity: "0.85" }, keyArt);
    sv("path", {
      d: "M 22,3 L 22,17 L 28,17 L 28,10 L 32,10 L 32,17 L 36,17 L 36,13 L 40,13 L 40,18 L 44,18 L 44,3 Z",
      fill: "url(#port-gold-key-grad)", stroke: "#5b3408", "stroke-width": "0.9", "stroke-linejoin": "round"
    }, keyArt);
    sv("circle", { cx: 45, cy: 0, r: 3.5, fill: "url(#port-gold-key-grad)", stroke: "#5b3408", "stroke-width": "0.8" }, keyArt);
    refs.keyWrap = keyWrap;

    /* --- LAYER 3: Awakening Sculpted Eyes --- */
    const eyesLayer = sv("g", { "pointer-events": "none" }, sceneRoot);
    GUARDIANS.forEach((g, idx) => {
      const eg = sv("g", { class: "port-eyes" }, eyesLayer);
      const dots = [];
      g.eyes.forEach(([ex, ey]) => {
        const outer = sv("circle", {
          cx: ex, cy: ey, r: 14,
          fill: g.eyeGrad, opacity: "0.72",
          style: "mix-blend-mode:screen"
        }, eg);
        const inner = sv("circle", {
          cx: ex, cy: ey, r: 6.2,
          fill: g.eyeGrad,
          style: "mix-blend-mode:screen"
        }, eg);
        const spark = sv("circle", {
          cx: ex, cy: ey, r: 2.0,
          fill: "#fffce8", opacity: "0.95"
        }, eg);
        dots.push({ outer, inner, spark });
      });
      refs.eyeGroups[idx] = eg;
      refs.eyeDots[idx] = dots;
    });

    GUARDIANS.forEach((g, idx) => {
      refs.eyeGroups[idx].addEventListener("animationend", e => {
        if (e.animationName === "portCrimsonFlare") {
          refs.eyeGroups[idx].classList.remove("crimson");
          refs.eyeDots[idx].forEach(d => {
            d.outer.setAttribute("fill", g.eyeGrad);
            d.inner.setAttribute("fill", g.eyeGrad);
          });
          syncHighlights();
        }
      });
    });
    sceneRoot.addEventListener("animationend", e => {
      if (e.animationName === "portRecoilShake") sceneRoot.classList.remove("recoil");
    });

    /* --- LAYER 4: Chiseled Limestone Pedestal Nameplates (100% centered inside stone face!) --- */
    const pedLayer = sv("g", { "pointer-events": "none" }, sceneRoot);
    GUARDIANS.forEach((g, idx) => {
      const cx = g.pedestalCx;
      const hw = g.pedestalRuleHalf;
      const pg = sv("g", {}, pedLayer);

      // Subtle incised horizontal stone hairline inside top of front panel
      sv("line", {
        x1: cx - hw, y1: 477, x2: cx + hw, y2: 477,
        stroke: "#2d2116", "stroke-width": "0.85", opacity: "0.38",
        style: "mix-blend-mode:multiply"
      }, pg);
      sv("line", {
        x1: cx - hw, y1: 478, x2: cx + hw, y2: 478,
        stroke: "#f5e6cb", "stroke-width": "0.65", opacity: "0.26"
      }, pg);

      // Chiseled bottom highlight pass
      const hiTxt = sv("text", {
        x: cx, y: 494.2,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": String(g.pedestalFontSize),
        "letter-spacing": g.pedestalSpacing,
        fill: "#f5e7ce",
        opacity: "0.34"
      }, pg);
      hiTxt.textContent = g.pedestalLabel;

      // Primary sepia-stone ink pass
      const mainTxt = sv("text", {
        x: cx, y: 493,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": String(g.pedestalFontSize),
        "letter-spacing": g.pedestalSpacing,
        fill: "#2d2116",
        opacity: "0.86",
        style: "mix-blend-mode:multiply"
      }, pg);
      mainTxt.textContent = g.pedestalLabel;

      // Subtle carved discovery inscription once tested (VAZIA / ARMADILHA / CHAVE)
      const markTxt = sv("text", {
        x: cx, y: 509,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "9.2",
        "letter-spacing": "0.1em",
        fill: "#2d2116",
        opacity: "0",
        style: "mix-blend-mode:multiply"
      }, pg);
      refs.pedestalMarks[idx] = markTxt;

      // Physical wax/bronze deduction emblems resting on limestone plinth ledge (y = 528)
      const natTokenG = sv("g", { class: "port-ledge-token" }, pg);
      const chamTokenG = sv("g", { class: "port-ledge-token" }, pg);
      refs.ledgeTokens[idx] = { nature: natTokenG, chamber: chamTokenG };
    });

    /* --- LAYER 5: Interactive Bust/Arch Hit Areas (Select & Wake Eyes) --- */
    const bustHitLayer = sv("g", {}, sceneRoot);
    GUARDIANS.forEach((g, idx) => {
      const hitG = sv("g", {
        class: "port-bust-hit",
        tabindex: "0",
        role: "button",
        "aria-label": `${g.cardTitle} — selecionar guardião`
      }, bustHitLayer);

      sv("path", { d: g.hitPath, fill: "transparent" }, hitG);
      // Keyboard-only soft dashed focus indicator (invisible on hover/click!)
      sv("path", {
        d: g.archPath,
        fill: "none",
        stroke: "#f4cd7c",
        "stroke-width": "2",
        "stroke-dasharray": "5 5",
        opacity: "0",
        class: "port-bust-focus"
      }, hitG);

      hitG.addEventListener("pointerenter", () => setHovered(idx));
      hitG.addEventListener("pointerleave", () => setHovered(-1));
      hitG.addEventListener("focus", () => {
        setSelected(idx, false);
        setHovered(idx);
      });
      hitG.addEventListener("blur", () => setHovered(-1));
      hitG.addEventListener("click", () => {
        foley.ratchetClick();
        setSelected(idx, true);
      });
      hitG.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          foley.ratchetClick();
          setSelected(idx, true);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          const next = (idx + 1) % 3;
          setSelected(next, true);
          bustHitLayer.children[next].focus();
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          const prev = (idx + 2) % 3;
          setSelected(prev, true);
          bustHitLayer.children[prev].focus();
        }
      });
    });
  }

  /* =========================================================================
     BUILD UNIFIED CARVED-STONE TABLETS (#port-tablets) & MOBILE TABS (#port-mobile-tabs)
     ========================================================================= */
  function createBronzeKnockerIcon() {
    const ico = document.createElementNS(NS, "svg");
    ico.setAttribute("viewBox", "0 0 24 24");
    ico.setAttribute("class", "pt-knocker-ico");
    ico.setAttribute("aria-hidden", "true");

    // Hanging cast-bronze ring
    const ringG = sv("g", { class: "pt-knocker-ring" }, ico);
    sv("circle", {
      cx: 12, cy: 14.5, r: 6.8,
      fill: "none", stroke: "#2b1604", "stroke-width": "3.2", opacity: "0.45"
    }, ringG);
    sv("circle", {
      cx: 12, cy: 13.8, r: 6.8,
      fill: "none", stroke: "#f3cb7b", "stroke-width": "2.3"
    }, ringG);
    // Mounting rosette boss at top
    sv("circle", {
      cx: 12, cy: 6.5, r: 3.4,
      fill: "#e7b45a", stroke: "#4d2b07", "stroke-width": "1.1"
    }, ico);
    sv("circle", { cx: 12, cy: 6.5, r: 1.1, fill: "#3b2005" }, ico);
    return ico;
  }

  function buildPlinthTablets() {
    mobileTabsBox.replaceChildren();
    tabletsBox.replaceChildren();
    refs.mobileTabBtns = [];
    refs.tabletEls = [];
    refs.tabletBadgeEls = [];
    refs.sealBtns = [];
    refs.knockerBtns = [];

    GUARDIANS.forEach((g, idx) => {
      // 1. Mobile guardian tab button (shown ONLY on <= 680px via puzzles-teste.html CSS)
      const tabBtn = h("button", {
        type: "button",
        role: "tab",
        "aria-selected": String(idx === state.selectedIdx),
        "aria-controls": `port-tablet-${g.id}`,
        onclick: () => {
          foley.ratchetClick();
          setSelected(idx, false);
        }
      }, g.tabTitle);
      mobileTabsBox.appendChild(tabBtn);
      refs.mobileTabBtns[idx] = tabBtn;

      // 2. Carved verdigris-stone & bronze inscription tablet
      const card = h("article", {
        class: "port-tablet",
        id: `port-tablet-${g.id}`,
        role: "region",
        "aria-label": g.cardTitle
      });

      card.addEventListener("pointerenter", () => setHovered(idx));
      card.addEventListener("pointerleave", () => setHovered(-1));
      card.addEventListener("focusin", () => {
        setSelected(idx, false);
        setHovered(idx);
      });
      card.addEventListener("focusout", e => {
        if (!card.contains(e.relatedTarget)) setHovered(-1);
      });

      // Header row
      const head = h("div", { class: "pt-head" });
      head.appendChild(h("h3", {}, g.cardTitle));
      const badge = h("span", { class: "pt-badge" }, "Arco selado");
      head.appendChild(badge);
      card.appendChild(head);

      // Declarations
      const quotesWrap = h("div", { class: "pt-quotes" });
      g.quotes.forEach(q => {
        const p = h("p", { class: "pt-quote" });
        p.append(h("b", {}, q.num), document.createTextNode(" " + q.text));
        quotesWrap.appendChild(p);
      });
      card.appendChild(quotesWrap);

      // Sculpted medallion deduction sockets (Natureza & Câmara)
      const sealsRow = h("div", { class: "pt-seals" });

      const natBtn = h("button", {
        type: "button",
        class: "pt-seal-btn",
        onclick: () => {
          setSelected(idx, false);
          cycleSocket(idx, "nature");
        }
      });
      const natMed = h("span", { class: "sl-med", "aria-hidden": "true" }, "?");
      const natTxt = h("span", { class: "sl-txt" });
      const natK = h("span", { class: "sl-k" }, "Natureza");
      const natV = h("span", { class: "sl-v" }, "Marcar...");
      natTxt.append(natK, natV);
      natBtn.append(natMed, natTxt);

      const chamBtn = h("button", {
        type: "button",
        class: "pt-seal-btn",
        onclick: () => {
          setSelected(idx, false);
          cycleSocket(idx, "chamber");
        }
      });
      const chamMed = h("span", { class: "sl-med", "aria-hidden": "true" }, "?");
      const chamTxt = h("span", { class: "sl-txt" });
      const chamK = h("span", { class: "sl-k" }, "Câmara");
      const chamV = h("span", { class: "sl-v" }, "Marcar...");
      chamTxt.append(chamK, chamV);
      chamBtn.append(chamMed, chamTxt);

      sealsRow.append(natBtn, chamBtn);
      card.appendChild(sealsRow);

      // Forged bronze door-knocker button
      const knockerBtn = h("button", {
        type: "button",
        class: "pt-knocker",
        onclick: () => {
          setSelected(idx, false);
          openArch(idx);
        }
      });
      const knockerTxt = h("span", {}, `Abrir Arco ${g.ofName}`);
      knockerBtn.append(createBronzeKnockerIcon(), knockerTxt);
      card.appendChild(knockerBtn);

      tabletsBox.appendChild(card);

      refs.tabletEls[idx] = card;
      refs.tabletBadgeEls[idx] = badge;
      refs.sealBtns[idx] = {
        nature: { btn: natBtn, medEl: natMed, valEl: natV },
        chamber: { btn: chamBtn, medEl: chamMed, valEl: chamV }
      };
      refs.knockerBtns[idx] = { btn: knockerBtn, txtEl: knockerTxt };
    });
  }

  /* =========================================================================
     INTERACTION HANDLERS
     ========================================================================= */
  function setHovered(idx) {
    state.hoveredIdx = idx;
    syncHighlights();
  }

  function setSelected(idx, announce) {
    state.selectedIdx = idx;
    syncHighlights();
    syncMobileSelection();
    if (announce && !state.solved) {
      const g = GUARDIANS[idx];
      const quotesStr = g.quotes.map(q => `${q.num} ${q.text}`).join(" · ");
      setStatus("port-status", "info", `${g.cardTitle}: ${quotesStr}`);
    }
  }

  function cycleSocket(idx, kind) {
    const cycle = kind === "nature" ? NATURE_CYCLE : CHAMBER_CYCLE;
    const cur = state.notes[idx][kind];
    const next = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
    state.notes[idx][kind] = next;

    if (kind === "nature") foley.waxStamp();
    else foley.bronzeClink(1.1);

    syncSealVisual(idx, kind, true);

    if (!state.solved) {
      const g = GUARDIANS[idx];
      const meta = kind === "nature" ? NATURE_META[next] : CHAMBER_META[next];
      const field = kind === "nature" ? "Natureza" : "Câmara";
      setStatus(
        "port-status",
        "info",
        next
          ? `Selo marcado em ${g.cardTitle} — ${field}: ${meta.label}.`
          : `Selo de ${field} removido de ${g.cardTitle}.`
      );
    }
  }

  function restartLayerAnimations(el) {
    el.classList.remove("active");
    void el.getBoundingClientRect();
    el.classList.add("active");
  }

  function openArch(idx) {
    const g = GUARDIANS[idx];
    const cham = g.solution.chamber;

    if (state.solved && cham === "chave") {
      foley.crystalChime();
      setStatus("port-status", "ok", `A Chave de Bronze já reluz sobre o pedestal ${g.ofName}. Clique em Reiniciar para jogar novamente.`);
      return;
    }

    if (!state.solved) {
      state.attempts += 1;
    }
    state.tried[g.id] = true;

    if (cham === "vazio") {
      foley.stoneGrind();
      restartLayerAnimations(refs.mistLayer);
      setStatus(
        "port-status",
        "info",
        `O fecho ${g.ofName} gira com um sopro frio de poeira. Atrás do arco há apenas uma câmara VAZIA — nenhuma armadilha, mas a chave não está aqui.`
      );
    } else if (cham === "armadilha") {
      foley.stoneThud();
      foley.fireWhoosh();
      restartLayerAnimations(refs.smokeLayer);

      // Brief fierce crimson eye flare on the trapped guardian
      refs.eyeDots[idx].forEach(d => {
        d.outer.setAttribute("fill", "url(#port-eye-crimson)");
        d.inner.setAttribute("fill", "url(#port-eye-crimson)");
      });
      refs.eyeGroups[idx].classList.remove("crimson");
      void refs.eyeGroups[idx].getBoundingClientRect();
      refs.eyeGroups[idx].classList.add("crimson");

      // Subtle recoil tremor
      refs.sceneRoot.classList.remove("recoil");
      void refs.sceneRoot.getBoundingClientRect();
      refs.sceneRoot.classList.add("recoil");

      setStatus(
        "port-status",
        "warn",
        `Um mecanismo dispara atrás ${g.ofName}! Nuvens de fumaça rubra sobem do pedestal — é a ARMADILHA. Recue e reexamine as declarações.`
      );
    } else if (cham === "chave") {
      state.solved = true;

      // Auto-stamp all 6 deduction seals to the verified unique solution
      GUARDIANS.forEach((gr, i) => {
        state.notes[i].nature = gr.solution.nature;
        state.notes[i].chamber = gr.solution.chamber;
        syncSealVisual(i, "nature", true);
        syncSealVisual(i, "chamber", true);
      });

      restartLayerAnimations(refs.dawnLayer);
      restartLayerAnimations(refs.keyWrap);

      markSolved("porteiros");
      setStatus(
        "port-status",
        "ok",
        `A luz dourada da aurora inunda o arco ${g.ofName}! A Chave de Bronze ergue-se sobre o pedestal — dedução perfeita.`
      );

      const summary = GUARDIANS.map(gr => {
        const nm = NATURE_META[gr.solution.nature].label;
        const cm = CHAMBER_META[gr.solution.chamber].label;
        return `${gr.name}: ${nm} (${cm})`;
      }).join(" · ");

      renderVictory(
        "port-victory",
        "porteiros",
        "A Chave de Bronze é Sua!",
        [
          `Você abriu o arco ${g.ofName} e conquistou a Chave de Bronze.`,
          `Dedução completa: ${summary}.`
        ].join("\n"),
        resetPuzzle
      );
    }

    syncPedestalsAndBadges();
    syncHighlights();
    syncStat();
  }

  /* =========================================================================
     SYNC VISUALS (SVG + TABLETS + MOBILE TABS + STAT)
     ========================================================================= */
  function syncSealVisual(idx, kind, animatePop) {
    const val = state.notes[idx][kind];
    const meta = kind === "nature" ? NATURE_META[val] : CHAMBER_META[val];
    const g = GUARDIANS[idx];

    // Update sculpted medallion socket button
    const { btn, medEl, valEl } = refs.sealBtns[idx][kind];
    btn.className = "pt-seal-btn" + (meta.cls ? " " + meta.cls : "");
    medEl.textContent = meta.glyph;
    valEl.textContent = meta.label;
    const fieldName = kind === "nature" ? "Natureza" : "Câmara";
    btn.setAttribute("aria-label", `${g.cardTitle} — ${fieldName}: ${meta.aria}. Toque para alternar.`);

    if (animatePop) {
      medEl.classList.remove("med-pop");
      void medEl.getBoundingClientRect();
      medEl.classList.add("med-pop");
    }

    // Update physical wax/bronze emblem on limestone plinth ledge in #port-svg (y = 528 inside 36..544)
    const offset = kind === "nature" ? -18 : 18;
    renderLedgeToken(refs.ledgeTokens[idx][kind], kind, val, g.pedestalCx + offset, 528, animatePop);
  }

  function syncMobileSelection() {
    GUARDIANS.forEach((_, idx) => {
      const isSel = idx === state.selectedIdx;
      refs.mobileTabBtns[idx].classList.toggle("active", isSel);
      refs.mobileTabBtns[idx].setAttribute("aria-selected", String(isSel));
      refs.tabletEls[idx].classList.toggle("mobile-show", isSel);
    });
  }

  function syncHighlights() {
    GUARDIANS.forEach((g, idx) => {
      const isSolvedWin = state.solved && g.solution.chamber === "chave";
      const isHovered = idx === state.hoveredIdx;
      const isSelected = idx === state.selectedIdx;

      refs.archAuras[idx].classList.toggle("solved", isSolvedWin);
      refs.archAuras[idx].classList.toggle("lit", isHovered && !isSolvedWin);
      refs.archAuras[idx].classList.toggle("soft", isSelected && !isHovered && !isSolvedWin);

      if (!refs.eyeGroups[idx].classList.contains("crimson")) {
        refs.eyeDots[idx].forEach(d => {
          d.outer.setAttribute("fill", g.eyeGrad);
          d.inner.setAttribute("fill", g.eyeGrad);
        });
      }
      refs.eyeGroups[idx].classList.toggle("lit", isSolvedWin || isHovered);
      refs.eyeGroups[idx].classList.toggle("soft", isSelected && !isHovered && !isSolvedWin);

      refs.tabletEls[idx].classList.toggle("active", isHovered);
      refs.tabletEls[idx].classList.toggle("solved-win", isSolvedWin);
    });
  }

  function syncPedestalsAndBadges() {
    GUARDIANS.forEach((g, idx) => {
      const tried = state.tried[g.id];
      const cham = g.solution.chamber;
      const markEl = refs.pedestalMarks[idx];
      const badgeEl = refs.tabletBadgeEls[idx];
      const knocker = refs.knockerBtns[idx];

      if (cham === "vazio") {
        markEl.textContent = tried ? "VAZIA" : "";
        markEl.setAttribute("opacity", tried ? "0.78" : "0");
        badgeEl.textContent = tried ? "Câmara vazia" : "Arco selado";
        knocker.txtEl.textContent = `Abrir Arco ${g.ofName}`;
        knocker.btn.classList.remove("is-solved");
      } else if (cham === "armadilha") {
        markEl.textContent = tried ? "ARMADILHA" : "";
        markEl.setAttribute("opacity", tried ? "0.82" : "0");
        badgeEl.textContent = tried ? "Armadilha!" : "Arco selado";
        knocker.txtEl.textContent = `Abrir Arco ${g.ofName}`;
        knocker.btn.classList.remove("is-solved");
      } else {
        markEl.textContent = state.solved ? "CHAVE" : "";
        markEl.setAttribute("opacity", state.solved ? "0.85" : "0");
        badgeEl.textContent = state.solved ? "Chave de Bronze ✓" : "Arco selado";
        knocker.txtEl.textContent = state.solved ? "Chave Conquistada ✓" : `Abrir Arco ${g.ofName}`;
        knocker.btn.classList.toggle("is-solved", state.solved);
      }
    });
  }

  function syncStat() {
    $("port-stat").textContent = state.solved
      ? `Tentativas: ${state.attempts} · Resolvido`
      : `Tentativas: ${state.attempts}`;
  }

  function syncAllUI() {
    GUARDIANS.forEach((_, idx) => {
      syncSealVisual(idx, "nature", false);
      syncSealVisual(idx, "chamber", false);
    });
    syncMobileSelection();
    syncPedestalsAndBadges();
    syncHighlights();
    syncStat();
  }

  /* =========================================================================
     CONTROLS: CLEAR NOTES, HINTS, RESET
     ========================================================================= */
  function clearNotes() {
    foley.stoneGrind();
    state.notes.forEach(n => { n.nature = ""; n.chamber = ""; });
    GUARDIANS.forEach((_, idx) => {
      syncSealVisual(idx, "nature", false);
      syncSealVisual(idx, "chamber", false);
    });
    setStatus("port-status", "info", "Selos dos três pedestais limpos. Marque novas hipóteses nos botões de Natureza e Câmara.");
  }

  function showNextHint() {
    if (state.hintsShown >= HINTS.length) return;
    foley.paperLift();
    state.hintsShown += 1;
    renderHints("port-hints", "port-hint", HINTS, state.hintsShown);
  }

  function applyConfig(cfg, playSound = false) {
    activeCfg = cfg;
    const gen = generatePorteirosConfig(cfg.seed, cfg.nivel);
    HINTS = gen.hints;
    GUARDIANS.forEach((g, i) => {
      g.solution = { nature: gen.world.natures[i], chamber: gen.world.chambers[i] };
      g.quotes = [
        { num: "1.", text: gen.chosen[i][0].text },
        { num: "2.", text: gen.chosen[i][1].text }
      ];
    });

    state = createInitialState();
    state.hintsShown = cfg.dica ? 1 : 0;

    buildSVGScene();
    buildPlinthTablets();
    const vBox = $("port-victory");
    if (vBox) { vBox.hidden = true; vBox.replaceChildren(); }
    renderHints("port-hints", "port-hint", HINTS, state.hintsShown);
    setStatus(
      "port-status",
      "info",
      "Marque seus selos de Natureza e Câmara nas tábuas de pedra abaixo e acione o fecho de bronze para abrir o arco escolhido."
    );
    syncAllUI();
    if (playSound) foley.stoneGrind();
  }

  function resetPuzzle() {
    applyConfig(activeCfg, true);
  }

  $("port-clear-notes").addEventListener("click", clearNotes);
  $("port-hint").addEventListener("click", showNextHint);
  $("port-reset").addEventListener("click", resetPuzzle);

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__.porteiros = (seed, nivel) => {
      const g = generatePorteirosConfig(seed, nivel);
      const sols = solvePorteiros(g.chosen);
      return { ok: sols.length === 1 && g.hints.length === 3, sig: `${g.world.natures.join(",")}|${g.world.chambers.join(",")}` };
    };
  }

  registerConfigHook("porteiros", cfg => applyConfig(cfg, false));

  /* =========================================================================
     BOOT
     ========================================================================= */
  injectStyles();
  applyConfig(getConfig("porteiros"), false);
})();
