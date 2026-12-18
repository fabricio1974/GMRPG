/* ===== GMRPG Offline Preview / Demo DB (apenas fora do Claude) =====
   Se window.claude.use já existir (ambiente real da campanha no Claude), não faz nada.
   Fora do Claude (GitHub Pages / abertura local), fornece um banco reativo em memória
   com dados ilustrativos sem spoiler para que todas as 10 abas funcionem com fluidez. */
(() => {
  if (window.claude && typeof window.claude.use === "function") return;
  window.__DEMO_MODE__ = true;

  const nowIso = new Date().toISOString();
  const agoIso = (mins) => new Date(Date.now() - mins * 60000).toISOString();

  const STORE = {
    "state/now": {
      date: "14 de Outubro, crepúsculo",
      dateISO: "2025-10-14",
      place: "Enseada de Limeni, Península da Mani",
      age: "19 anos",
      hp: 24,
      hpMax: 28,
      hpTemp: 4,
      ac: 15,
      scenario: "As lanternas da torre acenderam mais cedo esta noite. Um caíque sem bandeira atraca devagar sob a falésia enquanto o vento do sul traz cheiro de sal e resina.",
      musicName: "Vigília no Golfo da Messênia",
      musicUrl: "https://fabricio1974.github.io/OneShotPandora/musicrpg/#mestre-icaro",
      resources: [
        { name: "Retomar o Fôlego", left: 1, max: 1 },
        { name: "Inspiração", left: 1, max: 1 },
        { name: "Tochas de Piche", left: 3, max: 4 }
      ],
      temperas: [
        { name: "Fôlego do Mar", left: 2, max: 2, text: "Vantagem em testes de natação e equilíbrio em convés molhado." },
        { name: "Olhar das Torres", left: 1, max: 1, text: "Percebe sinais de lanterna e movimento nas encostas à distância." }
      ],
      conditions: [],
      scars: ["Marca do Sal (ombro esquerdo)"]
    },
    "recap/now": {
      objective: "Descobrir quem acendeu o sinal de bronze no farol antes da maré subir.",
      summary: "Após ouvir rumores no kafeneio de Areópoli, Ícaro desceu até a enseada de Limeni ao cair da tarde. Um barqueiro desconhecido deixou uma carta lacrada junto às redes e sumiu entre as escadarias de pedra.",
      time: "crepúsculo",
      updatedAt: agoIso(12)
    },
    "scene/now": {
      title: "Na cena · Crepúsculo em Limeni",
      mood: "calmo",
      images: [
        { img: "./assets/hero-mani.jpg", cap: "As torres de pedra vigiam a enseada enquanto a névoa desce sobre o cais.", wide: true, mood: "calmo" },
        { img: "./assets/portrait-icaro.jpg", cap: "Ícaro observa o movimento das lanternas junto ao cais.", mood: "fogo", flicker: true }
      ]
    },
    "music/now": {
      acao: "cena",
      cen: "icaro-mar",
      label: "Vigília no Golfo da Messênia",
      faixa: "Lira & Maré Noturna",
      modo: "p",
      mood: "mar",
      nota: "Vento morno nas falésias e ondas batendo no casco.",
      at: agoIso(5)
    },
    "music/scenes": {
      base: "https://fabricio1974.github.io/OneShotPandora/musicrpg/",
      list: [
        { id: "icaro-mar", nome: "Mar da Mani" },
        { id: "icaro-aldeia", nome: "Kafeneio e Torres" },
        { id: "icaro-gruta", nome: "Grutas de Diros" }
      ]
    },
    "combat/now": { active: false },
    "fx/now": { seq: 1, ambient: null, darken: 0 },
    "sheet/icaro": {
      title: "Ícaro — Ficha de Aventura",
      hp: 24,
      hpMax: 28,
      hpTemp: 4,
      sections: [
        { h: "Atributos Principais", items: ["Força 14 (+2) · Destreza 16 (+3) · Constituição 14 (+2)", "Inteligência 12 (+1) · Sabedoria 14 (+2) · Carisma 13 (+1)"] },
        { h: "Combate & Defesas", items: ["Classe de Armadura 15 (Gibão de couro reforçado + Destreza)", "Iniciativa +3 · Deslocamento 9 m · Percepção Passiva 14"] },
        { h: "Traços & Ofícios", items: ["Navegação costeira e nós marinhos", "Conhecimento das trilhas secas do Taygetos", "Canto tradicional e histórias das ilhas"] }
      ]
    },
    "sync/ack": { at: agoIso(20), n: 1 }
  };

  const COLLECTIONS = {
    threads: [
      { id: "t1", title: "A carta lacrada no cais", text: "O selo de cera traz um sino rachado — símbolo antigo que só os pescadores mais velhos ainda reconhecem.", kind: "mistério", status: "aberto", people: ["known/k1"], order: 1, at: agoIso(35) },
      { id: "t2", title: "Promessa ao ferreiro da praça", text: "Buscar minério de cobre no caminho das colinas antes da festa de outono.", kind: "promessa", status: "aberto", people: ["known/k2"], order: 2, at: agoIso(90) },
      { id: "t3", title: "Tempestade prevista para sexta", text: "As gaivotas voaram baixo sobre o cabo Tênaro; nenhuma barcaça deve sair amanhã.", kind: "perigo", status: "aberto", people: [], order: 3, at: agoIso(140) },
      { id: "t4", title: "Recado entregue na capela", text: "O pároco recebeu os potes de mel silvestre e agradeceu com uma bênção de viagem.", kind: "pessoal", status: "resolvido", people: [], order: 4, at: agoIso(400) }
    ],
    choices: [
      {
        id: "c1",
        title: "O caíque sem bandeira se aproxima do cais",
        text: "Dois vultos amarram o barco nas pedras fora da vista das torres principais. O que o Ícaro faz antes que subam a escadaria?",
        kind: "escolha",
        status: "aberta",
        at: agoIso(8),
        options: [
          { id: "o1", label: "Descer até as pedras e abordá-los", desc: "Aproximação direta com a lanterna erguida para ver seus rostos.", cost: "Exposição", img: "./assets/hero-mani.jpg" },
          { id: "o2", label: "Observar das sombras do arco", desc: "Esperar em silêncio e ouvir que língua falam e o que carregam.", cost: "Teste de Furtividade", img: "./assets/card-cenario.jpg" },
          { id: "o3", label: "Avisar o velho vigia do porto", desc: "Chamar reforço discreto antes de cruzar o caminho deles.", cost: "Leva alguns minutos" }
        ]
      }
    ],
    notes: [
      { id: "n1", text: "Bem-vindo ao painel redesenhado de Os Trabalhos de Ícaro! Esta é uma prévia interativa para testar todas as abas no PC — quando conectado ao Claude, todos os dados sincronizam ao vivo com o Mestre.", at: agoIso(10), pin: true }
    ],
    known: [
      { id: "k1", name: "Velho Nikos", kind: "pessoa", sub: "Barqueiro veterano de Limeni", met: "Cais de Limeni", img: "./assets/card-cenario.jpg", text: "Conhece cada correnteza do golfo e reconhece o som de qualquer casco na neblina. Fala pouco, mas nunca esquece um favor.", order: 1 },
      { id: "k2", name: "Mestre Giorgos", kind: "pessoa", sub: "Ferreiro da praça de Areópoli", met: "Forja da vila", img: "./assets/art-ficha.jpg", text: "Forja lâminas de bronze e ferragens de barco com paciência de monge. Sempre tem café quente perto da bigorna.", order: 2 },
      { id: "k3", name: "Enseada das Torres", kind: "lugar", sub: "Ancoradouro fortificado", met: "Chegada na Mani", img: "./assets/hero-mani.jpg", text: "Vila de pedra calcária encravada nos penhascos, onde cada família ergueu sua torre voltada para o mar.", order: 3 },
      { id: "k4", name: "O Sino Submerso", kind: "criatura", sub: "Lenda costeira do Egeu", met: "Rumores de taverna", img: "./assets/art-combate.jpg", text: "Pescadores juram ouvir um badalar grave vindo do fundo da baía nas noites sem lua antes de tempestades.", order: 4 }
    ],
    people: [
      { id: "p1", name: "Anciã Eleni", info: "Matriarca da Casa", gen: 1, img: "./assets/art-conhecidos.jpg", note: "Guarda as chaves da torre antiga e conhece todas as genealogias e alianças da costa.", order: 1 },
      { id: "p2", name: "Patriarca Stavros", info: "Ancião das Torres", gen: 1, img: "./assets/card-cenario.jpg", note: "Veterano das travessias pelo Peloponeso, homem de poucas palavras e palavra firme.", order: 2 },
      { id: "p3", name: "Ícaro", info: "Protagonista · 19 anos", gen: 3, img: "./assets/portrait-icaro.jpg", note: "Jovem viajante de olhar atento, criado entre histórias do mar e o rigor das torres de pedra.", order: 3 },
      { id: "p4", name: "Pequena Sofia", info: "Prima caçula · 8 anos", gen: 4, img: "./assets/hero-mani.jpg", note: "Corre pelas escadarias de pedra coletando conchas e ouvindo todas as fofocas do cais.", order: 4 }
    ],
    places: [
      { id: "areopoli", name: "Areópoli", lon: 22.415, lat: 36.645, visited: true, img: "./assets/art-conhecidos.jpg", text: "Coração de pedra da Mani, praça de torres e kafeneios onde chegam todas as notícias do interior.", maps: "https://maps.google.com/?q=36.666,22.381", music: "icaro-aldeia" },
      { id: "limeni", name: "Limeni", lon: 22.355, lat: 36.715, visited: true, img: "./assets/hero-mani.jpg", text: "Enseada de águas claras cercada de casas de pedra que descem até o mar.", maps: "https://maps.google.com/?q=36.681,22.381", music: "icaro-mar" },
      { id: "diros", name: "Grutas de Diros", lon: 22.365, lat: 36.605, visited: false, img: "./assets/art-combate.jpg", text: "Cavernas marinhas profundas onde barcos silenciosos deslizam sob estalactites.", maps: "https://maps.google.com/?q=36.638,22.382", music: "icaro-gruta" },
      { id: "gerolimenas", name: "Gerolimenas", lon: 22.404, lat: 36.484, visited: false, img: "./assets/card-cenario.jpg", text: "Pequeno porto abrigado sob falésias escarpadas no extremo sul.", maps: "https://maps.google.com/?q=36.484,22.404" },
      { id: "tainaron", name: "Cabo Tênaro", lon: 22.482, lat: 36.385, visited: false, img: "./assets/card-trilha.jpg", text: "O promontório mais ao sul do Peloponeso, onde antigos diziam abrir-se a porta do Hades.", maps: "https://maps.google.com/?q=36.385,22.482" },
      { id: "kardamyli", name: "Kardamyli", lon: 22.235, lat: 36.886, visited: true, img: "./assets/art-cronica.jpg", text: "Vila costeira rodeada de ciprestes e olivais antigos aos pés do Taygetos.", maps: "https://maps.google.com/?q=36.886,22.235" }
    ],
    chronicle: [
      { id: "ch1", order: 1, date: "12 de Outubro", title: "O Vento sobre as Torres", text: "A travessia pelas trilhas secas trouxe Ícaro de volta às torres calcárias de Areópoli. No kafeneio da praça, Velho Nikos mencionou embarcações sem bandeira rondando o golfo sob a neblina." },
      { id: "ch2", order: 2, date: "14 de Outubro", title: "A Carta no Cais de Limeni", text: "Ao entardecer, quando o bronze das lanternas começou a brilhar sobre a água escura, um mensageiro deixou uma carta lacrada presa ao cabo de amarração e desapareceu pelas escadarias." }
    ],
    clues: [
      { id: "cl1", kind: "pista", title: "Selo do Sino Rachado", text: "Cera vermelha escura com a marca de um sino partido ao meio.", x: 40, y: 70, r: -2, img: "./assets/art-pistas.jpg" },
      { id: "cl2", kind: "pessoa", title: "Velho Nikos", text: "Viu o mesmo caíque duas semanas atrás perto de Diros.", x: 310, y: 70, r: 1.5, img: "./assets/card-cenario.jpg" },
      { id: "cl3", kind: "lugar", title: "Grutas de Diros", text: "Passagem estreita acessível apenas na maré baixa.", x: 90, y: 360, r: -1.2, img: "./assets/art-combate.jpg" },
      { id: "cl4", kind: "pergunta", title: "Quem acendeu o farol?", text: "A luz brilhou três vezes curtas e uma longa antes do barco atracar.", x: 380, y: 350, r: 2 }
    ],
    links: [
      { id: "lk1", a: "cl1", b: "cl2", label: "reconheceu o selo" },
      { id: "lk2", a: "cl2", b: "cl3", label: "viu barco indo para" },
      { id: "lk3", a: "cl3", b: "cl4", label: "sinal na costa?" }
    ],
    docs: [
      {
        id: "d1",
        order: 1,
        kind: "carta",
        title: "Carta deixada no cais",
        date: "14 de Outubro",
        front: "Quando o sino calar sob a maré baixa, procura a lanterna apagada na terceira torre acima das pedras.\n\nNão tragas curiosos nem nomes em voz alta. O bronze lembra o que os homens esquecem.",
        back: "Para quem carrega a marca do sal\n— Enseada de Limeni",
        sign: "Um amigo da costa",
        seal: "#9b2219",
        sealChar: "Ι"
      },
      {
        id: "d2",
        order: 2,
        kind: "cartaz",
        title: "Aviso da Praça de Areópoli",
        date: "Outubro · Dia de Feira",
        front: "FESTIVIDADE DO OUTONO\n\nHaverá música de lira, colheita de azeitonas, torneio de arco junto ao muro norte e mesa franca ao pôr do sol.",
        sign: "Conselho dos Anciãos"
      }
    ],
    calendar: [
      { id: "ev1", date: "2025-10-14", kind: "trabalho", title: "Chegada a Limeni", text: "Sinais no mar ao cair da noite e a carta lacrada no cais." },
      { id: "ev2", date: "2025-10-18", kind: "festa", title: "Panigyri da Colheita", party: "Dança em roda na praça, vinho novo e torneio de arco.", text: "Festa anual das aldeias da Mani sob as lanternas." },
      { id: "ev3", date: "2025-10-22", kind: "familia", title: "Jantar na Torre da Família", party: "Mesa reunida ao pé da lareira.", text: "Reunião com os parentes e troca de notícias da costa." }
    ],
    almanac: [
      { id: "al1", title: "A Península da Mani", order: 1, items: [
        { h: "As Torres de Pedra", t: "Na Mani, cada linhagem ergueu sua casa como uma torre quadrada de calcário seco. De longe parecem vigias silenciosos olhando o Egeu; de perto, guardam séculos de juramentos, hospitalidade severa e memória longa." },
        { h: "O Mar e o Bronze", t: "Entre enseadas cristalinas e cavernas submersas, pescadores ainda trocam histórias de sinos antigos que ressoam sob as ondas quando o vento sul anuncia tempestade." }
      ] }
    ],
    inbox: [],
    rolls: [],
    requests: [],
    actions: []
  };

  const docSubs = new Map();
  const colSubs = new Map();

  function notifyDoc(path) {
    const cbs = docSubs.get(path);
    if (!cbs) return;
    const data = STORE[path];
    const snap = { exists: data !== undefined, id: path.split("/").pop(), data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined) };
    cbs.forEach(cb => { try { cb(snap); } catch (_) {} });
  }

  function notifyCol(name) {
    const cbs = colSubs.get(name);
    if (!cbs) return;
    const list = COLLECTIONS[name] || [];
    const snap = { docs: list.map(item => ({ id: item.id, data: () => JSON.parse(JSON.stringify(item)) })) };
    cbs.forEach(cb => { try { cb(snap); } catch (_) {} });
  }

  const mockDb = {
    doc(path) {
      return {
        async get() {
          const data = STORE[path];
          return { exists: data !== undefined, id: path.split("/").pop(), data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined) };
        },
        async set(val, opts) {
          const parts = path.split("/");
          if (parts.length === 2 && COLLECTIONS[parts[0]]) {
            const col = COLLECTIONS[parts[0]];
            const idx = col.findIndex(x => x.id === parts[1]);
            const rec = Object.assign({ id: parts[1] }, opts && opts.merge && idx >= 0 ? col[idx] : {}, val);
            if (idx >= 0) col[idx] = rec; else col.push(rec);
            notifyCol(parts[0]);
            return;
          }
          STORE[path] = opts && opts.merge && STORE[path] ? Object.assign({}, STORE[path], val) : val;
          notifyDoc(path);
        },
        async update(val) { return this.set(val, { merge: true }); },
        async delete() {
          const parts = path.split("/");
          if (parts.length === 2 && COLLECTIONS[parts[0]]) {
            COLLECTIONS[parts[0]] = COLLECTIONS[parts[0]].filter(x => x.id !== parts[1]);
            notifyCol(parts[0]);
            return;
          }
          delete STORE[path];
          notifyDoc(path);
        },
        onSnapshot(cb) {
          if (!docSubs.has(path)) docSubs.set(path, new Set());
          docSubs.get(path).add(cb);
          setTimeout(() => notifyDoc(path), 0);
          return () => docSubs.get(path)?.delete(cb);
        }
      };
    },
    collection(name) {
      const api = {
        orderBy() { return api; },
        limit() { return api; },
        where() { return api; },
        async get() {
          const list = COLLECTIONS[name] || [];
          return { docs: list.map(item => ({ id: item.id, data: () => JSON.parse(JSON.stringify(item)) })) };
        },
        onSnapshot(cb) {
          if (!colSubs.has(name)) colSubs.set(name, new Set());
          colSubs.get(name).add(cb);
          setTimeout(() => notifyCol(name), 0);
          return () => colSubs.get(name)?.delete(cb);
        }
      };
      return api;
    }
  };

  window.claude = {
    async use(what) {
      if (what === "db") return mockDb;
      return null;
    }
  };
})();
