/* ============================================================================
   PUZZLE 21: O DISCO DE CIFRA (cifra · Improviso · temas: carta, parede, moeda)
   RODADA 2 (MUSEU — 3 MUNDOS MATERIAIS DISTINTOS + PALAVRAS CLICÁVEIS NO TEXTO):
   - carta:  mesa de carvalho + disco de bronze patinado/azinhavre com dentes de
             engrenagem + carta de pergaminho com lacre de cera carmesim.
   - parede: muro de cantaria cinza + disco lapidar de pedra calcária e ferro
             forjado com entalhes + estela/lápide de pedra entalhada.
   - moeda:  bandeja de veludo escuro + disco bimetálico de OURO ANTIGO e PRATA
             OXIDADA com borda perolada de moeda grega + placa de veludo/ouro.
   * Suporta ?msg= em Base64 UTF-8 (até 120 chars), 100% via textContent!
   * Arrasto direto no anel interno + botões ↺ −1 / ↻ +1 + toque nas palavras!
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;

  const { $, sv, h, foley, mulberry32, hashSeed } = CORE;
  const KEY = "cifra";
  const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  const NEUTRAL_PHRASES = [
    "A CHAVE ESTA DEBAIXO DO VASO AZUL",
    "BATA TRES VEZES NA PORTA DA COZINHA",
    "O LIVRO VERMELHO GUARDA O MAPA ANTIGO",
    "ESPERE JUNTO A FONTE AO MEIO DIA",
    "A CAIXA DE FERRO FICA ATRAS DO ESPELHO",
    "CONTE SETE DEGRAUS A PARTIR DO ARCO",
    "O RELOGIO DA TORRE PARA AS NOVE HORAS",
    "PROCURE O ANEL DENTRO DO BARRIL VAZIO",
    "A PONTE DE PEDRA LEVA AO JARDIM SECO",
    "LEIA A PRIMEIRA LINHA DA CARTA LACRADA",
    "O SINAL BRILHA ACIMA DA JANELA NORTE",
    "GUARDE A LANTERNA PERTO DA ESCADA"
  ];

  const THEMES = {
    carta: {
      id: "carta",
      kicker: "Improviso · Carta Selada",
      title: "O Disco de Cifra",
      card: "Carta Cifrada",
      sealGlyph: "✦",
      bgImg: "./assets/puzzles-teste/mesa-disco.jpg",
      bgColor: "#14100c",
      bgOpacity: "0.86",
      rimType: "gears",
      outerStops: ["#e8c176", "#b88238", "#8f5f20"],
      outerText: "#fff7e0",
      outerStroke: "#241304",
      innerStops: ["#3c5c63", "#23393e", "#121f22"],
      innerText: "#f2e7ce",
      hubFill: "#1a130c",
      accent: "#ffe096",
      divider: "rgba(38,20,4,0.42)"
    },
    parede: {
      id: "parede",
      kicker: "Improviso · Inscrição Mural",
      title: "A Cifra na Parede",
      card: "Estela Entalhada na Pedra",
      sealGlyph: "◈",
      bgImg: "./assets/puzzles-teste/bg-canais-piso.jpg",
      bgColor: "#1a1e1f",
      bgOpacity: "0.78",
      rimType: "notches",
      outerStops: ["#c2c0b6", "#94948c", "#6c6d68"],
      outerText: "#1c1e1d",
      outerStroke: "#eceae0",
      innerStops: ["#4a5256", "#31373a", "#1c2022"],
      innerText: "#f2f0e8",
      hubFill: "#202426",
      accent: "#d6eae4",
      divider: "rgba(22,26,28,0.45)"
    },
    moeda: {
      id: "moeda",
      kicker: "Improviso · Moeda Cunhada",
      title: "O Disco da Moeda",
      card: "Legenda Numismática",
      sealGlyph: "☀",
      bgImg: "",
      bgColor: "#120c10",
      bgOpacity: "0",
      rimType: "pearls",
      outerStops: ["#ffe596", "#d6a03b", "#a8761c"],
      outerText: "#291603",
      outerStroke: "#fff4c6",
      innerStops: ["#9ca5ae", "#68727b", "#3d454c"],
      innerText: "#fff9e8",
      hubFill: "#1a1316",
      accent: "#ffe694",
      divider: "rgba(48,28,6,0.4)"
    }
  };

  function decodeBase64Utf8(raw) {
    if (!raw || typeof raw !== "string") return "";
    try {
      const cleaned = raw.trim().replace(/-/g, "+").replace(/_/g, "/");
      const bin = typeof atob === "function" ? atob(cleaned) : Buffer.from(cleaned, "base64").toString("binary");
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const txt = typeof TextDecoder === "function"
        ? new TextDecoder("utf-8").decode(bytes)
        : Buffer.from(bytes).toString("utf8");
      return txt.slice(0, 120);
    } catch {
      return "";
    }
  }

  function normalizePlain(str) {
    return str
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9 ,.?!:-]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
  }

  function shiftChar(ch, delta) {
    const idx = ALPHA.indexOf(ch);
    if (idx < 0) return ch;
    return ALPHA[(idx + ((delta % 26) + 26)) % 26];
  }

  function generateCifra(seed, nivel, rawMsg = "") {
    const rng = mulberry32(hashSeed(seed, `cifra:n${nivel}`));
    const decodedParam = decodeBase64Utf8(rawMsg);
    const plain = normalizePlain(decodedParam) || NEUTRAL_PHRASES[Math.floor(rng() * NEUTRAL_PHRASES.length)];
    const words = plain.split(" ");

    if (nivel === 1) {
      const shift = 3 + Math.floor(rng() * 21);
      const encoded = plain.split("").map(ch => shiftChar(ch, shift)).join("");
      return { nivel, plain, words, encoded, shift, wordShifts: words.map(() => shift), subMap: null, revealed: [] };
    }

    if (nivel === 2) {
      // Sorteia até nenhuma palavra cair no deslocamento 0 (sairia sem cifra e quebraria o passo constante)
      let baseShift, step, wordShifts;
      let tries = 0;
      do {
        baseShift = 2 + Math.floor(rng() * 22);
        step = 1 + Math.floor(rng() * 5);
        wordShifts = words.map((_, wi) => (baseShift + wi * step) % 26);
      } while (wordShifts.includes(0) && ++tries < 200);
      const encodedWords = words.map((w, wi) => w.split("").map(ch => shiftChar(ch, wordShifts[wi])).join(""));
      return { nivel, plain, words, encoded: encodedWords.join(" "), shift: baseShift, step, wordShifts, subMap: null, revealed: [] };
    }

    const perm = ALPHA.split("");
    for (let i = perm.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    for (let i = 0; i < 26; i++) {
      if (perm[i] === ALPHA[i]) {
        const swap = (i + 1) % 26;
        [perm[i], perm[swap]] = [perm[swap], perm[i]];
      }
    }
    const encMap = {};
    const decMap = {};
    for (let i = 0; i < 26; i++) {
      encMap[ALPHA[i]] = perm[i];
      decMap[perm[i]] = ALPHA[i];
    }
    const encoded = plain.split("").map(ch => encMap[ch] || ch).join("");

    const presentCipher = Array.from(new Set(encoded.split("").filter(ch => ALPHA.includes(ch))));
    for (let i = presentCipher.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [presentCipher[i], presentCipher[j]] = [presentCipher[j], presentCipher[i]];
    }
    const revealCount = Math.min(8, Math.max(1, presentCipher.length - 3));
    const revealed = presentCipher.slice(0, revealCount);
    return { nivel, plain, words, encoded, shift: 0, wordShifts: [], encMap, decMap, revealed, presentCipher };
  }

  function verifyCifra(d) {
    if (!d.plain || d.encoded === d.plain) return false;
    if (d.nivel === 1) {
      return d.encoded.split("").map(ch => shiftChar(ch, -d.shift)).join("") === d.plain;
    }
    if (d.nivel === 2) {
      return d.encoded.split(" ").map((w, wi) => w.split("").map(ch => shiftChar(ch, -d.wordShifts[wi])).join("")).join(" ") === d.plain;
    }
    return d.encoded.split("").map(ch => d.decMap[ch] || ch).join("") === d.plain;
  }

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
      const d = generateCifra(seed, nivel, "");
      const ok = verifyCifra(d);
      return { ok, sig: `${d.encoded.slice(0, 18)}:${d.shift}` };
    };
  }

  const svg = $("cif-svg");
  if (!svg) return;

  let cfg = CORE.getConfig(KEY);
  let data = null;
  let ringShift = 0;
  let userWordShifts = [];
  let activeWordIdx = 0;
  let userSub = {};
  let selectedCipher = "";
  let hintCount = 0;
  let won = false;
  let touches = 0;

  function decodedWordAt(wi) {
    const encW = data.encoded.split(" ")[wi] || "";
    const sh = data.nivel === 2 ? userWordShifts[wi] : ringShift;
    return encW.split("").map(ch => shiftChar(ch, -sh)).join("");
  }

  function currentDecodedText() {
    if (data.nivel === 1) {
      return data.encoded.split("").map(ch => shiftChar(ch, -ringShift)).join("");
    }
    if (data.nivel === 2) {
      const encW = data.encoded.split(" ");
      return encW.map((w, wi) => w.split("").map(ch => shiftChar(ch, -userWordShifts[wi])).join("")).join(" ");
    }
    return data.encoded.split("").map(ch => {
      if (!ALPHA.includes(ch)) return ch;
      return userSub[ch] || "·";
    }).join("");
  }

  function getHints() {
    if (data.nivel === 1) {
      return [
        "Em português, as letras mais repetidas numa frase quase sempre são A ou E. Veja a contagem na inscrição.",
        "Alinhe no visor superior (12h) a letra cifrada mais frequente (anel interno) sob o A ou o E (anel externo).",
        `Neste arranjo, o deslocamento correto do anel interno é +${data.shift} (A → ${ALPHA[data.shift]}).`
      ];
    }
    if (data.nivel === 2) {
      return [
        "Cada palavra usa um deslocamento diferente que cresce sempre no mesmo passo da esquerda para a direita.",
        "Toque na 1ª palavra na inscrição, encontre o deslocamento dela e teste somar o mesmo passo na palavra seguinte.",
        `Neste arranjo, a 1ª palavra tem deslocamento +${data.wordShifts[0]} e cada palavra seguinte soma +${data.step}.`
      ];
    }
    const unsolved = data.presentCipher.find(c => userSub[c] !== data.decMap[c]);
    return [
      "As 8 letras já reveladas formam pedaços de palavras comuns. Use o contexto e a frequência.",
      "Toque numa letra cifrada pendente e depois toque na letra correspondente no anel externo do disco.",
      unsolved
        ? `Neste arranjo, a letra cifrada "${unsolved}" corresponde à letra "${data.decMap[unsolved]}".`
        : "Todas as letras já estão no lugar certo — confirme a leitura!"
    ];
  }

  function renderDiscSVG() {
    svg.replaceChildren();
    const theme = THEMES[cfg.tema] || THEMES.carta;
    const defs = sv("defs", {}, svg);

    // Even radial illumination so ALL 26 letters around 360° have crisp, uniform legibility!
    const outG = sv("radialGradient", { id: "cif-out", cx: "50%", cy: "44%", r: "62%" }, defs);
    sv("stop", { offset: "0%", "stop-color": theme.outerStops[0] }, outG);
    sv("stop", { offset: "68%", "stop-color": theme.outerStops[1] }, outG);
    sv("stop", { offset: "100%", "stop-color": theme.outerStops[2] }, outG);

    const inG = sv("radialGradient", { id: "cif-in", cx: "50%", cy: "44%", r: "60%" }, defs);
    sv("stop", { offset: "0%", "stop-color": theme.innerStops[0] }, inG);
    sv("stop", { offset: "66%", "stop-color": theme.innerStops[1] }, inG);
    sv("stop", { offset: "100%", "stop-color": theme.innerStops[2] }, inG);

    const velvetG = sv("radialGradient", { id: "cif-velvet", cx: "50%", cy: "48%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#2b1922" }, velvetG);
    sv("stop", { offset: "65%", "stop-color": "#160d12" }, velvetG);
    sv("stop", { offset: "100%", "stop-color": "#090507" }, velvetG);

    const cx = 320, cy = 320;
    const activeShift = data.nivel === 2 ? userWordShifts[activeWordIdx] : ringShift;

    // 1. Theme-distinct disc backdrop!
    if (theme.id === "moeda") {
      // Deep numismatist velvet tray with ornate gilded corner filigree
      sv("rect", { x: 0, y: 0, width: 640, height: 640, fill: "url(#cif-velvet)" }, svg);
      sv("rect", { x: 16, y: 16, width: 608, height: 608, rx: 14, fill: "none", stroke: "#c99a3e", "stroke-width": "2.4" }, svg);
      sv("rect", { x: 25, y: 25, width: 590, height: 590, rx: 10, fill: "none", stroke: "rgba(242,208,128,0.34)", "stroke-width": "1.2", "stroke-dasharray": "6 5" }, svg);
      [[38, 38], [602, 38], [38, 602], [602, 602]].forEach(([kx, ky]) => {
        sv("circle", { cx: kx, cy: ky, r: 10, fill: "none", stroke: "#d4a448", "stroke-width": "1.6" }, svg);
        sv("circle", { cx: kx, cy: ky, r: 3.5, fill: "#ffe296" }, svg);
      });
    } else {
      sv("rect", { x: 0, y: 0, width: 640, height: 640, fill: theme.bgColor }, svg);
      sv("image", {
        href: theme.bgImg,
        x: 0, y: 0, width: 640, height: 640,
        preserveAspectRatio: "xMidYMid slice",
        opacity: theme.bgOpacity
      }, svg);
      if (theme.id === "parede") {
        // Cool damp stone masonry overlay so Parede clearly reads as carved stone wall
        sv("rect", { x: 0, y: 0, width: 640, height: 640, fill: "rgba(22,28,30,0.44)" }, svg);
        sv("rect", { x: 12, y: 12, width: 616, height: 616, rx: 8, fill: "none", stroke: "rgba(186,196,192,0.38)", "stroke-width": "2" }, svg);
      }
    }

    // Strong grounded cast shadow beneath the physical disc
    sv("circle", { cx: cx + 4, cy: cy + 10, r: 288, fill: "rgba(0,0,0,0.62)" }, svg);

    // 2. Sculpted Tactile Perimeter Rim (gears for Carta, carved stone notches for Parede, beaded Greek coin pearls for Moeda!)
    const rimG = sv("g", {}, svg);
    if (theme.rimType === "gears") {
      // 52 machined bronze knurling gear teeth
      for (let t = 0; t < 52; t++) {
        const a = (t * 360) / 52;
        sv("rect", {
          x: cx - 5, y: cy - 294, width: 10, height: 14, rx: 2,
          fill: "#c28e42", stroke: "#3b2208", "stroke-width": "1",
          transform: `rotate(${a.toFixed(1)} ${cx} ${cy})`
        }, rimG);
      }
    } else if (theme.rimType === "notches") {
      // 26 deep chiseled stone wheel notches
      for (let t = 0; t < 26; t++) {
        const a = (t * 360) / 26;
        sv("rect", {
          x: cx - 9, y: cy - 294, width: 18, height: 14, rx: 3,
          fill: "#888a82", stroke: "#262a2a", "stroke-width": "1.3",
          transform: `rotate(${a.toFixed(1)} ${cx} ${cy})`
        }, rimG);
      }
    } else {
      // 60 ancient Greek coin beaded gold pearls around rim!
      sv("circle", { cx, cy, r: 292, fill: "#9e701c", stroke: "#ffe8a0", "stroke-width": "2" }, rimG);
      for (let t = 0; t < 60; t++) {
        const rad = (t * 2 * Math.PI) / 60;
        sv("circle", {
          cx: cx + Math.cos(rad) * 286,
          cy: cy + Math.sin(rad) * 286,
          r: 4.1,
          fill: "#ffe9a6", stroke: "#5c3b08", "stroke-width": "0.9"
        }, rimG);
      }
    }

    // 3. Outer Fixed Ring (Plaintext A..Z) + Metallic/Stone Bevel
    sv("circle", { cx, cy, r: 280, fill: "url(#cif-out)", stroke: theme.accent, "stroke-width": "2.6" }, svg);
    sv("circle", { cx, cy, r: 274, fill: "none", stroke: "rgba(255,255,255,0.22)", "stroke-width": "1.4" }, svg);

    // 4. Inner Rotating Ring (Ciphertext A..Z) with tactile grip notches
    const innerRingG = sv("g", { id: "cif-inner-ring", style: "cursor:grab" }, svg);
    sv("circle", { cx, cy, r: 220, fill: "url(#cif-in)", stroke: theme.accent, "stroke-width": "3" }, innerRingG);
    sv("circle", { cx, cy, r: 214, fill: "none", stroke: "rgba(0,0,0,0.42)", "stroke-width": "2" }, innerRingG);
    sv("circle", { cx, cy, r: 158, fill: theme.hubFill, stroke: theme.accent, "stroke-width": "2.6" }, innerRingG);

    // 26 radial sectors & crisp high-contrast letters around 360°
    for (let i = 0; i < 26; i++) {
      const ang = (i * 360) / 26 - 90;
      const rad = (ang * Math.PI) / 180;
      const sepRad = (((i - 0.5) * 360) / 26 - 90) * (Math.PI / 180);

      // Outer & inner sector dividers
      sv("line", {
        x1: cx + Math.cos(sepRad) * 220, y1: cy + Math.sin(sepRad) * 220,
        x2: cx + Math.cos(sepRad) * 278, y2: cy + Math.sin(sepRad) * 278,
        stroke: theme.divider, "stroke-width": "1.2"
      }, svg);
      sv("line", {
        x1: cx + Math.cos(sepRad) * 158, y1: cy + Math.sin(sepRad) * 158,
        x2: cx + Math.cos(sepRad) * 218, y2: cy + Math.sin(sepRad) * 218,
        stroke: "rgba(255,255,255,0.12)", "stroke-width": "1"
      }, innerRingG);

      // Outer plain letter (high-contrast stroke+fill -> ZERO fading in dark quadrant!)
      const ox = cx + Math.cos(rad) * 250;
      const oy = cy + Math.sin(rad) * 250;
      const tOut = sv("text", {
        x: ox, y: oy + 7,
        "text-anchor": "middle",
        fill: i === 0 ? "#ffffff" : theme.outerText,
        stroke: i === 0 ? "#241304" : theme.outerStroke,
        "stroke-width": i === 0 ? "4.2" : "3.2",
        "stroke-linejoin": "round",
        "paint-order": "stroke fill",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "21",
        "font-weight": "700",
        style: data.nivel === 3 ? "cursor:pointer" : "pointer-events:none"
      }, svg);
      tOut.textContent = ALPHA[i];
      if (data.nivel === 3) {
        tOut.addEventListener("click", () => assignSubLetter(ALPHA[i]));
      }

      // Inner cipher letter rotated by activeShift
      const innerChar = ALPHA[(i + activeShift) % 26];
      const ix = cx + Math.cos(rad) * 189;
      const iy = cy + Math.sin(rad) * 189;
      const isHighlight = (data.nivel !== 3 && i === 0) || (data.nivel === 3 && innerChar === selectedCipher);
      if (isHighlight) {
        sv("circle", { cx: ix, cy: iy, r: 18, fill: "rgba(255,222,126,0.28)", stroke: theme.accent, "stroke-width": "2" }, innerRingG);
      }
      const tIn = sv("text", {
        x: ix, y: iy + 7,
        "text-anchor": "middle",
        fill: isHighlight ? "#fffbe0" : theme.innerText,
        stroke: "#100c08",
        "stroke-width": "3",
        "stroke-linejoin": "round",
        "paint-order": "stroke fill",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "19.5",
        "font-weight": "700",
        style: "cursor:pointer"
      }, innerRingG);
      tIn.textContent = innerChar;
      tIn.addEventListener("click", e => {
        e.stopPropagation();
        if (data.nivel === 3) {
          if (data.presentCipher.includes(innerChar)) {
            selectedCipher = innerChar;
            foley.ratchetClick();
            renderAll();
          }
        } else {
          stepShift(1);
        }
      });
    }

    // 5. Sculpted 12 o'clock Brass/Iron/Gold Alignment Visor Window framing A -> X!
    const visorG = sv("g", { "pointer-events": "none" }, svg);
    sv("rect", {
      x: cx - 26, y: 40, width: 52, height: 122, rx: 10,
      fill: "rgba(255,226,144,0.12)", stroke: theme.accent, "stroke-width": "2.8"
    }, visorG);
    // Top jewel pointer clasp
    sv("polygon", {
      points: `${cx},24 ${cx - 12},42 ${cx + 12},42`,
      fill: theme.accent, stroke: "#2b1806", "stroke-width": "1.6"
    }, visorG);

    // 6. Center Medallion Hub (with theme ornament + LIVE ACTIVE WORD PREVIEW!)
    sv("circle", { cx, cy, r: 146, fill: "none", stroke: "rgba(255,230,175,0.2)", "stroke-width": "1.2", "stroke-dasharray": theme.id === "moeda" ? "4 4" : "none" }, svg);
    if (theme.id === "moeda") {
      // Subtle engraved numismatic laurel arcs in hub
      sv("path", { d: "M 204 358 Q 186 320 204 282", fill: "none", stroke: "rgba(255,224,142,0.42)", "stroke-width": "3", "stroke-linecap": "round" }, svg);
      sv("path", { d: "M 436 358 Q 454 320 436 282", fill: "none", stroke: "rgba(255,224,142,0.42)", "stroke-width": "3", "stroke-linecap": "round" }, svg);
    }

    const lbl1 = sv("text", { x: cx, y: cy - 54, "text-anchor": "middle", fill: "#c9bda5", "font-family": "Marcellus,Georgia,serif", "font-size": "15", "letter-spacing": "1.8" }, svg);
    lbl1.textContent = data.nivel === 3 ? "SUBSTITUIÇÃO" : (data.nivel === 2 ? `PALAVRA ${activeWordIdx + 1} DE ${data.words.length}` : "DESLOCAMENTO");

    const lbl2 = sv("text", { x: cx, y: cy - 4, "text-anchor": "middle", fill: "#fff3cf", "font-family": "Marcellus,Georgia,serif", "font-size": "46", "font-weight": "700" }, svg);
    lbl2.textContent = data.nivel === 3
      ? (selectedCipher ? `${selectedCipher} → ${userSub[selectedCipher] || "?"}` : "TOQUE")
      : `A → ${ALPHA[activeShift]}`;

    // Live active word pill right inside the hub so you see decoding instantaneously while turning!
    if (data.nivel === 2) {
      const liveW = decodedWordAt(activeWordIdx);
      sv("rect", { x: cx - 102, y: cy + 16, width: 204, height: 36, rx: 7, fill: "rgba(255,224,142,0.12)", stroke: "rgba(255,224,142,0.42)", "stroke-width": "1.3" }, svg);
      const lblW = sv("text", { x: cx, y: cy + 40, "text-anchor": "middle", fill: theme.accent, "font-family": "Marcellus,Georgia,serif", "font-size": liveW.length > 10 ? "16" : "21", "font-weight": "700", "letter-spacing": "1.2" }, svg);
      lblW.textContent = liveW;
    }

    const lbl3 = sv("text", { x: cx, y: cy + 78, "text-anchor": "middle", fill: "#d9b471", "font-family": "Marcellus,Georgia,serif", "font-size": "15" }, svg);
    lbl3.textContent = data.nivel === 3 ? `${Object.keys(userSub).length}/${data.presentCipher.length} letras` : `passo +${activeShift}`;

    // Direct pointer/touch drag rotation on the inner ring!
    let dragStartAng = null;
    let accumDeg = 0;
    const pointerAngle = e => {
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * 640 - cx;
      const py = ((e.clientY - r.top) / r.height) * 640 - cy;
      return Math.atan2(py, px) * (180 / Math.PI);
    };
    innerRingG.addEventListener("pointerdown", e => {
      if (data.nivel === 3 || won) return;
      dragStartAng = pointerAngle(e);
      accumDeg = 0;
      try { innerRingG.setPointerCapture(e.pointerId); } catch {}
    });
    innerRingG.addEventListener("pointermove", e => {
      if (dragStartAng === null) return;
      const cur = pointerAngle(e);
      let d = cur - dragStartAng;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      dragStartAng = cur;
      accumDeg += d;
      const stepDeg = 360 / 26;
      if (Math.abs(accumDeg) >= stepDeg) {
        const steps = Math.trunc(accumDeg / stepDeg);
        accumDeg -= steps * stepDeg;
        stepShift(-steps);
      }
    });
    const endDrag = () => { dragStartAng = null; };
    innerRingG.addEventListener("pointerup", endDrag);
    innerRingG.addEventListener("pointercancel", endDrag);
  }

  function assignSubLetter(plainLetter) {
    if (won || data.nivel !== 3 || !selectedCipher) return;
    if (data.revealed.includes(selectedCipher)) return;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
    userSub[selectedCipher] = plainLetter;
    foley.bronzeClink(1.1);
    const nextUn = data.presentCipher.find(c => !userSub[c]);
    if (nextUn) selectedCipher = nextUn;
    renderAll();
  }

  function stepShift(delta) {
    if (won) return;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
    foley.ratchetClick();
    if (data.nivel === 1) {
      ringShift = (ringShift + delta + 26) % 26;
    } else if (data.nivel === 2) {
      userWordShifts[activeWordIdx] = (userWordShifts[activeWordIdx] + delta + 26) % 26;
    } else if (data.nivel === 3 && selectedCipher && !data.revealed.includes(selectedCipher)) {
      const cur = userSub[selectedCipher] || "A";
      const idx = (ALPHA.indexOf(cur) + delta + 26) % 26;
      userSub[selectedCipher] = ALPHA[idx];
    }
    renderAll();
  }

  function renderPanelUI() {
    const theme = THEMES[cfg.tema] || THEMES.carta;
    const folio = $("cif-folio");
    const sealEl = $("cif-seal");
    const phraseEl = $("cif-phrase");
    const subPanel = $("cif-sub-panel");
    const freqEl = $("cif-freq");
    const ringLbl = $("cif-ring-lbl");
    const statEl = $("cif-stat");

    if (folio) folio.className = `cif-tablet t-${theme.id}`;
    if (sealEl) sealEl.textContent = theme.sealGlyph;

    // SINGLE CLEAN INTERACTIVE INSCRIPTION (ALL via textContent — 100% XSS-safe for ?msg=!)
    if (phraseEl) {
      phraseEl.replaceChildren();
      if (data.nivel === 2) {
        const encWords = data.encoded.split(" ");
        encWords.forEach((ew, wi) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.id = `cif-word-${wi}`;
          btn.className = "cif-word" + (wi === activeWordIdx ? " active" : "");
          btn.setAttribute("aria-pressed", String(wi === activeWordIdx));
          const st = document.createElement("strong");
          st.textContent = decodedWordAt(wi);
          const sm = document.createElement("small");
          sm.textContent = `${ew} · +${userWordShifts[wi]}`;
          btn.append(st, sm);
          btn.addEventListener("click", () => {
            activeWordIdx = wi;
            foley.ratchetClick();
            renderAll();
          });
          phraseEl.appendChild(btn);
        });
      } else {
        const box = document.createElement("div");
        box.style.width = "100%";
        const live = document.createElement("div");
        live.className = "cif-plain-live";
        live.textContent = currentDecodedText();
        const sub = document.createElement("div");
        sub.className = "cif-cipher-sub";
        sub.textContent = `Cifrado: ${data.encoded}`;
        box.append(live, sub);
        phraseEl.appendChild(box);
      }
    }

    if (subPanel) {
      subPanel.hidden = data.nivel !== 3;
      subPanel.replaceChildren();
      if (data.nivel === 3) {
        const lbl = h("div", { style: "font-family:Marcellus,Georgia,serif;font-size:12.5px;margin-bottom:6px;opacity:.9" }, "Toque numa letra cifrada e associe no anel externo:");
        subPanel.appendChild(lbl);
        const grid = h("div", { style: "display:flex;flex-wrap:wrap;gap:6px" });
        data.presentCipher.forEach(c => {
          const isRev = data.revealed.includes(c);
          const isSel = c === selectedCipher;
          const b = document.createElement("button");
          b.type = "button";
          b.className = "cif-word" + (isSel ? " active" : "");
          b.style.minHeight = "38px";
          b.style.padding = "3px 8px";
          b.style.opacity = isRev ? "0.7" : "1";
          const st = document.createElement("strong");
          st.style.fontSize = "14px";
          st.textContent = `${c}→${userSub[c] || "?"}${isRev ? "✓" : ""}`;
          b.appendChild(st);
          b.addEventListener("click", () => { if (!isRev) { selectedCipher = c; foley.ratchetClick(); renderAll(); } });
          grid.appendChild(b);
        });
        subPanel.appendChild(grid);
      }
    }

    if (freqEl) {
      freqEl.replaceChildren();
      const counts = {};
      for (const ch of data.encoded) if (ALPHA.includes(ch)) counts[ch] = (counts[ch] || 0) + 1;
      const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
      const lead = document.createElement("strong");
      lead.textContent = "Mais frequentes:";
      freqEl.appendChild(lead);
      top.forEach(([ch, n]) => {
        const sp = document.createElement("span");
        sp.textContent = `${ch} (${n}×)`;
        freqEl.appendChild(sp);
      });
    }

    const activeShift = data.nivel === 2 ? userWordShifts[activeWordIdx] : ringShift;
    if (ringLbl) {
      ringLbl.textContent = data.nivel === 3
        ? (selectedCipher ? `Letra ${selectedCipher} → ${userSub[selectedCipher] || "?"}` : "Selecione uma letra")
        : `Anel (A → ${ALPHA[activeShift]} · +${activeShift})`;
    }
    if (statEl) {
      statEl.textContent = data.nivel === 3
        ? `Letras: ${Object.keys(userSub).length}/${data.presentCipher.length}`
        : `Deslocamento: +${activeShift}`;
    }
  }

  function renderAll() {
    renderDiscSVG();
    renderPanelUI();
  }

  function checkSolution() {
    if (won) return;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
    const decoded = currentDecodedText();
    if (decoded === data.plain) {
      won = true;
      CORE.markSolved(KEY);
      CORE.setStatus("cif-status", "ok", "Mensagem decifrada com exatidão!");
      CORE.renderVictory(
        "cif-victory", KEY,
        "Cifra Decifrada!",
        `Leitura confirmada: "${data.plain}".`,
        () => resetPuzzle(),
        { touches, hints: hintCount }
      );
    } else {
      foley.stoneThud();
      CORE.setStatus("cif-status", "err", "A leitura ainda não corresponde ao texto original. Confira as letras mais frequentes (A e E) e ajuste o anel.");
    }
  }

  function resetPuzzle() {
    cfg = CORE.getConfig(KEY);
    const theme = THEMES[cfg.tema] || THEMES.carta;
    data = generateCifra(cfg.seed, cfg.nivel, cfg.msg || "");
    ringShift = 0;
    userWordShifts = data.words.map(() => 0);
    activeWordIdx = 0;
    userSub = {};
    if (data.nivel === 3) {
      data.revealed.forEach(c => { userSub[c] = data.decMap[c]; });
      selectedCipher = data.presentCipher.find(c => !userSub[c]) || "";
    } else {
      selectedCipher = "";
    }
    won = false;
    touches = 0;
    hintCount = cfg.dica ? 1 : 0;
    CORE.resetPuzzleStats(KEY);
    CORE.setPuzzleStats(KEY, { touches: 0, hints: hintCount });
    const v = $("cif-victory"); if (v) v.hidden = true;
    const k = $("cif-kicker"); if (k) k.textContent = theme.kicker;
    const t = $("t-cifra"); if (t) t.textContent = theme.title;
    const ct = $("cif-card-title"); if (ct) ct.textContent = theme.card;
    const br = $("cif-brief");
    if (br) {
      br.textContent = data.nivel === 1
        ? "Gire o anel interno até as letras trocadas revelarem a mensagem original."
        : (data.nivel === 2
          ? "O deslocamento muda a cada palavra! Toque em cada palavra na inscrição e gire o anel até a frase fazer sentido."
          : "Substituição de letras com 8 já reveladas. Toque numa letra cifrada e associe a letra correta no anel externo.");
    }
    CORE.renderHints("cif-hints", "cif-hint", getHints(), hintCount);
    CORE.setStatus("cif-status", "info", "Observe as letras mais frequentes e gire o anel interno até a palavra ganhar sentido.");
    renderAll();
  }

  $("cif-ccw")?.addEventListener("click", () => stepShift(-1));
  $("cif-cw")?.addEventListener("click", () => stepShift(1));
  $("cif-check")?.addEventListener("click", checkSolution);
  $("cif-hint")?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.renderHints("cif-hints", "cif-hint", list, hintCount);
    }
  });
  $("cif-reset")?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
})();
