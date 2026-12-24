/* ============================================================================
   OS TRABALHOS DE ÍCARO — OBELISCO-CLASS DESKTOP WORKSPACE ENGINE (V3)
   1. Rail Lateral + Topbar Contextual (.vbar)
   2. Mapa Cartográfico Interativo (Zoom, Pan, De-colisão de Rótulos + Inspector de Cidades)
   3. Árvore Genealógica Real Interativa (Casa Titanus: pais → filhos, casais, linhagem)
   4. Quadro de Pistas (Curvas Bezier + etiquetas opacas anti-colisão + Auto-organizar)
   5. Documentos (Filtros por tipo + vitrine sem recortes)
   6. Conhecidos (Busca ao vivo + contadores) & Crônica / Almanaque (Índice lateral)
   * Preserva 100% do Supabase e não adiciona organização de ficha de personagem.
   ============================================================================ */
(() => {
  "use strict";
  const root = document.documentElement;
  const KEY = "codex-theme";
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (_) {}
  root.setAttribute("data-theme", saved === "light" ? "light" : "dark");

  const NS = "http://www.w3.org/2000/svg";
  const GI = (name, cls = "gi") => `<svg class="${cls}" aria-hidden="true"><use href="#gi-${name}"/></svg>`;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const linkOk = u => (/^https:\/\//.test(u || "") ? u : "");
  const imgOk = u => (/^(\/_blob\/[a-f0-9]+|\.\/assets\/[a-z0-9._\/-]+)$/i.test(u || "") ? u : "");

  /* 1. Atmosfera Obelisco: poeira/cinzas sutis flutuando */
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches && !document.getElementById("cx-amb")) {
    const cv = document.createElement("canvas");
    cv.id = "cx-amb";
    cv.setAttribute("aria-hidden", "true");
    document.body.prepend(cv);
    const ctx = cv.getContext("2d");
    let W = 0, H = 0, raf = 0;
    const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
    resize(); addEventListener("resize", resize);
    const motes = Array.from({ length: 24 }, () => ({
      x: Math.random() * innerWidth,
      y: Math.random() * innerHeight,
      r: 0.8 + Math.random() * 1.4,
      p: Math.random() * 6.28,
      s: 0.14 + Math.random() * 0.22
    }));
    const loop = () => {
      if (document.hidden) { raf = 0; return; }
      ctx.clearRect(0, 0, W, H);
      for (const m of motes) {
        m.p += 0.011;
        m.y -= m.s;
        m.x += Math.sin(m.p) * 0.22;
        if (m.y < -8) { m.y = H + 8; m.x = Math.random() * W; }
        const a = 0.08 + 0.18 * Math.abs(Math.sin(m.p));
        ctx.fillStyle = `rgba(236, 229, 212, ${a.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.283); ctx.fill();
      }
      raf = requestAnimationFrame(loop);
    };
    const start = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(loop); };
    document.addEventListener("visibilitychange", start);
    start();
  }

  /* ==========================================================================
     2. OBELISCO DESKTOP SHELL: LEFT ICON RAIL + CONTEXTUAL 58px TOPBAR
     ========================================================================== */
  const NAV_ITEMS = [
    { v: "agora",      label: "Início · Mesa",   icon: "campfire", group: 0 },
    { v: "mapa",       label: "Carta Náutica",   icon: "map",      group: 0 },
    { v: "familia",    label: "Árvore Genealógica", icon: "family", group: 0 },
    { v: "pistas",     label: "Quadro de Pistas", icon: "magnify", group: 0 },
    { v: "documentos", label: "Documentos",      icon: "seal",     group: 0 },
    { v: "conhecidos", label: "Conhecidos",      icon: "village",  group: 1 },
    { v: "cronica",    label: "Crônica",         icon: "quill",    group: 1 },
    { v: "calendario", label: "Calendário",      icon: "calendar", group: 1 },
    { v: "almanaque",  label: "Almanaque & Acervo", icon: "book",  group: 1 },
    { v: "ficha",      label: "Ficha de Ícaro",  icon: "helmet",   group: 2 }
  ];

  const topWrap = document.querySelector("#top .wrap");
  const h1 = topWrap && topWrap.querySelector("h1");
  const sub = document.getElementById("where");
  const mn = document.getElementById("mn");
  const nvb = document.getElementById("nvb");
  const srb = document.getElementById("srb");
  const tabs = document.getElementById("tabs");

  if (mn) { const b = mn.querySelector("b"); if (b) b.innerHTML = GI("music"); }

  const themeBtn = document.createElement("button");
  themeBtn.type = "button";
  themeBtn.id = "cx-theme";
  const paintTheme = () => {
    const dark = root.getAttribute("data-theme") !== "light";
    themeBtn.innerHTML = GI(dark ? "sun" : "moon") + "<span>" + (dark ? "Claro" : "Escuro") + "</span>";
    themeBtn.title = dark ? "Alternar para tema claro" : "Alternar para tema escuro";
  };
  themeBtn.addEventListener("click", () => {
    const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem(KEY, next); } catch (_) {}
    paintTheme();
  });
  paintTheme();

  let crumbEl = null;
  let liveWhereEl = null;

  if (topWrap && h1) {
    const row = document.createElement("div");
    row.className = "cx-head-row";

    const idBox = document.createElement("div");
    idBox.className = "cx-head-id";
    h1.textContent = "OS TRABALHOS DE ÍCARO";
    idBox.appendChild(h1);
    if (sub) idBox.appendChild(sub);

    const sep = document.createElement("span");
    sep.className = "ob-vbar-sep";
    crumbEl = document.createElement("span");
    crumbEl.id = "ob-view-crumb";
    crumbEl.textContent = "INÍCIO";

    liveWhereEl = document.createElement("span");
    liveWhereEl.id = "ob-live-where";
    liveWhereEl.textContent = "Península da Mani";

    idBox.append(sep, crumbEl, liveWhereEl);

    const actions = document.createElement("div");
    actions.id = "cx-top-actions";
    if (srb) actions.appendChild(srb);
    if (mn) actions.appendChild(mn);
    if (nvb) actions.appendChild(nvb);
    actions.appendChild(themeBtn);

    row.append(idBox, actions);
    topWrap.prepend(row);
  }

  // Build Left Icon Rail
  const rail = document.createElement("aside");
  rail.id = "ob-rail";
  rail.setAttribute("aria-label", "Navegação principal");
  const brandBtn = document.createElement("button");
  brandBtn.type = "button";
  brandBtn.className = "ob-brand";
  brandBtn.title = "Início — Os Trabalhos de Ícaro";
  brandBtn.innerHTML = '<img src="./assets/crest-icaro.jpg" alt="Brasão de Ícaro">';
  brandBtn.onclick = () => clickTab("agora");
  rail.appendChild(brandBtn);

  const navBox = document.createElement("div");
  navBox.className = "ob-nav";
  let lastGroup = 0;
  NAV_ITEMS.forEach(item => {
    if (item.group !== lastGroup) {
      const sp = document.createElement("div");
      sp.className = "ob-sep";
      navBox.appendChild(sp);
      lastGroup = item.group;
    }
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ob-btn";
    b.dataset.v = item.v;
    b.setAttribute("aria-label", item.label);
    b.innerHTML = `${GI(item.icon)}<span class="ob-dot" data-dot="${item.v}"></span><span class="ob-tip">${esc(item.label)}</span>`;
    b.onclick = () => clickTab(item.v);
    navBox.appendChild(b);
  });
  rail.appendChild(navBox);

  const footBox = document.createElement("div");
  footBox.className = "ob-foot";
  const diceBtn = document.createElement("button");
  diceBtn.type = "button"; diceBtn.className = "ob-btn";
  diceBtn.innerHTML = `${GI("d20")}<span class="ob-tip">Bandeja de Dados</span>`;
  diceBtn.onclick = () => document.getElementById("dt-fab")?.click();
  const msgBtn = document.createElement("button");
  msgBtn.type = "button"; msgBtn.className = "ob-btn";
  msgBtn.innerHTML = `${GI("scroll")}<span class="ob-tip">Falar com o Mestre</span>`;
  msgBtn.onclick = () => document.getElementById("ms-fab")?.click();
  footBox.append(diceBtn, msgBtn);
  rail.appendChild(footBox);
  document.body.prepend(rail);

  function clickTab(v) {
    const orig = tabs && tabs.querySelector(`button[data-v="${v}"]`);
    if (orig) orig.click();
    scrollTo({ top: 0, behavior: "instant" });
  }

  /* Detector automático de imagens com fundo branco/creme claro para aplicar acabamento escuro de estúdio Obelisco */
  function treatLightArt(img, wrapForKnown = false) {
    if (!img) return;
    if (wrapForKnown && img.parentElement && img.parentElement.classList.contains("kc") && !img.parentElement.querySelector(".ob-kc-frame")) {
      const fr = document.createElement("div");
      fr.className = "ob-kc-frame";
      img.parentNode.insertBefore(fr, img);
      fr.appendChild(img);
    }
    if (img.dataset.obTreated) return;
    const run = () => {
      if (img.dataset.obTreated || !img.naturalWidth) return;
      img.dataset.obTreated = "1";
      try {
        const c = document.createElement("canvas");
        c.width = 8; c.height = 8;
        const g = c.getContext("2d", { willReadFrequently: true });
        g.drawImage(img, 0, 0, 8, 8);
        const d = g.getImageData(0, 0, 8, 8).data;
        const corners = [0, 7, 1, 6, 8, 15, 56, 63];
        const topCorners = [0, 7, 1, 6];
        let sum = 0, topSum = 0;
        corners.forEach(idx => { const p = idx * 4; sum += (d[p] + d[p + 1] + d[p + 2]) / 3; });
        topCorners.forEach(idx => { const p = idx * 4; topSum += (d[p] + d[p + 1] + d[p + 2]) / 3; });
        if (sum / corners.length > 168 || topSum / topCorners.length > 176) {
          img.classList.add("ob-light-art");
          const p = img.parentElement;
          if (p) {
            if (p.classList.contains("ob-tree-node")) {
              /* Avatar circular 46px da árvore: não sobrescreve position:absolute/display:flex do nó */
            } else if (p.classList.contains("ob-kc-frame")) p.classList.add("is-light");
            else if (p.classList.contains("pc")) {
              const wrap = document.createElement("div");
              wrap.className = "ob-art-wrap is-light";
              wrap.style.cssText = "margin:7px 0 6px;border-radius:7px;";
              img.style.margin = "0";
              p.insertBefore(wrap, img);
              wrap.appendChild(img);
            } else {
              p.classList.add("ob-art-wrap", "is-light");
            }
          }
        }
      } catch (_) {}
    };
    if (img.complete && img.naturalWidth) run();
    else img.addEventListener("load", run, { once: true });
  }

  let lastSyncedView = null;
  function syncRailAndCrumb() {
    const activeSec = document.querySelector("main .view.on");
    const curV = activeSec ? activeSec.id.replace(/^v-/, "") : "agora";
    const viewChanged = curV !== lastSyncedView;
    lastSyncedView = curV;
    const meta = NAV_ITEMS.find(x => x.v === curV);
    if (crumbEl) crumbEl.textContent = meta ? meta.label : curV;
    rail.querySelectorAll(".ob-btn[data-v]").forEach(b => {
      const on = b.dataset.v === curV;
      b.setAttribute("aria-selected", String(on));
      b.classList.toggle("ob-active", on);
    });
    void rail.offsetHeight;
    const docNb = tabs && tabs.querySelector('[data-v="documentos"] .nb');
    const docDot = rail.querySelector('[data-dot="documentos"]');
    if (docDot) docDot.classList.toggle("on", !!(docNb && docNb.textContent.trim()));
    if (viewChanged) {
      if (curV === "mapa") setTimeout(() => window.__obMapFit?.(), 30);
      if (curV === "familia") setTimeout(() => window.__obFamFit?.(), 30);
      if (curV === "pistas") {
        boardUserMoved = false;
        setTimeout(() => { spreadAndEnhanceClues(); fitSpreadClues(); }, 40);
        setTimeout(() => { if (!boardUserMoved) { spreadAndEnhanceClues(); fitSpreadClues(); } }, 220);
      }
    }
  }
  if (window.MutationObserver) {
    const viewObs = new MutationObserver(syncRailAndCrumb);
    document.querySelectorAll("main > section.view").forEach(sec => {
      viewObs.observe(sec, { attributes: true, attributeFilter: ["class"] });
    });
  }
  if (tabs) {
    tabs.addEventListener("click", () => setTimeout(syncRailAndCrumb, 0));
    if (window.MutationObserver) {
      new MutationObserver(syncRailAndCrumb).observe(tabs, { attributes: true, subtree: true, childList: true });
    }
  }
  addEventListener("hashchange", () => setTimeout(syncRailAndCrumb, 20));
  setTimeout(syncRailAndCrumb, 40);

  /* Relocar links soltos (.cad-l) para o Acervo no Almanaque */
  const strayLinks = [...document.querySelectorAll("body > a.cad-l")];
  const companionLinks = strayLinks.map(a => {
    const raw = a.textContent.replace(/→\s*$/, "").trim();
    const [title, desc] = raw.split(/:\s*/);
    return { href: a.getAttribute("href"), title: title || raw, desc: desc || "" };
  });
  companionLinks.push({ href: "./puzzles-teste.html", title: "Oficina de Puzzles", desc: "Artefatos interativos da mesa" });
  strayLinks.forEach(a => a.remove());

  const famMut = document.querySelector("#v-familia > p.mut");
  if (famMut && /Bellacord/i.test(famMut.textContent)) famMut.remove();

  /* ==========================================================================
     3. HERO AGORA (ESTILO OBELISCO INÍCIO) + CABEÇALHOS EDITORIAIS
     ========================================================================== */
  const ag = document.getElementById("v-agora");
  if (ag && !document.getElementById("cx-hero")) {
    const hero = document.createElement("section");
    hero.id = "cx-hero";
    hero.innerHTML =
      '<img class="cx-hero-bg" src="./assets/hero-mani.jpg" alt="" decoding="async">' +
      '<div class="cx-hero-in">' +
        '<span class="cx-hero-eyebrow"><i class="ob-live-dot"></i><span>CAMPANHA ATIVA · MANI · MAR EGEU</span></span>' +
        '<h2>Os Trabalhos de Ícaro</h2>' +
        '<p id="cx-hero-sub">Torres de pedra, bronze verdete e mar noturno.</p>' +
        '<div class="cx-hero-btns">' +
          `<button type="button" class="cx-torn-btn" id="cx-h-dice">${GI("d20")}<span>Rolar d20 na Mesa</span></button>` +
          `<button type="button" class="cx-sec" id="cx-h-msg">${GI("scroll")}<span>Falar com o Mestre</span></button>` +
        '</div>' +
      '</div>' +
      '<div class="ob-quick-rail">' +
        `<button type="button" class="ob-qcard" data-jump="mapa"><b>${GI("map")}Mapa</b><small>Carta interativa da Mani</small></button>` +
        `<button type="button" class="ob-qcard" data-jump="familia"><b>${GI("family")}Família</b><small>Árvore da Casa Titanus</small></button>` +
        `<button type="button" class="ob-qcard" data-jump="pistas"><b>${GI("magnify")}Pistas</b><small>Quadro de investigação</small></button>` +
        `<button type="button" class="ob-qcard" data-jump="documentos"><b>${GI("seal")}Arquivos</b><small>Cartas, bilhetes e selos</small></button>` +
      '</div>';
    ag.prepend(hero);
    hero.querySelector("#cx-h-dice").onclick = () => document.getElementById("dt-fab")?.click();
    hero.querySelector("#cx-h-msg").onclick = () => document.getElementById("ms-fab")?.click();
    hero.querySelectorAll("[data-jump]").forEach(b => b.onclick = () => clickTab(b.dataset.jump));

    const syncWhere = () => {
      const el = document.getElementById("cx-hero-sub");
      if (!sub) return;
      const t = (sub.textContent || "").trim();
      const clean = (!t || /Carregando/.test(t)) ? "Peloponeso · Códice da Campanha" : t;
      if (el) el.textContent = clean;
      if (liveWhereEl) liveWhereEl.textContent = clean;
    };
    syncWhere();
    if (sub && window.MutationObserver) {
      new MutationObserver(syncWhere).observe(sub, { childList: true, characterData: true, subtree: true });
    }
  }

  // Card icons on Agora
  const scen = document.getElementById("scen");
  const scnCard = scen && scen.closest(".card");
  if (scnCard && !scnCard.querySelector(".cx-card-art")) {
    scnCard.classList.add("ag-scn");
    const art = document.createElement("div");
    art.className = "cx-card-art";
    art.innerHTML = '<img src="./assets/card-cenario.jpg" alt="" decoding="async"><span>Mesa &amp; Ambiente</span>';
    scnCard.prepend(art);
  }
  const pvc = document.getElementById("pvc");
  if (pvc && !pvc.querySelector(".cx-icaro-av")) {
    const h2 = pvc.querySelector(":scope > h2");
    if (h2) {
      const av = document.createElement("img");
      av.src = "./assets/portrait-icaro.jpg"; av.alt = "Ícaro"; av.className = "cx-icaro-av";
      h2.prepend(av);
    }
  }

  // Clean Obelisco Section Headers on secondary tabs
  const SEC_HEADS = [
    ["v-ficha",      "HERÓI & ESTADO",     "Ficha de Ícaro",       "Vitalidade, recursos e anotações de viagem."],
    ["v-cronica",    "MEMÓRIA DA JORNADA", "Crônica da Campanha",  "Os acontecimentos registrados ao longo das sessões."],
    ["v-conhecidos", "ROSTOS & RUMORES",   "Conhecidos",           "Pessoas, lugares e criaturas que cruzaram o caminho de Ícaro."],
    ["v-pistas",     "INVESTIGAÇÃO",       "Quadro de Pistas",     "Arraste cartas, siga as conexões e abra cada registro."],
    ["v-documentos", "ARQUIVOS & SELOS",   "Documentos",           "Cartas lacradas, bilhetes, jornais e provas guardadas por Ícaro."],
    ["v-almanaque",  "SABER DO EGEU",      "Almanaque & Acervo",   "O mundo, os costumes de Mani e os cadernos de referência."]
  ];
  SEC_HEADS.forEach(([id, k, title, desc]) => {
    const sec = document.getElementById(id);
    if (!sec || sec.querySelector(".ob-sec-head")) return;
    const hd = document.createElement("header");
    hd.className = "ob-sec-head";
    hd.innerHTML = `<div><span class="k">${k}</span><h2>${title}</h2><p>${desc}</p></div><div class="ob-sec-tools" id="tools-${id}"></div>`;
    sec.prepend(hd);
  });

  /* ==========================================================================
     4. REBUILD #1 — MAPA INTERATIVO COM ZOOM, PAN, ANTI-COLISÃO & CITY INSPECTOR
     ========================================================================== */
  const LAND_PATH = "M846,788L842,792L833,792L823,797L818,805L815,815L814,860L811,862L801,861L790,858L783,859L775,866L773,855L767,850L750,845L749,842L750,836L748,835L737,835L734,830L728,817L724,813L730,769L729,751L724,733L719,718L720,710L739,676L747,670L754,675L779,721L789,733L829,762L840,775L846,788ZM773,616L765,610L763,604L760,603L751,603L748,605L744,610L739,611L734,608L734,603L737,596L741,593L743,592L745,591L747,584L752,580L758,576L762,575L767,578L770,584L772,596L771,599L775,607L773,616ZM18,412L17,429L11,422L10,419L9,413L0,419L4,396L6,388L9,386L19,391L20,400L18,412ZM726,52L719,60L717,70L716,90L721,100L733,103L745,101L754,98L754,102L759,109L754,112L759,114L754,120L765,124L770,130L768,134L759,130L764,144L781,169L780,178L785,191L789,205L775,205L777,209L784,220L786,217L789,216L791,223L791,229L791,236L789,242L795,252L807,284L812,290L810,297L818,310L835,328L840,336L841,345L839,352L832,354L832,359L843,361L853,365L850,371L843,376L840,381L839,385L840,394L837,403L829,402L820,397L814,391L808,400L801,408L797,416L806,423L801,434L818,434L803,448L804,468L813,489L825,508L832,522L834,525L847,530L854,535L865,541L870,548L872,551L878,552L870,557L870,562L873,566L874,571L871,574L865,578L876,594L895,605L909,618L904,636L882,626L876,634L868,635L840,628L835,620L830,611L823,605L823,600L826,589L822,577L813,566L804,562L777,568L764,568L759,560L756,547L742,517L737,509L730,502L703,482L712,473L709,464L683,440L679,439L677,445L668,455L666,451L665,444L668,426L667,414L661,397L657,369L648,355L634,347L617,344L585,343L545,348L517,364L518,397L498,412L490,423L484,440L494,440L500,445L502,454L502,466L497,466L496,461L494,455L490,451L484,450L479,455L476,462L475,469L488,480L485,496L477,504L472,487L463,493L459,501L458,547L460,564L464,579L476,610L473,614L476,621L468,626L465,635L467,644L472,653L472,658L466,658L464,660L463,669L456,660L454,647L453,632L450,621L441,613L419,604L411,594L407,594L401,601L395,599L389,593L384,586L378,575L378,566L382,558L386,547L396,549L399,540L396,527L390,519L393,516L399,504L386,504L387,494L386,482L388,473L399,472L399,466L387,462L388,449L399,423L380,427L368,408L359,383L347,370L348,355L339,335L295,274L281,267L266,279L249,267L242,259L240,247L241,248L244,244L247,237L249,229L249,220L252,205L253,184L252,178L210,169L186,167L175,171L151,185L128,192L121,200L117,210L111,285L108,294L107,301L110,310L114,317L116,324L112,333L122,343L129,348L138,349L138,354L129,355L122,358L118,363L120,370L116,377L87,405L83,408L78,407L67,385L65,383L45,344L34,344L25,347L9,354L0,346L0,0L697,0L716,34L723,44L726,52ZM858,0L884,0L883,5L876,8L863,5L858,0Z";
  const MB = { lon0: 21.75, lat1: 37.25, k: 0.8028174751911146, sx: 778.5082155208631 };
  const mapX = lo => (lo - MB.lon0) * MB.k * MB.sx;
  const mapY = la => (MB.lat1 - la) * MB.sx;

  function initInteractiveMap(db) {
    const sec = document.getElementById("v-mapa");
    if (!sec || document.getElementById("ob-map-studio")) return;

    const studio = document.createElement("div");
    studio.id = "ob-map-studio";
    studio.innerHTML = `
      <div class="ob-map-stage" id="ob-map-stage">
        <div class="ob-map-hud">
          <div class="ob-hud-group" id="ob-map-filters">
            <button type="button" data-mf="all" aria-pressed="true">Todos</button>
            <button type="button" data-mf="visited" aria-pressed="false">Visitados</button>
            <button type="button" data-mf="unvisited" aria-pressed="false">Inexplorados</button>
          </div>
          <div class="ob-hud-group">
            <button type="button" class="zbtn" id="ob-mz-out" title="Afastar">−</button>
            <span class="ob-hud-zoom" id="ob-mz-lbl">100%</span>
            <button type="button" class="zbtn" id="ob-mz-in" title="Aproximar">+</button>
            <button type="button" id="ob-mz-fit" title="Centralizar carta">⌖ Centralizar</button>
          </div>
        </div>
        <svg id="ob-map-svg" viewBox="0 0 1000 1000" role="application" aria-label="Carta interativa da Península da Mani"></svg>
        <div class="ob-map-tip">◇ Role para dar zoom · Arraste para navegar · Clique numa cidade para abrir o dossiê</div>
      </div>
      <aside class="ob-inspector" id="ob-map-insp">
        <div class="ob-insp-head">
          <h3 id="ob-insp-title">Lugares da Mani</h3>
          <button type="button" id="ob-insp-back" hidden style="min-height:28px;padding:0 11px;font-size:12px">← Lista</button>
        </div>
        <div style="padding:10px 16px 0" id="ob-insp-search-wrap">
          <input type="search" class="ob-insp-search" id="ob-map-search" placeholder="Filtrar cidade ou lugar…">
        </div>
        <div class="ob-insp-body" id="ob-insp-body"></div>
      </aside>
    `;
    sec.appendChild(studio);

    const stage = studio.querySelector("#ob-map-stage");
    const svg = studio.querySelector("#ob-map-svg");
    const inspTitle = studio.querySelector("#ob-insp-title");
    const inspBack = studio.querySelector("#ob-insp-back");
    const inspSearchWrap = studio.querySelector("#ob-insp-search-wrap");
    const inspSearch = studio.querySelector("#ob-map-search");
    const inspBody = studio.querySelector("#ob-insp-body");
    const zoomLbl = studio.querySelector("#ob-mz-lbl");

    let allPlaces = [];
    let musicBase = "https://fabricio1974.github.io/OneShotPandora/musicrpg/";
    let filter = "all";
    let searchQ = "";
    let selectedId = null;

    // Camera in SVG viewBox coordinates: { x, y, w, h }
    let cam = { x: 40, y: 20, w: 940, h: 960 };
    const BASE_W = 940;
    const zoomFactor = () => BASE_W / cam.w;

    function syncViewBox() {
      const rect = stage.getBoundingClientRect();
      const aspect = (rect.width && rect.height) ? (rect.width / rect.height) : 1.05;
      cam.h = cam.w / aspect;
      svg.setAttribute("viewBox", `${cam.x.toFixed(1)} ${cam.y.toFixed(1)} ${cam.w.toFixed(1)} ${cam.h.toFixed(1)}`);
      zoomLbl.textContent = `${Math.round(zoomFactor() * 100)}%`;
      renderMapPins();
    }

    function fitMap() {
      const rect = stage.getBoundingClientRect();
      const aspect = (rect.width && rect.height) ? (rect.width / rect.height) : 1.15;
      cam.w = Math.min(1180, Math.max(820, 960 * aspect));
      cam.h = cam.w / aspect;
      cam.x = 490 - cam.w / 2;
      cam.y = 485 - cam.h / 2;
      syncViewBox();
    }
    window.__obMapFit = fitMap;

    function focusOnPlace(p) {
      if (!isFinite(p.mx) || !isFinite(p.my)) return;
      const rect = stage.getBoundingClientRect();
      const aspect = (rect.width && rect.height) ? (rect.width / rect.height) : 1.15;
      cam.w = Math.min(cam.w, 420);
      cam.h = cam.w / aspect;
      cam.x = p.mx - cam.w * 0.5;
      cam.y = p.my - cam.h * 0.5;
      syncViewBox();
    }

    function zoomAt(factor, clientX, clientY) {
      const rect = stage.getBoundingClientRect();
      const rx = (clientX - rect.left) / rect.width;
      const ry = (clientY - rect.top) / rect.height;
      const wx = cam.x + rx * cam.w;
      const wy = cam.y + ry * cam.h;
      const nw = Math.max(150, Math.min(1450, cam.w * factor));
      const nh = nw / (rect.width / rect.height);
      cam.w = nw;
      cam.h = nh;
      cam.x = wx - rx * nw;
      cam.y = wy - ry * nh;
      syncViewBox();
    }

    // Pan & Zoom interactions
    let drag = null;
    stage.addEventListener("pointerdown", e => {
      if (e.target.closest(".ob-map-hud, [data-pin]")) return;
      drag = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false };
      stage.classList.add("dragging");
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    });
    stage.addEventListener("pointermove", e => {
      if (!drag) return;
      const rect = stage.getBoundingClientRect();
      const dx = e.clientX - drag.sx;
      const dy = e.clientY - drag.sy;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      cam.x = drag.cx - (dx / rect.width) * cam.w;
      cam.y = drag.cy - (dy / rect.height) * cam.h;
      syncViewBox();
    });
    const endDrag = () => { if (!drag) return; drag = null; stage.classList.remove("dragging"); };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);
    stage.addEventListener("wheel", e => {
      e.preventDefault();
      zoomAt(e.deltaY > 0 ? 1.18 : 0.84, e.clientX, e.clientY);
    }, { passive: false });

    studio.querySelector("#ob-mz-in").onclick = () => {
      const r = stage.getBoundingClientRect();
      zoomAt(0.75, r.left + r.width / 2, r.top + r.height / 2);
    };
    studio.querySelector("#ob-mz-out").onclick = () => {
      const r = stage.getBoundingClientRect();
      zoomAt(1.32, r.left + r.width / 2, r.top + r.height / 2);
    };
    studio.querySelector("#ob-mz-fit").onclick = fitMap;

    studio.querySelectorAll("#ob-map-filters button").forEach(b => {
      b.onclick = () => {
        filter = b.dataset.mf;
        studio.querySelectorAll("#ob-map-filters button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
        renderMapPins();
        renderInspector();
      };
    });
    inspSearch.oninput = () => { searchQ = inspSearch.value.trim().toLowerCase(); renderInspector(); };
    inspBack.onclick = () => { selectedId = null; renderMapPins(); renderInspector(); };

    // Static cartographic base layer built once
    function buildBaseChart() {
      svg.innerHTML = `
        <defs>
          <radialGradient id="ob-sea-glow" cx="46%" cy="46%" r="60%">
            <stop offset="0%" stop-color="#14303a" stop-opacity="0.45"/>
            <stop offset="100%" stop-color="#050a0d" stop-opacity="0"/>
          </radialGradient>
          <filter id="ob-land-sh" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000" flood-opacity="0.65"/>
          </filter>
        </defs>
        <rect x="-600" y="-400" width="2400" height="2200" fill="url(#ob-sea-glow)"/>
        <g id="ob-graticule" stroke="rgba(214,208,192,0.06)" stroke-width="0.9">
          ${[0,150,300,450,600,750,900,1050].map(v => `<line x1="-200" y1="${v}" x2="1300" y2="${v}"/><line x1="${v}" y1="-200" x2="${v}" y2="1200"/>`).join("")}
        </g>
        <g id="ob-rhumbs" stroke="rgba(98,180,168,0.14)" stroke-width="0.8" stroke-dasharray="4 7">
          <line x1="165" y1="740" x2="1050" y2="740"/>
          <line x1="165" y1="740" x2="165" y2="-40"/>
          <line x1="165" y1="740" x2="860" y2="110"/>
          <line x1="165" y1="740" x2="980" y2="490"/>
        </g>
        <!-- Bathymetry coastal echo rings (sutil, sem neon!) -->
        <path d="${LAND_PATH}" fill="none" stroke="rgba(116,162,158,0.07)" stroke-width="18" stroke-linejoin="round"/>
        <path d="${LAND_PATH}" fill="none" stroke="rgba(116,162,158,0.12)" stroke-width="7" stroke-linejoin="round"/>
        <!-- Peloponnese / Mani Landmass -->
        <path d="${LAND_PATH}" fill="#131e1e" stroke="rgba(126,178,170,0.68)" stroke-width="1.25" stroke-linejoin="round" filter="url(#ob-land-sh)"/>
        <!-- Sea Labels -->
        <g fill="rgba(132,164,174,0.44)" font-family="Cormorant Garamond, Georgia, serif" font-style="italic" font-size="23" letter-spacing="2">
          <text x="195" y="560" text-anchor="middle">Golfo da Messênia</text>
          <text x="646" y="438" text-anchor="middle">Golfo da Lacônia</text>
          <text x="395" y="900" text-anchor="middle">Mar Mediterrâneo</text>
          <text x="920" y="260" text-anchor="middle">Mar Egeu</text>
        </g>
        <!-- Compass Rose -->
        <g transform="translate(165,740)" fill="none" stroke="rgba(201,180,138,0.65)">
          <circle r="44" stroke-width="1.1"/><circle r="34" stroke-width="0.7" stroke-dasharray="2 3"/>
          <polygon points="0,-54 7,-10 0,-17 -7,-10" fill="#ece5d4" stroke="none"/>
          <polygon points="0,54 7,10 0,17 -7,10" fill="rgba(98,180,168,0.5)" stroke="none"/>
          <polygon points="54,0 10,7 17,0 10,-7" fill="rgba(98,180,168,0.5)" stroke="none"/>
          <polygon points="-54,0 -10,7 -17,0 -10,-7" fill="rgba(98,180,168,0.5)" stroke="none"/>
          <text x="0" y="-61" text-anchor="middle" fill="#ece5d4" font-family="Cinzel,serif" font-size="14" stroke="none">N</text>
        </g>
        <g id="ob-map-pins"></g>
      `;
    }

    function filteredPlaces() {
      return allPlaces.filter(p => {
        if (filter === "visited" && !p.visited) return false;
        if (filter === "unvisited" && p.visited) return false;
        return true;
      });
    }

    // Progressive LOD + Strict Pin & Sea-Label Exclusion De-Collision (ZERO overlaps!)
    const PRIMARY_IDS = new Set(["mystras", "taygetus", "kardamyli", "areopoli", "limeni", "vathia", "gerolimenas", "kagio", "tainaron", "gythio", "monemvasia", "neapoli", "kythira"]);
    function renderMapPins() {
      const layer = svg.querySelector("#ob-map-pins");
      if (!layer) return;
      const z = zoomFactor();
      const inv = 1 / Math.max(0.65, z);
      const pinR = 5.6 * inv;
      const fontSz = 12.2 * inv;
      const padX = 9 * inv, padY = 4.5 * inv;

      const geoPlaces = filteredPlaces().filter(p => isFinite(p.mx) && isFinite(p.my));
      geoPlaces.sort((a, b) => (a.id === selectedId ? -1 : b.id === selectedId ? 1 : (PRIMARY_IDS.has(a.id) ? 0 : 1) - (PRIMARY_IDS.has(b.id) ? 0 : 1) || (a.order || 50) - (b.order || 50)));

      // Reserve exclusion zones for ALL primary pins + sea labels + compass rose so NO pill covers them!
      const placedBoxes = [
        { x1: 100, y1: 540, x2: 295, y2: 572 }, // Golfo da Messênia
        { x1: 556, y1: 416, x2: 740, y2: 452 }, // Golfo da Lacônia (livre de Gythio!)
        { x1: 300, y1: 880, x2: 495, y2: 912 }, // Mar Mediterrâneo
        { x1: 860, y1: 242, x2: 980, y2: 274 }, // Mar Egeu
        { x1: 112, y1: 672, x2: 220, y2: 792 }  // Compass Rose
      ];
      const primaryGeo = geoPlaces.filter(p => PRIMARY_IDS.has(p.id) || p.id === selectedId);
      primaryGeo.forEach(p => {
        placedBoxes.push({ x1: p.mx - 10 * inv, y1: p.my - 10 * inv, x2: p.mx + 10 * inv, y2: p.my + 10 * inv });
      });
      const overlaps = (box) => placedBoxes.some(b => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2));

      // Preferred directions per major hub so Mani west/east coasts fan out cleanly with zero crossing
      const prefSide = {
        kardamyli: -1, limeni: -1, gerolimenas: -1, tainaron: -1, "x-jardim-palido": -1, "gruta-eco": -1,
        mystras: 1, taygetus: 1, gythio: 1, areopoli: 1, vathia: 1, kagio: 1, monemvasia: 1, neapoli: 1, kythira: 1, "x-farol": 1
      };

      const makeDirs = (side) => side < 0
        ? [[-1, 0], [-1.3, -0.9], [-1.3, 0.9], [-1.9, -1.6], [-1.9, 1.6], [-2.5, 0], [-2.6, -2.2], [-2.6, 2.2], [1, 0], [1.4, -1.1], [1.4, 1.1]]
        : [[1, 0], [1.3, -0.9], [1.3, 0.9], [1.9, -1.6], [1.9, 1.6], [2.5, 0], [2.6, -2.2], [2.6, 2.2], [-1, 0], [-1.4, -1.1], [-1.4, 1.1]];

      let html = "";
      geoPlaces.forEach(p => {
        const isSel = p.id === selectedId;
        const showLabel = isSel || PRIMARY_IDS.has(p.id) || z >= 1.35;
        if (!showLabel) {
          // Modo panorâmico (z < 1.25): exibe apenas os 13 polos principais (ZERO pontos sobre etiquetas!).
          // Ao dar zoom >= 125%, revela todos os locais secundários; sempre clicáveis na lista lateral.
          if (z < 1.25) return;
          const r = 3.6 * inv;
          html += `<g data-pin="${esc(p.id)}" style="cursor:pointer"><title>${esc(p.name)} (clique para abrir ou dê zoom)</title>`;
          html += `<polygon points="${p.mx},${p.my - r} ${p.mx + r},${p.my} ${p.mx},${p.my + r} ${p.mx - r},${p.my}" fill="rgba(201,180,138,0.68)" stroke="#060b0e" stroke-width="${(1.1 * inv).toFixed(2)}"/>`;
          html += `</g>`;
          return;
        }

        const name = p.name || p.id;
        const estW = Math.max(48 * inv, name.length * fontSz * 0.56 + padX * 2);
        const estH = fontSz + padY * 2;
        const baseGap = 15 * inv;
        const dirs = makeDirs(prefSide[p.id] || 1);

        let chosen = null;
        for (const [dx, dy] of dirs) {
          const lx = dx > 0 ? p.mx + baseGap * dx : p.mx + baseGap * dx - estW;
          const ly = p.my + dy * (estH * 0.98) - estH / 2;
          const box = { x1: lx - 4 * inv, y1: ly - 3 * inv, x2: lx + estW + 4 * inv, y2: ly + estH + 3 * inv, lx, ly };
          if (!overlaps(box)) { chosen = box; break; }
        }
        if (!chosen) {
          const side = prefSide[p.id] || 1;
          const lx = side < 0 ? p.mx - baseGap * 2.8 - estW : p.mx + baseGap * 2.8;
          const ly = p.my + ((placedBoxes.length % 5) - 2) * estH * 1.18;
          chosen = { x1: lx - 3 * inv, y1: ly - 3 * inv, x2: lx + estW + 3 * inv, y2: ly + estH + 3 * inv, lx, ly };
        }
        placedBoxes.push(chosen);

        const anchorX = chosen.lx > p.mx ? chosen.lx : chosen.lx + estW;
        const anchorY = chosen.ly + estH / 2;
        const dist = Math.hypot(anchorX - p.mx, anchorY - p.my);

        html += `<g data-pin="${esc(p.id)}" style="cursor:pointer">`;
        if (dist > 14 * inv) {
          html += `<line x1="${p.mx.toFixed(1)}" y1="${p.my.toFixed(1)}" x2="${anchorX.toFixed(1)}" y2="${anchorY.toFixed(1)}" stroke="${isSel ? "#f2ecdf" : "rgba(214,208,192,0.42)"}" stroke-width="${(1.05 * inv).toFixed(2)}"/>`;
        }
        if (isSel) {
          html += `<circle cx="${p.mx.toFixed(1)}" cy="${p.my.toFixed(1)}" r="${(pinR * 2.4).toFixed(1)}" fill="rgba(242,236,223,0.18)" stroke="#f2ecdf" stroke-width="${(1.2 * inv).toFixed(2)}"/>`;
        }
        html += `<circle cx="${p.mx.toFixed(1)}" cy="${p.my.toFixed(1)}" r="${pinR.toFixed(1)}" fill="${p.visited ? (isSel ? "#ffffff" : "#f2ecdf") : "#091216"}" stroke="${isSel ? "#f2ecdf" : "#c9b48a"}" stroke-width="${(2 * inv).toFixed(2)}"/>`;
        html += `<rect x="${chosen.lx.toFixed(1)}" y="${chosen.ly.toFixed(1)}" width="${estW.toFixed(1)}" height="${estH.toFixed(1)}" rx="${(4.5 * inv).toFixed(1)}" fill="${isSel ? "#f2ecdf" : "rgba(7,12,15,0.92)"}" stroke="${isSel ? "#f2ecdf" : "rgba(214,208,192,0.26)"}" stroke-width="${(1 * inv).toFixed(2)}"/>`;
        html += `<text x="${(chosen.lx + estW / 2).toFixed(1)}" y="${(chosen.ly + estH * 0.72).toFixed(1)}" text-anchor="middle" fill="${isSel ? "#0c1317" : "#ece5d4"}" font-family="Jost, sans-serif" font-size="${fontSz.toFixed(1)}" font-weight="${isSel ? "600" : "500"}">${esc(name)}</text>`;
        html += `</g>`;
      });

      layer.innerHTML = html;
      layer.querySelectorAll("[data-pin]").forEach(el => {
        el.addEventListener("click", e => {
          e.stopPropagation();
          selectPlace(el.dataset.pin, false);
        });
      });
    }

    window.__obSelectPlace = id => selectPlace(id, false);

    function selectPlace(id, shouldZoom = true) {
      selectedId = id;
      const p = allPlaces.find(x => x.id === id);
      if (p && shouldZoom && isFinite(p.mx)) focusOnPlace(p);
      else renderMapPins();
      renderInspector();
    }

    function renderInspector() {
      const sel = selectedId ? allPlaces.find(x => x.id === selectedId) : null;
      if (sel) {
        inspTitle.textContent = "Dossiê do Lugar";
        inspBack.hidden = false;
        inspSearchWrap.hidden = true;
        const im = imgOk(sel.img);
        const mUrl = sel.music && /^[a-z0-9-]{1,40}$/.test(sel.music) ? `${musicBase}#cenario-${sel.music}` : "";
        const gUrl = linkOk(sel.maps);
        const ach = sel.achado && /^[a-z0-9-]{1,40}$/.test(sel.achado.id || "")
          ? `<a class="pach" href="achado.html?id=${esc(sel.achado.id)}" style="left:${Math.min(92, Math.max(8, +sel.achado.x || 50))}%;top:${Math.min(90, Math.max(10, +sel.achado.y || 50))}%" aria-label="Há algo aqui"></a>`
          : "";
        inspBody.innerHTML = `
          ${im ? `<div class="ob-dossier-art"><img src="${esc(im)}" alt="${esc(sel.name)}">${ach}</div>` : ""}
          <span class="ob-dossier-badge">${sel.visited ? "● Visitado" : "○ Inexplorado"}</span>
          <h4 class="ob-dossier-title">${esc(sel.name)}</h4>
          ${sel.sub ? `<p class="ob-dossier-sub">${esc(sel.sub)}</p>` : ""}
          <p class="ob-dossier-text">${esc(sel.text || "Sem registro detalhado ainda.")}</p>
          <div class="ob-dossier-actions">
            ${isFinite(sel.mx) ? `<button type="button" id="ob-dos-center">⌖ Focar no mapa</button>` : ""}
            ${mUrl ? `<a href="${esc(mUrl)}" target="_blank" rel="noopener">♪ Ouvir trilha</a>` : ""}
            ${gUrl ? `<a href="${esc(gUrl)}" target="_blank" rel="noopener">Google Maps ↗</a>` : ""}
          </div>
        `;
        const cBtn = inspBody.querySelector("#ob-dos-center");
        if (cBtn) cBtn.onclick = () => focusOnPlace(sel);
        return;
      }

      inspTitle.textContent = `Lugares (${filteredPlaces().length})`;
      inspBack.hidden = true;
      inspSearchWrap.hidden = false;

      const list = filteredPlaces().filter(p => !searchQ || `${p.name} ${p.sub || ""} ${p.text || ""}`.toLowerCase().includes(searchQ));
      const onMap = list.filter(p => isFinite(p.mx));
      const indoor = list.filter(p => !isFinite(p.mx));

      const renderRow = p => {
        const im = imgOk(p.img);
        return `<button type="button" class="ob-place-item" data-pid="${esc(p.id)}">
          ${im ? `<img src="${esc(im)}" alt="" loading="eager">` : `<div class="ph">${GI("compass")}</div>`}
          <div style="min-width:0"><b>${esc(p.name)}</b><small>${esc(p.sub || (p.text || "").slice(0, 58) || (p.visited ? "Visitado" : "Inexplorado"))}</small></div>
        </button>`;
      };

      inspBody.innerHTML =
        (onMap.length ? `<div class="ob-place-group-title">Na Carta Náutica (${onMap.length})</div>` + onMap.map(renderRow).join("") : "") +
        (indoor.length ? `<div class="ob-place-group-title">Locais Internos &amp; Arredores (${indoor.length})</div>` + indoor.map(renderRow).join("") : "") +
        (!list.length ? `<p class="mut" style="padding:12px 4px">Nenhum lugar encontrado.</p>` : "");

      inspBody.querySelectorAll("[data-pid]").forEach(b => {
        b.onclick = () => selectPlace(b.dataset.pid, true);
      });
    }

    buildBaseChart();
    new ResizeObserver(() => syncViewBox()).observe(stage);

    let mapFittedOnce = false;
    if (db) {
      window.__S(db).doc("music/scenes").onSnapshot(s => {
        if (s.exists && linkOk(s.data()?.base)) musicBase = s.data().base;
      });
      window.__S(db).collection("places").onSnapshot(q => {
        allPlaces = q.docs
          .map(d => ({ ...d.data(), id: d.id }))
          .filter(p => !p.hidden)
          .map(p => {
            const lon = +(p.lon ?? p.lng), lat = +p.lat;
            return { ...p, mx: isFinite(lon) && isFinite(lat) ? mapX(lon) : NaN, my: isFinite(lon) && isFinite(lat) ? mapY(lat) : NaN };
          })
          .sort((a, b) => (a.order || 99) - (b.order || 99));
        if (!mapFittedOnce) { mapFittedOnce = true; fitMap(); }
        else renderMapPins();
        renderInspector();
      });
    }
  }

  /* ==========================================================================
     5. REBUILD #2 — ÁRVORE GENEALÓGICA REAL INTERATIVA (CASA TITANUS)
     ========================================================================== */
  // Mapa genealógico canônico (pais, cônjuges e ramos da Casa Titanus)
  // Suporta dinamicamente quaisquer novos campos `parents` / `spouse` vindos do Supabase!
  const CANON_TREE = {
    atlas:     { spouse: "mena", siblings: ["stavros"], role: "Patriarca · Avô" },
    mena:      { spouse: "atlas", role: "Matriarca · Avó" },
    stavros:   { siblings: ["atlas"], role: "Tio-avô (irmão de Atlas)" },

    dedalo:    { parents: ["atlas", "mena"], spouse: "ianthe", role: "Pai de Ícaro · Ferreiro" },
    ianthe:    { spouse: "dedalo", role: "Mãe de Ícaro" },
    nikandros: { parents: ["atlas", "mena"], role: "Tio · Capitão do Trovão" },
    eleni:     { parents: ["atlas", "mena"], role: "Tia · Ceramista" },
    zoe:       { parents: ["atlas", "mena"], spouseNote: "Estêvão (desaparecido no mar)", role: "Tia · Veleira" },
    theodora:  { parents: ["atlas", "mena"], spouseNote: "Sevastos Halkitis", role: "Tia · Curandeira em Kythira" },

    pirra:     { parents: ["dedalo", "ianthe"], role: "Irmã mais velha de Ícaro" },
    icaro:     { parents: ["dedalo", "ianthe"], role: "Protagonista · Aasimar", isMain: true },
    iris:      { parents: ["dedalo", "ianthe"], role: "Irmã caçula de Ícaro" },
    teseu:     { parents: ["nikandros"], role: "Primo rival (filho de Nikandros)" },
    yannis:    { parents: ["eleni"], role: "Primo da lira (ramo de Eleni)" },
    andreas:   { parents: ["eleni"], role: "Primo gêmeo (ramo de Eleni)" },
    petros:    { parents: ["eleni"], role: "Primo gêmeo (ramo de Eleni)" },
    nikos:     { parents: ["zoe"], role: "Primo pequeno (filho de Zoe & Estêvão)" },
    myrto:     { parents: ["theodora"], role: "Prima de Kythira (filha de Theodora)" }
  };

  function initFamilyTree(db) {
    const sec = document.getElementById("v-familia");
    if (!sec || document.getElementById("ob-fam-studio")) return;

    const studio = document.createElement("div");
    studio.id = "ob-fam-studio";
    studio.innerHTML = `
      <div class="ob-tree-stage" id="ob-tree-stage">
        <div class="ob-map-hud">
          <div class="ob-hud-group" style="padding:4px 12px;gap:14px;font-size:12px;color:var(--v-osso2)">
            <span><b style="color:var(--v-papel)">══</b> Casal</span>
            <span><b style="color:var(--v-teal)">───</b> Pais → Filhos</span>
            <span><b style="color:var(--v-ocre)">┄┄</b> Irmãos</span>
          </div>
          <div class="ob-hud-group">
            <button type="button" class="zbtn" id="ob-fz-out" title="Afastar">−</button>
            <span class="ob-hud-zoom" id="ob-fz-lbl">100%</span>
            <button type="button" class="zbtn" id="ob-fz-in" title="Aproximar">+</button>
            <button type="button" id="ob-fz-fit">⌖ Enquadrar Árvore</button>
          </div>
        </div>
        <div class="ob-tree-world" id="ob-tree-world">
          <svg class="ob-tree-svg" id="ob-tree-svg" width="2100" height="900"></svg>
          <div id="ob-tree-nodes"></div>
        </div>
        <div class="ob-map-tip">◇ Clique em qualquer familiar para iluminar sua linhagem (pais, cônjuge, irmãos e filhos)</div>
      </div>
      <aside class="ob-inspector" id="ob-fam-insp">
        <div class="ob-insp-head">
          <h3 id="ob-fi-head">Casa Titanus</h3>
          <button type="button" id="ob-fi-clear" hidden style="min-height:28px;padding:0 11px;font-size:12px">Limpar foco</button>
        </div>
        <div class="ob-insp-body" id="ob-fi-body"></div>
      </aside>
    `;
    sec.appendChild(studio);

    const stage = studio.querySelector("#ob-tree-stage");
    const world = studio.querySelector("#ob-tree-world");
    const tSvg = studio.querySelector("#ob-tree-svg");
    const tNodes = studio.querySelector("#ob-tree-nodes");
    const zLbl = studio.querySelector("#ob-fz-lbl");
    const fiHead = studio.querySelector("#ob-fi-head");
    const fiClear = studio.querySelector("#ob-fi-clear");
    const fiBody = studio.querySelector("#ob-fi-body");

    let people = new Map();
    let layout = new Map(); // id -> { x, y, w, h }
    let selectedId = null;  // Sem dimming no carregamento inicial — 100% da árvore legível!
    let tx = 40, ty = 60, sc = 0.72;

    const NW = 178, NH = 68;
    const faceImgOf = (id, p) => id === "icaro" ? "./assets/portrait-icaro.jpg" : imgOk(p.img);

    function applyTransform() {
      world.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${sc.toFixed(3)})`;
      zLbl.textContent = `${Math.round(sc * 100)}%`;
    }

    function fitTree() {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !layout.size) return;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      layout.forEach(p => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y - 28); x1 = Math.max(x1, p.x + NW); y1 = Math.max(y1, p.y + NH); });
      const pad = 34, topPad = 62;
      sc = Math.max(0.45, Math.min(1.05, Math.min((rect.width - pad * 2) / (x1 - x0), (rect.height - topPad - pad) / (y1 - y0))));
      tx = (rect.width - (x1 - x0) * sc) / 2 - x0 * sc;
      ty = topPad + (rect.height - topPad - pad - (y1 - y0) * sc) / 2 - y0 * sc;
      applyTransform();
    }
    window.__obFamFit = fitTree;

    function getMeta(id, p) {
      const c = CANON_TREE[id] || {};
      return {
        parents: p.parents || c.parents || [],
        spouse: p.spouse || c.spouse || null,
        spouseNote: p.spouseNote || c.spouseNote || "",
        siblings: p.siblings || c.siblings || [],
        role: c.role || p.info || "",
        isMain: id === "icaro"
      };
    }

    function buildTree() {
      layout.clear();
      const Y_GEN1 = 58;
      const Y_GEN2 = 242;
      const Y_GEN3 = 434;
      const Y_GEN4 = 592;

      // Compact, crisp 1380px-wide genealogical geometry -> fits at ~70% zoom on 1440px Desktop!
      const fixedCoords = {
        stavros:   [230,  Y_GEN1],
        atlas:     [520,  Y_GEN1],
        mena:      [734,  Y_GEN1],

        dedalo:    [60,   Y_GEN2],
        ianthe:    [264,  Y_GEN2],
        nikandros: [524,  Y_GEN2],
        eleni:     [786,  Y_GEN2],
        zoe:       [1030, Y_GEN2],
        theodora:  [1234, Y_GEN2],

        pirra:     [36,   Y_GEN3],
        icaro:     [226,  Y_GEN3],
        iris:      [416,  Y_GEN3],
        teseu:     [606,  Y_GEN3],
        yannis:    [796,  Y_GEN3],
        nikos:     [1030, Y_GEN3],
        myrto:     [1234, Y_GEN3],
        andreas:   [720,  Y_GEN4],
        petros:    [912,  Y_GEN4]
      };

      let extraX = 1440;
      people.forEach((p, id) => {
        if (fixedCoords[id]) {
          layout.set(id, { x: fixedCoords[id][0], y: fixedCoords[id][1], w: NW, h: NH });
        } else {
          const gy = p.gen === 1 ? Y_GEN1 : p.gen === 2 ? Y_GEN2 : p.gen === 4 ? Y_GEN4 : Y_GEN3;
          layout.set(id, { x: extraX, y: gy, w: NW, h: NH });
          extraX += 196;
        }
      });

      renderTree();
      fitTree();
    }

    function relatedSet(id) {
      if (!id || !people.has(id)) return null;
      const rel = new Set([id]);
      const m = getMeta(id, people.get(id));
      m.parents.forEach(x => rel.add(x));
      if (m.spouse) rel.add(m.spouse);
      m.siblings.forEach(x => rel.add(x));
      // Find children and shared-parent siblings
      people.forEach((op, oid) => {
        const om = getMeta(oid, op);
        if (om.parents.includes(id)) rel.add(oid);
        if (m.parents.length && om.parents.some(par => m.parents.includes(par))) rel.add(oid);
        if (om.spouse === id) rel.add(oid);
      });
      return rel;
    }

    function renderTree() {
      const rel = relatedSet(selectedId);

      // Generation labels positioned cleanly ABOVE each tier (zero collision with Pírra!)
      let nodesHtml = [
        `<div class="ob-tree-gen-band" style="top:28px;left:230px">I · OS MAIS VELHOS</div>`,
        `<div class="ob-tree-gen-band" style="top:212px;left:60px">II · PAIS E TIOS (FILHOS DE ATLAS &amp; MENA)</div>`,
        `<div class="ob-tree-gen-band" style="top:404px;left:36px">III · IRMÃOS E PRIMOS</div>`,
        `<div class="ob-tree-gen-band" style="top:562px;left:838px">IV · OS GÊMEOS</div>`
      ].join("");

      // Draw SVG genealogical connectors
      let svgHtml = "";
      const cx = id => layout.get(id).x + NW / 2;
      const cy = id => layout.get(id).y + NH / 2;
      const topY = id => layout.get(id).y;
      const botY = id => layout.get(id).y + NH;

      // 1. Sibling collateral dashed link (Stavros ┄┄ Atlas)
      if (layout.has("stavros") && layout.has("atlas")) {
        const hi = !rel || (rel.has("stavros") && rel.has("atlas"));
        svgHtml += `<line x1="${layout.get("stavros").x + NW}" y1="${cy("stavros")}" x2="${layout.get("atlas").x}" y2="${cy("atlas")}" stroke="${hi ? "#c9b48a" : "rgba(201,180,138,0.18)"}" stroke-width="2" stroke-dasharray="6 6"/>`;
        svgHtml += `<text x="${(layout.get("stavros").x + NW + layout.get("atlas").x) / 2}" y="${cy("atlas") - 8}" text-anchor="middle" fill="${hi ? "#c9b48a" : "rgba(201,180,138,0.3)"}" font-family="Jost,sans-serif" font-size="11">irmãos</text>`;
      }

      // 2. Couple double bars (Atlas ══ Mena, Dédalo ══ Ianthe)
      const couples = [["atlas", "mena"], ["dedalo", "ianthe"]];
      const coupleMid = new Map();
      couples.forEach(([a, b]) => {
        if (!layout.has(a) || !layout.has(b)) return;
        const x1 = layout.get(a).x + NW, x2 = layout.get(b).x, y = cy(a);
        const hi = !rel || (rel.has(a) && rel.has(b));
        const col = hi ? "#f2ecdf" : "rgba(242,236,223,0.18)";
        svgHtml += `<line x1="${x1}" y1="${y - 3}" x2="${x2}" y2="${y - 3}" stroke="${col}" stroke-width="2"/>`;
        svgHtml += `<line x1="${x1}" y1="${y + 3}" x2="${x2}" y2="${y + 3}" stroke="${col}" stroke-width="2"/>`;
        svgHtml += `<circle cx="${(x1 + x2) / 2}" cy="${y}" r="4.5" fill="${col}"/>`;
        coupleMid.set(`${a}+${b}`, [(x1 + x2) / 2, y]);
      });

      // 3. Orthogonal Genealogical Parent -> Child Branches (grouped by parent key!)
      const childGroups = new Map();
      people.forEach((p, id) => {
        const m = getMeta(id, p);
        if (!m.parents.length || !layout.has(id)) return;
        const pk = m.parents.join("+");
        if (!childGroups.has(pk)) childGroups.set(pk, []);
        childGroups.get(pk).push(id);
      });

      childGroups.forEach((kids, pk) => {
        const pIds = pk.split("+");
        let px, py;
        if (coupleMid.has(pk)) {
          [px, py] = coupleMid.get(pk);
        } else if (layout.has(pIds[0])) {
          px = cx(pIds[0]);
          py = botY(pIds[0]);
        } else return;

        // Compute horizontal rail Y cleanly between parent and highest child
        const minChildTop = Math.min(...kids.map(k => topY(k)));
        const railY = py + (minChildTop - py) * 0.52;
        const xs = kids.map(k => cx(k));
        const minX = Math.min(px, ...xs), maxX = Math.max(px, ...xs);

        const groupHi = !rel || pIds.some(pid => rel.has(pid)) && kids.some(kid => rel.has(kid));
        const baseCol = groupHi ? "rgba(98,180,168,0.82)" : "rgba(98,180,168,0.16)";

        // Vertical drop from parent/couple midpoint to rail
        svgHtml += `<path d="M ${px} ${py} L ${px} ${railY}" fill="none" stroke="${baseCol}" stroke-width="${groupHi ? 2.2 : 1.5}"/>`;
        // Horizontal sibling rail
        if (maxX > minX) {
          svgHtml += `<path d="M ${minX} ${railY} L ${maxX} ${railY}" fill="none" stroke="${baseCol}" stroke-width="${groupHi ? 2.2 : 1.5}"/>`;
        }
        // Individual drops to each child
        kids.forEach(kid => {
          const kx = cx(kid), ky = topY(kid);
          const kidHi = !rel || (rel.has(kid) && pIds.some(pid => rel.has(pid)));
          const kCol = kidHi ? "#8fc4a6" : "rgba(98,180,168,0.16)";
          svgHtml += `<path d="M ${kx} ${railY} L ${kx} ${ky - 3}" fill="none" stroke="${kCol}" stroke-width="${kidHi ? 2.4 : 1.5}"/>`;
          svgHtml += `<circle cx="${kx}" cy="${ky - 2}" r="3.2" fill="${kCol}"/>`;
        });
      });

      tSvg.innerHTML = svgHtml;

      // Render person node cards
      people.forEach((p, id) => {
        const pos = layout.get(id);
        if (!pos) return;
        const m = getMeta(id, p);
        const isSel = id === selectedId;
        const isRel = rel && rel.has(id) && !isSel;
        const isDim = rel && !rel.has(id);
        const im = faceImgOf(id, p);
        const cls = [
          "ob-tree-node",
          m.isMain ? "protagonist" : "",
          isSel ? "selected" : "",
          isRel ? "related" : "",
          isDim ? "dim" : ""
        ].filter(Boolean).join(" ");

        nodesHtml += `<button type="button" class="${cls}" data-fid="${esc(id)}" style="left:${pos.x}px;top:${pos.y}px">
          ${im ? `<img src="${esc(im)}" alt="" loading="eager">` : `<div class="ini">${esc((p.name || "?")[0])}</div>`}
          <div class="meta"><b>${esc(p.name)}</b><small>${esc(p.info || m.role)}</small></div>
        </button>`;
      });

      tNodes.innerHTML = nodesHtml;
      tNodes.querySelectorAll("img").forEach(treatLightArt);
      tNodes.querySelectorAll("[data-fid]").forEach(b => {
        b.onclick = e => {
          e.stopPropagation();
          selectedId = selectedId === b.dataset.fid ? null : b.dataset.fid;
          renderTree();
          renderFamilyInspector();
        };
      });
    }

    function renderFamilyInspector() {
      const inspectId = selectedId || (people.has("icaro") ? "icaro" : null);
      const p = inspectId ? people.get(inspectId) : null;
      if (!p) {
        fiHead.textContent = "Casa Titanus";
        fiClear.hidden = true;
        fiBody.innerHTML = `<p class="ob-dossier-text">Clique em qualquer membro na árvore genealógica à esquerda para ver seu retrato completo, notas e relações de sangue.</p>`;
        return;
      }
      const m = getMeta(inspectId, p);
      fiHead.textContent = selectedId ? "Linhagem em Foco" : "Casa Titanus · Destaque";
      fiClear.hidden = !selectedId;

      const parents = m.parents.filter(x => people.has(x));
      const spouse = m.spouse && people.has(m.spouse) ? [m.spouse] : [];
      const siblings = [];
      const children = [];
      people.forEach((op, oid) => {
        if (oid === inspectId) return;
        const om = getMeta(oid, op);
        if (om.parents.includes(inspectId)) children.push(oid);
        if (m.siblings.includes(oid) || (m.parents.length && om.parents.some(par => m.parents.includes(par)))) {
          if (!siblings.includes(oid)) siblings.push(oid);
        }
      });

      const chipList = ids => ids.map(id => `<button type="button" class="ob-rel-chip" data-fjump="${esc(id)}">${esc(people.get(id).name)}</button>`).join("");
      const im = faceImgOf(inspectId, p);
      fiBody.innerHTML = `
        ${im ? `<div class="ob-dossier-art" style="height:245px"><img src="${esc(im)}" alt="${esc(p.name)}" style="object-position:center 16%"></div>` : ""}
        <span class="ob-dossier-badge">Geração ${p.gen || "?"} · ${people.size} familiares</span>
        <h4 class="ob-dossier-title">${esc(p.name)}</h4>
        <p class="ob-dossier-sub">${esc(p.info || m.role)}</p>
        ${p.note ? `<p class="ob-dossier-text">${esc(p.note)}</p>` : ""}
        ${parents.length ? `<div class="ob-rel-sec">Pais</div><div class="ob-rel-chips">${chipList(parents)}</div>` : ""}
        ${spouse.length ? `<div class="ob-rel-sec">Cônjuge</div><div class="ob-rel-chips">${chipList(spouse)}</div>` : ""}
        ${m.spouseNote ? `<div class="ob-rel-sec">União</div><p style="font-size:13px;color:var(--v-osso2);margin:4px 0 10px">${esc(m.spouseNote)}</p>` : ""}
        ${siblings.length ? `<div class="ob-rel-sec">Irmãos</div><div class="ob-rel-chips">${chipList(siblings)}</div>` : ""}
        ${children.length ? `<div class="ob-rel-sec">Filhos</div><div class="ob-rel-chips">${chipList(children)}</div>` : ""}
      `;
      fiBody.querySelectorAll("img").forEach(treatLightArt);
      fiBody.querySelectorAll("[data-fjump]").forEach(b => {
        b.onclick = () => { selectedId = b.dataset.fjump; renderTree(); renderFamilyInspector(); };
      });
    }

    // Pan & Zoom for Family Tree
    let fDrag = null;
    stage.addEventListener("pointerdown", e => {
      if (e.target.closest(".ob-map-hud, .ob-tree-node")) return;
      fDrag = { sx: e.clientX, sy: e.clientY, tx0: tx, ty0: ty };
      stage.classList.add("dragging");
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    });
    stage.addEventListener("pointermove", e => {
      if (!fDrag) return;
      tx = fDrag.tx0 + (e.clientX - fDrag.sx);
      ty = fDrag.ty0 + (e.clientY - fDrag.sy);
      applyTransform();
    });
    const endFDrag = () => { if (!fDrag) return; fDrag = null; stage.classList.remove("dragging"); };
    stage.addEventListener("pointerup", endFDrag);
    stage.addEventListener("pointercancel", endFDrag);
    stage.addEventListener("wheel", e => {
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      const n = Math.max(0.32, Math.min(1.8, sc * (e.deltaY > 0 ? 0.88 : 1.14)));
      tx = px - (px - tx) * (n / sc);
      ty = py - (py - ty) * (n / sc);
      sc = n;
      applyTransform();
    }, { passive: false });

    studio.querySelector("#ob-fz-in").onclick = () => { sc = Math.min(1.8, sc * 1.18); applyTransform(); };
    studio.querySelector("#ob-fz-out").onclick = () => { sc = Math.max(0.32, sc * 0.84); applyTransform(); };
    studio.querySelector("#ob-fz-fit").onclick = fitTree;
    fiClear.onclick = () => { selectedId = null; renderTree(); renderFamilyInspector(); };

    if (db) {
      window.__S(db).collection("people").orderBy("order").onSnapshot(q => {
        people.clear();
        q.docs.forEach(d => people.set(d.id, d.data()));
        if (selectedId && !people.has(selectedId)) selectedId = people.has("icaro") ? "icaro" : (q.docs[0]?.id || null);
        buildTree();
        renderFamilyInspector();
      });
    }
  }

  /* ==========================================================================
     6. REBUILD #3 — QUADRO DE PISTAS: ETIQUETAS OPACAS ANTI-COLISÃO + AUTO-LAYOUT
     ========================================================================== */
  /* ==========================================================================
     6. REBUILD #3 — QUADRO DE PISTAS: FOLGA 86px + CURVAS BEZIER OBELISCO + RETRATOS TRATADOS
     ========================================================================== */
  let plObserver = null;
  let pcsObserver = null;
  let clueLinksCache = [];
  let boardUserMoved = false;
  let fittingBoard = false;

  function spreadAndEnhanceClues() {
    const pcs = document.getElementById("pcs");
    const pl = document.getElementById("pl");
    if (!pcs || !pl) return;
    if (pcsObserver) pcsObserver.disconnect();
    if (plObserver) plObserver.disconnect();

    // 1. Espaçar visualmente as cartas (DB usa passo 220px para cartas de 176px; ampliamos para passo ~305px -> ~100px de respiro!)
    const cards = [...pcs.querySelectorAll(".pc")];
    const cardBoxes = new Map();
    cards.forEach(card => {
      const id = card.dataset.id;
      if (!card.dataset.obOrigX) {
        card.dataset.obOrigX = card.style.left || "0px";
        card.dataset.obOrigY = card.style.top || "0px";
      }
      const ox = parseFloat(card.dataset.obOrigX) || 0;
      const oy = parseFloat(card.dataset.obOrigY) || 0;
      const sx = Math.round(ox * 1.44);
      const sy = Math.round(oy * 1.24);
      card.style.left = sx + "px";
      card.style.top = sy + "px";
      const img = card.querySelector("img");
      if (img) { img.loading = "eager"; treatLightArt(img); }
      cardBoxes.set(id, { x: sx, y: sy, w: card.offsetWidth || 204, h: card.offsetHeight || 168 });
    });

    // 2. Redesenhar curvas Bezier limpas de borda-a-borda (padrão Obelisco História!) + etiquetas opacas no canal livre
    if (clueLinksCache.length && cardBoxes.size) {
      let h = "";
      clueLinksCache.forEach(l => {
        const a = cardBoxes.get(l.from), b = cardBoxes.get(l.to);
        if (!a || !b || l.from === l.to) return;
        const dx = (b.x + b.w / 2) - (a.x + a.w / 2);
        const dy = (b.y + b.h / 2) - (a.y + a.h / 2);
        let x1, y1, x2, y2, c1x, c1y, c2x, c2y;
        if (Math.abs(dx) >= Math.abs(dy)) {
          // Horizontal side-to-side port (exact Obelisco style!)
          const right = dx >= 0;
          x1 = right ? a.x + a.w : a.x;
          y1 = a.y + Math.min(54, a.h * 0.42);
          x2 = right ? b.x : b.x + b.w;
          y2 = b.y + Math.min(54, b.h * 0.42);
          const bend = Math.max(42, Math.abs(x2 - x1) * 0.48);
          c1x = x1 + (right ? bend : -bend); c1y = y1;
          c2x = x2 + (right ? -bend : bend); c2y = y2;
        } else {
          // Vertical bottom-to-top port
          const down = dy >= 0;
          x1 = a.x + a.w / 2; y1 = down ? a.y + a.h : a.y;
          x2 = b.x + b.w / 2; y2 = down ? b.y : b.y + b.h;
          const bend = Math.max(36, Math.abs(y2 - y1) * 0.45);
          c1x = x1; c1y = y1 + (down ? bend : -bend);
          c2x = x2; c2y = y2 + (down ? -bend : bend);
        }
        const pathD = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
        h += `<path class="sh" d="${pathD}" transform="translate(0 2)"/>`;
        h += `<path class="th${l.by === "player" ? " me" : ""}" d="${pathD}"/>`;
        h += `<circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="3.2" fill="#c9b48a"/>`;
        h += `<circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="3.2" fill="#c9b48a"/>`;
        if (l.label) {
          const mx = (x1 + 3 * c1x + 3 * c2x + x2) / 8;
          const my = (y1 + 3 * c1y + 3 * c2y + y2) / 8;
          const txt = String(l.label).slice(0, 32);
          const rw = Math.max(52, txt.length * 6.4 + 18);
          h += `<rect class="ob-lbl-bg" x="${(mx - rw / 2).toFixed(1)}" y="${(my - 11).toFixed(1)}" width="${rw.toFixed(1)}" height="22"/>`;
          h += `<text x="${mx.toFixed(1)}" y="${(my + 4).toFixed(1)}" text-anchor="middle">${esc(txt)}</text>`;
        }
      });
      pl.innerHTML = h;
    }

    if (pcsObserver) pcsObserver.observe(pcs, { childList: true });
    if (plObserver) plObserver.observe(pl, { childList: true });

    // Atualiza contador discreto na barra superior do quadro
    const tools = document.querySelector("#pb .pb-tools");
    if (tools) {
      let badge = document.getElementById("ob-pb-count");
      if (!badge) {
        badge = document.createElement("span");
        badge.id = "ob-pb-count";
        tools.appendChild(badge);
      }
      badge.textContent = `${cards.length} cartas`;
    }
  }

  function fitSpreadClues() {
    const pb = document.getElementById("pb");
    const pw = document.getElementById("pw");
    const pcs = document.getElementById("pcs");
    if (!pb || !pw || !pcs) return;
    const cards = [...pcs.querySelectorAll(".pc")];
    const r = pb.getBoundingClientRect();
    if (!r.width || !cards.length) return;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    cards.forEach(c => {
      const x = parseFloat(c.style.left) || 0;
      const y = parseFloat(c.style.top) || 0;
      const w = c.offsetWidth || 204;
      const h = c.offsetHeight || 200;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h);
    });
    const padX = 56, topPad = 76, botPad = 62;
    const sc = Math.max(0.35, Math.min(0.98, Math.min((r.width - padX * 2) / (x1 - x0), (r.height - topPad - botPad) / (y1 - y0))));
    const tx = (r.width - (x1 - x0) * sc) / 2 - x0 * sc;
    const ty = topPad + (r.height - topPad - botPad - (y1 - y0) * sc) / 2 - y0 * sc;
    fittingBoard = true;
    pw.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${sc.toFixed(3)})`;
    setTimeout(() => { fittingBoard = false; }, 0);
  }

  const pbEl = document.getElementById("pb");
  const pwEl = document.getElementById("pw");
  if (pbEl) {
    pbEl.addEventListener("pointerdown", e => { if (!e.target.closest(".pb-tools")) boardUserMoved = true; });
    pbEl.addEventListener("wheel", () => { boardUserMoved = true; }, { passive: true });
    const pbIn = document.getElementById("pb-in"), pbOut = document.getElementById("pb-out");
    if (pbIn) pbIn.addEventListener("click", () => { boardUserMoved = true; });
    if (pbOut) pbOut.addEventListener("click", () => { boardUserMoved = true; });
    if (window.ResizeObserver) {
      new ResizeObserver(() => {
        if (!boardUserMoved && pbEl.clientWidth) requestAnimationFrame(() => { spreadAndEnhanceClues(); fitSpreadClues(); });
      }).observe(pbEl);
    }
  }
  if (pwEl && window.MutationObserver) {
    new MutationObserver(() => {
      if (!fittingBoard && !boardUserMoved) requestAnimationFrame(fitSpreadClues);
    }).observe(pwEl, { attributes: true, attributeFilter: ["style"] });
  }

  const pbFitBtn = document.getElementById("pb-fit");
  if (pbFitBtn) pbFitBtn.addEventListener("click", () => { boardUserMoved = false; setTimeout(fitSpreadClues, 20); });

  const pcsEl = document.getElementById("pcs");
  const plEl = document.getElementById("pl");
  if (pcsEl && window.MutationObserver) {
    pcsObserver = new MutationObserver(() => { spreadAndEnhanceClues(); setTimeout(fitSpreadClues, 30); });
    pcsObserver.observe(pcsEl, { childList: true });
  }
  if (plEl && window.MutationObserver) {
    plObserver = new MutationObserver(() => spreadAndEnhanceClues());
    plObserver.observe(plEl, { childList: true });
  }

  /* ==========================================================================
     7. DOCUMENTOS (FILTROS POR TIPO), CONHECIDOS (BUSCA), CRÔNICA & ALMANAQUE TOC
     ========================================================================== */
  // Documentos filter pills
  const docTools = document.getElementById("tools-v-documentos");
  const dg = document.getElementById("dg");
  if (docTools && dg) {
    let docFilter = "all";
    const FILTERS = [["all", "Todos"], ["Carta", "Cartas"], ["Bilhete", "Bilhetes"], ["Página", "Páginas"], ["Cartaz", "Cartazes"]];
    docTools.innerHTML = `<div class="ob-hud-group">${FILTERS.map(([k, l]) => `<button type="button" data-df="${k}" aria-pressed="${k === "all"}">${l}</button>`).join("")}</div>`;
    const applyDocFilter = () => {
      dg.querySelectorAll(".dc").forEach(card => {
        const meta = (card.querySelector("small")?.textContent || "");
        card.hidden = docFilter !== "all" && !meta.toLowerCase().includes(docFilter.toLowerCase());
      });
    };
    docTools.querySelectorAll("[data-df]").forEach(b => {
      b.onclick = () => {
        docFilter = b.dataset.df;
        docTools.querySelectorAll("[data-df]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
        applyDocFilter();
      };
    });
    new MutationObserver(applyDocFilter).observe(dg, { childList: true });
  }

  // Conhecidos live search bar
  const kf = document.getElementById("kf");
  const knownEl = document.getElementById("known");
  if (kf && knownEl && !document.getElementById("ob-known-search")) {
    const bar = document.createElement("div");
    bar.className = "ob-known-bar";
    kf.parentNode.insertBefore(bar, kf);
    bar.appendChild(kf);
    const inp = document.createElement("input");
    inp.type = "search"; inp.id = "ob-known-search"; inp.placeholder = "Buscar nome, lugar ou rumor…";
    bar.appendChild(inp);

    const filterKnown = () => {
      const q = inp.value.trim().toLowerCase();
      knownEl.querySelectorAll(".kc").forEach((c, idx) => {
        c.hidden = !!q && !c.textContent.toLowerCase().includes(q);
        const im = c.querySelector("img");
        if (im) {
          if (idx < 20) { im.loading = "eager"; im.decoding = "sync"; }
          treatLightArt(im, true);
        }
      });
    };
    inp.addEventListener("input", filterKnown);
    new MutationObserver(filterKnown).observe(knownEl, { childList: true });
    filterKnown();
  }

  // Tratar retratos claros na galeria Na Cena (#cenaG)
  const cenaG = document.getElementById("cenaG");
  if (cenaG && window.MutationObserver) {
    const fixCena = () => cenaG.querySelectorAll("img").forEach(im => { im.loading = "eager"; treatLightArt(im); });
    new MutationObserver(fixCena).observe(cenaG, { childList: true, subtree: true });
    fixCena();
  }

  // Crônica 2-column sticky TOC
  const chronSec = document.getElementById("v-cronica");
  const chronEl = document.getElementById("chron");
  if (chronSec && chronEl && !chronSec.querySelector(".ob-split-reader")) {
    const wrap = document.createElement("div");
    wrap.className = "ob-split-reader";
    const toc = document.createElement("aside");
    toc.className = "ob-toc";
    toc.innerHTML = '<h4>Capítulos da Crônica</h4><div id="ob-chron-toc"></div>';
    chronEl.parentNode.insertBefore(wrap, chronEl);
    wrap.append(toc, chronEl);

    const rebuildChronToc = () => {
      const entries = [...chronEl.querySelectorAll(".entry")];
      const box = toc.querySelector("#ob-chron-toc");
      if (!box) return;
      box.innerHTML = entries.map((el, i) => {
        const id = `chron-ep-${i}`;
        el.id = id;
        const dt = el.querySelector(".mut")?.textContent || "";
        const ti = el.querySelector("h3")?.textContent || `Capítulo ${i + 1}`;
        return `<a href="#${id}" class="${i === 0 ? "active" : ""}"><small>${esc(dt)}</small>${esc(ti)}</a>`;
      }).join("") || '<span class="mut" style="padding:6px">Nenhum capítulo ainda.</span>';
    };
    new MutationObserver(rebuildChronToc).observe(chronEl, { childList: true });
    rebuildChronToc();
  }

  // Almanaque 2-column sticky TOC + Integrated Companion Library Strip
  const almSec = document.getElementById("v-almanaque");
  const almEl = document.getElementById("alm");
  if (almSec && almEl && !almSec.querySelector(".ob-split-reader")) {
    const strip = document.createElement("div");
    strip.className = "cx-library-strip";
    strip.innerHTML = companionLinks.map(c =>
      `<a class="cx-lib-card" href="${esc(c.href)}"><div><b>${esc(c.title)}</b>${c.desc ? `<small>${esc(c.desc)}</small>` : ""}</div><span class="arr" aria-hidden="true">→</span></a>`
    ).join("");
    almEl.parentNode.insertBefore(strip, almEl);

    const wrap = document.createElement("div");
    wrap.className = "ob-split-reader";
    const toc = document.createElement("aside");
    toc.className = "ob-toc";
    toc.innerHTML = '<h4>Índice do Almanaque</h4><div id="ob-alm-toc"></div>';
    almEl.parentNode.insertBefore(wrap, almEl);
    wrap.append(toc, almEl);

    const rebuildAlmToc = () => {
      const hs = [...almEl.querySelectorAll("h2")];
      const box = toc.querySelector("#ob-alm-toc");
      if (!box) return;
      box.innerHTML = hs.map((el, i) => {
        const id = `alm-sec-${i}`;
        el.id = id;
        return `<a href="#${id}">${esc(el.textContent)}</a>`;
      }).join("") || '<span class="mut" style="padding:6px">Sem verbetes ainda.</span>';
    };
    new MutationObserver(rebuildAlmToc).observe(almEl, { childList: true, subtree: true });
    rebuildAlmToc();
  }

  /* ==========================================================================
     8. BOOT LIVE SUPABASE CONNECTIONS FOR MAP & FAMILY TREE
     ========================================================================== */
  (async () => {
    const db = await window.claude?.use?.("db");
    initInteractiveMap(db);
    initFamilyTree(db);
    if (db) {
      window.__S(db).collection("links").onSnapshot(q => {
        clueLinksCache = q.docs.map(d => d.data());
        setTimeout(() => { spreadAndEnhanceClues(); fitSpreadClues(); }, 60);
      });
    }
  })();

  /* Ícones d20 na Bandeja de Dados */
  const dt = document.getElementById("dt");
  if (dt) {
    dt.querySelectorAll("button[data-d]").forEach(b => {
      if (!b.querySelector(".gi")) b.insertAdjacentHTML("afterbegin", GI("d20"));
    });
  }
})();
